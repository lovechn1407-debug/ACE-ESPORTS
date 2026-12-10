import React, { useState, useEffect } from 'react';
import { ref, get, set, serverTimestamp, push } from 'firebase/database';
import { rawRef } from '../../firebase-database-wrapper';
import { db, auth } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { makeSvgPlaceholder } from '../../utils/imageCache';
import { isOtherSiteAvatarUrl } from '../../utils/ffItemSearch';
import Loader from '../common/Loader';

interface ProfileSetupProps {
  onSetupComplete: () => void;
}

interface LegacyProfile {
  slug: string;
  orgName: string;
  displayName: string;
  photoURL: string | null;
  email: string;
}

const ProfileSetup: React.FC<ProfileSetupProps> = ({ onSetupComplete }) => {
  const { currentUser } = useAuth();
  const { settings } = useSettings();

  const [checking, setChecking] = useState(true);
  const [legacyOrgs, setLegacyOrgs] = useState<LegacyProfile[]>([]);
  const [avatars, setAvatars] = useState<string[]>([]);
  
  // Creation state
  const [username, setUsername] = useState(() => currentUser?.displayName || '');
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(() => currentUser?.photoURL || null);
  const [selectedImportOrg, setSelectedImportOrg] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!currentUser) return;

    const initSetup = async () => {
      try {
        // 1. Fetch user's registered organizations globally
        const globalOrgsRef = ref(db, `globalUserOrgs/${currentUser.uid}`);
        const orgsSnap = await get(globalOrgsRef);
        let list: { slug: string; name: string }[] = [];

        if (orgsSnap.exists()) {
          const orgsData = orgsSnap.val();
          list = Object.entries(orgsData).map(([slug, name]) => ({
            slug,
            name: name as string
          }));
        }

        // Fallback: Check all registered organisations directly if list is empty
        if (list.length === 0) {
          const orgsRef = ref(db, 'organisations');
          const orgsSnapshot = await get(orgsRef);
          if (orgsSnapshot.exists()) {
            const orgsList = Object.keys(orgsSnapshot.val());
            const currentPath = window.location.pathname;
            const currentOrgSlug = currentPath.split('/').filter(Boolean)[0] || 'default';
            
            const checks = orgsList.map(async (slug) => {
              if (slug === currentOrgSlug) return null; // skip current
              const userRef = ref(db, `orgs/${slug}/users/${currentUser.uid}`);
              const userSnap = await get(userRef);
              if (userSnap.exists()) {
                const orgName = orgsSnapshot.val()[slug]?.name || slug;
                return { slug, name: orgName };
              }
              return null;
            });
            const checkedResults = await Promise.all(checks);
            list = checkedResults.filter(Boolean) as { slug: string; name: string }[];
          }
        }

        const profilesList: LegacyProfile[] = [];

        // Check if root-level legacy profile exists (before multi-tenant migration)
        try {
          const rootUserRef = rawRef(db, `users/${currentUser.uid}`);
          const rootUserSnap = await get(rootUserRef);
          if (rootUserSnap.exists()) {
            const val = rootUserSnap.val();
            profilesList.push({
              slug: '__root__',
              orgName: 'Original App Panel',
              displayName: val.displayName || 'Guest User',
              photoURL: val.photoURL || null,
              email: val.email || currentUser.email || ''
            });
          }
        } catch (err) {
          console.error('Error fetching root profile:', err);
        }

        for (const item of list) {
          try {
            const userSnap = await get(ref(db, `orgs/${item.slug}/users/${currentUser.uid}`));
            if (userSnap.exists()) {
              const val = userSnap.val();
              profilesList.push({
                slug: item.slug,
                orgName: item.name,
                displayName: val.displayName || 'Guest User',
                photoURL: val.photoURL || null,
                email: val.email || currentUser.email || ''
              });
            }
          } catch (err) {
            console.error('Error fetching org profile:', err);
          }
        }

        setLegacyOrgs(profilesList);
        if (profilesList.length > 0) {
          setSelectedImportOrg(profilesList[0].slug);
        }

        // 2. Fetch avatars list
        const avatarSnap = await get(ref(db, 'uploads/avatars'));
        if (avatarSnap.exists()) {
          const clean = (Object.values(avatarSnap.val()) as string[]).filter(
            (url) => Boolean(url) && !isOtherSiteAvatarUrl(url)
          );
          setAvatars(clean);
        }
      } catch (err) {
        console.error('Error loading setup configurations:', err);
      } finally {
        setChecking(false);
      }
    };

    initSetup();
  }, [currentUser]);

  // Helper to generate referral code
  const generateReferralCode = (length = 8) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  const handleImportProfile = async () => {
    if (!selectedImportOrg || !currentUser) return;
    setLoading(true);
    setError('');
    try {
      // 1. Fetch profile from target org (or root)
      const sourceProfileRef = selectedImportOrg === '__root__'
        ? rawRef(db, `users/${currentUser.uid}`)
        : ref(db, `orgs/${selectedImportOrg}/users/${currentUser.uid}`);
      const sourceSnap = await get(sourceProfileRef);
      if (!sourceSnap.exists()) {
        throw new Error('Could not find profile in selected organization.');
      }

      const sourceProfile = sourceSnap.val();
      const signupBonus = settings.signupBonus ?? 10;
      const refCode = generateReferralCode();

      // 2. Create profile in current organization, keeping only profile info, resetting wallets
      const currentOrgName = settings.appName || 'Esports App';
      const newProfile = {
        uid: currentUser.uid,
        displayName: sourceProfile.displayName || 'Guest User',
        email: currentUser.email,
        photoURL: sourceProfile.photoURL || null,
        bannerURL: sourceProfile.bannerURL || null,
        balance: signupBonus,
        winningCash: 0,
        bonusCash: signupBonus,
        totalMatches: 0,
        wonMatches: 0,
        totalEarnings: 0,
        referralEarnings: 0,
        createdAt: serverTimestamp(),
        referralCode: refCode,
        joinedTournaments: {},
        isAdmin: false,
        lastCheckedNotifications: Date.now(),
        lastLogin: serverTimestamp(),
        status: 'active'
      };

      // Write to current org's database
      await set(ref(db, `users/${currentUser.uid}`), newProfile);

      // Write global link
      const currentPath = window.location.pathname;
      const currentOrgSlug = currentPath.split('/').filter(Boolean)[0] || 'default';
      await set(ref(db, `globalUserOrgs/${currentUser.uid}/${currentOrgSlug}`), currentOrgName);

      // Log signup transaction
      if (signupBonus > 0) {
        const txKey = push(ref(db, `transactions/${currentUser.uid}`)).key;
        await set(ref(db, `transactions/${currentUser.uid}/${txKey}`), {
          type: 'signup_bonus',
          amount: signupBonus,
          description: 'Welcome Bonus',
          timestamp: serverTimestamp(),
          balanceAfter: signupBonus
        });
      }

      onSetupComplete();
    } catch (err: any) {
      setError(err.message || 'Import failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !currentUser) {
      setError('Please choose a username.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const signupBonus = settings.signupBonus ?? 10;
      const refCode = generateReferralCode();

      const newProfile = {
        uid: currentUser.uid,
        displayName: username.trim(),
        email: currentUser.email,
        photoURL: selectedAvatar,
        balance: signupBonus,
        winningCash: 0,
        bonusCash: signupBonus,
        totalMatches: 0,
        wonMatches: 0,
        totalEarnings: 0,
        referralEarnings: 0,
        createdAt: serverTimestamp(),
        referralCode: refCode,
        joinedTournaments: {},
        isAdmin: false,
        lastCheckedNotifications: Date.now(),
        lastLogin: serverTimestamp(),
        status: 'active'
      };

      // Write user profile to current org
      await set(ref(db, `users/${currentUser.uid}`), newProfile);

      // Write global link
      const currentOrgName = settings.appName || 'Esports App';
      const currentPath = window.location.pathname;
      const currentOrgSlug = currentPath.split('/').filter(Boolean)[0] || 'default';
      await set(ref(db, `globalUserOrgs/${currentUser.uid}/${currentOrgSlug}`), currentOrgName);

      // Log signup transaction
      if (signupBonus > 0) {
        const txKey = push(ref(db, `transactions/${currentUser.uid}`)).key;
        await set(ref(db, `transactions/${currentUser.uid}/${txKey}`), {
          type: 'signup_bonus',
          amount: signupBonus,
          description: 'Welcome Bonus',
          timestamp: serverTimestamp(),
          balanceAfter: signupBonus
        });
      }

      onSetupComplete();
    } catch (err: any) {
      setError(err.message || 'Creation failed.');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return <Loader fullPage />;
  }

  const logoSrc = settings.logoUrl || '';
  const appTitle = settings.appName || 'Esports App';

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        marginTop: 'calc(var(--header-height, 60px) * -1)',
        marginBottom: 'calc(clamp(82px, 21vw, 92px) * -1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'radial-gradient(ellipse 85% 45% at 50% 0%, rgba(250, 204, 21, 0.11) 0%, transparent 65%), radial-gradient(circle at 82% 88%, rgba(56, 189, 248, 0.08) 0%, transparent 55%), #090E1A',
        padding: '24px 16px',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '430px',
          background: 'linear-gradient(180deg, rgba(19, 27, 46, 0.96) 0%, rgba(11, 17, 32, 0.99) 100%)',
          border: 'none',
          borderRadius: '20px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          overflow: 'hidden',
        }}
      >
        {/* Top Blurred Image Gradient Color Wash */}
        {logoSrc && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '200px',
              overflow: 'hidden',
              pointerEvents: 'none',
              zIndex: 0,
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 38%, rgba(0,0,0,0.22) 72%, rgba(0,0,0,0) 100%)',
              maskImage:
                'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 38%, rgba(0,0,0,0.22) 72%, rgba(0,0,0,0) 100%)',
            }}
          >
            <img
              src={logoSrc}
              alt=""
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                filter: 'blur(36px) saturate(2.1) brightness(1.12)',
                opacity: 0.52,
                transform: 'scale(1.36)',
              }}
            />
          </div>
        )}

        {/* Header */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            padding: '24px 20px 14px',
            textAlign: 'center',
            background: !logoSrc
              ? 'radial-gradient(ellipse 90% 100% at 50% 0%, rgba(250, 204, 21, 0.14) 0%, transparent 72%)'
              : undefined,
          }}
        >
          <div style={{ marginBottom: '12px' }}>
            <img
              src={logoSrc || makeSvgPlaceholder(appTitle, 64, 64)}
              alt={appTitle}
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                objectFit: 'cover',
                border: 'none',
                boxShadow: '0 10px 26px rgba(0, 0, 0, 0.5)',
              }}
            />
          </div>

          <span
            style={{
              display: 'inline-block',
              padding: '2px 9px',
              borderRadius: '999px',
              background: 'rgba(250, 204, 21, 0.16)',
              color: '#FACC15',
              fontSize: '0.62rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: '6px',
            }}
          >
            {appTitle}
          </span>

          <h1
            style={{
              fontSize: '1.28rem',
              fontWeight: 800,
              letterSpacing: '-0.02em',
              color: '#F8FAFC',
              margin: '0 0 4px',
            }}
          >
            Configure Your Profile
          </h1>
          <p style={{ fontSize: '0.78rem', color: '#CBD5E1', lineHeight: 1.5, margin: 0 }}>
            Set up your player identity to compete in <strong style={{ color: '#F8FAFC' }}>{appTitle}</strong>
          </p>
        </div>

        {/* Body */}
        <div style={{ position: 'relative', zIndex: 1, padding: '6px 18px 22px' }}>
          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                background: 'rgba(239, 68, 68, 0.14)',
                color: '#FCA5A5',
                fontSize: '0.78rem',
                fontWeight: 600,
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <i className="bi bi-exclamation-octagon-fill" style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {legacyOrgs.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: 'none',
                  borderRadius: '14px',
                  padding: '14px',
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    color: '#FACC15',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: '4px',
                  }}
                >
                  <i className="bi bi-cloud-arrow-down-fill" />
                  <span>Import Existing Profile</span>
                </div>
                <p style={{ fontSize: '0.74rem', color: '#94A3B8', margin: '0 0 12px', lineHeight: 1.45 }}>
                  Copy your name and avatar from another organisation under this account.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                  {legacyOrgs.map((profile) => {
                    const isSelected = selectedImportOrg === profile.slug;
                    return (
                      <div
                        key={profile.slug}
                        onClick={() => setSelectedImportOrg(profile.slug)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '12px',
                          border: 'none',
                          background: isSelected
                            ? 'rgba(250, 204, 21, 0.14)'
                            : 'rgba(255, 255, 255, 0.04)',
                          boxShadow: isSelected ? 'inset 0 0 0 1.5px rgba(250, 204, 21, 0.45)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: 'pointer',
                          transition: 'background 0.18s ease, box-shadow 0.18s ease',
                        }}
                      >
                        <div
                          style={{
                            width: '42px',
                            height: '42px',
                            minWidth: '42px',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            background: '#0F172A',
                          }}
                        >
                          <img
                            src={
                              profile.photoURL ||
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.displayName)}&background=0F172A&color=E2E8F0&bold=true&size=100`
                            }
                            alt="avatar"
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#F8FAFC', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {profile.displayName}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#94A3B8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {profile.email}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '3px',
                              padding: '1px 7px',
                              borderRadius: '999px',
                              background: 'rgba(255, 255, 255, 0.08)',
                              color: '#CBD5E1',
                              fontSize: '0.62rem',
                              fontWeight: 600,
                            }}
                          >
                            {profile.orgName}
                          </span>
                        </div>

                        <i
                          className={`bi ${isSelected ? 'bi-check-circle-fill' : 'bi-circle'}`}
                          style={{ fontSize: '1.05rem', color: isSelected ? '#FACC15' : '#475569', flexShrink: 0 }}
                        />
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleImportProfile}
                  disabled={loading}
                  style={{
                    width: '100%',
                    border: 'none',
                    borderRadius: '11px',
                    padding: '11px 14px',
                    background: 'linear-gradient(135deg, #FACC15 0%, #F59E0B 100%)',
                    color: '#0F172A',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    opacity: loading ? 0.65 : 1,
                  }}
                >
                  {loading ? 'Importing...' : 'Use Selected Profile'}
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  margin: '14px 0 0',
                  color: '#64748B',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                <span style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />
                <span>or</span>
                <span style={{ flex: 1, height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />
              </div>
            </div>
          )}

          {/* Create Fresh Profile Card */}
          <form
            onSubmit={handleCreateProfile}
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: 'none',
              borderRadius: '14px',
              padding: '14px',
              textAlign: 'left',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '0.76rem',
                fontWeight: 800,
                color: '#38BDF8',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: '12px',
              }}
            >
              <i className="bi bi-person-plus-fill" />
              <span>Create Fresh Profile</span>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: '#94A3B8',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '6px',
                }}
              >
                Player Username
              </label>
              <input
                type="text"
                placeholder="Choose public username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                style={{
                  width: '100%',
                  background: 'rgba(9, 15, 27, 0.85)',
                  border: 'none',
                  borderRadius: '11px',
                  color: '#F8FAFC',
                  fontSize: '0.84rem',
                  padding: '10px 13px',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  color: '#94A3B8',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '8px',
                }}
              >
                Select Avatar
              </label>
              {avatars.length > 0 ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
                    gap: '8px',
                    maxHeight: '124px',
                    overflowY: 'auto',
                    padding: '3px',
                  }}
                >
                  {avatars.map((url, i) => {
                    const active = selectedAvatar === url;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedAvatar(url)}
                        style={{
                          width: '100%',
                          aspectRatio: '1 / 1',
                          padding: 0,
                          border: 'none',
                          borderRadius: '11px',
                          overflow: 'hidden',
                          background: '#0F172A',
                          boxShadow: active ? '0 0 0 2.5px #FACC15' : 'none',
                          transform: active ? 'scale(1.04)' : 'none',
                          cursor: 'pointer',
                          transition: 'transform 0.16s ease, box-shadow 0.16s ease',
                        }}
                      >
                        <img
                          src={url}
                          alt="avatar"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p style={{ fontSize: '0.74rem', color: '#64748B', margin: 0 }}>
                  No preset avatars found. You can set a photo later inside your Profile tab.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                border: 'none',
                borderRadius: '11px',
                padding: '11px 14px',
                background:
                  legacyOrgs.length > 0
                    ? 'rgba(56, 189, 248, 0.16)'
                    : 'linear-gradient(135deg, #FACC15 0%, #F59E0B 100%)',
                color: legacyOrgs.length > 0 ? '#7DD3FC' : '#0F172A',
                fontSize: '0.84rem',
                fontWeight: 800,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.65 : 1,
              }}
            >
              {loading ? 'Creating Profile...' : 'Create Fresh Profile'}
            </button>
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              try {
                await auth.signOut();
              } catch (err) {
                console.error(err);
              } finally {
                setLoading(false);
              }
            }}
            style={{
              width: '100%',
              marginTop: '14px',
              border: 'none',
              borderRadius: '11px',
              padding: '10px 14px',
              background: 'rgba(255, 255, 255, 0.06)',
              color: '#CBD5E1',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <i className="bi bi-box-arrow-left" />
            <span>Back to Login</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfileSetup;
