import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { auth, db } from './firebase';
import { ref, onValue, get, set, update, push, serverTimestamp } from 'firebase/database';
import { useAuth } from './contexts/AuthContext';
import { useSettings } from './contexts/SettingsContext';
import { syncPortalStylesheets } from './utils/stylesheetManager';
import { isBanActive, isTemporaryBanActive, formatBanCountdown } from './utils/banStatus';
import { invalidateBackStep, popBackStep, pushBackStep } from './utils/navigationHistory';
import MasterPanel from './components/admin/MasterPanel';
import AceHomepage from './components/landing/AceHomepage';
import AceLegalPage from './components/landing/AceLegalPage';
import OrgDownloadPage from './components/landing/OrgDownloadPage';
import DemoDebugPanel from './components/demo/DemoDebugPanel';
import { isDemoMode, resetDemoDatabase } from './firebase-database-wrapper';

// Common Components
import Loader from './components/common/Loader';
import Header from './components/common/Header';
import BottomNav from './components/common/BottomNav';
import MaintenanceView from './components/common/MaintenanceView';
import UserDialogModal from './components/common/UserDialogModal';
import { showUserConfirm } from './utils/userPopup';

// User Components
import Auth from './components/user/Auth';
import Home from './components/user/Home';
import Wallet from './components/user/Wallet';
import Leaderboard from './components/user/Leaderboard';
import Earnings from './components/user/Earnings';
import Profile from './components/user/Profile';
import Tournaments from './components/user/Tournaments';
import ChatModal from './components/user/ChatModal';
import NotificationsModal from './components/user/NotificationsModal';
import MatchHistoryModal from './components/user/MatchHistoryModal';
import MatchResultsModal from './components/user/MatchResultsModal';
import BannedPlayers from './components/user/BannedPlayers';
import EarningZone from './components/user/EarningZone';
import LanTournaments from './components/user/LanTournaments';
import ProfileSetup from './components/user/ProfileSetup';
import MobileVerificationModal from './components/user/MobileVerificationModal';
import {
  resolveOtpMethods,
  syncUserBanBlacklist,
  type MasterAntiSpamGlobalConfig,
  type MasterOrgAntiSpamConfig,
} from './utils/antiSpam';
import {
  copyTextToClipboard,
  extractRoomCredsFromText,
  subscribeForegroundPushMessages,
  syncPushTokenForUser,
  triggerScheduledPushCheck,
  type ForegroundPushPayload,
} from './utils/pushNotifications';

// Admin Components
import AdminAuth from './components/admin/AdminAuth';
import AdminLayout from './components/admin/AdminLayout';

// Bypass React JSX type-check warning for marquee
const Marquee = 'marquee' as any;

// App Layout for Players
const PlayerApp: React.FC = () => {
  const { org: routeOrg } = useParams<{ org: string }>();
  const org = routeOrg || (isDemoMode() ? 'demo' : undefined);
  const { currentUser, loading, isAdmin, userProfile, emailVerified, signupVerificationUid } = useAuth();
  const { settings, loading: settingsLoading } = useSettings();
  const [masterMaintenance, setMasterMaintenance] = useState<{
    enabled?: boolean;
    template?: string;
    title?: string;
    description?: string;
    endTime?: number | string | null;
  } | null>(null);
  const [masterMarquee, setMasterMarquee] = useState<{
    enabled?: boolean;
    text?: string;
  } | null>(null);
  const [masterAntiSpamOrg, setMasterAntiSpamOrg] = useState<MasterOrgAntiSpamConfig | null>(null);
  const [masterAntiSpamGlobal, setMasterAntiSpamGlobal] =
    useState<MasterAntiSpamGlobalConfig | null>(null);
  const [antiSpamConfigLoaded, setAntiSpamConfigLoaded] = useState(false);
  const [masterAppDownloadUrl, setMasterAppDownloadUrl] = useState('');
  const [masterAppVersion, setMasterAppVersion] = useState('');
  const [masterForceUpdate, setMasterForceUpdate] = useState(false);

  // Selected navigation view: 'home' | 'wallet' | 'leaderboard' | 'earnings' | 'profile' | 'game' | 'earningZone'
  const [activeView, setActiveView] = useState<'home' | 'wallet' | 'leaderboard' | 'earnings' | 'profile' | 'game' | 'earningZone'>('home');
  const [selectedGame, setSelectedGame] = useState<{ id: string; name: string } | null>(null);
  // Sub-view within profile section
  const [profileSubView, setProfileSubView] = useState<null | 'earningZone' | 'banned' | 'lanTournaments'>(null);

  // Overlays
  const [activeChat, setActiveChat] = useState<{ id: string; name: string } | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [viewingResult, setViewingResult] = useState<{ id: string; name: string } | null>(null);
  
  // Policy Modal
  const [policyModal, setPolicyModal] = useState<{ title: string; content: string } | null>(null);
  const [showBannedPopup, setShowBannedPopup] = useState(false);
  const [pushToast, setPushToast] = useState<ForegroundPushPayload | null>(null);
  const [toastCopiedKey, setToastCopiedKey] = useState<'id' | 'pass' | null>(null);
  const [pendingCopyPrompt, setPendingCopyPrompt] = useState<{
    label: string;
    value: string;
    autoCopied: boolean;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoLiftedUntilRef = useRef<number | null>(null);

  // Deep-link triggers from Home to Tournaments modal
  const [initialSelectedTournamentId, setInitialSelectedTournamentId] = useState<string | null>(null);
  const [initialModalType, setInitialModalType] = useState<'rules' | 'players' | 'idpass' | null>(null);

  const mountedRef = useRef(true);
  const viewStepIdRef = useRef<number | null>(null);
  const chatStepIdRef = useRef<number | null>(null);
  const notifStepIdRef = useRef<number | null>(null);
  const historyStepIdRef = useRef<number | null>(null);
  const resultStepIdRef = useRef<number | null>(null);
  const policyStepIdRef = useRef<number | null>(null);
  const bannedPopupStepIdRef = useRef<number | null>(null);

  const openFlagsRef = useRef({
    chat: false,
    notif: false,
    history: false,
    result: false,
    policy: false,
    bannedPopup: false,
  });

  openFlagsRef.current = {
    chat: Boolean(activeChat),
    notif: showNotifications,
    history: showHistory,
    result: Boolean(viewingResult),
    policy: Boolean(policyModal),
    bannedPopup: showBannedPopup,
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser?.uid || isDemoMode()) return;
    if (userProfile?.notificationsEnabled === false) return;
    void syncPushTokenForUser(currentUser.uid, false);
  }, [currentUser?.uid, userProfile?.notificationsEnabled, org]);

  useEffect(() => {
    if (!currentUser?.uid || isDemoMode()) return;
    const targetOrg = org || 'default';
    void triggerScheduledPushCheck(targetOrg);
    const timer = window.setInterval(() => {
      void triggerScheduledPushCheck(targetOrg);
    }, 45000);
    return () => window.clearInterval(timer);
  }, [currentUser?.uid, org]);

  useEffect(() => {
    const triggerNotificationCopy = async (label: string, value: string) => {
      if (!value) return;
      const autoCopied = await copyTextToClipboard(value);
      if (mountedRef.current) {
        setPendingCopyPrompt({ label: label || 'Credential', value, autoCopied });
      }
    };

    if (typeof window !== 'undefined') {
      const urlObj = new URL(window.location.href);
      const copyVal = urlObj.searchParams.get('pushCopyVal');
      const copyLbl = urlObj.searchParams.get('pushCopyLabel') || 'Credential';
      if (copyVal) {
        urlObj.searchParams.delete('pushCopyVal');
        urlObj.searchParams.delete('pushCopyLabel');
        window.history.replaceState({}, document.title, urlObj.pathname + urlObj.search + urlObj.hash);
        void triggerNotificationCopy(copyLbl, copyVal);
      }
    }

    const unsubPush = subscribeForegroundPushMessages((payload) => {
      if (mountedRef.current) {
        setToastCopiedKey(null);
        setPushToast(payload);
      }
    });
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'ACE_PUSH_CLICK' && mountedRef.current) {
        setPushToast(null);
        if (event.data?.copyValue) {
          void triggerNotificationCopy(
            String(event.data.copyLabel || 'Credential'),
            String(event.data.copyValue)
          );
        } else {
          setShowNotifications(true);
        }
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    return () => {
      unsubPush();
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
    };
  }, []);

  useEffect(() => {
    if (!pushToast) return;
    const timer = window.setTimeout(() => setPushToast(null), 8500);
    return () => window.clearTimeout(timer);
  }, [pushToast]);

  useEffect(() => {
    if (!pendingCopyPrompt?.autoCopied) return;
    const timer = window.setTimeout(() => setPendingCopyPrompt(null), 4500);
    return () => window.clearTimeout(timer);
  }, [pendingCopyPrompt]);

  const isBlocked = Boolean(isBanActive(userProfile, nowMs) && !isAdmin);
  const isTempBan = Boolean(isTemporaryBanActive(userProfile, nowMs) && !isAdmin);
  const tempBanCountdown =
    isTempBan && typeof userProfile?.blockUntil === 'number'
      ? formatBanCountdown(userProfile.blockUntil, nowMs)
      : '';

  useEffect(() => {
    if (
      userProfile?.status !== 'blocked' ||
      userProfile?.banType !== 'temporary' ||
      typeof userProfile?.blockUntil !== 'number'
    ) {
      return;
    }

    const tick = () => setNowMs(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [userProfile?.status, userProfile?.banType, userProfile?.blockUntil]);

  useEffect(() => {
    if (
      !currentUser ||
      userProfile?.status !== 'blocked' ||
      userProfile?.banType !== 'temporary' ||
      typeof userProfile?.blockUntil !== 'number' ||
      nowMs < userProfile.blockUntil ||
      autoLiftedUntilRef.current === userProfile.blockUntil
    ) {
      return;
    }

    autoLiftedUntilRef.current = userProfile.blockUntil;
    (async () => {
      try {
        await update(ref(db, `users/${currentUser.uid}`), {
          status: 'active',
          banType: null,
          blockUntil: null,
          blockReason: null,
          blockedAt: null,
        });
        await syncUserBanBlacklist(
          db,
          { uid: currentUser.uid, mobileNumber: userProfile?.mobileNumber },
          false
        ).catch(() => {});
        const notifKey = push(ref(db, `users/${currentUser.uid}/notifications`)).key;
        if (notifKey) {
          await set(ref(db, `users/${currentUser.uid}/notifications/${notifKey}`), {
            title: 'Ban Timer Expired',
            message: 'Your temporary account suspension timer has ended. Full access has been restored.',
            timestamp: serverTimestamp(),
          });
        }
        setShowBannedPopup(false);
      } catch (err) {
        console.error('Failed to auto-lift expired ban:', err);
      }
    })();
  }, [
    currentUser,
    userProfile?.status,
    userProfile?.banType,
    userProfile?.blockUntil,
    userProfile?.mobileNumber,
    nowMs,
  ]);

  useEffect(() => {
    if (isBlocked && activeView === 'wallet') {
      setActiveView('home');
    }
  }, [isBlocked, activeView]);

  // Global Hard Refresh Broadcast Listener
  useEffect(() => {
    if (settings?.updateConfig?.lastHardRefresh) {
      const serverTS = settings.updateConfig.lastHardRefresh;
      const localAppliedStr = localStorage.getItem('lastAppliedRefresh') || '0';
      const localApplied = Number(localAppliedStr) || 0;

      if (serverTS > localApplied) {
        localStorage.setItem('lastAppliedRefresh', String(serverTS));
        console.log('Admin triggered hard refresh. Clearing caches and reloading...');
        
        if ('caches' in (window as any)) {
          caches.keys().then((names) => {
            Promise.all(names.map(name => caches.delete(name))).finally(() => {
              (window as any).location.reload();
            });
          }).catch(() => {
            (window as any).location.reload();
          });
        } else {
          (window as any).location.reload();
        }
      }
    }
  }, [settings]);

  useEffect(() => {
    const targetOrg = org || 'default';
    let orgLoaded = false;
    let globalLoaded = false;
    setAntiSpamConfigLoaded(false);
    const markLoaded = () => {
      if (orgLoaded && globalLoaded) {
        setAntiSpamConfigLoaded(true);
      }
    };

    const orgNodeRef = ref(db, `organisations/${targetOrg}`);
    const unsubscribe = onValue(
      orgNodeRef,
      (snap) => {
        if (snap.exists()) {
          const val = snap.val();
          setMasterMaintenance(val?.masterMaintenance || null);
          setMasterMarquee(val?.masterMarquee || null);
          setMasterAntiSpamOrg(val?.masterAntiSpam || null);
          setMasterAppDownloadUrl(
            typeof val?.appDownloadUrl === 'string' ? val.appDownloadUrl.trim() : ''
          );
          setMasterAppVersion(
            typeof val?.appUpdateVersion === 'string' ? val.appUpdateVersion.trim() : ''
          );
          setMasterForceUpdate(Boolean(val?.masterUpdateForce));
        } else {
          setMasterMaintenance(null);
          setMasterMarquee(null);
          setMasterAntiSpamOrg(null);
          setMasterAppDownloadUrl('');
          setMasterAppVersion('');
          setMasterForceUpdate(false);
        }
        orgLoaded = true;
        markLoaded();
      },
      () => {
        orgLoaded = true;
        markLoaded();
      }
    );
    const unsubGlobalAntiSpam = onValue(
      ref(db, 'masterLibrary/antiSpamConfig'),
      (snap) => {
        setMasterAntiSpamGlobal(
          snap.exists() ? (snap.val() as MasterAntiSpamGlobalConfig) : null
        );
        globalLoaded = true;
        markLoaded();
      },
      () => {
        globalLoaded = true;
        markLoaded();
      }
    );
    return () => {
      unsubscribe();
      unsubGlobalAntiSpam();
    };
  }, [org]);

  if (loading || settingsLoading) {
    return <Loader fullPage />;
  }

  const resolvedUpdateForce = Boolean(masterForceUpdate || settings?.updateConfig?.forceUpdate);
  const resolvedUpdateUrl =
    masterAppDownloadUrl ||
    settings?.updateConfig?.appLink ||
    `/${org || 'default'}/download`;
  const resolvedUpdateVersion =
    masterAppVersion || settings?.updateConfig?.appVersion || '';

  // Global Force Update Lock (Admins bypass force update to allow debugging/management)
  if (resolvedUpdateForce && (!currentUser || !isAdmin)) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'linear-gradient(135deg, #0a0a0f 0%, #0f172a 50%, #0a0a0f 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'inherit'
        }}
      >
        <div style={{ width: '100%', maxWidth: '420px', textAlign: 'center' }}>
          {/* Glow ring icon */}
          <div style={{ position: 'relative', display: 'inline-block', marginBottom: '32px' }}>
            <div style={{
              width: '100px', height: '100px', borderRadius: '50%',
              background: 'rgba(250,204,21,0.08)',
              border: '2px solid rgba(250,204,21,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto',
              boxShadow: '0 0 40px rgba(250,204,21,0.12), 0 0 80px rgba(250,204,21,0.06)',
            }}>
              <i className="bi bi-cloud-arrow-down" style={{ fontSize: '2.5rem', color: '#facc15' }}></i>
            </div>
          </div>

          <h1 style={{
            fontSize: '1.6rem', fontWeight: 800, color: '#f1f5f9', marginBottom: '12px', letterSpacing: '-0.02em'
          }}>
            Update Required
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.9rem', lineHeight: '1.7', marginBottom: '32px' }}>
            A new version of the app {resolvedUpdateVersion ? `(v${resolvedUpdateVersion})` : ''} is available.<br />
            Please update to continue participating in matches.
          </p>

          {/* Update Button */}
          <a
            href={resolvedUpdateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-custom btn-custom-accent w-100 py-3 fw-bold shadow-lg"
            style={{
              borderRadius: '12px',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              textDecoration: 'none'
            }}
          >
            <i className="bi bi-download"></i> Update Now
          </a>
        </div>
      </div>
    );
  }

  // Master Custom Maintenance Lock (Org users blocked; Master admin/verified org admin bypasses for debugging)
  if (masterMaintenance?.enabled && (!currentUser || !isAdmin)) {
    return (
      <MaintenanceView
        template={masterMaintenance.template}
        title={masterMaintenance.title}
        description={masterMaintenance.description}
        endTime={masterMaintenance.endTime}
      />
    );
  }

  // Global Org Admin Maintenance Lock (Admins bypass maintenance)
  if (settings.maintenanceMode && (!currentUser || !isAdmin)) {
    return (
      <MaintenanceView
        template={settings.maintenance?.template}
        title={settings.maintenance?.title}
        description={settings.maintenance?.description}
        endTime={settings.maintenance?.endTime}
      />
    );
  }

  // Auth Guard
  if (!currentUser) {
    return (
      <>
        <Auth />
        <UserDialogModal />
      </>
    );
  }

  // Require email confirmation strictly for newly created Email/Password accounts (never on regular Sign In)
  const needsSignupVerification = Boolean(
    signupVerificationUid === currentUser.uid &&
      !emailVerified &&
      currentUser.providerData?.some((p) => p?.providerId === 'password')
  );
  if (needsSignupVerification) {
    return (
      <>
        <Auth initialVerificationPending />
        <UserDialogModal />
      </>
    );
  }

  // Profile Setup Guard for first-time tenant logins
  if (!userProfile) {
    return (
      <>
        <ProfileSetup onSetupComplete={() => {}} />
        <UserDialogModal />
      </>
    );
  }

  const isAntiSpamEffective = Boolean(
    settings?.antiSpamEnabled &&
      !masterAntiSpamOrg?.stickyDisabled &&
      !masterAntiSpamGlobal?.globalStickyDisabled
  );
  const needsMobileVerification = Boolean(
    !loading &&
      !settingsLoading &&
      antiSpamConfigLoaded &&
      currentUser &&
      userProfile &&
      userProfile.uid === currentUser.uid &&
      !isAdmin &&
      !isBlocked &&
      isAntiSpamEffective &&
      !userProfile.mobileVerified
  );
  const enabledOtpMethods = resolveOtpMethods(masterAntiSpamGlobal?.methods);

  type NavSnapshot = {
    activeView: 'home' | 'wallet' | 'leaderboard' | 'earnings' | 'profile' | 'game' | 'earningZone';
    selectedGame: { id: string; name: string } | null;
    profileSubView: null | 'earningZone' | 'banned' | 'lanTournaments';
    initialSelectedTournamentId: string | null;
    initialModalType: 'rules' | 'players' | 'idpass' | null;
  };

  const getCurrentSnapshot = (): NavSnapshot => ({
    activeView,
    selectedGame,
    profileSubView,
    initialSelectedTournamentId,
    initialModalType,
  });

  const applyNavSnapshot = (snap: NavSnapshot, restoredStepId: number | null) => {
    setActiveView(snap.activeView);
    setSelectedGame(snap.selectedGame);
    setProfileSubView(snap.profileSubView);
    setInitialSelectedTournamentId(snap.initialSelectedTournamentId);
    setInitialModalType(snap.initialModalType);
    viewStepIdRef.current = restoredStepId;
  };

  const navigateToSnapshot = (next: NavSnapshot) => {
    if (
      activeView === next.activeView &&
      profileSubView === next.profileSubView &&
      (selectedGame?.id ?? null) === (next.selectedGame?.id ?? null) &&
      initialSelectedTournamentId === next.initialSelectedTournamentId &&
      initialModalType === next.initialModalType
    ) {
      return;
    }
    const prevSnapshot = getCurrentSnapshot();
    const prevStepId = viewStepIdRef.current;
    const newStepId = pushBackStep(
      () => applyNavSnapshot(prevSnapshot, prevStepId),
      () => mountedRef.current
    );
    applyNavSnapshot(next, newStepId);
  };

  const navigateViewBack = (fallback: NavSnapshot) => {
    popBackStep(viewStepIdRef.current, () => applyNavSnapshot(fallback, null));
  };

  const openChatModal = (chat: { id: string; name: string }) => {
    chatStepIdRef.current = pushBackStep(
      () => {
        setActiveChat(null);
        chatStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.chat
    );
    setActiveChat(chat);
  };

  const closeChatModal = () => {
    popBackStep(chatStepIdRef.current, () => {
      setActiveChat(null);
      chatStepIdRef.current = null;
    });
  };

  const openNotificationsModal = () => {
    if (showNotifications) return;
    notifStepIdRef.current = pushBackStep(
      () => {
        setShowNotifications(false);
        notifStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.notif
    );
    setShowNotifications(true);
  };

  const closeNotificationsModal = () => {
    popBackStep(notifStepIdRef.current, () => {
      setShowNotifications(false);
      notifStepIdRef.current = null;
    });
  };

  const openHistoryModal = () => {
    if (showHistory) return;
    historyStepIdRef.current = pushBackStep(
      () => {
        setShowHistory(false);
        historyStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.history
    );
    setShowHistory(true);
  };

  const closeHistoryModal = () => {
    popBackStep(historyStepIdRef.current, () => {
      setShowHistory(false);
      historyStepIdRef.current = null;
    });
  };

  const openResultModal = (result: { id: string; name: string }) => {
    resultStepIdRef.current = pushBackStep(
      () => {
        setViewingResult(null);
        resultStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.result
    );
    setViewingResult(result);
  };

  const closeResultModal = () => {
    popBackStep(resultStepIdRef.current, () => {
      setViewingResult(null);
      resultStepIdRef.current = null;
    });
  };

  const closePolicyModal = () => {
    popBackStep(policyStepIdRef.current, () => {
      setPolicyModal(null);
      policyStepIdRef.current = null;
    });
  };

  const openBannedPopup = () => {
    if (showBannedPopup) return;
    bannedPopupStepIdRef.current = pushBackStep(
      () => {
        setShowBannedPopup(false);
        bannedPopupStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.bannedPopup
    );
    setShowBannedPopup(true);
  };

  const closeBannedPopup = () => {
    popBackStep(bannedPopupStepIdRef.current, () => {
      setShowBannedPopup(false);
      bannedPopupStepIdRef.current = null;
    });
  };

  const handleSelectGame = (gameId: string, gameName: string) => {
    navigateToSnapshot({
      activeView: 'game',
      selectedGame: { id: gameId, name: gameName },
      profileSubView: null,
      initialSelectedTournamentId: null,
      initialModalType: null,
    });
  };

  const handleOpenPolicy = (type: 'privacy' | 'terms' | 'refund' | 'fairPlay' | 'refer') => {
    const titles = {
      privacy: 'Privacy Policy',
      terms: 'Terms & Conditions',
      refund: 'Refund & Cancellations',
      fairPlay: 'Fair Play Policy',
      refer: 'Referral Program Rules'
    };

    let content = '';
    if (type === 'privacy') content = settings.policyPrivacy || 'Privacy Policy terms details.';
    else if (type === 'terms') content = settings.policyTerms || 'Terms and Conditions details.';
    else if (type === 'refund') content = settings.policyRefund || 'Refund details.';
    else if (type === 'fairPlay') content = settings.policyFairPlay || 'Fair Play guidelines.';
    else if (type === 'refer') {
      content = `Invite your friends and earn ${settings.referralBonus ?? 5} cash bonus for every friend who registers and joins tournaments. Your friend gets ${settings.signupBonus ?? 10} signup bonus instantly.`;
    }

    policyStepIdRef.current = pushBackStep(
      () => {
        setPolicyModal(null);
        policyStepIdRef.current = null;
      },
      () => mountedRef.current && openFlagsRef.current.policy
    );

    setPolicyModal({
      title: titles[type],
      content
    });
  };

  // Maps activeView tab value to BottomNav section string
  const activeSectionMap: Record<string, string> = {
    home: 'home-section',
    wallet: 'wallet-section',
    leaderboard: 'leaderboard-section',
    earnings: 'earnings-section',
    profile: 'profile-section',
    game: 'home-section',
    earningZone: 'home-section'
  };

  const reverseSectionMap: Record<string, 'home' | 'wallet' | 'leaderboard' | 'earnings' | 'profile' | 'earningZone'> = {
    'home-section': 'home',
    'wallet-section': 'wallet',
    'leaderboard-section': 'leaderboard',
    'earnings-section': 'earnings',
    'profile-section': 'profile',
    'earningZone-section': 'earningZone'
  };

  return (
    <div className="app-container d-flex flex-column" style={{ minHeight: '100vh' }}>
      {(settings.maintenanceMode || masterMaintenance?.enabled) && isAdmin && (
        <div style={{ background: '#dc2626', color: '#ffffff', padding: '6px 12px', fontSize: '0.78rem', fontWeight: 'bold', textAlign: 'center', zIndex: 1060 }}>
          <i className="bi bi-shield-fill-exclamation me-1"></i>{' '}
          {masterMaintenance?.enabled
            ? 'Master Custom Maintenance Mode is LIVE (Org users are currently blocked)'
            : 'Maintenance Mode is LIVE (Normal users are currently blocked)'}
        </div>
      )}
      <Header 
        title={
          activeView === 'earningZone' || (activeView === 'profile' && profileSubView === 'earningZone')
            ? 'Earning Zone'
            : activeView === 'game' && selectedGame
            ? selectedGame.name
            : settings.appName
        }
        showBack={
          activeView === 'game' || 
          activeView === 'earningZone' || 
          (activeView === 'profile' && profileSubView === 'earningZone')
        }
        onBack={() => {
          if (activeView === 'profile' && profileSubView === 'earningZone') {
            navigateViewBack({
              activeView: 'profile',
              selectedGame: null,
              profileSubView: null,
              initialSelectedTournamentId: null,
              initialModalType: null,
            });
          } else {
            navigateViewBack({
              activeView: 'home',
              selectedGame: null,
              profileSubView: null,
              initialSelectedTournamentId: null,
              initialModalType: null,
            });
          }
        }}
        onOpenNotifications={openNotificationsModal}
        onNavigateSection={(section) => {
          const tab = reverseSectionMap[section] || 'home';
          if (isBlocked && tab === 'wallet') return;
          navigateToSnapshot({
            activeView: tab,
            selectedGame: null,
            profileSubView: null,
            initialSelectedTournamentId: null,
            initialModalType: null,
          });
        }}
      />

      {/* Flush Red Snackbar Directly Under Header When Account is Blocked */}
      {isBlocked && (
        <div
          role="alert"
          style={{
            position: 'sticky',
            top: 'var(--header-height, 60px)',
            width: '100%',
            background: '#DC2626',
            color: '#FFFFFF',
            padding: '8px 12px',
            fontSize: '0.82rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            borderRadius: 0,
            zIndex: 1025,
            boxShadow: '0 2px 10px rgba(220, 38, 38, 0.35)',
          }}
        >
          <span style={{ width: '28px', flexShrink: 0 }} aria-hidden="true" />
          <div className="d-flex align-items-center justify-content-center gap-2 text-center flex-wrap" style={{ flex: 1 }}>
            <i className="bi bi-exclamation-octagon-fill" style={{ flexShrink: 0 }}></i>
            {isTempBan ? (
              <span>
                Your account is banned &bull;{' '}
                <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                  {tempBanCountdown}
                </span>
              </span>
            ) : (
              <span>Your account has been permanently banned.</span>
            )}
          </div>
          <button
            type="button"
            onClick={openBannedPopup}
            aria-label="View ban reason and appeal helpline"
            title="View ban details and support helpline"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '6px',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              background: 'rgba(0, 0, 0, 0.2)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
              padding: 0,
            }}
          >
            <i className="bi bi-chevron-right" style={{ fontSize: '0.9rem' }}></i>
          </button>
        </div>
      )}

      {/* Main viewport */}
      <main
        className="main-content"
        style={activeView === 'home' ? { paddingTop: 0 } : isBlocked ? { paddingTop: '12px' } : undefined}
      >
        {/* Flush Global Announcement Marquee Sticking Directly Above Promo Banner */}
        {(() => {
          const masterText = masterMarquee?.enabled ? masterMarquee.text?.trim() || '' : '';
          const orgText = settings.announcementText?.trim() || '';
          if (activeView !== 'home' || (!masterText && !orgText)) return null;
          return (
            <div
              role="alert"
              style={{
                margin: '0 calc(var(--page-pad, 15px) * -1)',
                width: 'calc(100% + (var(--page-pad, 15px) * 2))',
                background: 'linear-gradient(90deg, #FACC15 0%, #FBBF24 50%, #F59E0B 100%)',
                color: '#0F172A',
                padding: '7px 14px',
                fontSize: '0.78rem',
                borderRadius: 0,
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <i className="bi bi-megaphone-fill text-dark shrink-0 animate-pulse"></i>
              <Marquee className="text-dark fw-semibold m-0" scrollamount="4">
                {masterText ? (
                  <>
                    <strong style={{ fontWeight: 800 }}>{masterText}</strong>
                    {orgText ? `   \u2022   ${orgText}` : ''}
                  </>
                ) : (
                  orgText
                )}
              </Marquee>
            </div>
          );
        })()}

        {activeView === 'home' && (
          <Home 
            onSelectGame={handleSelectGame}
            onViewTournamentDetails={(tId, gId, gName) => {
              navigateToSnapshot({
                activeView: 'game',
                selectedGame: { id: gId, name: gName },
                profileSubView: null,
                initialSelectedTournamentId: tId,
                initialModalType: 'rules',
              });
            }}
            onOpenChat={(tId, tName) => openChatModal({ id: tId, name: tName })}
            onOpenPlayers={(tId, _tName, gId, gName) => {
              navigateToSnapshot({
                activeView: 'game',
                selectedGame: { id: gId, name: gName },
                profileSubView: null,
                initialSelectedTournamentId: tId,
                initialModalType: 'players',
              });
            }}
            onOpenIdPass={(tId, gId, gName) => {
              navigateToSnapshot({
                activeView: 'game',
                selectedGame: { id: gId, name: gName },
                profileSubView: null,
                initialSelectedTournamentId: tId,
                initialModalType: 'idpass',
              });
            }}
            onNavigateTab={(tab) => {
              if (isBlocked && tab === 'wallet') return;
              navigateToSnapshot({
                activeView: tab,
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              });
            }}
          />
        )}


        {activeView === 'wallet' && !isBlocked && <Wallet />}

        {activeView === 'leaderboard' && <Leaderboard />}

        {activeView === 'earnings' && <Earnings />}

        {activeView === 'earningZone' && (
          <EarningZone
            onBack={() =>
              navigateViewBack({
                activeView: 'home',
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}

        {activeView === 'profile' && profileSubView === null && (
          <Profile 
            onOpenPolicy={handleOpenPolicy}
            onOpenMatchHistory={openHistoryModal}
            onLogout={async () => {
              const confirmed = await showUserConfirm('Are you sure you want to logout?', {
                title: 'Logout Account',
                tone: 'error',
                confirmLabel: 'Logout',
                cancelLabel: 'Cancel',
              });
              if (confirmed) {
                if (isDemoMode()) {
                  resetDemoDatabase();
                  window.location.href = '/';
                } else {
                  auth.signOut();
                }
              }
            }}
            onNavigateToView={(view) =>
              navigateToSnapshot({
                activeView: 'profile',
                selectedGame: null,
                profileSubView: view,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}

        {activeView === 'profile' && profileSubView === 'earningZone' && (
          <EarningZone
            onBack={() =>
              navigateViewBack({
                activeView: 'profile',
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}

        {activeView === 'profile' && profileSubView === 'lanTournaments' && (
          <LanTournaments
            onBack={() =>
              navigateViewBack({
                activeView: 'profile',
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}

        {activeView === 'profile' && profileSubView === 'banned' && (
          <BannedPlayers
            onBack={() =>
              navigateViewBack({
                activeView: 'profile',
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}

        {activeView === 'game' && selectedGame && (
          <Tournaments 
            gameId={selectedGame.id}
            gameName={selectedGame.name}
            initialSelectedTournamentId={initialSelectedTournamentId}
            initialModalType={initialModalType}
            onOpenChat={(tId, tName) => openChatModal({ id: tId, name: tName })}
            onBack={() =>
              navigateViewBack({
                activeView: 'home',
                selectedGame: null,
                profileSubView: null,
                initialSelectedTournamentId: null,
                initialModalType: null,
              })
            }
          />
        )}
      </main>

      {/* Bottom Nav Bar */}
      <BottomNav 
        activeSection={activeSectionMap[activeView] || 'home-section'}
        onSelectSection={(section) => {
          const tab = reverseSectionMap[section] || 'home';
          if (isBlocked && tab === 'wallet') return;
          navigateToSnapshot({
            activeView: tab,
            selectedGame: null,
            profileSubView: null,
            initialSelectedTournamentId: null,
            initialModalType: null,
          });
        }}
      />

      {/* OVERLAY: Real-time Tournament Chat Room */}
      {activeChat && (
        <ChatModal 
          tournamentId={activeChat.id}
          tournamentName={activeChat.name}
          onClose={closeChatModal}
        />
      )}

      {/* OVERLAY: Notifications List Modal */}
      {showNotifications && (
        <NotificationsModal 
          onClose={closeNotificationsModal}
        />
      )}

      {/* Foreground Push Alert Toast */}
      {pushToast && (() => {
        const parsed = extractRoomCredsFromText(pushToast.body);
        const toastRoomId = (pushToast.roomId || parsed.roomId || '').trim();
        const toastRoomPass = (pushToast.roomPassword || parsed.roomPassword || '').trim();

        return (
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setPushToast(null);
              openNotificationsModal();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                setPushToast(null);
                openNotificationsModal();
              }
            }}
            style={{
              position: 'fixed',
              top: '14px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 'min(92vw, 410px)',
              zIndex: 1080,
              background: '#111A2E',
              borderRadius: '14px',
              padding: '11px 13px',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.58)',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'rgba(250, 204, 21, 0.14)',
                  color: '#FACC15',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <i className="bi bi-bell-fill"></i>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    color: '#F8FAFC',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {pushToast.title}
                </div>
                {pushToast.body && (
                  <div
                    style={{
                      fontSize: '0.73rem',
                      color: '#94A3B8',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {pushToast.body}
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss alert"
                onClick={(e) => {
                  e.stopPropagation();
                  setPushToast(null);
                }}
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#CBD5E1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <i className="bi bi-x" style={{ fontSize: '0.95rem' }}></i>
              </button>
            </div>

            {(toastRoomId || toastRoomPass) && (
              <div
                style={{
                  marginTop: '9px',
                  paddingLeft: '47px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px',
                }}
              >
                {toastRoomId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyTextToClipboard(toastRoomId);
                      setToastCopiedKey('id');
                      window.setTimeout(() => setToastCopiedKey((p) => (p === 'id' ? null : p)), 1800);
                    }}
                    style={{
                      border: 'none',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background:
                        toastCopiedKey === 'id'
                          ? 'rgba(34, 197, 94, 0.22)'
                          : 'rgba(250, 204, 21, 0.16)',
                      color: toastCopiedKey === 'id' ? '#4ADE80' : '#FACC15',
                    }}
                  >
                    {toastCopiedKey === 'id' ? 'ID Copied!' : 'Copy ID'}
                  </button>
                )}
                {toastRoomPass && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyTextToClipboard(toastRoomPass);
                      setToastCopiedKey('pass');
                      window.setTimeout(() => setToastCopiedKey((p) => (p === 'pass' ? null : p)), 1800);
                    }}
                    style={{
                      border: 'none',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background:
                        toastCopiedKey === 'pass'
                          ? 'rgba(34, 197, 94, 0.22)'
                          : 'rgba(56, 189, 248, 0.16)',
                      color: toastCopiedKey === 'pass' ? '#4ADE80' : '#38BDF8',
                    }}
                  >
                    {toastCopiedKey === 'pass' ? 'Pass Copied!' : 'Copy Pass'}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Clipboard Confirmation / Action Banner from Notification Action Click */}
      {pendingCopyPrompt && (
        <div
          style={{
            position: 'fixed',
            top: '14px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'min(92vw, 390px)',
            zIndex: 1090,
            background: '#111A2E',
            borderRadius: '14px',
            padding: '11px 13px',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.58)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 800,
                color: pendingCopyPrompt.autoCopied ? '#4ADE80' : '#FACC15',
              }}
            >
              {pendingCopyPrompt.autoCopied
                ? `${pendingCopyPrompt.label} copied!`
                : `Copy ${pendingCopyPrompt.label}`}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: '#E2E8F0',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {pendingCopyPrompt.value}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            {!pendingCopyPrompt.autoCopied && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextToClipboard(pendingCopyPrompt.value);
                  if (ok) {
                    setPendingCopyPrompt((prev) =>
                      prev ? { ...prev, autoCopied: true } : null
                    );
                  }
                }}
                style={{
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 11px',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  background: '#FACC15',
                  color: '#0F172A',
                  cursor: 'pointer',
                }}
              >
                Copy Now
              </button>
            )}
            <button
              type="button"
              aria-label="Close copy prompt"
              onClick={() => setPendingCopyPrompt(null)}
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '999px',
                border: 'none',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#CBD5E1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <i className="bi bi-x" style={{ fontSize: '0.95rem' }}></i>
            </button>
          </div>
        </div>
      )}

      {/* OVERLAY: Match History Modal */}
      {showHistory && (
        <MatchHistoryModal 
          onClose={closeHistoryModal}
          onViewResults={(tId, tName) => {
            openResultModal({ id: tId, name: tName });
          }}
        />
      )}

      {/* OVERLAY: Match Results Modal (from history) */}
      {viewingResult && (
        <MatchResultsModal
          tournamentId={viewingResult.id}
          tournamentName={viewingResult.name}
          onClose={() => {
            invalidateBackStep(historyStepIdRef.current);
            setShowHistory(false);
            historyStepIdRef.current = null;
            closeResultModal();
          }}
          onBack={closeResultModal}
        />
      )}

      {/* OVERLAY: Mandatory Mobile OTP Verification Gate (Anti-Spam Abusing) */}
      {needsMobileVerification && (
        <MobileVerificationModal
          org={org || 'default'}
          orgName={settings.appName}
          currentUser={currentUser}
          userProfile={userProfile}
          enabledMethods={enabledOtpMethods}
          onSignOut={() => {
            if (isDemoMode()) {
              resetDemoDatabase();
              window.location.href = '/';
            } else {
              auth.signOut();
            }
          }}
        />
      )}

      {/* OVERLAY: Policy Modal */}
      {policyModal && (
        <div 
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(5px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) closePolicyModal(); }}
        >
          <div className="custom-card p-4 mx-3" style={{ width: '100%', maxWidth: '500px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="modal-title m-0">{policyModal.title}</h5>
              <button className="btn-close btn-close-white" onClick={closePolicyModal}></button>
            </div>
            <div className="text-secondary small text-start" style={{ whiteSpace: 'pre-wrap', lineHeight: '1.7' }}>
              {policyModal.content}
            </div>
            <button className="btn-custom btn-custom-secondary w-100 mt-4" onClick={closePolicyModal}>Close</button>
          </div>
        </div>
      )}

      {/* OVERLAY: Banned Account Details & Appeal Helpline Modal */}
      {isBlocked && showBannedPopup && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{
            zIndex: 1060,
            background: 'rgba(5, 8, 17, 0.78)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            padding: '16px',
          }}
          onClick={closeBannedPopup}
        >
          <div
            className="text-start"
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '410px',
              maxHeight: '88vh',
              overflowY: 'auto',
              background: 'linear-gradient(180deg, #131B2E 0%, #0B1120 100%)',
              border: 'none',
              borderRadius: '18px',
              boxShadow: '0 24px 56px rgba(0, 0, 0, 0.65)',
              animation: 'fadeIn 0.2s ease',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with ambient red/amber glow & frosted close button */}
            <div
              style={{
                position: 'relative',
                padding: '20px 18px 14px',
                background: isTempBan
                  ? 'radial-gradient(ellipse 90% 100% at 15% 0%, rgba(245, 158, 11, 0.16) 0%, transparent 72%)'
                  : 'radial-gradient(ellipse 90% 100% at 15% 0%, rgba(239, 68, 68, 0.18) 0%, transparent 72%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '12px',
                    background: isTempBan ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.18)',
                    color: isTempBan ? '#FBBF24' : '#F87171',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.25rem',
                    flexShrink: 0,
                  }}
                >
                  <i className="bi bi-shield-exclamation"></i>
                </div>
                <div style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: isTempBan ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.18)',
                      color: isTempBan ? '#FCD34D' : '#FCA5A5',
                      fontSize: '0.64rem',
                      fontWeight: 800,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      marginBottom: '4px',
                    }}
                  >
                    {isTempBan ? 'Time Lifting Ban' : 'Permanent Ban'}
                  </span>
                  <h5
                    style={{
                      margin: 0,
                      fontSize: '1.06rem',
                      fontWeight: 800,
                      color: '#F8FAFC',
                      letterSpacing: '-0.01em',
                    }}
                  >
                    Account Banned
                  </h5>
                </div>
              </div>

              <button
                type="button"
                onClick={closeBannedPopup}
                aria-label="Close"
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: 'none',
                  color: '#CBD5E1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
              </button>
            </div>

            {/* Body sections */}
            <div style={{ padding: '4px 18px 18px' }}>
              {isTempBan && typeof userProfile?.blockUntil === 'number' && (
                <div
                  style={{
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(245, 158, 11, 0.04) 100%)',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '14px',
                    marginBottom: '10px',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      color: '#FCD34D',
                      letterSpacing: '0.07em',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      marginBottom: '4px',
                    }}
                  >
                    <i className="bi bi-hourglass-split"></i>
                    <span>Time Left Until Ban Lifts</span>
                  </div>
                  <div
                    style={{
                      color: '#FEF08A',
                      fontWeight: 800,
                      fontSize: '1.42rem',
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: '0.04em',
                      lineHeight: 1.2,
                    }}
                  >
                    {tempBanCountdown}
                  </div>
                  <div style={{ color: 'rgba(203, 213, 225, 0.72)', fontSize: '0.72rem', marginTop: '4px' }}>
                    Lifts on{' '}
                    {new Date(userProfile.blockUntil).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </div>
                </div>
              )}

              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '13px 14px',
                  marginBottom: '10px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#FCA5A5',
                    letterSpacing: '0.06em',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    marginBottom: '5px',
                  }}
                >
                  <i className="bi bi-exclamation-octagon-fill"></i>
                  <span>Ban Reason</span>
                </div>
                <div style={{ color: '#E2E8F0', fontSize: '0.84rem', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                  {userProfile?.blockReason?.trim() || 'Violation of platform rules / administrator action.'}
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '13px 14px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#7DD3FC',
                    letterSpacing: '0.06em',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    marginBottom: '5px',
                  }}
                >
                  <i className="bi bi-headset"></i>
                  <span>Support Helpline (Appeal)</span>
                </div>
                {settings.supportContact?.trim() ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div
                      style={{
                        color: '#E2E8F0',
                        fontSize: '0.83rem',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.55,
                        wordBreak: 'break-word',
                      }}
                    >
                      {settings.supportContact.trim()}
                    </div>
                    {/^https?:\/\//i.test(settings.supportContact.trim()) && (
                      <a
                        href={settings.supportContact.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: 'rgba(56, 189, 248, 0.16)',
                          color: '#7DD3FC',
                          border: 'none',
                          borderRadius: '9px',
                          padding: '7px 13px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        <i className="bi bi-box-arrow-up-right"></i>
                        <span>Contact Support</span>
                      </a>
                    )}
                  </div>
                ) : (
                  <div style={{ color: 'rgba(148, 163, 184, 0.85)', fontSize: '0.82rem', lineHeight: 1.55 }}>
                    Please contact your tournament administrator via the official support channel to appeal this ban.
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={closeBannedPopup}
                style={{
                  width: '100%',
                  marginTop: '14px',
                  padding: '11px 16px',
                  borderRadius: '11px',
                  border: 'none',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#F1F5F9',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <UserDialogModal />
    </div>
  );
};

// Admin Console Auth Guard
const AdminApp: React.FC = () => {
  const { currentUser, isAdmin, loading } = useAuth();
  const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
  const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
  const { org: routeOrg } = useParams<{ org: string }>();
  const org = routeOrg || (isDemoMode() ? 'demo' : undefined);
  const [isVerifiedStaff, setIsVerifiedStaff] = useState<boolean | null>(null);
  const [staffVerifyLoading, setStaffVerifyLoading] = useState(false);

  useLayoutEffect(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    document.body.classList.add('admin-body', 'dark');
    document.body.setAttribute('data-theme', 'dark');
    syncPortalStylesheets(true);

    return () => {
      document.documentElement.classList.remove('dark');
      document.documentElement.removeAttribute('data-theme');
      document.body.classList.remove('admin-body', 'dark');
      document.body.removeAttribute('data-theme');
      syncPortalStylesheets(false);
    };
  }, []);

  useEffect(() => {
    const verifyStaff = async () => {
      if (!currentUser || !loggedInStaff || !org) {
        setIsVerifiedStaff(false);
        return;
      }
      if (loggedInStaff.uid !== currentUser.uid) {
        setIsVerifiedStaff(false);
        return;
      }
      setStaffVerifyLoading(true);
      try {
        const { ref: dbRef, get } = await import('firebase/database');
        const snap = await get(dbRef(db, `organisations/${org}/staffs/${currentUser.uid}`));
        if (snap.exists() && snap.val().active) {
          setIsVerifiedStaff(true);
        } else {
          setIsVerifiedStaff(false);
        }
      } catch (err) {
        setIsVerifiedStaff(false);
      } finally {
        setStaffVerifyLoading(false);
      }
    };
    verifyStaff();
  }, [currentUser, loggedInStaffStr, org]);

  if (loading || (loggedInStaffStr && staffVerifyLoading)) {
    return <Loader fullPage />;
  }

  // Admin Check: logged in AND authorized admin OR securely verified as Staff
  if (currentUser) {
    if (isAdmin) return <AdminLayout />;
    if (isVerifiedStaff) return <AdminLayout />;
  }

  return <AdminAuth />;
};

interface TenantGuardProps {
  children: React.ReactNode;
  isAdminView?: boolean;
}

const TenantGuard: React.FC<TenantGuardProps> = ({ children, isAdminView }) => {
  const { org: routeOrg } = useParams<{ org: string }>();
  const org = routeOrg || (isDemoMode() ? 'demo' : undefined);
  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [supportSettings, setSupportSettings] = useState<any>(null);

  useEffect(() => {
    get(ref(db, 'organisations/supportSettings')).then(snap => {
      if (snap.exists()) {
        setSupportSettings(snap.val());
      }
    });
  }, []);

  useEffect(() => {
    if (!org || org === 'supportSettings') {
      setOrgDetails(null);
      setLoading(false);
      return;
    }

    const orgRef = ref(db, `organisations/${org}`);
    const unsubscribe = onValue(orgRef, async (snapshot) => {
      if (snapshot.exists()) {
        setOrgDetails(snapshot.val());
        setLoading(false);
      } else if (org === 'default') {
        try {
          const snap = await get(ref(db, 'users'));
          const settingsSnap = await get(ref(db, 'settings'));
          const hasLegacy = snap.exists() || settingsSnap.exists();
          if (hasLegacy) {
            const defaultData = {
              name: settingsSnap.val()?.appName || 'Legacy Esports App',
              subExpiry: Date.now() + 365 * 24 * 60 * 60 * 1000,
              subPrice: 0,
              subClosed: false,
              showSubMessage: false,
              subMessage: 'Legacy account auto-registered.',
              createdAt: Date.now()
            };
            await set(orgRef, defaultData);
            setOrgDetails(defaultData);
          } else {
            setOrgDetails(null);
          }
        } catch (err) {
          console.error('Error auto-registering default org:', err);
          setOrgDetails(null);
        }
        setLoading(false);
      } else {
        setOrgDetails(null);
        setLoading(false);
      }
    }, (err) => {
      console.error('Error fetching org settings:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [org]);

  if (loading) {
    return <Loader fullPage />;
  }

  if (!orgDetails) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background:
            'radial-gradient(circle at 50% 42%, rgba(248, 113, 113, 0.08) 0%, transparent 52%), #090E1A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ width: '100%', maxWidth: '380px', textAlign: 'center' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '16px',
              background: 'rgba(248, 113, 113, 0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
            }}
          >
            <i className="bi bi-compass" style={{ fontSize: '1.5rem', color: '#F87171' }} />
          </div>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#F87171',
              marginBottom: '8px',
            }}
          >
            404 · Unavailable
          </div>
          <h1 style={{ fontSize: '1.42rem', fontWeight: 800, color: '#F8FAFC', margin: '0 0 10px' }}>
            Portal Not Found
          </h1>
          <p style={{ fontSize: '0.86rem', color: '#94A3B8', lineHeight: 1.65, margin: 0 }}>
            This organisation link does not exist or has been removed. Please double-check the URL.
          </p>
        </div>
      </div>
    );
  }

  const isClosed = orgDetails.subClosed;

  if (isClosed) {
    const contactItems = supportSettings
      ? [
          supportSettings.whatsapp
            ? {
                label: 'WhatsApp',
                value: supportSettings.whatsapp,
                href: `https://wa.me/${String(supportSettings.whatsapp).replace(/\D/g, '')}`,
                icon: 'bi-whatsapp',
                color: '#34D399',
                bg: 'rgba(16, 185, 129, 0.12)',
              }
            : null,
          supportSettings.mobile
            ? {
                label: 'Call',
                value: supportSettings.mobile,
                href: `tel:${supportSettings.mobile}`,
                icon: 'bi-telephone-fill',
                color: '#38BDF8',
                bg: 'rgba(56, 189, 248, 0.12)',
              }
            : null,
          supportSettings.email
            ? {
                label: 'Email',
                value: supportSettings.email,
                href: `mailto:${supportSettings.email}`,
                icon: 'bi-envelope-fill',
                color: '#FBBF24',
                bg: 'rgba(250, 204, 21, 0.12)',
              }
            : null,
          supportSettings.instagram
            ? {
                label: 'Instagram',
                value: `@${String(supportSettings.instagram).replace(/^@/, '')}`,
                href: `https://instagram.com/${String(supportSettings.instagram).replace(/^@/, '')}`,
                icon: 'bi-instagram',
                color: '#F472B6',
                bg: 'rgba(244, 114, 182, 0.12)',
              }
            : null,
        ].filter((item): item is NonNullable<typeof item> => Boolean(item))
      : [];

    return (
      <div
        style={{
          minHeight: '100vh',
          background:
            'radial-gradient(circle at 50% 38%, rgba(239, 68, 68, 0.1) 0%, transparent 52%), #090E1A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(239, 68, 68, 0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
              boxShadow: '0 0 28px rgba(239, 68, 68, 0.18)',
            }}
          >
            <i className="bi bi-pause-circle-fill" style={{ fontSize: '1.55rem', color: '#F87171' }} />
          </div>

          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#F87171',
              marginBottom: '8px',
            }}
          >
            Service Paused
          </div>

          <h1
            style={{
              fontSize: '1.46rem',
              fontWeight: 800,
              color: '#F8FAFC',
              letterSpacing: '-0.02em',
              margin: '0 0 10px',
            }}
          >
            Site Temporarily Suspended
          </h1>

          <p
            style={{
              fontSize: '0.88rem',
              color: '#94A3B8',
              lineHeight: 1.65,
              margin: '0 0 24px',
            }}
          >
            <strong style={{ color: '#E2E8F0', fontWeight: 600 }}>{orgDetails.name}</strong> is
            currently suspended.{' '}
            {isAdminView
              ? 'Please reach out to support below to reactivate this portal.'
              : 'Please check back soon or reach out to support below.'}
          </p>

          {contactItems.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  color: '#64748B',
                  textAlign: 'center',
                  marginBottom: '2px',
                }}
              >
                Support Helpline
              </div>
              {contactItems.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target={item.href.startsWith('http') ? '_blank' : undefined}
                  rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '11px 14px',
                    borderRadius: '12px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    textDecoration: 'none',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <span
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '9px',
                        background: item.bg,
                        color: item.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.92rem',
                        flexShrink: 0,
                      }}
                    >
                      <i className={`bi ${item.icon}`} />
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span
                        style={{
                          display: 'block',
                          fontSize: '0.68rem',
                          color: '#64748B',
                          fontWeight: 600,
                        }}
                      >
                        {item.label}
                      </span>
                      <span
                        style={{
                          display: 'block',
                          fontSize: '0.82rem',
                          color: '#F1F5F9',
                          fontWeight: 700,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.value}
                      </span>
                    </span>
                  </span>
                  <i className="bi bi-arrow-up-right" style={{ color: '#64748B', fontSize: '0.78rem' }} />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

function App() {
  return (
    <Router>
      <Routes>
        {/* ACE ESPORTS SaaS Homepage & Legal Routes */}
        <Route path="/" element={<AceHomepage />} />
        <Route path="/privacy" element={<AceLegalPage doc="privacy" />} />
        <Route path="/privacy-policy" element={<AceLegalPage doc="privacy" />} />
        <Route path="/refund-policy" element={<AceLegalPage doc="refund" />} />
        <Route path="/terms" element={<AceLegalPage doc="terms" />} />
        <Route path="/terms-and-conditions" element={<AceLegalPage doc="terms" />} />

        {/* Master Console Route */}
        <Route path="/master" element={<MasterPanel />} />

        {/* Interactive No-Login Demo Sandbox Route */}
        <Route
          path="/demo"
          element={
            <>
              <TenantGuard><PlayerApp /></TenantGuard>
              <DemoDebugPanel />
            </>
          }
        />

        {/* Admin Console Route */}
        <Route path="/:org/admin" element={<TenantGuard isAdminView><AdminApp /></TenantGuard>} />

        {/* Individual Organisation App Download Showcase Page */}
        <Route path="/:org/download" element={<TenantGuard><OrgDownloadPage /></TenantGuard>} />

        {/* Player App View Route */}
        <Route path="/:org" element={<TenantGuard><PlayerApp /></TenantGuard>} />

        {/* Catch-all redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
