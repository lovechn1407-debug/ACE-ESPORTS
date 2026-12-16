import React, { useEffect, useState, useRef } from 'react';
import { updateProfile } from 'firebase/auth';
import { ref, get, update } from 'firebase/database';
import { isDemoMode } from '../../firebase-database-wrapper';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { useBackModal } from '../../hooks/useBackNav';
import { isOtherSiteAvatarUrl } from '../../utils/ffItemSearch';
import { preloadImages } from '../../utils/imageCache';
import { getCachedRtdb, setCachedRtdb } from '../../utils/rtdbCache';
import { uploadImageOptimized } from '../../utils/uploadImage';
import {
  disablePushTokenForUser,
  syncPushTokenForUser,
} from '../../utils/pushNotifications';
import StripMarqueeText from '../common/StripMarqueeText';
import DiamondIcon from '../common/DiamondIcon';
import FramedAvatar from '../common/FramedAvatar';
import profileCardBg from '../../assets/profile_card_bg.webp';

interface ProfileProps {
  onOpenPolicy: (type: 'privacy' | 'terms' | 'refund' | 'fairPlay' | 'refer') => void;
  onOpenMatchHistory: () => void;
  onLogout: () => void;
  onNavigateToView: (view: 'earningZone' | 'banned' | 'lanTournaments') => void;
}

/** Convert "#RRGGBB" → "R, G, B" for CSS rgba() */
const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

const Profile: React.FC<ProfileProps> = ({ onOpenPolicy, onOpenMatchHistory, onLogout, onNavigateToView }) => {
  const { currentUser, userProfile } = useAuth();
  const { settings } = useSettings();
  const usePremiumCard = true;

  const editNameModal = useBackModal(false);
  const editNameOpen = editNameModal.isOpen;
  const [newName, setNewName] = useState(userProfile?.displayName || '');
  const [nameLoading, setNameLoading] = useState(false);
  const [nameError, setNameError] = useState('');

  // ── Avatar picker state ──
  const [avatarLoading, setAvatarLoading] = useState(false);
  const avatarPickerModal = useBackModal(false, () => setSelectedAvatar(null));
  const avatarPickerOpen = avatarPickerModal.isOpen;
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [avatarLibrary, setAvatarLibrary] = useState<{ id: string; url: string }[]>([]);
  const [avatarLibraryLoading, setAvatarLibraryLoading] = useState(false);

  // ── Banner picker state ──
  const bannerPickerModal = useBackModal(false, () => setSelectedBanner(null));
  const bannerPickerOpen = bannerPickerModal.isOpen;
  const [selectedBanner, setSelectedBanner] = useState<string | null>(null);
  const [bannerSaving, setBannerSaving] = useState(false);
  const [bannerLibrary, setBannerLibrary] = useState<{ id: string; url: string }[]>([]);
  const [bannerLibraryLoading, setBannerLibraryLoading] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const avatarFileRef = useRef<HTMLInputElement>(null);
  const bannerFileRef = useRef<HTMLInputElement>(null);

  // ── Fetch Libraries ──
  const fetchAvatarLibrary = async () => {
    const cached = getCachedRtdb<{ id: string; url: string }[]>('profile_avatars');
    if (cached?.length) {
      setAvatarLibrary(cached);
      preloadImages(cached.slice(0, 24).map((x) => x.url));
    } else {
      setAvatarLibraryLoading(true);
    }
    try {
      const snap = await get(ref(db, 'uploads/avatars'));
      if (snap.exists()) {
        const items = Object.entries(snap.val())
          .map(([id, url]) => ({ id, url: url as string }))
          .filter((item) => Boolean(item.url) && !isOtherSiteAvatarUrl(item.url));
        setAvatarLibrary(items);
        setCachedRtdb('profile_avatars', items);
        preloadImages(items.slice(0, 24).map((x) => x.url));
      } else {
        setAvatarLibrary([]);
      }
    } catch (err) { console.error(err); }
    finally { setAvatarLibraryLoading(false); }
  };

  const fetchBannerLibrary = async () => {
    const cached = getCachedRtdb<{ id: string; url: string }[]>('profile_banners');
    if (cached?.length) {
      setBannerLibrary(cached);
      preloadImages(cached.slice(0, 16).map((x) => x.url));
    } else {
      setBannerLibraryLoading(true);
    }
    try {
      const [masterSnap, snap] = await Promise.all([
        get(ref(db, 'masterLibrary/profileBanners')),
        get(ref(db, 'uploads/profileBanners')),
      ]);
      const seen = new Set<string>();
      const items: { id: string; url: string }[] = [];

      if (masterSnap.exists()) {
        Object.entries(masterSnap.val()).forEach(([id, raw]: [string, any]) => {
          const url = typeof raw === 'string' ? raw : (raw?.url || raw?.imageUrl || '');
          if (url && !seen.has(url)) {
            seen.add(url);
            items.push({ id: `master-${id}`, url });
          }
        });
      }
      if (snap.exists()) {
        Object.entries(snap.val()).forEach(([id, raw]: [string, any]) => {
          const url = typeof raw === 'string' ? raw : (raw?.url || raw?.imageUrl || '');
          if (url && !seen.has(url)) {
            seen.add(url);
            items.push({ id, url });
          }
        });
      }
      setBannerLibrary(items);
      setCachedRtdb('profile_banners', items);
      preloadImages(items.slice(0, 16).map((x) => x.url));
    } catch (err) { console.error(err); }
    finally { setBannerLibraryLoading(false); }
  };

  const openAvatarPicker = () => { avatarPickerModal.open(); fetchAvatarLibrary(); };
  const openBannerPicker = () => { bannerPickerModal.open(); fetchBannerLibrary(); };

  // ── Save Preset Avatar ──
  const handleSaveAvatar = async () => {
    if (!selectedAvatar || !currentUser) return;
    setAvatarSaving(true);
    try {
      await update(ref(db, `users/${currentUser.uid}`), { photoURL: selectedAvatar });
      if (!isDemoMode()) {
        await updateProfile(currentUser, { photoURL: selectedAvatar });
      }
      avatarPickerModal.close();
      setSelectedAvatar(null);
    } catch (err: any) { alert('Failed: ' + err.message); }
    finally { setAvatarSaving(false); }
  };

  // ── Save Preset Banner ──
  const handleSaveBanner = async () => {
    if (!selectedBanner || !currentUser) return;
    setBannerSaving(true);
    try {
      await update(ref(db, `users/${currentUser.uid}`), { bannerURL: selectedBanner });
      bannerPickerModal.close();
      setSelectedBanner(null);
    } catch (err: any) { alert('Failed: ' + err.message); }
    finally { setBannerSaving(false); }
  };

  const handleResetDefaultBanner = async () => {
    if (!currentUser) return;
    setBannerSaving(true);
    try {
      await update(ref(db, `users/${currentUser.uid}`), { bannerURL: null });
      bannerPickerModal.close();
      setSelectedBanner(null);
      setBannerError(false);
    } catch (err: any) { alert('Failed: ' + err.message); }
    finally { setBannerSaving(false); }
  };

  // ── Upload custom avatar via imgbb ──
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    avatarPickerModal.closeSilently();
    setAvatarLoading(true);
    try {
      const url = await uploadImageOptimized(file, { maxDimension: 512 });
      await update(ref(db, `users/${currentUser.uid}`), { photoURL: url });
      if (!isDemoMode()) {
        await updateProfile(currentUser, { photoURL: url });
      }
      alert('Avatar updated!');
    } catch (err: any) { alert('Error: ' + err.message); }
    finally { setAvatarLoading(false); if (avatarFileRef.current) avatarFileRef.current.value = ''; }
  };

  // ── Upload custom banner via imgbb ──
  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser) return;
    bannerPickerModal.closeSilently();
    setBannerSaving(true);
    try {
      const url = await uploadImageOptimized(file, { maxDimension: 1280 });
      await update(ref(db, `users/${currentUser.uid}`), { bannerURL: url });
      alert('Banner updated!');
    } catch (err: any) { alert('Error: ' + err.message); }
    finally { setBannerSaving(false); if (bannerFileRef.current) bannerFileRef.current.value = ''; }
  };

  const handleToggleNotifications = async (checked: boolean) => {
    if (!currentUser) return;
    try {
      await update(ref(db, `users/${currentUser.uid}`), { notificationsEnabled: checked });
      if (checked) {
        void syncPushTokenForUser(currentUser.uid, true);
      } else {
        void disablePushTokenForUser(currentUser.uid);
      }
    }
    catch (err) { console.error(err); }
  };

  const handleNameChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !currentUser) return;
    setNameLoading(true); setNameError('');
    try {
      if (!isDemoMode()) {
        await updateProfile(currentUser, { displayName: newName.trim() });
      }
      await update(ref(db, `users/${currentUser.uid}`), { displayName: newName.trim() });
      editNameModal.close();
      alert('Name updated!');
    } catch (err: any) { setNameError(err.message || 'Failed.'); }
    finally { setNameLoading(false); }
  };

  const handleContactSupport = () => {
    const phone = settings.supportContact || '9389660753';
    const msg = encodeURIComponent(`Hi Admin, I need help with my Esports account (${currentUser?.email || ''})`);
    window.open(`https://wa.me/91${phone}?text=${msg}`, '_blank');
  };

  const bannerURL = (userProfile as any)?.bannerURL || null;
  const hasCustomBanner = Boolean(bannerURL) && !bannerError;

  useEffect(() => {
    setBannerError(false);
    preloadImages([
      bannerURL,
      userProfile?.photoURL,
      (userProfile as any)?.appliedBadgeUrl,
      (userProfile as any)?.appliedFrameUrl,
    ]);
  }, [bannerURL, userProfile]);

  return (
    <section className="section pb-3 pt-0">

      {/* ── Profile Header Card (Full-bleed, not enclosed in any box) ── */}
      {usePremiumCard ? (
        <div
          className="profile-premium-card mb-3"
          style={{
            position: 'relative',
            width: 'calc(100% + (var(--page-pad, 15px) * 2))',
            marginLeft: 'calc(var(--page-pad, 15px) * -1)',
            marginRight: 'calc(var(--page-pad, 15px) * -1)',
            marginTop: 'calc(var(--page-pad, 15px) * -1)',
            aspectRatio: '404 / 161',
            backgroundColor: 'transparent',
            borderRadius: '0px',
            overflow: 'visible',
            boxShadow: 'none',
            border: 'none'
          }}
        >
          {/* User Custom Banner placed BEHIND the transparent Profile Card UI */}
          {hasCustomBanner && (
            <img
              src={bannerURL}
              alt="Profile Banner"
              onError={(e) => {
                if (e.currentTarget.dataset.ffExhausted === '1') {
                  setBannerError(true);
                }
              }}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                pointerEvents: 'none',
                userSelect: 'none',
                zIndex: 0
              }}
            />
          )}

          {/* Profile Card UI Frame (transparent areas reveal banner/bg underneath) */}
          <img
            src={profileCardBg}
            alt="Profile Card UI"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'fill',
              display: 'block',
              pointerEvents: 'none',
              userSelect: 'none',
              zIndex: 1
            }}
          />
          {/* Banner Edit Button - Top Left inset of Card */}
          <button
            onClick={openBannerPicker}
            disabled={bannerSaving}
            style={{
              position: 'absolute',
              left: '8px',
              top: '6px',
              zIndex: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              border: '1.5px solid #FACC15',
              background: '#0F172A',
              color: '#FACC15',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
              padding: 0
            }}
            title="Change Profile Card Banner"
          >
            {bannerSaving ? (
              <span className="spinner-border spinner-border-sm text-warning" style={{ width: '10px', height: '10px' }}></span>
            ) : (
              <i className="bi bi-image" style={{ fontSize: '0.72rem' }}></i>
            )}
          </button>

          {/* Verified Mobile Number Badge - Centered cleanly inside Top Right Dark Strip */}
          {Boolean((userProfile as any)?.mobileVerified) && Boolean((userProfile as any)?.mobileNumber) && (
            <div
              style={{
                position: 'absolute',
                top: '0',
                right: '3%',
                height: '17%',
                zIndex: 16,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: '#4ADE80',
                fontSize: 'clamp(0.6rem, 2.35vw, 0.76rem)',
                fontWeight: 700,
                letterSpacing: '0.015em',
                textShadow: '0 1px 4px rgba(0, 0, 0, 0.9)',
                pointerEvents: 'none',
                maxWidth: '62%',
              }}
            >
              <i
                className="bi bi-shield-fill-check"
                style={{ fontSize: 'clamp(0.7rem, 2.6vw, 0.88rem)', color: '#22C55E', flexShrink: 0 }}
              ></i>
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {(userProfile as any).mobileNumber} Verified
              </span>
            </div>
          )}

          {/* Avatar Helper Box (With overflow: visible to allow camera button and badge to lie half inside/outside) */}
          <div
            style={{
              position: 'absolute',
              left: '8.5%',
              top: '29%',
              width: '19.5%',
              height: '49%',
              zIndex: 5
            }}
          >
            {/* Avatar Photo Frame (Sits in front of player banner, behind camera & badge) */}
            <FramedAvatar
              src={userProfile?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile?.displayName || 'User')}&background=0F172A&color=E2E8F0&bold=true&size=100`}
              alt="Avatar"
              size="100%"
              frameUrl={(userProfile as any)?.appliedFrameUrl}
              frameEffect={(userProfile as any)?.appliedFrameEffect}
              frameColor={(userProfile as any)?.appliedFrameColor}
              border="2px solid #0F172A"
              onClick={openAvatarPicker}
              containerStyle={{ boxShadow: '0 4px 12px rgba(0,0,0,0.45)' }}
            />

            {/* Change Avatar Camera Button - Top Left of Avatar Photo */}
            <button
              onClick={openAvatarPicker}
              style={{
                position: 'absolute',
                left: '-7px',
                top: '-7px',
                width: '21px',
                height: '21px',
                borderRadius: '50%',
                border: '1.5px solid #1e293b',
                backgroundColor: '#FACC15',
                color: '#0F172A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                zIndex: 10,
                boxShadow: '0 2px 5px rgba(0,0,0,0.4)',
                padding: 0
              }}
              title="Change Avatar"
            >
              <i className="bi bi-camera-fill" style={{ fontSize: '0.62rem' }}></i>
            </button>

            {/* Badge overlay - Lies half inside and half outside at bottom right corner */}
            {(userProfile as any)?.appliedBadgeUrl && (
              <span
                className="badge-sweep-wrap"
                data-effect={(userProfile as any).appliedBadgeEffect || 'light-sweep'}
                style={{
                  position: 'absolute',
                  bottom: '-9px',
                  right: '-9px',
                  zIndex: 10,
                  width: '24px',
                  height: '24px',
                  display: 'block',
                  ['--badge-color' as any]: hexToRgbStr((userProfile as any).appliedBadgeColor || '#FFFFFF'),
                }}
              >
                <img
                  src={(userProfile as any).appliedBadgeUrl}
                  alt="Badge"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </span>
            )}
          </div>

          <input type="file" ref={avatarFileRef} style={{ display: 'none' }} accept="image/*" onChange={handleAvatarUpload} />
          <input type="file" ref={bannerFileRef} style={{ display: 'none' }} accept="image/*" onChange={handleBannerUpload} />

          {/* Account Name with Edit Name icon at the end */}
          <div
            onClick={() => { setNewName(userProfile?.displayName || ''); editNameModal.open(); }}
            style={{
              position: 'absolute',
              left: '37%',
              top: '25%',
              zIndex: 5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              maxWidth: '59%',
              fontFamily: "'GFF Devanagari', 'Poppins', sans-serif"
            }}
            title="Click to edit name"
          >
            <span
              style={{
                fontWeight: 900,
                fontSize: 'clamp(1.05rem, 4.4vw, 1.55rem)',
                color: '#0F172A',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                lineHeight: 1.15
              }}
            >
              {userProfile?.displayName || 'Guest User'}
            </span>
            <i
              className="bi bi-pencil-fill"
              style={{ fontSize: 'clamp(0.75rem, 2.8vw, 0.92rem)', color: '#64748B', flexShrink: 0 }}
            ></i>
          </div>

          {/* Gmail ID */}
          <div
            style={{
              position: 'absolute',
              left: '37%',
              top: '42%',
              zIndex: 5,
              fontSize: 'clamp(0.7rem, 2.7vw, 0.9rem)',
              color: '#334155',
              fontWeight: 600,
              maxWidth: '59%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {currentUser?.email || 'N/A'}
          </div>

          {/* Won Amt */}
          <div
            style={{
              position: 'absolute',
              left: '37%',
              top: '56%',
              zIndex: 5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontWeight: 800,
              fontSize: 'clamp(0.85rem, 3.4vw, 1.15rem)',
              color: '#FFB300',
              fontFamily: "'GFF Devanagari', 'Poppins', sans-serif",
              textShadow: '1px 1px 2px rgba(0, 0, 0, 0.9)',
              background: 'linear-gradient(90deg, rgba(15, 23, 42, 0.85) 0%, rgba(15, 23, 42, 0.72) 75%, transparent 100%)',
              padding: '1px 32px 1px 8px',
              lineHeight: '1.25',
              borderRadius: '0px'
            }}
          >
            <DiamondIcon size="0.82em" style={{ marginRight: 0 }} />{userProfile?.totalEarnings != null ? userProfile.totalEarnings.toFixed(2) : '0.00'}
          </div>

          {/* PLAYED:{N} & WIN:{N} */}
          <div
            style={{
              position: 'absolute',
              right: '4%',
              bottom: '19.5%',
              zIndex: 5,
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontWeight: 900,
              fontSize: 'clamp(0.68rem, 2.6vw, 0.88rem)',
              color: '#0F172A',
              fontFamily: "'GFF Devanagari', 'Poppins', sans-serif",
              letterSpacing: '0.02em',
              lineHeight: 1.2
            }}
          >
            <span>PLAYED:{userProfile?.totalMatches || 0}</span>
            <span>WIN:{userProfile?.wonMatches || 0}</span>
          </div>
        </div>
      ) : (
        <div
          className="profile-header-card"
          style={bannerURL ? {
            backgroundImage: `url(${bannerURL})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          } : undefined}
        >
          {bannerURL && <div className="profile-banner-overlay"></div>}

          <button
            className="profile-banner-btn"
            onClick={openBannerPicker}
            disabled={bannerSaving}
            title="Change Banner"
          >
            {bannerSaving
              ? <span className="spinner-border spinner-border-sm text-warning" style={{ width: '12px', height: '12px' }}></span>
              : <><i className="bi bi-image-fill me-1"></i><span style={{ fontSize: '0.7rem' }}>Banner</span></>
            }
          </button>

          <div className="position-relative mb-2" style={{ zIndex: 2 }}>
            <div style={{ position: 'relative', display: 'inline-block' }}>
              <FramedAvatar
                src={userProfile?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile?.displayName || 'User')}&background=0F172A&color=E2E8F0&bold=true&size=80`}
                alt="Avatar"
                size={84}
                borderRadius="50%"
                frameUrl={(userProfile as any)?.appliedFrameUrl}
                frameEffect={(userProfile as any)?.appliedFrameEffect}
                frameColor={(userProfile as any)?.appliedFrameColor}
              >
                {(userProfile as any)?.appliedBadgeUrl && (
                  <span
                    className="badge-sweep-wrap"
                    data-effect={(userProfile as any).appliedBadgeEffect || 'light-sweep'}
                    style={{
                      position: 'absolute',
                      bottom: '-4px',
                      right: '-4px',
                      zIndex: 10,
                      width: '28px',
                      height: '28px',
                      display: 'block',
                      ['--badge-color' as any]: hexToRgbStr((userProfile as any).appliedBadgeColor || '#FFFFFF'),
                    }}
                  >
                    <img
                      src={(userProfile as any).appliedBadgeUrl}
                      alt="Badge"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </span>
                )}
              </FramedAvatar>
            </div>
            <button
              className="btn btn-sm btn-dark rounded-circle position-absolute border-2 border-dark"
              style={{ bottom: '-4px', right: '-4px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onClick={openAvatarPicker}
              disabled={avatarLoading}
            >
              {avatarLoading
                ? <span className="spinner-border spinner-border-sm text-warning" style={{ width: '14px', height: '14px' }}></span>
                : <i className="bi bi-camera-fill text-light" style={{ fontSize: '0.85rem' }}></i>
              }
            </button>
            <input type="file" ref={avatarFileRef} style={{ display: 'none' }} accept="image/*" onChange={handleAvatarUpload} />
            <input type="file" ref={bannerFileRef} style={{ display: 'none' }} accept="image/*" onChange={handleBannerUpload} />
          </div>

          <div className="profile-name-container" style={{ zIndex: 2, position: 'relative' }}>
            <span className="profile-name">{userProfile?.displayName || 'Guest User'}</span>
            <button
              className="edit-name-btn"
              onClick={() => { setNewName(userProfile?.displayName || ''); editNameModal.open(); }}
              aria-label="Edit Name"
            >
              <i className="bi bi-pencil-square"></i>
            </button>
          </div>

          <div className="profile-email" style={{ zIndex: 2, position: 'relative' }}>{currentUser?.email || 'N/A'}</div>

          {(userProfile as any)?.mobileVerified && (userProfile as any)?.mobileNumber && (
            <div
              style={{
                zIndex: 2,
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: '#22C55E',
                fontSize: '0.75rem',
                fontWeight: 700,
                marginTop: '4px',
                textShadow: '0 1px 4px rgba(0,0,0,0.65)',
              }}
            >
              <i className="bi bi-shield-fill-check" style={{ color: '#22C55E' }}></i>
              <span>{(userProfile as any).mobileNumber} Verified</span>
            </div>
          )}

          <div className="profile-stats" style={{ zIndex: 2, position: 'relative' }}>
            <div className="stat-item">
              <strong>{userProfile?.totalMatches || 0}</strong>
              <span>Total Matches</span>
            </div>
            <div className="stat-item">
              <strong>{userProfile?.wonMatches || 0}</strong>
              <span>Matches Won</span>
            </div>
            <div className="stat-item">
              <strong className="currency-inline"><DiamondIcon />{userProfile?.totalEarnings != null ? userProfile.totalEarnings.toFixed(2) : '0.00'}</strong>
              <span>Total Earnings</span>
            </div>
          </div>
        </div>
      )}



      {/* ── Account Settings ── */}
      <h3 className="profile-clean-section-title">Account Settings</h3>
      <div className="profile-clean-card">
        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onNavigateToView('earningZone')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-gift" style={{ color: '#FACC15' }}></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Earning Zone</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="Spin & win daily bonus rewards" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onNavigateToView('lanTournaments')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-trophy" style={{ color: '#60A5FA' }}></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Official LAN Tournament</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="View live LAN brackets & register squad" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onNavigateToView('banned')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-shield-x" style={{ color: '#F87171' }}></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Banned Players List</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="Suspended accounts & fair-play log" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <div className="profile-clean-row" style={{ cursor: 'default' }}>
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-bell"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Notifications</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="Match alerts, room ID & results" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right form-check form-switch m-0 p-0">
            <input
              className="form-check-input profile-clean-switch"
              type="checkbox"
              role="switch"
              id="notificationPreferenceSwitch"
              checked={userProfile?.notificationsEnabled !== false}
              onChange={(e) => handleToggleNotifications(e.target.checked)}
            />
          </div>
        </div>

        <button
          type="button"
          className="profile-clean-row"
          onClick={onOpenMatchHistory}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-clock-history"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Match History</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="Joined matches, kills & prize receipts" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onOpenPolicy('refer')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-person-plus"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Refer &amp; Earn</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText align="left" text="Invite friends & earn bonus rewards" />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={handleContactSupport}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-whatsapp" style={{ color: '#22C55E' }}></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Contact Support</span>
              <span className="profile-clean-subtitle">
                <StripMarqueeText
                  align="left"
                  text={`WhatsApp: ${settings.supportContact || '9389660753'}`}
                />
              </span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>
      </div>

      {/* ── Legal & Policies ── */}
      <h3 className="profile-clean-section-title">Legal and policies</h3>
      <div className="profile-clean-card">
        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onOpenPolicy('terms')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-file-earmark-text"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Terms and conditions</span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onOpenPolicy('privacy')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-shield-check"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Privacy policy</span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onOpenPolicy('refund')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-arrow-repeat"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Refund &amp; cancellation</span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>

        <button
          type="button"
          className="profile-clean-row"
          onClick={() => onOpenPolicy('fairPlay')}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-patch-check"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Fair play policy</span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>
      </div>

      {/* ── Session ── */}
      <div className="profile-clean-card mb-4">
        <button
          type="button"
          className="profile-clean-row profile-clean-row-danger"
          onClick={onLogout}
        >
          <div className="profile-clean-row-main">
            <span className="profile-clean-icon">
              <i className="bi bi-box-arrow-right"></i>
            </span>
            <div className="profile-clean-text">
              <span className="profile-clean-title">Log out</span>
            </div>
          </div>
          <div className="profile-clean-right">
            <i className="bi bi-chevron-right profile-clean-chevron"></i>
          </div>
        </button>
      </div>

      {/* ══════════ AVATAR PICKER MODAL ══════════ */}
      {avatarPickerOpen && (
        <div className="avatar-picker-backdrop" onClick={(e) => { if (e.target === e.currentTarget) { avatarPickerModal.close(); setSelectedAvatar(null); } }}>
          <div className="avatar-picker-modal">
            <div className="avatar-picker-header">
              <div>
                <h5 className="m-0">Choose Avatar</h5>
                <p className="m-0 text-secondary" style={{ fontSize: '0.8rem' }}>Pick from library or upload your own</p>
              </div>
              <button className="avatar-picker-close" onClick={() => { avatarPickerModal.close(); setSelectedAvatar(null); }}>
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <button className="avatar-upload-btn" onClick={() => avatarFileRef.current?.click()}>
              <i className="bi bi-cloud-upload-fill me-2"></i>Upload Your Own Photo
            </button>

            <div className="avatar-picker-divider"><span>or choose from library</span></div>

            {avatarLibraryLoading ? (
              <div className="text-center py-4"><span className="spinner-border text-warning"></span></div>
            ) : avatarLibrary.length === 0 ? (
              <div className="text-center text-secondary py-4" style={{ fontSize: '0.85rem' }}>
                <i className="bi bi-images fs-2 d-block mb-2"></i>
                No avatars in the library yet.
              </div>
            ) : (
              <div className="avatar-preset-grid">
                {avatarLibrary.map((img) => (
                  <button key={img.id} className={`avatar-preset-item ${selectedAvatar === img.url ? 'selected' : ''}`} onClick={() => setSelectedAvatar(img.url)}>
                    <img src={img.url} alt="Avatar" loading="lazy" />
                    {selectedAvatar === img.url && <div className="avatar-preset-check"><i className="bi bi-check2"></i></div>}
                  </button>
                ))}
              </div>
            )}

            {selectedAvatar && (
              <div className="avatar-save-sticky">
                <button className="avatar-save-btn" onClick={handleSaveAvatar} disabled={avatarSaving}>
                  {avatarSaving ? <><span className="spinner-border spinner-border-sm me-2"></span>Saving...</> : <><i className="bi bi-check-circle-fill me-2"></i>Use This Avatar</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════ BANNER PICKER MODAL ══════════ */}
      {bannerPickerOpen && (
        <div className="avatar-picker-backdrop" onClick={(e) => { if (e.target === e.currentTarget) { bannerPickerModal.close(); setSelectedBanner(null); } }}>
          <div className="avatar-picker-modal">
            <div className="avatar-picker-header">
              <div>
                <h5 className="m-0">Choose Banner</h5>
                <p className="m-0 text-secondary" style={{ fontSize: '0.8rem' }}>Shown as your profile &amp; leaderboard background</p>
              </div>
              <button className="avatar-picker-close" onClick={() => { bannerPickerModal.close(); setSelectedBanner(null); }}>
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <button className="avatar-upload-btn" onClick={() => bannerFileRef.current?.click()}>
              <i className="bi bi-cloud-upload-fill me-2"></i>Upload Your Own Banner
            </button>

            {bannerURL && (
              <button
                type="button"
                className="btn btn-sm btn-outline-warning w-100 mt-2"
                onClick={handleResetDefaultBanner}
                disabled={bannerSaving}
              >
                <i className="bi bi-arrow-counterclockwise me-1"></i>Use Default Profile Card
              </button>
            )}

            <div className="avatar-picker-divider"><span>or choose from library</span></div>

            {bannerLibraryLoading ? (
              <div className="text-center py-4"><span className="spinner-border text-warning"></span></div>
            ) : bannerLibrary.length === 0 ? (
              <div className="text-center text-secondary py-4" style={{ fontSize: '0.85rem' }}>
                <i className="bi bi-image fs-2 d-block mb-2"></i>
                No banners in the library yet.<br />Upload your own or check back soon.
              </div>
            ) : (
              <div className="banner-picker-grid">
                {bannerLibrary.map((img) => (
                  <button key={img.id} className={`banner-picker-item ${selectedBanner === img.url ? 'selected' : ''}`} onClick={() => setSelectedBanner(img.url)}>
                    <img src={img.url} alt="Banner" loading="lazy" />
                    {selectedBanner === img.url && <div className="avatar-preset-check"><i className="bi bi-check2"></i></div>}
                  </button>
                ))}
              </div>
            )}

            {selectedBanner && (
              <div className="avatar-save-sticky">
                <button className="avatar-save-btn" onClick={handleSaveBanner} disabled={bannerSaving}>
                  {bannerSaving ? <><span className="spinner-border spinner-border-sm me-2"></span>Saving...</> : <><i className="bi bi-check-circle-fill me-2"></i>Use This Banner</>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Edit Name Modal ── */}
      {editNameOpen && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center" style={{ zIndex: 1050, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}>
          <div className="custom-card p-4 mx-3" style={{ width: '100%', maxWidth: '400px' }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="modal-title m-0">Change Your Name</h5>
              <button className="btn-close btn-close-white" onClick={editNameModal.close}></button>
            </div>
            <form onSubmit={handleNameChangeSubmit}>
              {nameError && <div className="alert alert-danger py-2 small">{nameError}</div>}
              <div className="form-group mb-4">
                <label className="form-label">New Name</label>
                <input type="text" className="form-control" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Enter name" required />
              </div>
              <div className="d-flex gap-2">
                <button type="button" className="btn-custom btn-custom-secondary flex-grow-1" onClick={editNameModal.close}>Cancel</button>
                <button type="submit" className="btn-custom btn-custom-primary flex-grow-1" disabled={nameLoading}>{nameLoading ? 'Saving...' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

export default Profile;
