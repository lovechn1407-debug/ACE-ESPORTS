import React, { useState, useEffect } from 'react';
import { FFIndiaLogo, FFIcon, FF_ICON } from '../common/FFSprite';
import { ref, get, set, serverTimestamp, push } from 'firebase/database';
import { rawRef } from '../../firebase-database-wrapper';
import { db, auth } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { isOtherSiteAvatarUrl } from '../../utils/ffItemSearch';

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
  const [username, setUsername] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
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
    return (
      <div className="d-flex align-items-center justify-content-center min-vh-100 bg-dark text-white">
        <div className="spinner-border text-warning" role="status"></div>
      </div>
    );
  }

  return (
    <div className="ff-auth-stage">
      <div className="ff-auth-card" style={{ maxWidth: '480px' }}>
        <div className="ff-modal-title-bar d-flex align-items-center justify-content-between mb-3">
          <div className="d-flex align-items-center gap-2">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo"
                style={{ width: '32px', height: '32px', objectFit: 'cover' }}
              />
            ) : (
              <FFIcon slot={FF_ICON.PROFILE} size={26} />
            )}
            <div>
              <div className="fw-bold text-uppercase text-warning" style={{ fontSize: '0.84rem', lineHeight: 1.1 }}>
                {settings.appName || 'Esports App'}
              </div>
              <div className="text-light opacity-75" style={{ fontSize: '0.68rem' }}>Configure Squad Profile</div>
            </div>
          </div>
          <FFIndiaLogo height={20} />
        </div>

        <div className="p-2 text-start position-relative">
          <h3 className="h5 fw-bold text-center text-warning text-uppercase mb-1">
            Configure Your Profile
          </h3>
          <p className="text-secondary small text-center mb-3" style={{ lineHeight: '1.45' }}>
            To play tournaments on <strong>{settings.appName || 'Esports App'}</strong>, set up your player identity.
          </p>

          {error && (
            <div className="alert alert-danger py-2 small mb-3 border-0" style={{ borderRadius: 0, background: 'rgba(239, 68, 68, 0.22)', color: '#FCA5A5' }} role="alert">
              <i className="bi bi-exclamation-octagon me-1"></i> {error}
            </div>
          )}

          {legacyOrgs.length > 0 ? (
            <div>
              {/* Import Profile Option */}
              <div className="custom-card p-3 text-start mb-2">
                <h5 className="fw-bold text-warning mb-1 text-uppercase" style={{ fontSize: '0.86rem' }}>
                  <i className="bi bi-cloud-arrow-down-fill me-1"></i> Import Profile Details
                </h5>
                <p className="text-secondary mb-3" style={{ fontSize: '0.76rem' }}>
                  Existing profiles found under your account. Select one to copy your name and avatar.
                </p>

                <div className="d-flex flex-column gap-2 mb-3">
                  {legacyOrgs.map(profile => {
                    const isSelected = selectedImportOrg === profile.slug;
                    return (
                      <div
                        key={profile.slug}
                        onClick={() => setSelectedImportOrg(profile.slug)}
                        className="ff-rank-row d-flex align-items-center gap-3 cursor-pointer"
                        style={{
                          filter: isSelected ? 'brightness(1.2) drop-shadow(0 0 8px rgba(250, 204, 21, 0.45))' : undefined,
                          cursor: 'pointer'
                        }}
                      >
                        <div className="d-flex align-items-center justify-content-center" style={{ width: '18px' }}>
                          <i className={`bi ${isSelected ? 'bi-check-circle-fill text-warning' : 'bi-circle text-secondary'}`} style={{ fontSize: '1rem' }}></i>
                        </div>

                        <div
                          className="overflow-hidden d-flex align-items-center justify-content-center"
                          style={{ width: '46px', height: '46px', minWidth: '46px', background: '#111827' }}
                        >
                          <img
                            src={profile.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.displayName)}&background=0F172A&color=E2E8F0&bold=true&size=100`}
                            alt="avatar"
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </div>

                        <div className="flex-grow-1 text-start overflow-hidden">
                          <strong className="text-white d-block" style={{ fontSize: '0.88rem' }}>{profile.displayName}</strong>
                          <span className="text-secondary small d-block overflow-hidden text-overflow-ellipsis" style={{ fontSize: '0.7rem' }}>{profile.email}</span>
                          <span className="badge bg-secondary bg-opacity-25 text-warning mt-1" style={{ fontSize: '0.62rem' }}>
                            {profile.orgName}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={handleImportProfile}
                  className="ff-btn-gold w-100 py-2"
                  disabled={loading}
                >
                  {loading ? 'Importing...' : 'Use Existing Profile Details'}
                </button>
              </div>

              <div className="text-center text-secondary small my-3 d-flex align-items-center justify-content-center gap-2">
                <hr className="flex-grow-1 border-secondary border-opacity-25" />
                <span className="fw-bold text-muted">OR</span>
                <hr className="flex-grow-1 border-secondary border-opacity-25" />
              </div>
            </div>
          ) : null}

          {/* Fresh Profile Creation Option */}
          <form onSubmit={handleCreateProfile} className="custom-card p-3">
            <h5 className="fw-bold text-warning text-uppercase mb-3 text-start" style={{ fontSize: '0.86rem' }}>
              <i className="bi bi-person-plus-fill me-1"></i> Create Fresh Profile
            </h5>

            <div className="form-group mb-3">
              <label className="form-label small text-secondary text-uppercase fw-semibold">Username</label>
              <input
                type="text"
                className="form-control"
                placeholder="Choose username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="form-group mb-4">
              <label className="form-label small text-secondary text-uppercase fw-semibold d-block mb-2">Select Avatar</label>
              {avatars.length > 0 ? (
                <div className="d-flex flex-wrap gap-2 justify-content-start overflow-x-auto py-1" style={{ maxHeight: '110px' }}>
                  {avatars.map((url, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelectedAvatar(url)}
                      className="btn p-0 overflow-hidden d-flex align-items-center justify-content-center"
                      style={{
                        width: '46px',
                        height: '46px',
                        border: 0,
                        borderRadius: 0,
                        background: 'none',
                        outline: selectedAvatar === url ? '2px solid #FACC15' : 'none',
                        transform: selectedAvatar === url ? 'scale(1.06)' : 'none'
                      }}
                    >
                      <img src={url} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-secondary small">No preset avatars found. You can set a custom photo later in your Profile page.</p>
              )}
            </div>

            <button
              type="submit"
              className="ff-btn-gold w-100 py-2"
              disabled={loading}
            >
              {loading ? 'Creating...' : 'CREATE FRESH PROFILE'}
            </button>
          </form>

          <div className="text-center mt-3">
            <button
              type="button"
              className="btn btn-link btn-sm p-0 text-secondary text-decoration-none"
              style={{ fontSize: '0.82rem' }}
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
              disabled={loading}
            >
              <i className="bi bi-box-arrow-left me-1"></i> Back to Login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileSetup;
