import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { ref, onValue, get, set, push } from 'firebase/database';
import { auth, db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Chip,
  Input,
  Modal,
  Popover,
  Separator,
  TextField
} from '@heroui/react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Coins,
  CreditCard,
  ExternalLink,
  FolderKanban,
  Gamepad2,
  Gift,
  Images,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  Rocket,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X
} from 'lucide-react';

import { AdminPermissionsProvider, useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { useBackModal, useBackSubView } from '../../hooks/useBackNav';
import { triggerScheduledPushCheck } from '../../utils/pushNotifications';
import AdminDashboard from './AdminDashboard';
import AdminGames from './AdminGames';
import AdminTournaments from './AdminTournaments';
import AdminTournamentManagement from './AdminTournamentManagement';
import AdminUsers from './AdminUsers';
import AdminWithdrawals from './AdminWithdrawals';
import AdminDeposits from './AdminDeposits';
import AdminReferrals from './AdminReferrals';
import AdminTheme from './AdminTheme';
import AdminSettings from './AdminSettings';
import AdminPromotions from './AdminPromotions';
import AdminLeaderboard from './AdminLeaderboard';
import AdminNotifications from './AdminNotifications';
import AdminAnalytics from './AdminAnalytics';
import AdminReports from './AdminReports';
import AdminBadges from './AdminBadges';
import AdminEarningZone from './AdminEarningZone';
import AdminStaffs from './AdminStaffs';
import AdminLogs from './AdminLogs';
import AdminImageLibrary from './AdminImageLibrary';
import AdminLanTournaments from './AdminLanTournaments';
import AdminGetStartedModal from './AdminGetStartedModal';

type AdminTab =
  | 'dashboard'
  | 'games'
  | 'promotions'
  | 'tournaments'
  | 'lanTournaments'
  | 'score'
  | 'leaderboard'
  | 'users'
  | 'badges'
  | 'imageLibrary'
  | 'earningZone'
  | 'withdrawals'
  | 'deposits'
  | 'referrals'
  | 'notifications'
  | 'analytics'
  | 'reports'
  | 'theme'
  | 'settings'
  | 'staffs'
  | 'logs';

interface NavItemDef {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Overview' | 'Tournaments' | 'Players' | 'Finance' | 'Platform';
}

const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { id: 'analytics', label: 'Player Analytics', icon: TrendingUp, group: 'Overview' },
  { id: 'games', label: 'Manage Games', icon: Gamepad2, group: 'Tournaments' },
  { id: 'tournaments', label: 'Manage Matches', icon: Trophy, group: 'Tournaments' },
  { id: 'lanTournaments', label: 'LAN Tournaments', icon: Award, group: 'Tournaments' },
  { id: 'score', label: 'Match Scores', icon: ListChecks, group: 'Tournaments' },
  { id: 'leaderboard', label: 'Rank Leaderboard', icon: BarChart3, group: 'Tournaments' },
  { id: 'users', label: 'Player Accounts', icon: Users, group: 'Players' },
  { id: 'badges', label: 'Player Badges', icon: ShieldCheck, group: 'Players' },
  { id: 'earningZone', label: 'Earning Zone', icon: Gift, group: 'Players' },
  { id: 'reports', label: 'Match Disputes', icon: ShieldAlert, group: 'Players' },
  { id: 'referrals', label: 'Referral Audits', icon: UserPlus, group: 'Players' },
  { id: 'withdrawals', label: 'Withdraw Requests', icon: Wallet, group: 'Finance' },
  { id: 'deposits', label: 'Deposit Requests', icon: CreditCard, group: 'Finance' },
  { id: 'promotions', label: 'Promotions Slider', icon: Images, group: 'Platform' },
  { id: 'imageLibrary', label: 'Image Library', icon: FolderKanban, group: 'Platform' },
  { id: 'notifications', label: 'Broadcast Alerts', icon: Bell, group: 'Platform' },
  { id: 'theme', label: 'Live Theme Editor', icon: Palette, group: 'Platform' },
  { id: 'settings', label: 'Global Configs', icon: Settings, group: 'Platform' },
  { id: 'staffs', label: 'Manage Staffs', icon: UserCheck, group: 'Platform' },
  { id: 'logs', label: 'Audit Logs', icon: ClipboardList, group: 'Platform' }
];

const DEFAULT_UNLOCKED_TABS = [
  'withdrawals',
  'deposits',
  'notifications',
  'earningZone',
  'users',
  'settings'
];

const AdminLayoutInner: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);

  const { isStaff, staffId, accessibleMenus } = useAdminPermissions();
  const { userProfile } = useAuth();
  const defaultTab = (
    isStaff && accessibleMenus[0]
      ? accessibleMenus[0]
      : 'dashboard'
  ) as AdminTab;

  const {
    value: activeTab,
    pushView: pushAdminTab,
    resetView: resetAdminTab,
  } = useBackSubView<AdminTab>(defaultTab);
  const mobileDrawer = useBackModal(false);
  const mobileMenuOpen = mobileDrawer.isOpen;

  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});
  const [manageUserTargetUid, setManageUserTargetUid] = useState<string | null>(null);
  const loginLoggedRef = useRef(false);

  const supportChatModal = useBackModal(false);
  const showSupportChat = supportChatModal.isOpen;
  const [supportMessages, setSupportMessages] = useState<any[]>([]);
  const [supportMsgText, setSupportMsgText] = useState('');

  const masterMsgsModal = useBackModal(false);
  const showMasterMsgsModal = masterMsgsModal.isOpen;
  const [masterMessages, setMasterMessages] = useState<
    Array<{ id: string; title?: string; message: string; priority?: string; timestamp: number }>
  >([]);
  const [masterUnreadCount, setMasterUnreadCount] = useState(0);

  const [showExpiryWarning, setShowExpiryWarning] = useState(false);
  const subDetailsModal = useBackModal(false);
  const showSubDetailsModal = subDetailsModal.isOpen;
  const [showRenewContacts, setShowRenewContacts] = useState(false);
  const [supportSettings, setSupportSettings] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showGetStarted, setShowGetStarted] = useState(false);
  const autoPromptedSetupRef = useRef(false);

  useEffect(() => {
    if (autoPromptedSetupRef.current || isStaff || !settings) return;
    const orgSlug = org || 'default';
    if (orgSlug === 'demo') return;
    if (settings.setupCompleted === true) return;
    const sessionKey = `ace_get_started_seen_${orgSlug}`;
    try {
      if (window.sessionStorage.getItem(sessionKey) === '1') return;
      window.sessionStorage.setItem(sessionKey, '1');
    } catch {
      // ignore storage errors
    }
    autoPromptedSetupRef.current = true;
    setShowGetStarted(true);
  }, [isStaff, settings, org]);

  useEffect(() => {
    get(ref(db, 'organisations/supportSettings')).then((snap) => {
      if (snap.exists()) setSupportSettings(snap.val());
    });
  }, []);

  useEffect(() => {
    const targetOrg = org || 'default';
    if (targetOrg === 'demo') return;
    void triggerScheduledPushCheck(targetOrg);
    const timer = window.setInterval(() => {
      void triggerScheduledPushCheck(targetOrg);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [org]);

  useEffect(() => {
    if (loginLoggedRef.current) return;
    loginLoggedRef.current = true;

    const actor = isStaff ? staffId : auth.currentUser?.email || 'admin';
    const actorType = isStaff ? 'staff' : 'admin';
    const logRef = push(ref(db, 'adminLoginLogs'));
    set(logRef, {
      actor,
      actorType,
      event: 'session_active',
      timestamp: Date.now(),
      userAgent: navigator.userAgent.slice(0, 200)
    }).catch(() => {});
  }, [isStaff, staffId]);

  useEffect(() => {
    if (isStaff && accessibleMenus.length > 0 && !accessibleMenus.includes(activeTab)) {
      resetAdminTab(accessibleMenus[0] as AdminTab);
    }
  }, [isStaff, accessibleMenus, activeTab, resetAdminTab]);

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onValue(ref(db, 'withdrawals'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((c) => {
            if (c.val()?.status === 'pending') count++;
          });
        }
        setBadgeCounts((prev) => ({ ...prev, withdrawals: count }));
      })
    );

    unsubs.push(
      onValue(ref(db, 'deposits'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((c) => {
            if (c.val()?.status === 'pending') count++;
          });
        }
        setBadgeCounts((prev) => ({ ...prev, deposits: count }));
      })
    );

    unsubs.push(
      onValue(ref(db, 'reports'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((tSnap) => {
            tSnap.forEach((accused) => {
              if ((accused.val()?.status || 'open') === 'open') count++;
            });
          });
        }
        setBadgeCounts((prev) => ({ ...prev, reports: count }));
      })
    );

    unsubs.push(
      onValue(ref(db, 'earningZoneClaims'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((c) => {
            if (c.val()?.status === 'pending') count++;
          });
        }
        setBadgeCounts((prev) => ({ ...prev, earningZone: count }));
      })
    );

    unsubs.push(
      onValue(ref(db, 'tournaments'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((c) => {
            if (c.val()?.status === 'live') count++;
          });
        }
        setBadgeCounts((prev) => ({ ...prev, tournaments: count }));
      })
    );

    unsubs.push(
      onValue(ref(db, 'lanApplications'), (snap) => {
        let count = 0;
        if (snap.exists()) {
          snap.forEach((tSnap) => {
            tSnap.forEach((uSnap) => {
              if (uSnap.val()?.status === 'pending-r1') count++;
            });
          });
        }
        setBadgeCounts((prev) => ({ ...prev, lanTournaments: count }));
      })
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => {
    if (!org) return;
    const unsubOrg = onValue(ref(db, `organisations/${org}`), (snap) => {
      if (snap.exists()) setOrgDetails(snap.val());
    });
    const unsubSettings = onValue(ref(db, 'settings'), (snap) => {
      setSettings(snap.exists() ? snap.val() : {});
    });
    return () => {
      unsubOrg();
      unsubSettings();
    };
  }, [org]);

  useEffect(() => {
    if (!orgDetails?.subExpiry) return;
    const days = Math.max(0, Math.ceil((orgDetails.subExpiry - Date.now()) / (1000 * 60 * 60 * 24)));
    if (days <= 5) {
      const dismissed = localStorage.getItem(`sub_remind_dismissed_${orgDetails.subExpiry}`);
      if (!dismissed) setShowExpiryWarning(true);
    }
  }, [orgDetails]);

  useEffect(() => {
    if (!showSupportChat || !org) return;
    const messagesRef = ref(db, `supportChats/${org}/messages`);
    const unsubscribe = onValue(messagesRef, (snap) => {
      if (snap.exists()) {
        const msgs = Object.values(snap.val()) as any[];
        msgs.sort((a, b) => a.timestamp - b.timestamp);
        setSupportMessages(msgs);
      } else {
        setSupportMessages([]);
      }
    });
    return () => unsubscribe();
  }, [showSupportChat, org]);

  useEffect(() => {
    if (!org) return;
    const messagesRef = ref(db, `supportChats/${org}/messages`);
    const unsubscribe = onValue(messagesRef, (snap) => {
      if (snap.exists()) {
        const lastRead = Number(localStorage.getItem(`last_read_support_chat_${org}`) || '0');
        const msgs = Object.values(snap.val()) as any[];
        const unread = msgs.filter((m) => m.sender === 'host' && m.timestamp > lastRead).length;
        setUnreadCount(showSupportChat ? 0 : unread);
      } else {
        setUnreadCount(0);
      }
    });
    return () => unsubscribe();
  }, [org, showSupportChat]);

  useEffect(() => {
    if (showSupportChat && org) {
      localStorage.setItem(`last_read_support_chat_${org}`, Date.now().toString());
      setUnreadCount(0);
    }
  }, [showSupportChat, org, supportMessages]);

  useEffect(() => {
    if (!org) return;
    const masterMsgsRef = ref(db, `organisations/${org}/masterMessages`);
    const unsubscribe = onValue(masterMsgsRef, (snap) => {
      if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
        const list = Object.entries(snap.val())
          .filter(([, val]) => Boolean(val && typeof val === 'object'))
          .map(([id, val]: [string, any]) => ({
            id,
            title: val.title || '',
            message: val.message || '',
            priority: val.priority || 'info',
            timestamp: Number(val.timestamp) || 0,
          }))
          .sort((a, b) => b.timestamp - a.timestamp);
        setMasterMessages(list);
        const lastRead = Number(localStorage.getItem(`last_read_master_msgs_${org}`) || '0');
        const unread = list.filter((m) => m.timestamp > lastRead).length;
        setMasterUnreadCount(showMasterMsgsModal ? 0 : unread);
      } else {
        setMasterMessages([]);
        setMasterUnreadCount(0);
      }
    });
    return () => unsubscribe();
  }, [org, showMasterMsgsModal]);

  useEffect(() => {
    if (showMasterMsgsModal && org) {
      localStorage.setItem(`last_read_master_msgs_${org}`, Date.now().toString());
      setMasterUnreadCount(0);
    }
  }, [showMasterMsgsModal, org, masterMessages]);

  const handleDismissExpiryWarning = () => {
    if (orgDetails?.subExpiry) {
      localStorage.setItem(`sub_remind_dismissed_${orgDetails.subExpiry}`, 'true');
    }
    setShowExpiryWarning(false);
  };

  const handleSendSupportMsg = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!org || !supportMsgText.trim()) return;
    try {
      const newMsgRef = push(ref(db, `supportChats/${org}/messages`));
      await set(newMsgRef, {
        sender: 'admin',
        message: supportMsgText.trim(),
        timestamp: Date.now()
      });
      setSupportMsgText('');
    } catch (err) {
      console.error('Error sending support message:', err);
    }
  };

  const daysLeft = orgDetails?.subExpiry
    ? Math.max(0, Math.ceil((orgDetails.subExpiry - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0;

  const isSubExpired = orgDetails?.subExpiry ? Date.now() > orgDetails.subExpiry : false;
  const unlockedTabs = useMemo<string[]>(
    () => orgDetails?.unlockedTabsWhenExpired || DEFAULT_UNLOCKED_TABS,
    [orgDetails?.unlockedTabsWhenExpired]
  );

  const warnings = useMemo(() => {
    const list: { message: string; actionTab: AdminTab; label: string }[] = [];
    if (settings) {
      if (!settings.upiDetails) {
        list.push({
          message: 'UPI ID is not configured. Players cannot recharge accounts.',
          actionTab: 'settings',
          label: 'Setup UPI ID'
        });
      }
      if (!settings.qrCodeUrl) {
        list.push({
          message: 'Payment QR Code is not uploaded.',
          actionTab: 'settings',
          label: 'Upload QR Code'
        });
      }
      const defaultPrivacy = 'Privacy Policy details will be updated here.';
      const defaultTerms = 'Terms and Conditions details will be updated here.';
      const defaultRefund = 'Refund Policy & details will be updated here.';
      const isLegalConfigured =
        settings.policyPrivacy?.trim() &&
        settings.policyPrivacy.trim() !== defaultPrivacy &&
        settings.policyTerms?.trim() &&
        settings.policyTerms.trim() !== defaultTerms &&
        settings.policyRefund?.trim() &&
        settings.policyRefund.trim() !== defaultRefund;

      if (!isLegalConfigured) {
        list.push({
          message: 'Legal policies still use placeholder text.',
          actionTab: 'settings',
          label: 'Configure Policies'
        });
      }
    }
    if (orgDetails) {
      if (isSubExpired) {
        list.push({
          message: 'Subscription expired. Core panels are restricted.',
          actionTab: 'dashboard',
          label: 'Renew Subscription'
        });
      } else if (daysLeft <= 5) {
        list.push({
          message: `Subscription expires in ${daysLeft} days.`,
          actionTab: 'dashboard',
          label: 'Renew Now'
        });
      }
    }
    return list;
  }, [settings, orgDetails, isSubExpired, daysLeft]);

  useEffect(() => {
    if (isSubExpired) {
      const isCurrentTabLocked = !unlockedTabs.includes(activeTab) && activeTab !== 'tournaments';
      if (isCurrentTabLocked) {
        resetAdminTab((unlockedTabs[0] || 'withdrawals') as AdminTab);
      }
    }
  }, [isSubExpired, activeTab, unlockedTabs, resetAdminTab]);

  const handleLogout = () => {
    if (confirm('Logout from Admin Console?')) {
      sessionStorage.removeItem('loggedInStaff');
      auth.signOut();
      window.location.reload();
    }
  };

  const navItems = useMemo(
    () =>
      isStaff
        ? NAV_ITEMS.filter((item) => accessibleMenus.includes(item.id))
        : NAV_ITEMS,
    [isStaff, accessibleMenus]
  );

  const groupedNav = useMemo(() => {
    const groups: Record<string, NavItemDef[]> = {};
    navItems.forEach((item) => {
      if (!groups[item.group]) groups[item.group] = [];
      groups[item.group].push(item);
    });
    return Object.entries(groups);
  }, [navItems]);

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab);

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-surface">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <Avatar size="sm" color="accent" variant="soft">
            <Avatar.Fallback>
              <ShieldCheck className="size-4" />
            </Avatar.Fallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">
              {settings?.appName || 'Admin Console'}
            </div>
            <div className="truncate text-xs text-muted">/{org}</div>
          </div>
        </div>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          className="lg:hidden"
          onPress={mobileDrawer.close}
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </Button>
      </div>

      <Separator />

      {/* Operator Card */}
      <div className="px-3 py-3">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-secondary px-3 py-2.5">
          <Avatar size="sm">
            <Avatar.Image
              src={
                isStaff
                  ? `https://ui-avatars.com/api/?name=${encodeURIComponent(staffId || 'Staff')}&background=27272a&color=f4f4f5&bold=true`
                  : userProfile?.photoURL ||
                    `https://ui-avatars.com/api/?name=Admin&background=27272a&color=f4f4f5&bold=true`
              }
              alt="Operator avatar"
            />
            <Avatar.Fallback>AD</Avatar.Fallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-foreground">
              {isStaff ? `@${staffId}` : userProfile?.displayName || 'System Admin'}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-success">
              <span className="inline-block size-1.5 rounded-full bg-success" />
              {isStaff ? 'Staff Session' : 'Administrator'}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex flex-col gap-4">
          {groupedNav.map(([groupName, items]) => (
            <div key={groupName} className="flex flex-col gap-1">
              <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
                {groupName}
              </div>
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isLocked = isSubExpired && !unlockedTabs.includes(item.id) && item.id !== 'tournaments';
                const badgeCount = badgeCounts[item.id] || 0;

                return (
                  <Button
                    key={item.id}
                    variant={isActive ? 'secondary' : 'ghost'}
                    fullWidth
                    isDisabled={false}
                    className={`justify-between px-3 ${
                      isActive ? 'font-semibold text-foreground' : 'text-muted hover:text-foreground'
                    } ${isLocked ? 'opacity-50' : ''}`}
                    onPress={() => {
                      if (isLocked) {
                        alert('This feature is locked because your subscription has expired. Renew to unlock.');
                        return;
                      }
                      mobileDrawer.closeSilently();
                      pushAdminTab(item.id);
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="size-4 shrink-0" />
                      <span className="truncate text-sm">{item.label}</span>
                    </span>
                    {isLocked ? (
                      <Lock className="size-3.5 shrink-0 text-danger" />
                    ) : badgeCount > 0 ? (
                      <Chip
                        size="sm"
                        variant="soft"
                        color={item.id === 'tournaments' ? 'success' : 'danger'}
                      >
                        {badgeCount}
                      </Chip>
                    ) : null}
                  </Button>
                );
              })}
            </div>
          ))}
        </div>
      </nav>

      <Separator />

      {/* Footer Logout */}
      <div className="p-3">
        <Button variant="danger-soft" fullWidth onPress={handleLogout} className="justify-start gap-2.5">
          <LogOut className="size-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden w-68 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={mobileDrawer.close}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 bg-surface/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              isIconOnly
              size="sm"
              variant="secondary"
              className="lg:hidden"
              onPress={mobileDrawer.open}
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold text-foreground">
                {activeNavMeta?.label || 'Admin Panel'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Get Started Setup Wizard */}
            {!isStaff && (
              <Button
                size="sm"
                variant={settings?.setupCompleted ? 'secondary' : 'primary'}
                className="gap-1.5"
                onPress={() => setShowGetStarted(true)}
              >
                <Rocket className="size-3.5" />
                <span className="hidden sm:inline">Get Started</span>
              </Button>
            )}

            {/* Warnings Popover */}
            {warnings.length > 0 && (
              <Popover>
                <Popover.Trigger>
                  <Button size="sm" variant="tertiary" className="gap-1.5">
                    <AlertTriangle className="size-4 text-warning" />
                    <Chip size="sm" variant="soft" color="warning">
                      {warnings.length}
                    </Chip>
                  </Button>
                </Popover.Trigger>
                <Popover.Content className="w-80 p-3">
                  <Popover.Dialog className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <Popover.Heading className="text-xs font-semibold uppercase text-muted">
                        Configuration Warnings
                      </Popover.Heading>
                      <Chip size="sm" variant="soft" color="danger">
                        {warnings.length} Issues
                      </Chip>
                    </div>
                    <Separator />
                    <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                      {warnings.map((w, idx) => (
                        <Button
                          key={idx}
                          variant="secondary"
                          fullWidth
                          className="h-auto flex-col items-start gap-0.5 py-2 text-left whitespace-normal"
                          onPress={() => pushAdminTab(w.actionTab)}
                        >
                          <span className="text-xs font-semibold text-foreground">{w.label}</span>
                          <span className="text-[11px] text-muted">{w.message}</span>
                        </Button>
                      ))}
                    </div>
                  </Popover.Dialog>
                </Popover.Content>
              </Popover>
            )}

            {/* Subscription Chip */}
            {orgDetails && (
              <Button
                size="sm"
                variant="secondary"
                className="hidden gap-1.5 sm:inline-flex"
                onPress={() => {
                  setShowRenewContacts(false);
                  subDetailsModal.open();
                }}
              >
                <CalendarClock className={`size-3.5 ${isSubExpired ? 'text-danger' : 'text-warning'}`} />
                <span className="text-xs">
                  {isSubExpired ? 'Plan Expired' : `${daysLeft}d left`}
                </span>
              </Button>
            )}

            {/* Admin Panel Notification Bell Icon (Host / Master Notifications) */}
            <Button
              size="sm"
              variant="secondary"
              isIconOnly={masterUnreadCount === 0}
              className="relative gap-1.5"
              onPress={masterMsgsModal.open}
              aria-label="Admin notifications"
            >
              <Bell className="size-4 text-warning" />
              {masterUnreadCount > 0 && (
                <Chip size="sm" variant="primary" color="danger">
                  {masterUnreadCount}
                </Chip>
              )}
            </Button>

            {/* Host Support Chat */}
            <Button
              size="sm"
              variant="secondary"
              className="gap-1.5"
              onPress={supportChatModal.open}
            >
              <MessageSquare className="size-3.5" />
              <span className="hidden sm:inline">Support</span>
              {unreadCount > 0 && (
                <Chip size="sm" variant="primary" color="danger">
                  {unreadCount}
                </Chip>
              )}
            </Button>

            {/* Open Player Site */}
            <a href={`/${org}`} target="_blank" rel="noopener noreferrer" className="no-underline">
              <Button size="sm" variant="primary" className="gap-1.5">
                <ExternalLink className="size-3.5" />
                <span className="hidden sm:inline">Player Site</span>
              </Button>
            </a>
          </div>
        </header>

        <Separator />

        {/* Active Panel Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {(orgDetails?.masterMaintenance?.enabled || orgDetails?.masterMarquee?.enabled) && (
            <div className="mb-4 flex flex-col gap-2">
              {orgDetails?.masterMaintenance?.enabled && (
                <Alert status="danger">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>Host Maintenance Mode Active</Alert.Title>
                    <Alert.Description>
                      {orgDetails.masterMaintenance.title || 'Scheduled Maintenance'} — Users are
                      currently locked out by the host administrator.
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
              )}
              {orgDetails?.masterMarquee?.enabled && orgDetails?.masterMarquee?.text && (
                <Alert status="warning">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Title>Host 1st-Priority Marquee Active</Alert.Title>
                    <Alert.Description>{orgDetails.masterMarquee.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}
            </div>
          )}
          {activeTab === 'dashboard' && <AdminDashboard />}
          {activeTab === 'games' && <AdminGames />}
          {activeTab === 'promotions' && <AdminPromotions />}
          {activeTab === 'tournaments' && <AdminTournaments />}
          {activeTab === 'lanTournaments' && <AdminLanTournaments />}
          {activeTab === 'score' && <AdminTournamentManagement />}
          {activeTab === 'leaderboard' && <AdminLeaderboard />}
          {activeTab === 'users' && (
            <AdminUsers
              initialSelectedUid={manageUserTargetUid}
              onClearInitialSelectedUid={() => setManageUserTargetUid(null)}
            />
          )}
          {activeTab === 'badges' && <AdminBadges />}
          {activeTab === 'imageLibrary' && <AdminImageLibrary />}
          {activeTab === 'earningZone' && <AdminEarningZone />}
          {activeTab === 'withdrawals' && <AdminWithdrawals />}
          {activeTab === 'deposits' && <AdminDeposits />}
          {activeTab === 'referrals' && <AdminReferrals />}
          {activeTab === 'notifications' && <AdminNotifications />}
          {activeTab === 'analytics' && <AdminAnalytics />}
          {activeTab === 'reports' && (
            <AdminReports
              onManageUser={(uid) => {
                setManageUserTargetUid(uid);
                pushAdminTab('users');
              }}
            />
          )}
          {activeTab === 'theme' && <AdminTheme />}
          {activeTab === 'settings' && <AdminSettings />}
          {activeTab === 'staffs' && <AdminStaffs />}
          {activeTab === 'logs' && <AdminLogs />}
        </main>
      </div>

      {/* Master Admin Notifications Modal */}
      <Modal isOpen={showMasterMsgsModal} onOpenChange={(open) => !open && masterMsgsModal.close()}>
        <Modal.Backdrop>
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2">
                  <Bell className="size-4 text-warning" />
                  Notifications
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="flex flex-col gap-3">
                {masterMessages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted">
                    No notifications from host administrator yet.
                  </p>
                ) : (
                  masterMessages.map((m) => (
                    <Card key={m.id} variant="secondary">
                      <Card.Content className="gap-1.5 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {m.title || 'Host Notification'}
                            </span>
                            {m.priority && (
                              <Chip
                                size="sm"
                                variant="soft"
                                color={
                                  m.priority === 'urgent'
                                    ? 'danger'
                                    : m.priority === 'important'
                                      ? 'warning'
                                      : 'accent'
                                }
                              >
                                {m.priority}
                              </Chip>
                            )}
                          </div>
                          <span className="text-[11px] text-muted">
                            {m.timestamp ? new Date(m.timestamp).toLocaleString() : ''}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground/90">
                          {m.message}
                        </p>
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted">
                          <Lock className="size-3 text-warning" />
                          <span>Sent by Master Host</span>
                        </div>
                      </Card.Content>
                    </Card>
                  ))
                )}
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={masterMsgsModal.close}>
                  Close
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Host Support Chat Modal */}
      <Modal isOpen={showSupportChat} onOpenChange={(open) => !open && supportChatModal.close()}>
        <Modal.Backdrop>
          <Modal.Container size="md">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2">
                  <MessageSquare className="size-4 text-accent" />
                  Host Support Chat
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="flex flex-col gap-3">
                <div className="flex h-72 flex-col gap-2 overflow-y-auto rounded-2xl bg-surface-secondary p-3">
                  {supportMessages.length === 0 ? (
                    <p className="my-auto text-center text-xs text-muted">
                      Need help? Send a message to the host administrator.
                    </p>
                  ) : (
                    supportMessages.map((msg, i) => (
                      <div
                        key={i}
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                          msg.sender === 'admin'
                            ? 'self-end bg-accent text-accent-foreground'
                            : 'self-start bg-default text-foreground'
                        }`}
                      >
                        <p className="m-0">{msg.message}</p>
                        <span className="mt-1 block text-right text-[10px] opacity-70">
                          {msg.timestamp
                            ? new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })
                            : ''}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendSupportMsg} className="flex items-center gap-2">
                  <TextField fullWidth>
                    <Input
                      variant="secondary"
                      placeholder="Type a message to host..."
                      value={supportMsgText}
                      onChange={(e) => setSupportMsgText(e.target.value)}
                    />
                  </TextField>
                  <Button type="submit" isIconOnly variant="primary" aria-label="Send message">
                    <Send className="size-4" />
                  </Button>
                </form>
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Expiry Reminder Modal */}
      <Modal
        isOpen={showExpiryWarning}
        onOpenChange={(open) => !open && handleDismissExpiryWarning()}
      >
        <Modal.Backdrop>
          <Modal.Container size="sm">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2 text-warning">
                  <AlertTriangle className="size-5" />
                  Subscription Expiring Soon
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="flex flex-col gap-3">
                <p className="text-sm text-muted">
                  Your organisation license for <strong className="text-foreground">{orgDetails?.name || org}</strong>{' '}
                  has <strong className="text-warning">{daysLeft} day(s)</strong> remaining.
                </p>
                <Alert status="warning">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>
                      Please renew before expiration to keep match creation and scoring unlocked.
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={handleDismissExpiryWarning}>
                  Dismiss
                </Button>
                <Button
                  variant="primary"
                  onPress={() => {
                    handleDismissExpiryWarning();
                    setShowRenewContacts(true);
                    subDetailsModal.open();
                  }}
                >
                  Renew Now
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Subscription Details Modal */}
      <Modal
        isOpen={showSubDetailsModal}
        onOpenChange={(open) => !open && subDetailsModal.close()}
      >
        <Modal.Backdrop>
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2">
                  <Coins className="size-4 text-warning" />
                  Subscription License
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted">Organisation</div>
                    <div className="text-base font-semibold text-foreground">
                      {orgDetails?.name || org}
                    </div>
                  </div>
                  <Chip size="sm" variant="soft" color={isSubExpired ? 'danger' : 'success'}>
                    <CheckCircle2 className="mr-1 size-3" />
                    {isSubExpired ? 'Expired' : 'Active'}
                  </Chip>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Card variant="secondary">
                    <Card.Content className="gap-1">
                      <span className="text-xs text-muted">License Rate</span>
                      <span className="text-lg font-semibold text-foreground">
                        ₹{orgDetails?.subPrice ?? 0}
                      </span>
                    </Card.Content>
                  </Card>
                  <Card variant="secondary">
                    <Card.Content className="gap-1">
                      <span className="text-xs text-muted">Days Remaining</span>
                      <span className={`text-lg font-semibold ${isSubExpired ? 'text-danger' : 'text-warning'}`}>
                        {isSubExpired ? '0 Days' : `${daysLeft} Days`}
                      </span>
                    </Card.Content>
                  </Card>
                </div>

                <Card variant="secondary">
                  <Card.Content className="flex-row items-center justify-between text-xs">
                    <div>
                      <span className="block text-muted">Valid From</span>
                      <strong className="text-foreground">
                        {orgDetails?.createdAt ? new Date(orgDetails.createdAt).toLocaleDateString() : 'N/A'}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="block text-muted">Expiration Date</span>
                      <strong className="text-foreground">
                        {orgDetails?.subExpiry ? new Date(orgDetails.subExpiry).toLocaleDateString() : 'N/A'}
                      </strong>
                    </div>
                  </Card.Content>
                </Card>

                {showRenewContacts && supportSettings && (
                  <div className="flex flex-col gap-2">
                    <div className="text-xs font-semibold text-muted uppercase">Renewal Contacts</div>
                    {supportSettings.whatsapp && (
                      <a
                        href={`https://wa.me/${supportSettings.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`I want to renew my portal organisation: ${orgDetails?.name || org}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="no-underline"
                      >
                        <Button variant="secondary" fullWidth className="justify-between">
                          <span>WhatsApp Support</span>
                          <span className="text-xs text-muted">{supportSettings.whatsapp}</span>
                        </Button>
                      </a>
                    )}
                    {supportSettings.email && (
                      <a
                        href={`mailto:${supportSettings.email}?subject=Portal%20Renewal`}
                        className="no-underline"
                      >
                        <Button variant="secondary" fullWidth className="justify-between">
                          <span>Email Support</span>
                          <span className="text-xs text-muted">{supportSettings.email}</span>
                        </Button>
                      </a>
                    )}
                  </div>
                )}
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={subDetailsModal.close}>
                  Close
                </Button>
                {!showRenewContacts && (
                  <Button variant="primary" onPress={() => setShowRenewContacts(true)}>
                    Contact Support / Renew
                  </Button>
                )}
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      <AdminGetStartedModal
        isOpen={showGetStarted}
        onClose={() => setShowGetStarted(false)}
        onCompleted={() => setShowGetStarted(false)}
      />
    </div>
  );
};

const AdminLayout: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  return (
    <AdminPermissionsProvider org={org}>
      <AdminLayoutInner />
    </AdminPermissionsProvider>
  );
};

export default AdminLayout;
