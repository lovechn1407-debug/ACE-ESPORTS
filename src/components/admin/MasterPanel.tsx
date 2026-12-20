import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ref, get, set, update, remove, onValue, push } from 'firebase/database';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { db, auth } from '../../firebase';
import { syncPortalStylesheets } from '../../utils/stylesheetManager';
import { uploadImageOptimized } from '../../utils/uploadImage';
import { clearCachedVapidKey, dispatchServerPushNotification } from '../../utils/pushNotifications';
import RichMaintenanceEditor from '../common/RichMaintenanceEditor';
import {
  MAINTENANCE_TEMPLATES,
  type MaintenanceTemplateKey,
  getMaintenanceTemplate,
  parseMaintenanceEndTime,
} from '../../utils/maintenancePresets';
import {
  DEFAULT_MASTER_OTP_METHODS,
  OTP_METHOD_META,
  resolveOtpMethods,
  type MasterAntiSpamGlobalConfig,
  type MasterOrgAntiSpamConfig,
  type OtpMethodKey,
} from '../../utils/antiSpam';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Spinner,
  Switch,
  Table,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  Bell,
  Building2,
  CheckCircle2,
  Clipboard,
  CloudUpload,
  Coins,
  Copy,
  CreditCard,
  DatabaseBackup,
  Download,
  ExternalLink,
  History,
  Images,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Pencil,
  PlusCircle,
  Radio,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
} from 'lucide-react';

type MasterTab =
  | 'organisations'
  | 'appDownloads'
  | 'cashfree'
  | 'broadcast'
  | 'maintenance'
  | 'marquee'
  | 'antiSpam'
  | 'masterLibrary'
  | 'supportChats';

type MasterLibraryCategory = 'profileBanners' | 'matchBanners' | 'promotions' | 'otherBanners';

interface MasterLibraryItem {
  id: string;
  category: MasterLibraryCategory;
  url: string;
  label?: string;
  link?: string;
  createdAt?: number;
}

interface MasterMaintenanceConfig {
  enabled: boolean;
  template?: string;
  title?: string;
  description?: string;
  endTime?: number | string | null;
  updatedAt?: number;
}

interface MasterMarqueeConfig {
  enabled: boolean;
  text?: string;
  updatedAt?: number;
}

interface Organisation {
  slug: string;
  name: string;
  subExpiry: number;
  subPrice: number;
  subClosed: boolean;
  showSubMessage: boolean;
  subMessage: string;
  createdAt: number;
  initCode?: string;
  unlockedTabsWhenExpired?: string[];
  masterMaintenance?: MasterMaintenanceConfig;
  masterMarquee?: MasterMarqueeConfig;
  masterAntiSpam?: MasterOrgAntiSpamConfig;
  appDownloadUrl?: string;
  appUpdateVersion?: string;
  masterUpdateForce?: boolean;
  masterCashfreeEnabled?: boolean;
}

interface MasterBroadcastLog {
  id: string;
  audience: 'admins' | 'users';
  title: string;
  message: string;
  priority?: string;
  orgCount: number;
  orgSlugs: string[];
  allOrgs: boolean;
  imageUrl?: string;
  timestamp: number;
}

const MASTER_LIBRARY_CATEGORIES: Array<{
  key: MasterLibraryCategory;
  label: string;
  hint: string;
  dbPath: string;
}> = [
  {
    key: 'profileBanners',
    label: 'Profile Banners',
    hint: 'Master-controlled profile card banners visible across all organisations.',
    dbPath: 'masterLibrary/profileBanners',
  },
  {
    key: 'matchBanners',
    label: 'Match Banners',
    hint: 'Available inside Manage Matches (Select from Master Library) across all organisations.',
    dbPath: 'masterLibrary/matchBanners',
  },
  {
    key: 'promotions',
    label: 'Promotional Banners',
    hint: 'Displayed in Home slider & org Promotions list (locked so admins cannot delete).',
    dbPath: 'masterLibrary/promotions',
  },
  {
    key: 'otherBanners',
    label: 'Other Banners',
    hint: 'Shared banners visible in every organisation Image Library (read-only for admins).',
    dbPath: 'masterLibrary/otherBanners',
  },
];

const ADMIN_TABS_LIST = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'games', label: 'Manage Games' },
  { id: 'promotions', label: 'Promotions Slider' },
  { id: 'tournaments', label: 'Manage Matches' },
  { id: 'lanTournaments', label: 'LAN Tournaments' },
  { id: 'score', label: 'Match Scores' },
  { id: 'leaderboard', label: 'Rank Leaderboard' },
  { id: 'users', label: 'Player Accounts' },
  { id: 'badges', label: 'Player Badges' },
  { id: 'imageLibrary', label: 'Image Library' },
  { id: 'earningZone', label: 'Earning Zone' },
  { id: 'withdrawals', label: 'Withdraw Requests' },
  { id: 'deposits', label: 'Deposit Requests' },
  { id: 'referrals', label: 'Referrals' },
  { id: 'notifications', label: 'Broadcast Alert' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'reports', label: 'Reports' },
  { id: 'theme', label: 'Theme Settings' },
  { id: 'settings', label: 'Global Settings' },
];

const DEFAULT_UNLOCKED_TABS = [
  'withdrawals',
  'deposits',
  'notifications',
  'earningZone',
  'users',
  'settings',
];

interface OrgTargetSelectorProps {
  organisations: Organisation[];
  mode: 'all' | 'selected';
  onModeChange: (mode: 'all' | 'selected') => void;
  selectedSlugs: string[];
  onSelectedChange: (slugs: string[]) => void;
  label?: string;
}

const OrgTargetSelector: React.FC<OrgTargetSelectorProps> = ({
  organisations,
  mode,
  onModeChange,
  selectedSlugs,
  onSelectedChange,
  label = 'Target Organisations',
}) => {
  const [search, setSearch] = useState('');

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return organisations;
    return organisations.filter(
      (o) => o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q)
    );
  }, [organisations, search]);

  const toggleOrg = (orgSlug: string, checked: boolean) => {
    if (checked) {
      if (!selectedSlugs.includes(orgSlug)) {
        onSelectedChange([...selectedSlugs, orgSlug]);
      }
    } else {
      onSelectedChange(selectedSlugs.filter((s) => s !== orgSlug));
    }
  };

  return (
    <div className="space-y-3 rounded-2xl bg-surface-secondary/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
        <Chip size="sm" variant="soft" color="accent">
          {mode === 'all'
            ? `All (${organisations.length})`
            : `${selectedSlugs.length} selected`}
        </Chip>
      </div>

      <Tabs
        selectedKey={mode}
        onSelectionChange={(k) => onModeChange(String(k) as 'all' | 'selected')}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Target organisation scope">
            <Tabs.Tab id="all">
              <span className="whitespace-nowrap">All Organisations ({organisations.length})</span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="selected">
              <span className="whitespace-nowrap">Selected Orgs (Checkboxes)</span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      {mode === 'selected' && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1">
              <Input
                variant="secondary"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter orgs by name or slug..."
                aria-label="Filter organisations"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="tertiary"
              onPress={() => onSelectedChange(organisations.map((o) => o.slug))}
            >
              Select All
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onPress={() => onSelectedChange([])}
            >
              Clear
            </Button>
          </div>

          <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredOrgs.length === 0 ? (
              <p className="col-span-full py-4 text-center text-xs text-muted">
                No matching organisations found.
              </p>
            ) : (
              filteredOrgs.map((org) => {
                const isSelected = selectedSlugs.includes(org.slug);
                const isClosed = org.subClosed;
                return (
                  <div
                    key={org.slug}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors ${
                      isSelected ? 'bg-accent/15' : 'bg-surface/80'
                    }`}
                  >
                    <Checkbox
                      variant="secondary"
                      isSelected={isSelected}
                      onChange={(checked) => toggleOrg(org.slug, checked)}
                    >
                      <Checkbox.Content className="gap-2">
                        <Checkbox.Control>
                          <Checkbox.Indicator />
                        </Checkbox.Control>
                        <div className="min-w-0">
                          <Label className="block truncate text-xs font-semibold text-foreground">
                            {org.name}
                          </Label>
                          <span className="block truncate text-[11px] text-muted">/{org.slug}</span>
                        </div>
                      </Checkbox.Content>
                    </Checkbox>
                    {isClosed && (
                      <Chip size="sm" variant="soft" color="danger">
                        Closed
                      </Chip>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const MasterPanel: React.FC = () => {
  // Mount HeroUI / Tailwind Admin Stylesheets (matching AdminLayout)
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

  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [legacyDataExists, setLegacyDataExists] = useState(false);

  // Navigation
  const [activeTab, setActiveTab] = useState<MasterTab>('organisations');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login form
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Organisation builder form
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [subExpiryDate, setSubExpiryDate] = useState('');
  const [subPrice, setSubPrice] = useState(0);
  const [subClosed, setSubClosed] = useState(false);
  const [showSubMessage, setShowSubMessage] = useState(false);
  const [subMessage, setSubMessage] = useState('');
  const [appDownloadUrlInput, setAppDownloadUrlInput] = useState('');
  const [appUpdateVersionInput, setAppUpdateVersionInput] = useState('');
  const [masterUpdateForceInput, setMasterUpdateForceInput] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [unlockedTabs, setUnlockedTabs] = useState<string[]>(DEFAULT_UNLOCKED_TABS);

  // Bulk & Per-Org App Download URL controls
  const [orgDownloadDrafts, setOrgDownloadDrafts] = useState<
    Record<string, { url: string; version: string; forceUpdate: boolean }>
  >({});
  const [bulkDownloadTargetMode, setBulkDownloadTargetMode] = useState<'all' | 'selected'>('all');
  const [bulkDownloadSelectedOrgs, setBulkDownloadSelectedOrgs] = useState<string[]>([]);
  const [bulkDownloadUrl, setBulkDownloadUrl] = useState('');
  const [bulkDownloadVersion, setBulkDownloadVersion] = useState('');
  const [appDownloadsSaving, setAppDownloadsSaving] = useState(false);
  const [appDownloadsFeedback, setAppDownloadsFeedback] = useState<{
    status: 'success' | 'danger';
    text: string;
  } | null>(null);

  // Global Support Settings
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [supportMobile, setSupportMobile] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportInstagram, setSupportInstagram] = useState('');
  const [supportFeedback, setSupportFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  // Support Chats Inbox
  const [activeChatSlugs, setActiveChatSlugs] = useState<string[]>([]);
  const [selectedChatOrg, setSelectedChatOrg] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');

  // Master Library
  const [masterLibFilter, setMasterLibFilter] = useState<'all' | MasterLibraryCategory>('all');
  const [masterLibItems, setMasterLibItems] = useState<MasterLibraryItem[]>([]);
  const [masterLibLoading, setMasterLibLoading] = useState(false);
  const [newBannerCategory, setNewBannerCategory] = useState<MasterLibraryCategory>('profileBanners');
  const [newBannerLabel, setNewBannerLabel] = useState('');
  const [newBannerLink, setNewBannerLink] = useState('');
  const [newBannerUrl, setNewBannerUrl] = useState('');
  const [newBannerFile, setNewBannerFile] = useState<File | null>(null);
  const [masterLibSaving, setMasterLibSaving] = useState(false);
  const [masterLibFeedback, setMasterLibFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);
  const [copiedMasterId, setCopiedMasterId] = useState<string | null>(null);
  const masterBannerFileRef = useRef<HTMLInputElement>(null);

  // Message Broadcast Tab State
  const [broadcastAudience, setBroadcastAudience] = useState<'admins' | 'users'>('admins');
  const [broadcastTargetMode, setBroadcastTargetMode] = useState<'all' | 'selected'>('all');
  const [broadcastSelectedOrgs, setBroadcastSelectedOrgs] = useState<string[]>([]);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [adminPriority, setAdminPriority] = useState<'info' | 'important' | 'urgent'>('important');
  const [alsoSendToSupportChat, setAlsoSendToSupportChat] = useState(true);
  const [userNotifImageUrl, setUserNotifImageUrl] = useState('');
  const [userNotifImageFile, setUserNotifImageFile] = useState<File | null>(null);
  const userNotifFileRef = useRef<HTMLInputElement>(null);
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastFeedback, setBroadcastFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);
  const [broadcastLogs, setBroadcastLogs] = useState<MasterBroadcastLog[]>([]);

  // Custom Maintenance Mode Tab State
  const [maintTargetMode, setMaintTargetMode] = useState<'all' | 'selected'>('selected');
  const [maintSelectedOrgs, setMaintSelectedOrgs] = useState<string[]>([]);
  const [maintTemplate, setMaintTemplate] = useState<MaintenanceTemplateKey>('maintenance');
  const [maintTitle, setMaintTitle] = useState(MAINTENANCE_TEMPLATES[1].defaultTitle);
  const [maintDescription, setMaintDescription] = useState(MAINTENANCE_TEMPLATES[1].defaultHtml);
  const [maintEndTime, setMaintEndTime] = useState('');
  const [maintSaving, setMaintSaving] = useState(false);
  const [maintFeedback, setMaintFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  // 1st Priority Marquee Broadcast Tab State
  const [marqueeTargetMode, setMarqueeTargetMode] = useState<'all' | 'selected'>('all');
  const [marqueeSelectedOrgs, setMarqueeSelectedOrgs] = useState<string[]>([]);
  const [marqueeText, setMarqueeText] = useState('');
  const [marqueeSaving, setMarqueeSaving] = useState(false);
  const [marqueeFeedback, setMarqueeFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  // Anti-Spam & OTP Controls State
  const [antiSpamTargetMode, setAntiSpamTargetMode] = useState<'all' | 'selected'>('selected');
  const [antiSpamSelectedOrgs, setAntiSpamSelectedOrgs] = useState<string[]>([]);
  const [antiSpamSaving, setAntiSpamSaving] = useState(false);
  const [antiSpamFeedback, setAntiSpamFeedback] = useState<{
    status: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [masterAntiSpamGlobal, setMasterAntiSpamGlobal] =
    useState<MasterAntiSpamGlobalConfig>({});
  const [gatewayStatus, setGatewayStatus] = useState<{
    checked: boolean;
    checking: boolean;
    configured?: boolean;
    hasDeviceId?: boolean;
    simSlotConfigured?: boolean;
    error?: string;
  }>({ checked: false, checking: false });
  const [pushVapidInput, setPushVapidInput] = useState('');
  const [pushConfigSaving, setPushConfigSaving] = useState(false);
  const [pushServerStatus, setPushServerStatus] = useState<{
    checked: boolean;
    checking: boolean;
    configured?: boolean;
    hasVapidKey?: boolean;
    error?: string;
  }>({ checked: false, checking: false });
  const [cashfreeStatus, setCashfreeStatus] = useState<{
    checked: boolean;
    checking: boolean;
    configured?: boolean;
    env?: string;
    firebaseConfigured?: boolean;
    error?: string;
  }>({ checked: false, checking: false });
  const [cashfreeDailyByOrg, setCashfreeDailyByOrg] = useState<
    Record<string, Array<{ dateKey: string; totalAmount: number; orderCount: number; settled?: boolean }>>
  >({});
  const [cashfreeFeedback, setCashfreeFeedback] = useState<{
    status: 'success' | 'danger';
    text: string;
  } | null>(null);
  const [cashfreeLoadingSettlements, setCashfreeLoadingSettlements] = useState(false);

  // Auth verification
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthLoading(true);
      if (user) {
        try {
          const adminSnap = await get(ref(db, 'adminConfig'));
          setIsAuthorized(Boolean(adminSnap.exists() && adminSnap.val().adminUid === user.uid));
        } catch (err) {
          console.error(err);
          setIsAuthorized(false);
        }
      } else {
        setIsAuthorized(false);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Load organisations, legacy flag, support settings, active chats, broadcast logs
  useEffect(() => {
    if (!isAuthorized) return;

    const checkLegacyData = async () => {
      try {
        const snap = await get(ref(db, 'users'));
        const settingsSnap = await get(ref(db, 'settings'));
        const hasLegacy = snap.exists() || settingsSnap.exists();

        if (hasLegacy) {
          setLegacyDataExists(true);
          const defaultOrgRef = ref(db, 'organisations/default');
          const defaultSnap = await get(defaultOrgRef);
          if (!defaultSnap.exists()) {
            await set(defaultOrgRef, {
              name: settingsSnap.val()?.appName || 'Legacy Esports App',
              subExpiry: Date.now() + 365 * 24 * 60 * 60 * 1000,
              subPrice: 0,
              subClosed: false,
              showSubMessage: false,
              subMessage: 'Legacy account auto-registered.',
              createdAt: Date.now(),
              initCode: Math.floor(100000000000 + Math.random() * 900000000000).toString(),
            });
          }
        }
      } catch (err) {
        console.error('Error checking legacy data:', err);
      }
    };
    checkLegacyData();

    get(ref(db, 'organisations/supportSettings')).then((snap) => {
      if (snap.exists()) {
        const val = snap.val();
        setSupportWhatsapp(val.whatsapp || '');
        setSupportMobile(val.mobile || '');
        setSupportEmail(val.email || '');
        setSupportInstagram(val.instagram || '');
      }
    });

    const unsubChats = onValue(ref(db, 'supportChats'), (snap) => {
      if (snap.exists()) {
        setActiveChatSlugs(Object.keys(snap.val()));
      } else {
        setActiveChatSlugs([]);
      }
    });

    const unsubOrgs = onValue(ref(db, 'organisations'), (snapshot) => {
      setLoading(true);
      if (snapshot.exists()) {
        const data = snapshot.val();
        const list = Object.keys(data)
          .filter((key) => key !== 'supportSettings' && data[key] && typeof data[key] === 'object')
          .map((key) => ({
            slug: key,
            ...data[key],
          })) as Organisation[];
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setOrganisations(list);
        setOrgDownloadDrafts((prev) => {
          const next = { ...prev };
          list.forEach((o) => {
            next[o.slug] = {
              url: o.appDownloadUrl || '',
              version: o.appUpdateVersion || '',
              forceUpdate: Boolean(o.masterUpdateForce),
            };
          });
          return next;
        });
      } else {
        setOrganisations([]);
      }
      setLoading(false);
    });

    const unsubBroadcasts = onValue(ref(db, 'masterBroadcasts'), (snap) => {
      if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
        const logs = Object.entries(snap.val())
          .filter(([, v]) => Boolean(v && typeof v === 'object'))
          .map(([id, v]: [string, any]) => ({
            id,
            audience: v.audience === 'users' ? 'users' : 'admins',
            title: String(v.title || ''),
            message: String(v.message || ''),
            priority: v.priority,
            orgCount: Number(v.orgCount) || 0,
            orgSlugs: Array.isArray(v.orgSlugs) ? v.orgSlugs : [],
            allOrgs: Boolean(v.allOrgs),
            imageUrl: v.imageUrl,
            timestamp: Number(v.timestamp) || 0,
          })) as MasterBroadcastLog[];
        logs.sort((a, b) => b.timestamp - a.timestamp);
        setBroadcastLogs(logs);
      } else {
        setBroadcastLogs([]);
      }
    });

    const unsubAntiSpamGlobal = onValue(ref(db, 'masterLibrary/antiSpamConfig'), (snap) => {
      if (snap.exists()) {
        setMasterAntiSpamGlobal(snap.val() as MasterAntiSpamGlobalConfig);
      } else {
        setMasterAntiSpamGlobal({
          globalStickyDisabled: false,
          methods: { ...DEFAULT_MASTER_OTP_METHODS },
        });
      }
    });

    const unsubPushVapid = onValue(ref(db, 'masterLibrary/pushConfig/vapidKey'), (snap) => {
      setPushVapidInput(snap.exists() ? String(snap.val() || '') : '');
    });

    return () => {
      unsubOrgs();
      unsubChats();
      unsubBroadcasts();
      unsubAntiSpamGlobal();
      unsubPushVapid();
    };
  }, [isAuthorized]);

  // Subscribe to global Master Library and migrate any legacy profile banners into Master control
  useEffect(() => {
    if (!isAuthorized) return;
    setMasterLibLoading(true);

    const migrateLegacyProfileBanners = async () => {
      try {
        const [legacySnap, masterProfSnap] = await Promise.all([
          get(ref(db, 'uploads/profileBanners')),
          get(ref(db, 'masterLibrary/profileBanners')),
        ]);
        if (!legacySnap.exists()) return;

        const existingUrls = new Set<string>();
        if (masterProfSnap.exists()) {
          Object.values(masterProfSnap.val()).forEach((raw: any) => {
            const url = typeof raw === 'string' ? raw : raw?.url || raw?.imageUrl || '';
            if (url) existingUrls.add(url);
          });
        }

        const updates: Record<string, any> = {};
        let offset = 0;
        Object.entries(legacySnap.val()).forEach(([, raw]: [string, any]) => {
          const url = typeof raw === 'string' ? raw : raw?.url || raw?.imageUrl || '';
          if (!url || existingUrls.has(url)) return;
          existingUrls.add(url);
          const newKey = push(ref(db, 'masterLibrary/profileBanners')).key;
          if (!newKey) return;
          updates[newKey] = {
            url,
            label: typeof raw === 'object' ? raw?.label || null : null,
            lockedByMaster: true,
            createdAt:
              (typeof raw === 'object' && raw?.createdAt ? Number(raw.createdAt) : Date.now()) +
              offset++,
          };
        });

        if (Object.keys(updates).length > 0) {
          await update(ref(db, 'masterLibrary/profileBanners'), updates);
        }
        await remove(ref(db, 'uploads/profileBanners'));
      } catch (err) {
        console.error('Error migrating legacy profile banners to Master Library:', err);
      }
    };

    migrateLegacyProfileBanners();

    const unsubscribe = onValue(
      ref(db, 'masterLibrary'),
      (snap) => {
        const collected: MasterLibraryItem[] = [];
        if (snap.exists()) {
          const val = snap.val() || {};
          MASTER_LIBRARY_CATEGORIES.forEach(({ key }) => {
            const bucket = val[key];
            if (bucket && typeof bucket === 'object') {
              Object.entries(bucket).forEach(([id, raw]: [string, any]) => {
                const resolvedUrl =
                  typeof raw === 'string' ? raw : raw?.imageUrl || raw?.url || '';
                if (!resolvedUrl) return;
                collected.push({
                  id,
                  category: key,
                  url: resolvedUrl,
                  label: typeof raw === 'object' ? raw?.label || '' : '',
                  link: typeof raw === 'object' ? raw?.link || '' : '',
                  createdAt: typeof raw === 'object' ? raw?.createdAt || 0 : 0,
                });
              });
            }
          });
        }
        collected.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setMasterLibItems(collected);
        setMasterLibLoading(false);
      },
      (err) => {
        console.error('Error loading masterLibrary:', err);
        setMasterLibLoading(false);
      }
    );
    return () => unsubscribe();
  }, [isAuthorized]);

  // Selected support chat messages
  useEffect(() => {
    if (!selectedChatOrg || !isAuthorized) return;
    const unsubscribe = onValue(ref(db, `supportChats/${selectedChatOrg}/messages`), (snap) => {
      if (snap.exists()) {
        const msgs = Object.values(snap.val()) as any[];
        msgs.sort((a, b) => a.timestamp - b.timestamp);
        setChatMessages(msgs);
      } else {
        setChatMessages([]);
      }
    });
    return () => unsubscribe();
  }, [selectedChatOrg, isAuthorized]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      if (!email.trim() || !password) {
        setLoginError('Please enter email and password.');
        return;
      }
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const adminSnap = await get(ref(db, 'adminConfig'));
      if (adminSnap.exists() && adminSnap.val().adminUid === cred.user.uid) {
        setIsAuthorized(true);
      } else {
        setLoginError('You are not registered as the master admin.');
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Login failed.');
    }
  };

  const handleLogout = () => {
    if (confirm('Sign out of Master Host Console?')) {
      auth.signOut();
      setIsAuthorized(false);
    }
  };

  const resolveTargetSlugs = (mode: 'all' | 'selected', selected: string[]): string[] => {
    if (mode === 'all') return organisations.map((o) => o.slug);
    return selected.filter((s) => organisations.some((o) => o.slug === s));
  };

  // Create or edit organisation
  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const trimmedSlug = slug.trim().toLowerCase();
    const trimmedName = name.trim();

    if (!trimmedName || !trimmedSlug || !subExpiryDate) {
      setFormError('Name, Slug and Expiry Date are required.');
      return;
    }

    if (!/^[a-z0-9-]+$/.test(trimmedSlug)) {
      setFormError('Slug must contain only lowercase letters, numbers, and dashes.');
      return;
    }

    if (trimmedSlug === 'master' || trimmedSlug === 'admin' || trimmedSlug === 'supportsettings') {
      setFormError('Slug cannot use reserved keywords (master, admin, supportSettings).');
      return;
    }

    const expiryTimestamp = new Date(subExpiryDate).getTime();

    try {
      const targetRef = ref(db, `organisations/${trimmedSlug}`);

      if (!editingSlug) {
        const checkSnap = await get(targetRef);
        if (checkSnap.exists()) {
          setFormError(`An organisation with slug "${trimmedSlug}" already exists.`);
          return;
        }

        const defaultPolicies: any = {
          policyPrivacy: 'Privacy Policy details will be updated here.',
          policyTerms: 'Terms and Conditions details will be updated here.',
          policyRefund: 'Refund Policy & details will be updated here.',
          policyFairPlay: 'Fair Play Policy details will be updated here.',
        };

        try {
          const defaultSettingsSnap = await get(ref(db, 'orgs/default/settings'));
          const fallbackSnap = !defaultSettingsSnap.exists() ? await get(ref(db, 'settings')) : null;
          const val = defaultSettingsSnap.exists()
            ? defaultSettingsSnap.val()
            : fallbackSnap?.exists()
              ? fallbackSnap.val()
              : null;
          if (val) {
            if (val.policyPrivacy) defaultPolicies.policyPrivacy = val.policyPrivacy;
            if (val.policyTerms) defaultPolicies.policyTerms = val.policyTerms;
            if (val.policyRefund) defaultPolicies.policyRefund = val.policyRefund;
            if (val.policyFairPlay) defaultPolicies.policyFairPlay = val.policyFairPlay;
          }
        } catch (fetchErr) {
          console.error('Error fetching default policies:', fetchErr);
        }

        await set(ref(db, `orgs/${trimmedSlug}/settings`), {
          appName: trimmedName,
          ...defaultPolicies,
        });

        try {
          const defaultGamesSnap = await get(ref(db, 'orgs/default/games'));
          if (defaultGamesSnap.exists()) {
            const rawGames = defaultGamesSnap.val();
            const sanitizedGames: Record<string, any> = {};
            Object.entries(rawGames).forEach(([gameId, gameVal]: [string, any]) => {
              if (gameVal && typeof gameVal === 'object') {
                sanitizedGames[gameId] = {
                  name: gameVal.name || '',
                  imageUrl: gameVal.imageUrl || '',
                  ...(gameVal.createdAt ? { createdAt: gameVal.createdAt } : {}),
                  ...(gameVal.updatedAt ? { updatedAt: gameVal.updatedAt } : {}),
                };
              }
            });
            await set(ref(db, `orgs/${trimmedSlug}/games`), sanitizedGames);
          }
        } catch (gamesErr) {
          console.error('Error copying default games list:', gamesErr);
        }
      }

      const existingOrg = organisations.find((x) => x.slug === trimmedSlug || x.slug === editingSlug);
      const orgPayload: Record<string, any> = {
        name: trimmedName,
        subExpiry: expiryTimestamp,
        subPrice: Number(subPrice) || 0,
        subClosed,
        showSubMessage,
        subMessage: subMessage.trim() || 'Subscription status updated.',
        createdAt: editingSlug ? existingOrg?.createdAt || Date.now() : Date.now(),
        initCode:
          existingOrg?.initCode ||
          Math.floor(100000000000 + Math.random() * 900000000000).toString(),
        unlockedTabsWhenExpired: unlockedTabs,
        appDownloadUrl: appDownloadUrlInput.trim() || null,
        appUpdateVersion: appUpdateVersionInput.trim() || null,
        masterUpdateForce: masterUpdateForceInput,
      };

      // Update preserves nested masterMaintenance / masterMarquee / masterMessages on edit
      await update(targetRef, orgPayload);
      if (appDownloadUrlInput.trim()) {
        await update(ref(db, `orgs/${trimmedSlug}/settings/updateConfig`), {
          appLink: appDownloadUrlInput.trim(),
          ...(appUpdateVersionInput.trim()
            ? { appVersion: appUpdateVersionInput.trim() }
            : {}),
        }).catch(() => undefined);
      }
      setFormSuccess(
        editingSlug ? 'Organisation updated successfully!' : 'Organisation created successfully!'
      );

      resetOrgForm();
    } catch (err: any) {
      setFormError(err?.message || 'Database write error.');
    }
  };

  const resetOrgForm = () => {
    setName('');
    setSlug('');
    setSubExpiryDate('');
    setSubPrice(0);
    setSubClosed(false);
    setShowSubMessage(false);
    setSubMessage('');
    setAppDownloadUrlInput('');
    setAppUpdateVersionInput('');
    setMasterUpdateForceInput(false);
    setEditingSlug(null);
    setUnlockedTabs(DEFAULT_UNLOCKED_TABS);
  };

  const handleEditSelect = (org: Organisation) => {
    setEditingSlug(org.slug);
    setName(org.name);
    setSlug(org.slug);
    setSubPrice(org.subPrice);
    setSubClosed(org.subClosed);
    setShowSubMessage(org.showSubMessage);
    setSubMessage(org.subMessage || '');
    setAppDownloadUrlInput(org.appDownloadUrl || '');
    setAppUpdateVersionInput(org.appUpdateVersion || '');
    setMasterUpdateForceInput(Boolean(org.masterUpdateForce));
    setUnlockedTabs(org.unlockedTabsWhenExpired || DEFAULT_UNLOCKED_TABS);

    const d = new Date(org.subExpiry);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    setSubExpiryDate(`${yyyy}-${mm}-${dd}`);
    setFormError('');
    setFormSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteOrg = async (slugToDelete: string) => {
    if (
      !confirm(
        `Delete "${slugToDelete}"? Tenant data remains in database, but subscription and portal access route will be removed.`
      )
    ) {
      return;
    }
    try {
      await remove(ref(db, `organisations/${slugToDelete}`));
      if (editingSlug === slugToDelete) resetOrgForm();
    } catch (err: any) {
      alert(err?.message || 'Failed to delete.');
    }
  };

  const handleMigrateLegacy = async (targetSlug: string) => {
    if (
      !confirm(
        `Copy all root-level legacy data into "orgs/${targetSlug}/"? This overwrites any existing data in that organisation.`
      )
    ) {
      return;
    }

    setLoading(true);
    try {
      const keys = [
        'users',
        'settings',
        'tournaments',
        'games',
        'chats',
        'withdrawals',
        'deposits',
        'promotions',
        'reports',
        'earningZoneConfig',
        'adminConfig',
        'coupons',
        'transactions',
      ];

      const updates: Record<string, any> = {};
      for (const key of keys) {
        const snap = await get(ref(db, key));
        if (snap.exists()) {
          updates[`orgs/${targetSlug}/${key}`] = snap.val();
        }
      }

      if (Object.keys(updates).length === 0) {
        alert('No legacy root-level data was found to migrate.');
        setLoading(false);
        return;
      }

      await update(ref(db), updates);
      alert(`Legacy data successfully copied to "${targetSlug}"!`);

      if (confirm('Clear original root-level legacy data to avoid clashes?')) {
        const clears: Record<string, null> = {};
        for (const key of keys) {
          clears[key] = null;
        }
        await update(ref(db), clears);
        setLegacyDataExists(false);
      }
    } catch (err: any) {
      alert('Migration failed: ' + err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSupportSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSupportFeedback(null);
    try {
      await set(ref(db, 'organisations/supportSettings'), {
        whatsapp: supportWhatsapp.trim(),
        mobile: supportMobile.trim(),
        email: supportEmail.trim(),
        instagram: supportInstagram.trim(),
      });
      setSupportFeedback({ status: 'success', text: 'Global support contacts saved!' });
    } catch (err: any) {
      setSupportFeedback({ status: 'danger', text: err?.message || 'Failed to save support contacts.' });
    }
  };

  // Master Library Actions
  const handleAddMasterBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMasterLibFeedback(null);
    if (!newBannerUrl.trim() && !newBannerFile) {
      setMasterLibFeedback({
        status: 'danger',
        text: 'Please provide an image URL or upload an image file.',
      });
      return;
    }

    setMasterLibSaving(true);
    try {
      let finalUrl = newBannerUrl.trim();
      if (newBannerFile) {
        finalUrl = await uploadImageOptimized(newBannerFile, { maxDimension: 1440 });
      }

      const categoryMeta = MASTER_LIBRARY_CATEGORIES.find((c) => c.key === newBannerCategory)!;
      const newRef = push(ref(db, categoryMeta.dbPath));
      const payload: Record<string, any> =
        newBannerCategory === 'promotions'
          ? {
              imageUrl: finalUrl,
              url: finalUrl,
              link: newBannerLink.trim() || null,
              label: newBannerLabel.trim() || null,
              lockedByMaster: true,
              createdAt: Date.now(),
            }
          : {
              url: finalUrl,
              label: newBannerLabel.trim() || null,
              lockedByMaster: true,
              createdAt: Date.now(),
            };

      await set(newRef, payload);
      setNewBannerUrl('');
      setNewBannerLink('');
      setNewBannerLabel('');
      setNewBannerFile(null);
      if (masterBannerFileRef.current) masterBannerFileRef.current.value = '';
      setMasterLibFeedback({
        status: 'success',
        text: `${categoryMeta.label.slice(0, -1)} added to all organisations (locked from admin deletion).`,
      });
    } catch (err: any) {
      setMasterLibFeedback({ status: 'danger', text: err?.message || 'Failed to add banner.' });
    } finally {
      setMasterLibSaving(false);
    }
  };

  const handleDeleteMasterBanner = async (item: MasterLibraryItem) => {
    if (!confirm(`Delete this ${item.category} banner from all organisations?`)) return;
    try {
      await remove(ref(db, `masterLibrary/${item.category}/${item.id}`));
    } catch (err: any) {
      alert('Failed to delete master banner: ' + (err?.message || 'Unknown error'));
    }
  };

  const handleCopyMasterUrl = async (item: MasterLibraryItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedMasterId(`${item.category}-${item.id}`);
      setTimeout(() => setCopiedMasterId(null), 1600);
    } catch {
      alert(item.url);
    }
  };

  // Support Chat Reply
  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedChatOrg || !replyText.trim()) return;
    try {
      const newMsgRef = push(ref(db, `supportChats/${selectedChatOrg}/messages`));
      await set(newMsgRef, {
        sender: 'host',
        message: replyText.trim(),
        timestamp: Date.now(),
      });
      setReplyText('');
    } catch (err) {
      console.error('Error sending reply:', err);
    }
  };

  // NEW FEATURE 1: Message Broadcast (Admins OR Org Users across all or checkbox-selected orgs)
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBroadcastFeedback(null);

    const targets = resolveTargetSlugs(broadcastTargetMode, broadcastSelectedOrgs);
    if (targets.length === 0) {
      setBroadcastFeedback({
        status: 'danger',
        text: 'Please select at least one target organisation.',
      });
      return;
    }

    if (!broadcastMessage.trim()) {
      setBroadcastFeedback({ status: 'danger', text: 'Message content is required.' });
      return;
    }
    if (broadcastAudience === 'users' && !broadcastTitle.trim()) {
      setBroadcastFeedback({
        status: 'danger',
        text: 'Notification title is required when broadcasting to org users.',
      });
      return;
    }

    setBroadcastSending(true);
    try {
      const now = Date.now();
      const titleClean = broadcastTitle.trim() || 'Host Announcement';
      const msgClean = broadcastMessage.trim();
      let finalImgUrl = userNotifImageUrl.trim();

      if (broadcastAudience === 'users' && userNotifImageFile) {
        finalImgUrl = await uploadImageOptimized(userNotifImageFile, { maxDimension: 1440 });
      }

      const updates: Record<string, any> = {};

      if (broadcastAudience === 'admins') {
        for (const orgSlug of targets) {
          const msgKey = push(ref(db, `organisations/${orgSlug}/masterMessages`)).key!;
          updates[`organisations/${orgSlug}/masterMessages/${msgKey}`] = {
            title: titleClean,
            message: msgClean,
            priority: adminPriority,
            timestamp: now,
          };

          if (alsoSendToSupportChat) {
            const chatKey = push(ref(db, `supportChats/${orgSlug}/messages`)).key!;
            updates[`supportChats/${orgSlug}/messages/${chatKey}`] = {
              sender: 'host',
              message: broadcastTitle.trim() ? `[${titleClean}] ${msgClean}` : msgClean,
              isBroadcast: true,
              timestamp: now,
            };
          }
        }
      } else {
        for (const orgSlug of targets) {
          const notifKey = push(ref(db, `orgs/${orgSlug}/notifications`)).key!;
          updates[`orgs/${orgSlug}/notifications/${notifKey}`] = {
            title: titleClean,
            message: msgClean,
            imageUrl: finalImgUrl || null,
            timestamp: now,
            sentByMaster: true,
          };
        }
      }

      const logKey = push(ref(db, 'masterBroadcasts')).key!;
      updates[`masterBroadcasts/${logKey}`] = {
        audience: broadcastAudience,
        title: titleClean,
        message: msgClean,
        priority: broadcastAudience === 'admins' ? adminPriority : null,
        orgCount: targets.length,
        orgSlugs: targets,
        allOrgs: broadcastTargetMode === 'all',
        imageUrl: broadcastAudience === 'users' ? finalImgUrl || null : null,
        timestamp: now,
      };

      await update(ref(db), updates);

      let pushSuffix = '';
      if (broadcastAudience === 'users') {
        const pushRes = await dispatchServerPushNotification({
          targetType: 'multiOrg',
          targetOrgs: targets,
          title: titleClean,
          body: msgClean,
          imageUrl: finalImgUrl || undefined,
        });
        if (pushRes.configured && pushRes.sentCount > 0) {
          pushSuffix = ` Push delivered to ${pushRes.sentCount} device${pushRes.sentCount === 1 ? '' : 's'}.`;
        }
      }

      setBroadcastFeedback({
        status: 'success',
        text:
          broadcastAudience === 'admins'
            ? `Admin broadcast delivered to ${targets.length} organisation(s)!`
            : `User notification broadcast delivered to ${targets.length} organisation(s)!${pushSuffix}`,
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      setUserNotifImageUrl('');
      setUserNotifImageFile(null);
      if (userNotifFileRef.current) userNotifFileRef.current.value = '';
    } catch (err: any) {
      setBroadcastFeedback({
        status: 'danger',
        text: 'Broadcast failed: ' + (err?.message || 'Unknown error'),
      });
    } finally {
      setBroadcastSending(false);
    }
  };

  const handleDeleteBroadcastLog = async (logId: string) => {
    if (!confirm('Remove this broadcast entry from log history?')) return;
    try {
      await remove(ref(db, `masterBroadcasts/${logId}`));
    } catch (err: any) {
      alert(err?.message || 'Failed to delete log.');
    }
  };

  // NEW FEATURE 2: Master Custom Maintenance Mode
  const handleApplyMaintenance = async (enable: boolean) => {
    setMaintFeedback(null);
    const targets = resolveTargetSlugs(maintTargetMode, maintSelectedOrgs);
    if (targets.length === 0) {
      setMaintFeedback({
        status: 'danger',
        text: 'Select at least one organisation (or switch to All Organisations).',
      });
      return;
    }
    if (enable && (!maintTitle.trim() || !maintDescription.trim())) {
      setMaintFeedback({
        status: 'danger',
        text: 'Please provide both a custom Title and Maintenance Message.',
      });
      return;
    }

    setMaintSaving(true);
    try {
      const updates: Record<string, any> = {};
      const now = Date.now();
      const parsedEnd = parseMaintenanceEndTime(maintEndTime);
      for (const orgSlug of targets) {
        updates[`organisations/${orgSlug}/masterMaintenance`] = enable
          ? {
              enabled: true,
              template: maintTemplate,
              title: maintTitle.trim(),
              description: maintDescription.trim(),
              endTime: parsedEnd || null,
              updatedAt: now,
            }
          : {
              enabled: false,
              template: maintTemplate,
              title: '',
              description: '',
              endTime: null,
              updatedAt: now,
            };
      }
      await update(ref(db), updates);
      setMaintFeedback({
        status: 'success',
        text: enable
          ? `Custom Maintenance Mode enabled for ${targets.length} organisation(s).`
          : `Maintenance Mode disabled for ${targets.length} organisation(s).`,
      });
    } catch (err: any) {
      setMaintFeedback({
        status: 'danger',
        text: 'Failed to update maintenance mode: ' + (err?.message || 'Unknown error'),
      });
    } finally {
      setMaintSaving(false);
    }
  };

  const handleToggleSingleOrgMaintenance = async (org: Organisation, nextEnabled: boolean) => {
    try {
      const parsedEnd =
        parseMaintenanceEndTime(org.masterMaintenance?.endTime) ??
        parseMaintenanceEndTime(maintEndTime);
      await update(ref(db, `organisations/${org.slug}/masterMaintenance`), {
        enabled: nextEnabled,
        template: org.masterMaintenance?.template || maintTemplate,
        title: org.masterMaintenance?.title || maintTitle.trim() || 'Scheduled Maintenance',
        description:
          org.masterMaintenance?.description ||
          maintDescription.trim() ||
          MAINTENANCE_TEMPLATES[1].defaultHtml,
        endTime: parsedEnd || null,
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      alert(err?.message || 'Failed to toggle maintenance.');
    }
  };

  // NEW FEATURE 3: Master 1st-Priority Marquee Broadcast
  const handleApplyMarquee = async (enable: boolean) => {
    setMarqueeFeedback(null);
    const targets = resolveTargetSlugs(marqueeTargetMode, marqueeSelectedOrgs);
    if (targets.length === 0) {
      setMarqueeFeedback({
        status: 'danger',
        text: 'Select at least one organisation (or switch to All Organisations).',
      });
      return;
    }
    if (enable && !marqueeText.trim()) {
      setMarqueeFeedback({
        status: 'danger',
        text: 'Please enter the 1st-priority marquee broadcast message.',
      });
      return;
    }

    setMarqueeSaving(true);
    try {
      const updates: Record<string, any> = {};
      const now = Date.now();
      for (const orgSlug of targets) {
        updates[`organisations/${orgSlug}/masterMarquee`] = enable
          ? {
              enabled: true,
              text: marqueeText.trim(),
              updatedAt: now,
            }
          : {
              enabled: false,
              text: '',
              updatedAt: now,
            };
      }
      await update(ref(db), updates);
      setMarqueeFeedback({
        status: 'success',
        text: enable
          ? `1st-Priority Marquee published to ${targets.length} organisation(s)!`
          : `Host Marquee cleared on ${targets.length} organisation(s).`,
      });
    } catch (err: any) {
      setMarqueeFeedback({
        status: 'danger',
        text: 'Failed to update marquee: ' + (err?.message || 'Unknown error'),
      });
    } finally {
      setMarqueeSaving(false);
    }
  };

  const handleToggleSingleOrgMarquee = async (org: Organisation, nextEnabled: boolean) => {
    if (nextEnabled && !(org.masterMarquee?.text || marqueeText.trim())) {
      alert('Enter marquee text in the composer first before enabling.');
      return;
    }
    try {
      await update(ref(db, `organisations/${org.slug}/masterMarquee`), {
        enabled: nextEnabled,
        text: nextEnabled ? org.masterMarquee?.text || marqueeText.trim() : '',
        updatedAt: Date.now(),
      });
    } catch (err: any) {
      alert(err?.message || 'Failed to update marquee.');
    }
  };

  // Anti-Spam & OTP Controls Handlers
  const masterOtpMethods = resolveOtpMethods(masterAntiSpamGlobal?.methods);
  const globalAntiSpamStickyDisabled = Boolean(masterAntiSpamGlobal?.globalStickyDisabled);

  const handleToggleGlobalStickyAntiSpam = async (nextDisabled: boolean) => {
    setAntiSpamFeedback(null);
    try {
      await update(ref(db, 'masterLibrary/antiSpamConfig'), {
        globalStickyDisabled: nextDisabled,
        methods: resolveOtpMethods(masterAntiSpamGlobal?.methods),
        updatedAt: Date.now(),
      });
      setAntiSpamFeedback({
        status: 'success',
        text: nextDisabled
          ? 'Global Sticky-Disable enabled! Admins across all organisations cannot turn on Anti-Spam.'
          : 'Global Sticky-Disable lifted. Individual org settings apply.',
      });
    } catch (err: any) {
      setAntiSpamFeedback({
        status: 'danger',
        text: 'Failed to update global sticky lock: ' + (err?.message || 'Unknown error'),
      });
    }
  };

  const handleToggleOtpMethod = async (methodKey: OtpMethodKey, nextEnabled: boolean) => {
    setAntiSpamFeedback(null);
    const nextMethods = {
      ...masterOtpMethods,
      [methodKey]: nextEnabled,
    };
    try {
      await update(ref(db, 'masterLibrary/antiSpamConfig'), {
        globalStickyDisabled: globalAntiSpamStickyDisabled,
        methods: nextMethods,
        updatedAt: Date.now(),
      });
      setAntiSpamFeedback({
        status: 'success',
        text: `Updated "${OTP_METHOD_META.find((m) => m.key === methodKey)?.label}" to ${nextEnabled ? 'ENABLED' : 'DISABLED'}.`,
      });
    } catch (err: any) {
      setAntiSpamFeedback({
        status: 'danger',
        text: 'Failed to update OTP method: ' + (err?.message || 'Unknown error'),
      });
    }
  };

  const handleBulkAntiSpamSticky = async (stickyDisable: boolean) => {
    setAntiSpamFeedback(null);
    const targets = resolveTargetSlugs(antiSpamTargetMode, antiSpamSelectedOrgs);
    if (targets.length === 0) {
      setAntiSpamFeedback({
        status: 'danger',
        text: 'Select at least one organisation (or switch to All Organisations).',
      });
      return;
    }
    setAntiSpamSaving(true);
    try {
      const updates: Record<string, any> = {};
      const now = Date.now();
      for (const orgSlug of targets) {
        updates[`organisations/${orgSlug}/masterAntiSpam`] = {
          stickyDisabled: stickyDisable,
          updatedAt: now,
        };
        if (stickyDisable) {
          updates[`orgs/${orgSlug}/settings/antiSpamEnabled`] = false;
        }
      }
      await update(ref(db), updates);
      setAntiSpamFeedback({
        status: 'success',
        text: stickyDisable
          ? `Sticky-disabled Anti-Spam Abusing for ${targets.length} organisation(s). Admins cannot turn it on.`
          : `Restored Admin control of Anti-Spam Abusing for ${targets.length} organisation(s).`,
      });
    } catch (err: any) {
      setAntiSpamFeedback({
        status: 'danger',
        text: 'Failed to update organisations: ' + (err?.message || 'Unknown error'),
      });
    } finally {
      setAntiSpamSaving(false);
    }
  };

  const handleToggleSingleOrgAntiSpamSticky = async (org: Organisation, stickyDisable: boolean) => {
    try {
      const updates: Record<string, any> = {
        [`organisations/${org.slug}/masterAntiSpam`]: {
          stickyDisabled: stickyDisable,
          updatedAt: Date.now(),
        },
      };
      if (stickyDisable) {
        updates[`orgs/${org.slug}/settings/antiSpamEnabled`] = false;
      }
      await update(ref(db), updates);
    } catch (err: any) {
      alert(err?.message || 'Failed to update sticky lock.');
    }
  };

  const handleCheckTextBeeStatus = async () => {
    setGatewayStatus({ checked: false, checking: true });
    try {
      const resp = await fetch('/api/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status' }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setGatewayStatus({
          checked: true,
          checking: false,
          error: data?.error || `HTTP ${resp.status}`,
        });
        return;
      }
      setGatewayStatus({
        checked: true,
        checking: false,
        configured: Boolean(data.configured),
        hasDeviceId: Boolean(data.hasDeviceId),
        simSlotConfigured: Boolean(data.simSlotConfigured),
      });
    } catch (err: any) {
      setGatewayStatus({
        checked: true,
        checking: false,
        error: err?.message || 'Unable to reach /api/otp (works on Vercel deployment / Vercel dev).',
      });
    }
  };

  // Derived stats
  const totalOrgs = organisations.length;
  const activeOrgs = organisations.filter((o) => !o.subClosed && o.subExpiry > Date.now()).length;
  const totalRevenue = organisations
    .filter((o) => !o.subClosed && o.subExpiry > Date.now())
    .reduce((sum, o) => sum + (o.subPrice || 0), 0);
  const maintenanceCount = organisations.filter((o) => Boolean(o.masterMaintenance?.enabled)).length;
  const marqueeActiveCount = organisations.filter(
    (o) => Boolean(o.masterMarquee?.enabled && o.masterMarquee?.text?.trim())
  ).length;
  const stickyDisabledOrgCount = organisations.filter((o) =>
    Boolean(o.masterAntiSpam?.stickyDisabled)
  ).length;

  const chatOrgs = activeChatSlugs
    .filter((s) => s !== 'supportSettings')
    .map((orgSlug) => {
      const org = organisations.find((o) => o.slug === orgSlug);
      return { slug: orgSlug, name: org ? org.name : orgSlug };
    });

  const navGroups: Array<{
    group: string;
    items: Array<{
      id: MasterTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeColor?: 'accent' | 'danger' | 'warning' | 'success';
    }>;
  }> = [
    {
      group: 'Management',
      items: [
        {
          id: 'organisations',
          label: 'Organisations',
          icon: Building2,
          badge: totalOrgs,
          badgeColor: 'accent',
        },
        {
          id: 'masterLibrary',
          label: 'Master Library',
          icon: Images,
          badge: masterLibItems.length,
          badgeColor: 'warning',
        },
      ],
    },
    {
      group: 'Communication',
      items: [
        {
          id: 'broadcast',
          label: 'Message Broadcast',
          icon: Megaphone,
        },
        {
          id: 'supportChats',
          label: 'Support Chats',
          icon: MessageSquare,
          badge: chatOrgs.length,
          badgeColor: 'accent',
        },
      ],
    },
    {
      group: 'Site Controls',
      items: [
        {
          id: 'maintenance',
          label: 'Maintenance Mode',
          icon: Wrench,
          badge: maintenanceCount,
          badgeColor: 'danger',
        },
        {
          id: 'marquee',
          label: 'Marquee Broadcast',
          icon: Radio,
          badge: marqueeActiveCount,
          badgeColor: 'warning',
        },
        {
          id: 'antiSpam',
          label: 'Anti-Spam & OTP',
          icon: ShieldAlert,
          badge: stickyDisabledOrgCount,
          badgeColor: 'danger',
        },
        {
          id: 'appDownloads',
          label: 'App Downloads',
          icon: Download,
        },
        {
          id: 'cashfree',
          label: 'Cashfree Gateway',
          icon: CreditCard,
        },
      ],
    },
  ];

  const activeNavLabel =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label || 'Master Console';

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <Spinner size="lg" color="warning" />
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
        <Card className="w-full max-w-md shadow-2xl">
          <Card.Header className="flex flex-col items-center gap-2 pt-6 text-center">
            <Avatar size="lg" color="warning" variant="soft">
              <Avatar.Fallback>
                <ShieldCheck className="size-7" />
              </Avatar.Fallback>
            </Avatar>
            <Card.Title className="text-xl font-bold tracking-tight">
              SaaS Host Master Console
            </Card.Title>
            <Card.Description>
              Sign in with root administrator credentials to continue.
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <form onSubmit={handleLogin} className="space-y-4">
              {loginError && (
                <Alert status="danger">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{loginError}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <TextField isRequired fullWidth>
                <Label>Admin Email</Label>
                <Input
                  type="email"
                  variant="secondary"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@esports.com"
                />
              </TextField>

              <TextField isRequired fullWidth>
                <Label>Password</Label>
                <Input
                  type="password"
                  variant="secondary"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </TextField>

              <Button type="submit" variant="primary" fullWidth>
                <ShieldCheck className="size-4" />
                Sign In Master Panel
              </Button>
            </form>
          </Card.Content>
        </Card>
      </div>
    );
  }

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <Avatar size="sm" color="warning" variant="soft">
            <Avatar.Fallback>
              <ShieldCheck className="size-4" />
            </Avatar.Fallback>
          </Avatar>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">SaaS Host Console</div>
            <div className="truncate text-xs text-muted">/master</div>
          </div>
        </div>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          className="lg:hidden"
          onPress={() => setMobileMenuOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </Button>
      </div>

      <Separator />

      <div className="px-3 py-3">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-secondary px-3 py-2.5">
          <Avatar size="sm" color="accent" variant="soft">
            <Avatar.Fallback>MH</Avatar.Fallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-foreground">Master Host</div>
            <div className="flex items-center gap-1.5 text-[11px] text-success">
              <span className="inline-block size-1.5 rounded-full bg-success" />
              Root Authorized
            </div>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="flex flex-col gap-4">
          {navGroups.map((grp) => (
            <div key={grp.group} className="flex flex-col gap-1">
              <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                {grp.group}
              </div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={isActive ? 'secondary' : 'ghost'}
                    fullWidth
                    className={`justify-between px-3 ${
                      isActive ? 'font-semibold text-foreground' : 'text-muted hover:text-foreground'
                    }`}
                    onPress={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="size-4 shrink-0" />
                      <span className="truncate text-sm">{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <Chip size="sm" variant="soft" color={item.badgeColor || 'accent'}>
                        {item.badge}
                      </Chip>
                    )}
                  </Button>
                );
              })}
            </div>
          ))}
        </div>
      </nav>

      <Separator />

      <div className="p-3">
        <Button variant="danger-soft" fullWidth onPress={handleLogout} className="justify-start gap-2.5">
          <LogOut className="size-4" />
          Sign Out Host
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
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 bg-surface/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              isIconOnly
              size="sm"
              variant="secondary"
              className="lg:hidden"
              onPress={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </Button>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold text-foreground">
                {activeNavLabel}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {maintenanceCount > 0 && (
              <Button
                size="sm"
                variant="danger-soft"
                className="gap-1.5"
                onPress={() => setActiveTab('maintenance')}
              >
                <Wrench className="size-3.5" />
                <span className="hidden sm:inline">{maintenanceCount} in Maintenance</span>
              </Button>
            )}
            {marqueeActiveCount > 0 && (
              <Button
                size="sm"
                variant="tertiary"
                className="gap-1.5"
                onPress={() => setActiveTab('marquee')}
              >
                <Radio className="size-3.5 text-warning" />
                <span className="hidden sm:inline">{marqueeActiveCount} Marquee Live</span>
              </Button>
            )}
          </div>
        </header>

        <Separator />

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">
          {/* ─────────────── TAB 1: ORGANISATIONS ─────────────── */}
          {activeTab === 'organisations' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Organisations &amp; Host Config
                </h1>
                <p className="text-sm text-muted">
                  Manage tenant portals, subscription plans, initialization codes, and global support info.
                </p>
              </div>

              {/* KPI Stats Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: 'Total Organisations',
                    value: String(totalOrgs),
                    icon: Building2,
                    tint: 'text-accent bg-accent/15',
                  },
                  {
                    label: 'Active Plans',
                    value: String(activeOrgs),
                    icon: CheckCircle2,
                    tint: 'text-success bg-success/15',
                  },
                  {
                    label: 'SaaS Revenue',
                    value: `₹${totalRevenue.toFixed(0)}`,
                    icon: Coins,
                    tint: 'text-warning bg-warning/15',
                  },
                  {
                    label: 'Under Maintenance',
                    value: String(maintenanceCount),
                    icon: Wrench,
                    tint: 'text-danger bg-danger/15',
                  },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <Card key={stat.label}>
                      <Card.Content className="flex flex-row items-center justify-between gap-3 p-4">
                        <div>
                          <div className="text-xs font-medium uppercase tracking-wider text-muted">
                            {stat.label}
                          </div>
                          <div className="mt-1 text-2xl font-bold text-foreground">{stat.value}</div>
                        </div>
                        <div className={`flex size-11 items-center justify-center rounded-2xl ${stat.tint}`}>
                          <Icon className="size-5" />
                        </div>
                      </Card.Content>
                    </Card>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                {/* Left Column: Builder Form + Global Support Contacts */}
                <div className="space-y-6 lg:col-span-5">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        {editingSlug ? (
                          <Pencil className="size-4 text-warning" />
                        ) : (
                          <PlusCircle className="size-4 text-warning" />
                        )}
                        {editingSlug ? 'Edit Organisation' : 'Register New Organisation'}
                      </Card.Title>
                      <Card.Description>
                        {editingSlug
                          ? `Updating /${editingSlug}`
                          : 'Provision a new multi-tenant portal endpoint.'}
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleCreateOrUpdate} className="space-y-4">
                        {formError && (
                          <Alert status="danger">
                            <Alert.Indicator />
                            <Alert.Content>
                              <Alert.Description>{formError}</Alert.Description>
                            </Alert.Content>
                          </Alert>
                        )}
                        {formSuccess && (
                          <Alert status="success">
                            <Alert.Indicator />
                            <Alert.Content>
                              <Alert.Description>{formSuccess}</Alert.Description>
                            </Alert.Content>
                          </Alert>
                        )}

                        <TextField isRequired fullWidth>
                          <Label>Organisation Name</Label>
                          <Input
                            variant="secondary"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Matrix Gaming Esports"
                          />
                        </TextField>

                        <div className="space-y-1">
                          <TextField isRequired fullWidth>
                            <Label>URL Endpoint Slug</Label>
                            <Input
                              variant="secondary"
                              value={slug}
                              onChange={(e) => setSlug(e.target.value)}
                              placeholder="e.g. matrix-gaming"
                              disabled={Boolean(editingSlug)}
                            />
                          </TextField>
                          <p className="text-[11px] text-muted">
                            Player: <span className="text-warning">/{slug || 'slug'}</span> · Admin:{' '}
                            <span className="text-warning">/{slug || 'slug'}/admin</span>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <TextField fullWidth>
                            <Label>Price (₹)</Label>
                            <Input
                              type="number"
                              variant="secondary"
                              value={String(subPrice)}
                              onChange={(e) => setSubPrice(Number(e.target.value) || 0)}
                              placeholder="99"
                            />
                          </TextField>
                          <TextField isRequired fullWidth>
                            <Label>Expiry Date</Label>
                            <Input
                              type="date"
                              variant="secondary"
                              value={subExpiryDate}
                              onChange={(e) => setSubExpiryDate(e.target.value)}
                            />
                          </TextField>
                        </div>

                        <Card variant="secondary">
                          <Card.Content className="space-y-3 p-3.5">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-medium text-foreground">
                                  Close Subscription
                                </div>
                                <div className="text-xs text-muted">Suspend org access immediately</div>
                              </div>
                              <Switch
                                isSelected={subClosed}
                                onChange={setSubClosed}
                                aria-label="Close subscription"
                              >
                                <Switch.Content>
                                  <Switch.Control>
                                    <Switch.Thumb />
                                  </Switch.Control>
                                </Switch.Content>
                              </Switch>
                            </div>

                            <Separator />

                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-medium text-foreground">
                                  Show Notice Message
                                </div>
                                <div className="text-xs text-muted">
                                  Display banner note to tenant admin
                                </div>
                              </div>
                              <Switch
                                isSelected={showSubMessage}
                                onChange={setShowSubMessage}
                                aria-label="Show notice message"
                              >
                                <Switch.Content>
                                  <Switch.Control>
                                    <Switch.Thumb />
                                  </Switch.Control>
                                </Switch.Content>
                              </Switch>
                            </div>
                          </Card.Content>
                        </Card>

                        <TextField fullWidth>
                          <Label>Notice Message Content</Label>
                          <TextArea
                            variant="secondary"
                            rows={2}
                            value={subMessage}
                            onChange={(e) => setSubMessage(e.target.value)}
                            placeholder="e.g. Your subscription is expiring soon."
                          />
                        </TextField>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="sm:col-span-2">
                            <TextField fullWidth>
                              <Label>App Download / Update URL</Label>
                              <Input
                                variant="secondary"
                                type="url"
                                value={appDownloadUrlInput}
                                onChange={(e) => setAppDownloadUrlInput(e.target.value)}
                                placeholder="https://.../app.apk"
                              />
                            </TextField>
                          </div>
                          <div>
                            <TextField fullWidth>
                              <Label>App Version</Label>
                              <Input
                                variant="secondary"
                                value={appUpdateVersionInput}
                                onChange={(e) => setAppUpdateVersionInput(e.target.value)}
                                placeholder="1.0.0"
                              />
                            </TextField>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label>Unlocked Menus on Expiry</Label>
                          <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto rounded-2xl bg-surface-secondary p-3">
                            {ADMIN_TABS_LIST.map((tab) => {
                              const isChecked = unlockedTabs.includes(tab.id);
                              return (
                                <Checkbox
                                  key={tab.id}
                                  variant="secondary"
                                  isSelected={isChecked}
                                  onChange={(checked) => {
                                    if (checked) {
                                      setUnlockedTabs([...unlockedTabs, tab.id]);
                                    } else {
                                      setUnlockedTabs(unlockedTabs.filter((x) => x !== tab.id));
                                    }
                                  }}
                                >
                                  <Checkbox.Content className="gap-2">
                                    <Checkbox.Control>
                                      <Checkbox.Indicator />
                                    </Checkbox.Control>
                                    <Label className="text-xs font-normal text-foreground/90">
                                      {tab.label}
                                    </Label>
                                  </Checkbox.Content>
                                </Checkbox>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex gap-2">
                          {editingSlug && (
                            <Button
                              type="button"
                              variant="secondary"
                              className="flex-1"
                              onPress={() => {
                                resetOrgForm();
                                setFormError('');
                                setFormSuccess('');
                              }}
                            >
                              Cancel
                            </Button>
                          )}
                          <Button type="submit" variant="primary" className="flex-1">
                            {editingSlug ? 'Save Changes' : 'Register Organisation'}
                          </Button>
                        </div>
                      </form>
                    </Card.Content>
                  </Card>

                  {/* Global Support Settings Card */}
                  <Card>
                    <Card.Header>
                      <Card.Title>Global Host Support Contacts</Card.Title>
                      <Card.Description>
                        Displayed on subscription suspended &amp; admin renewal screens (
                        <code>organisations/supportSettings</code>).
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleSaveSupportSettings} className="space-y-3.5">
                        {supportFeedback && (
                          <Alert status={supportFeedback.status}>
                            <Alert.Indicator />
                            <Alert.Content>
                              <Alert.Description>{supportFeedback.text}</Alert.Description>
                            </Alert.Content>
                          </Alert>
                        )}
                        <TextField fullWidth>
                          <Label>WhatsApp Number</Label>
                          <Input
                            variant="secondary"
                            value={supportWhatsapp}
                            onChange={(e) => setSupportWhatsapp(e.target.value)}
                            placeholder="+91 9876543210"
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label>Mobile Number</Label>
                          <Input
                            variant="secondary"
                            value={supportMobile}
                            onChange={(e) => setSupportMobile(e.target.value)}
                            placeholder="+91 98765 43210"
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label>Email Address</Label>
                          <Input
                            type="email"
                            variant="secondary"
                            value={supportEmail}
                            onChange={(e) => setSupportEmail(e.target.value)}
                            placeholder="support@esportsapp.com"
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label>Instagram Username</Label>
                          <Input
                            variant="secondary"
                            value={supportInstagram}
                            onChange={(e) => setSupportInstagram(e.target.value)}
                            placeholder="esports_support"
                          />
                        </TextField>
                        <Button type="submit" variant="primary" fullWidth>
                          Save Support Settings
                        </Button>
                      </form>
                    </Card.Content>
                  </Card>
                </div>

                {/* Right Column: Registered Organisations */}
                <div className="lg:col-span-7">
                  <Card>
                    <Card.Header className="flex flex-row items-center justify-between gap-2">
                      <div>
                        <Card.Title>Registered Organisations</Card.Title>
                        <Card.Description>Active and suspended tenant portals.</Card.Description>
                      </div>
                      <Chip size="sm" variant="soft" color="accent">
                        {organisations.length} Total
                      </Chip>
                    </Card.Header>
                    <Card.Content className="space-y-3">
                      {legacyDataExists && (
                        <Alert status="warning">
                          <Alert.Indicator />
                          <Alert.Content>
                            <Alert.Title>Legacy Root-Level Data Detected</Alert.Title>
                            <Alert.Description>
                              Migrate legacy root data into an organisation using its Migrate button
                              below.
                            </Alert.Description>
                          </Alert.Content>
                        </Alert>
                      )}

                      {loading ? (
                        <div className="flex justify-center py-12">
                          <Spinner size="lg" />
                        </div>
                      ) : organisations.length === 0 ? (
                        <div className="py-12 text-center text-sm text-muted">
                          No organisations registered yet. Use the form on the left to add one.
                        </div>
                      ) : (
                        <div className="flex max-h-[820px] flex-col gap-3 overflow-y-auto pr-1">
                          {organisations.map((org) => {
                            const daysLeft = Math.ceil(
                              (org.subExpiry - Date.now()) / (1000 * 60 * 60 * 24)
                            );
                            const isExpired = daysLeft <= 0;
                            const isClosed = org.subClosed;
                            const statusColor = isClosed
                              ? 'danger'
                              : isExpired
                                ? 'warning'
                                : 'success';
                            const statusLabel = isClosed
                              ? 'Closed'
                              : isExpired
                                ? 'Expired'
                                : 'Active';

                            return (
                              <Card key={org.slug} variant="secondary">
                                <Card.Content className="space-y-3 p-4">
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                      <div className="text-base font-semibold text-foreground">
                                        {org.name}
                                      </div>
                                      <div className="text-xs text-muted">
                                        Slug: <span className="text-warning">/{org.slug}</span>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {org.masterMaintenance?.enabled && (
                                        <Chip size="sm" variant="soft" color="danger">
                                          Maintenance ON
                                        </Chip>
                                      )}
                                      {org.masterMarquee?.enabled && org.masterMarquee?.text && (
                                        <Chip size="sm" variant="soft" color="warning">
                                          Marquee Live
                                        </Chip>
                                      )}
                                      <Chip size="sm" variant="soft" color={statusColor}>
                                        {statusLabel}
                                      </Chip>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface p-2.5 text-xs">
                                    <div>
                                      <span className="block text-[10px] uppercase text-muted">
                                        Price
                                      </span>
                                      <strong className="text-foreground">₹{org.subPrice || 0}</strong>
                                    </div>
                                    <div>
                                      <span className="block text-[10px] uppercase text-muted">
                                        Expiry
                                      </span>
                                      <strong className="text-foreground">
                                        {new Date(org.subExpiry).toLocaleDateString()}
                                      </strong>
                                    </div>
                                    <div>
                                      <span className="block text-[10px] uppercase text-muted">
                                        Remaining
                                      </span>
                                      <strong
                                        className={
                                          daysLeft <= 3 || isClosed
                                            ? 'text-danger'
                                            : daysLeft <= 7
                                              ? 'text-warning'
                                              : 'text-success'
                                        }
                                      >
                                        {isClosed
                                          ? 'Suspended'
                                          : isExpired
                                            ? 'Expired'
                                            : `${daysLeft}d left`}
                                      </strong>
                                    </div>
                                  </div>

                                  {org.showSubMessage && org.subMessage && (
                                    <div className="rounded-xl bg-warning/10 px-3 py-2 text-xs text-warning">
                                      Notice: {org.subMessage}
                                    </div>
                                  )}

                                  <div className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2">
                                    <div>
                                      <span className="block text-[10px] uppercase text-muted">
                                        Initialization Code
                                      </span>
                                      <strong className="font-mono text-xs text-warning">
                                        {org.initCode || 'N/A'}
                                      </strong>
                                    </div>
                                    {org.initCode && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onPress={() => {
                                          navigator.clipboard.writeText(org.initCode || '');
                                          alert('Setup code copied!');
                                        }}
                                      >
                                        <Clipboard className="size-3.5" />
                                        Copy
                                      </Button>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <div className="flex flex-wrap gap-1.5">
                                      <a
                                        href={`/${org.slug}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="no-underline"
                                      >
                                        <Button size="sm" variant="secondary">
                                          User Panel <ExternalLink className="size-3" />
                                        </Button>
                                      </a>
                                      <a
                                        href={`/${org.slug}/admin`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="no-underline"
                                      >
                                        <Button size="sm" variant="tertiary">
                                          Admin Panel <ExternalLink className="size-3" />
                                        </Button>
                                      </a>
                                      <a
                                        href={`/${org.slug}/download`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="no-underline"
                                      >
                                        <Button size="sm" variant="ghost">
                                          Download Page <Download className="size-3" />
                                        </Button>
                                      </a>
                                      {legacyDataExists && (
                                        <Button
                                          size="sm"
                                          variant="danger-soft"
                                          onPress={() => handleMigrateLegacy(org.slug)}
                                        >
                                          <DatabaseBackup className="size-3.5" />
                                          Migrate Legacy
                                        </Button>
                                      )}
                                    </div>
                                    <div className="flex gap-1.5">
                                      <Button
                                        size="sm"
                                        variant="primary"
                                        onPress={() => handleEditSelect(org)}
                                      >
                                        <Pencil className="size-3.5" />
                                        Edit
                                      </Button>
                                      <Button
                                        isIconOnly
                                        size="sm"
                                        variant="danger-soft"
                                        aria-label={`Delete ${org.name}`}
                                        onPress={() => handleDeleteOrg(org.slug)}
                                      >
                                        <Trash2 className="size-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                </Card.Content>
                              </Card>
                            );
                          })}
                        </div>
                      )}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB: APP DOWNLOADS & UPDATES ─────────────── */}
          {activeTab === 'appDownloads' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  App Download &amp; In-Game Update URLs
                </h1>
                <p className="text-sm text-muted">
                  Control the APK / App download link and in-game Update Now URL for every organisation page (<code>/{'{org}'}/download</code>).
                </p>
              </div>

              {appDownloadsFeedback && (
                <Alert status={appDownloadsFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{appDownloadsFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <Download className="size-4 text-warning" />
                    Bulk Apply Download / Update URL
                  </Card.Title>
                  <Card.Description>
                    Push one APK or Play Store link to selected or all organisations at once.
                  </Card.Description>
                </Card.Header>
                <Card.Content className="space-y-4">
                  <OrgTargetSelector
                    organisations={organisations}
                    mode={bulkDownloadTargetMode}
                    onModeChange={setBulkDownloadTargetMode}
                    selectedSlugs={bulkDownloadSelectedOrgs}
                    onSelectedChange={setBulkDownloadSelectedOrgs}
                    label="Target Organisations"
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-8">
                      <TextField fullWidth>
                        <Label>Download &amp; In-Game Update URL</Label>
                        <Input
                          variant="secondary"
                          type="url"
                          value={bulkDownloadUrl}
                          onChange={(e) => setBulkDownloadUrl(e.target.value)}
                          placeholder="https://github.com/.../app-release.apk or Play Store link"
                        />
                      </TextField>
                    </div>
                    <div className="sm:col-span-4">
                      <TextField fullWidth>
                        <Label>App Version (Optional)</Label>
                        <Input
                          variant="secondary"
                          value={bulkDownloadVersion}
                          onChange={(e) => setBulkDownloadVersion(e.target.value)}
                          placeholder="e.g. 2.0.0"
                        />
                      </TextField>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      isDisabled={appDownloadsSaving}
                      onPress={async () => {
                        const targets = resolveTargetSlugs(
                          bulkDownloadTargetMode,
                          bulkDownloadSelectedOrgs
                        );
                        if (targets.length === 0) {
                          setAppDownloadsFeedback({
                            status: 'danger',
                            text: 'Select at least one organisation.',
                          });
                          return;
                        }
                        if (!bulkDownloadUrl.trim()) {
                          setAppDownloadsFeedback({
                            status: 'danger',
                            text: 'Enter a download URL first.',
                          });
                          return;
                        }
                        setAppDownloadsSaving(true);
                        setAppDownloadsFeedback(null);
                        try {
                          const cleanUrl = bulkDownloadUrl.trim();
                          const cleanVer = bulkDownloadVersion.trim();
                          const updates: Record<string, any> = {};
                          targets.forEach((s) => {
                            updates[`organisations/${s}/appDownloadUrl`] = cleanUrl;
                            updates[`orgs/${s}/settings/updateConfig/appLink`] = cleanUrl;
                            if (cleanVer) {
                              updates[`organisations/${s}/appUpdateVersion`] = cleanVer;
                              updates[`orgs/${s}/settings/updateConfig/appVersion`] = cleanVer;
                            }
                          });
                          await update(ref(db), updates);
                          setAppDownloadsFeedback({
                            status: 'success',
                            text: `Download & update URL updated for ${targets.length} organisation(s).`,
                          });
                        } catch (err: any) {
                          setAppDownloadsFeedback({
                            status: 'danger',
                            text: err?.message || 'Failed to update URLs.',
                          });
                        } finally {
                          setAppDownloadsSaving(false);
                        }
                      }}
                    >
                      {appDownloadsSaving ? <Spinner size="sm" color="current" /> : <Download className="size-4" />}
                      Apply URL to Target Orgs
                    </Button>
                  </div>
                </Card.Content>
              </Card>

              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <Building2 className="size-4 text-accent" />
                    Per-Organisation Download Pages &amp; Links ({organisations.length})
                  </Card.Title>
                  <Card.Description>
                    Edit each organisation&apos;s APK link, version, force-update lock, or copy its public download page link.
                  </Card.Description>
                </Card.Header>
                <Card.Content className="space-y-3">
                  {organisations.map((o) => {
                    const draft = orgDownloadDrafts[o.slug] || {
                      url: o.appDownloadUrl || '',
                      version: o.appUpdateVersion || '',
                      forceUpdate: Boolean(o.masterUpdateForce),
                    };
                    const pagePath = `/${o.slug}/download`;
                    return (
                      <div
                        key={o.slug}
                        className="space-y-3 rounded-2xl bg-surface-secondary p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-foreground">{o.name}</div>
                            <div className="text-xs text-muted">
                              Download page:{' '}
                              <a
                                href={pagePath}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-warning hover:underline"
                              >
                                {pagePath}
                              </a>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="tertiary"
                              onPress={() => {
                                const fullUrl = `${window.location.origin}${pagePath}`;
                                navigator.clipboard?.writeText(fullUrl);
                                setAppDownloadsFeedback({
                                  status: 'success',
                                  text: `Copied ${fullUrl}`,
                                });
                              }}
                            >
                              <Copy className="size-3.5" />
                              Copy Link
                            </Button>
                            <a
                              href={pagePath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="no-underline"
                            >
                              <Button size="sm" variant="secondary">
                                Open Page <ExternalLink className="size-3" />
                              </Button>
                            </a>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-7">
                            <Input
                              variant="secondary"
                              type="url"
                              value={draft.url}
                              onChange={(e) =>
                                setOrgDownloadDrafts((prev) => ({
                                  ...prev,
                                  [o.slug]: { ...draft, url: e.target.value },
                                }))
                              }
                              placeholder="https://.../org-app.apk"
                              aria-label={`${o.name} download URL`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Input
                              variant="secondary"
                              value={draft.version}
                              onChange={(e) =>
                                setOrgDownloadDrafts((prev) => ({
                                  ...prev,
                                  [o.slug]: { ...draft, version: e.target.value },
                                }))
                              }
                              placeholder="Version"
                              aria-label={`${o.name} version`}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 sm:col-span-3">
                            <Switch
                              isSelected={draft.forceUpdate}
                              onChange={(val) =>
                                setOrgDownloadDrafts((prev) => ({
                                  ...prev,
                                  [o.slug]: { ...draft, forceUpdate: val },
                                }))
                              }
                              aria-label={`Force in-game update for ${o.name}`}
                            >
                              <Switch.Content>
                                <Switch.Control>
                                  <Switch.Thumb />
                                </Switch.Control>
                                <Label className="text-xs">Force Update</Label>
                              </Switch.Content>
                            </Switch>
                            <Button
                              size="sm"
                              variant="primary"
                              onPress={async () => {
                                setAppDownloadsFeedback(null);
                                try {
                                  const cleanUrl = draft.url.trim();
                                  const cleanVer = draft.version.trim();
                                  const updates: Record<string, any> = {
                                    [`organisations/${o.slug}/appDownloadUrl`]: cleanUrl || null,
                                    [`organisations/${o.slug}/appUpdateVersion`]: cleanVer || null,
                                    [`organisations/${o.slug}/masterUpdateForce`]: draft.forceUpdate,
                                  };
                                  if (cleanUrl) {
                                    updates[`orgs/${o.slug}/settings/updateConfig/appLink`] = cleanUrl;
                                  }
                                  if (cleanVer) {
                                    updates[`orgs/${o.slug}/settings/updateConfig/appVersion`] = cleanVer;
                                  }
                                  await update(ref(db), updates);
                                  setAppDownloadsFeedback({
                                    status: 'success',
                                    text: `Saved download & update config for ${o.name}.`,
                                  });
                                } catch (err: any) {
                                  setAppDownloadsFeedback({
                                    status: 'danger',
                                    text: err?.message || `Failed to save ${o.name}.`,
                                  });
                                }
                              }}
                            >
                              Save
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </Card.Content>
              </Card>
            </div>
          )}

          {/* ─────────────── TAB: CASHFREE GATEWAY & SETTLEMENTS ─────────────── */}
          {activeTab === 'cashfree' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-foreground">
                    Cashfree Gateway &amp; EOD Settlements
                  </h1>
                  <p className="text-sm text-muted">
                    Control which organisations can use Cashfree (centralized Master account, max ₹1,999/order, fees absorbed) and track daily collections.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    isDisabled={cashfreeStatus.checking}
                    onPress={async () => {
                      setCashfreeStatus({ checked: false, checking: true });
                      try {
                        const resp = await fetch('/api/cashfree?action=status');
                        const data = await resp.json();
                        setCashfreeStatus({
                          checked: true,
                          checking: false,
                          configured: Boolean(data?.configured),
                          env: String(data?.env || 'sandbox'),
                          firebaseConfigured: Boolean(data?.firebaseConfigured),
                        });
                      } catch (err: any) {
                        setCashfreeStatus({
                          checked: true,
                          checking: false,
                          error: err?.message || 'Failed to reach /api/cashfree.',
                        });
                      }
                    }}
                  >
                    {cashfreeStatus.checking ? 'Checking...' : 'Check Gateway Status'}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    isDisabled={cashfreeLoadingSettlements}
                    onPress={async () => {
                      setCashfreeLoadingSettlements(true);
                      setCashfreeFeedback(null);
                      try {
                        const nextMap: Record<
                          string,
                          Array<{ dateKey: string; totalAmount: number; orderCount: number; settled?: boolean }>
                        > = {};
                        await Promise.all(
                          organisations.map(async (o) => {
                            if (o.slug === 'demo') return;
                            const snap = await get(ref(db, `orgs/${o.slug}/cashfreeDaily`));
                            if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
                              const rows = Object.entries(snap.val())
                                .filter(([, v]) => Boolean(v && typeof v === 'object'))
                                .map(([dateKey, v]: [string, any]) => ({
                                  dateKey,
                                  totalAmount: Number(v.totalAmount) || 0,
                                  orderCount: Number(v.orderCount) || 0,
                                  settled: Boolean(v.settled),
                                }))
                                .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
                              nextMap[o.slug] = rows;
                            }
                          })
                        );
                        setCashfreeDailyByOrg(nextMap);
                        setCashfreeFeedback({
                          status: 'success',
                          text: 'Refreshed Cashfree daily settlement totals.',
                        });
                      } catch (err: any) {
                        setCashfreeFeedback({
                          status: 'danger',
                          text: err?.message || 'Failed to load daily totals.',
                        });
                      } finally {
                        setCashfreeLoadingSettlements(false);
                      }
                    }}
                  >
                    {cashfreeLoadingSettlements ? 'Loading...' : 'Refresh Daily Totals'}
                  </Button>
                </div>
              </div>

              {cashfreeFeedback && (
                <Alert status={cashfreeFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{cashfreeFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              {cashfreeStatus.checked && (
                <Card variant="secondary">
                  <Card.Content className="flex flex-wrap items-center gap-3 p-3.5 text-xs">
                    {cashfreeStatus.error ? (
                      <span className="text-danger">{cashfreeStatus.error}</span>
                    ) : (
                      <>
                        <Chip
                          size="sm"
                          variant="soft"
                          color={cashfreeStatus.configured ? 'success' : 'danger'}
                        >
                          Cashfree Keys: {cashfreeStatus.configured ? 'Connected' : 'Missing'}
                        </Chip>
                        <Chip size="sm" variant="soft" color="warning">
                          Mode: {(cashfreeStatus.env || 'sandbox').toUpperCase()}
                        </Chip>
                        <Chip
                          size="sm"
                          variant="soft"
                          color={cashfreeStatus.firebaseConfigured ? 'success' : 'danger'}
                        >
                          Firebase Admin: {cashfreeStatus.firebaseConfigured ? 'Connected' : 'Missing'}
                        </Chip>
                      </>
                    )}
                  </Card.Content>
                </Card>
              )}

              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <CreditCard className="size-4 text-accent" />
                    Per-Organisation Cashfree Access &amp; Settlements
                  </Card.Title>
                  <Card.Description>
                    Locking Cashfree forces an organisation back to Manual QR immediately.
                  </Card.Description>
                </Card.Header>
                <Card.Content className="space-y-3">
                  {organisations.map((o) => {
                    const isAllowed = o.masterCashfreeEnabled !== false;
                    const dailyRows = cashfreeDailyByOrg[o.slug] || [];
                    const unsettledSum = dailyRows
                      .filter((r) => !r.settled)
                      .reduce((sum, r) => sum + r.totalAmount, 0);
                    return (
                      <div key={o.slug} className="space-y-3 rounded-2xl bg-surface-secondary p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2 font-semibold text-foreground">
                              {o.name}
                              <Chip
                                size="sm"
                                variant="soft"
                                color={isAllowed ? 'success' : 'danger'}
                              >
                                {isAllowed ? 'Allowed' : 'Locked'}
                              </Chip>
                            </div>
                            <div className="text-xs text-muted">
                              Slug: /{o.slug}
                              {dailyRows.length > 0 && (
                                <>
                                  {' · '}Unsettled:{' '}
                                  <strong className="text-warning">₹{unsettledSum.toFixed(2)}</strong>
                                </>
                              )}
                            </div>
                          </div>
                          <Switch
                            isSelected={isAllowed}
                            onChange={async (val) => {
                              setCashfreeFeedback(null);
                              try {
                                const updates: Record<string, any> = {
                                  [`organisations/${o.slug}/masterCashfreeEnabled`]: val,
                                };
                                if (!val) {
                                  updates[`orgs/${o.slug}/settings/paymentMode`] = 'manual_qr';
                                }
                                await update(ref(db), updates);
                                setCashfreeFeedback({
                                  status: 'success',
                                  text: val
                                    ? `Cashfree enabled for ${o.name}.`
                                    : `Cashfree locked for ${o.name} (switched to Manual QR).`,
                                });
                              } catch (err: any) {
                                setCashfreeFeedback({
                                  status: 'danger',
                                  text: err?.message || 'Failed to update Cashfree access.',
                                });
                              }
                            }}
                            aria-label={`Allow Cashfree for ${o.name}`}
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                              <Label className="text-xs">Allow Cashfree</Label>
                            </Switch.Content>
                          </Switch>
                        </div>

                        {dailyRows.length > 0 && (
                          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                            {dailyRows.slice(0, 7).map((row) => (
                              <div
                                key={row.dateKey}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-xs"
                              >
                                <span className="font-mono text-muted">{row.dateKey}</span>
                                <span className="text-foreground">
                                  <strong>₹{row.totalAmount.toFixed(2)}</strong> ({row.orderCount} orders)
                                </span>
                                {row.settled ? (
                                  <Chip size="sm" variant="soft" color="success">
                                    Settled
                                  </Chip>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    onPress={async () => {
                                      try {
                                        await update(
                                          ref(db, `orgs/${o.slug}/cashfreeDaily/${row.dateKey}`),
                                          { settled: true, settledAt: Date.now() }
                                        );
                                        setCashfreeDailyByOrg((prev) => ({
                                          ...prev,
                                          [o.slug]: (prev[o.slug] || []).map((item) =>
                                            item.dateKey === row.dateKey
                                              ? { ...item, settled: true }
                                              : item
                                          ),
                                        }));
                                      } catch (err: any) {
                                        setCashfreeFeedback({
                                          status: 'danger',
                                          text: err?.message || 'Failed to mark settled.',
                                        });
                                      }
                                    }}
                                  >
                                    Mark Settled
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </Card.Content>
              </Card>
            </div>
          )}

          {/* ─────────────── TAB 2: MESSAGE BROADCAST ─────────────── */}
          {activeTab === 'broadcast' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-foreground">
                    Message Broadcast
                  </h1>
                  <p className="text-sm text-muted">
                    Send announcements directly to Organisation Admins or broadcast alerts to Org
                    Users across all or checkbox-selected organisations.
                  </p>
                </div>

                <Tabs
                  selectedKey={broadcastAudience}
                  onSelectionChange={(k) => {
                    setBroadcastAudience(String(k) as 'admins' | 'users');
                    setBroadcastFeedback(null);
                  }}
                >
                  <Tabs.ListContainer>
                    <Tabs.List aria-label="Broadcast audience">
                      <Tabs.Tab id="admins">
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <ShieldCheck className="size-4" />
                          Org Admins
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                      <Tabs.Tab id="users">
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <Users className="size-4" />
                          Org Users
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                    </Tabs.List>
                  </Tabs.ListContainer>
                </Tabs>
              </div>

              {broadcastFeedback && (
                <Alert status={broadcastFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{broadcastFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        {broadcastAudience === 'admins' ? (
                          <Megaphone className="size-4 text-warning" />
                        ) : (
                          <Bell className="size-4 text-accent" />
                        )}
                        {broadcastAudience === 'admins'
                          ? 'Broadcast Message to Admins'
                          : 'Broadcast Notification to Org Users'}
                      </Card.Title>
                      <Card.Description>
                        {broadcastAudience === 'admins'
                          ? 'Appears in targeted admin portals under Host Notices (and optionally Support Chat).'
                          : 'Appears inside targeted players’ Notification feed with a Platform Broadcast badge.'}
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleSendBroadcast} className="space-y-4">
                        <OrgTargetSelector
                          organisations={organisations}
                          mode={broadcastTargetMode}
                          onModeChange={setBroadcastTargetMode}
                          selectedSlugs={broadcastSelectedOrgs}
                          onSelectedChange={setBroadcastSelectedOrgs}
                          label={
                            broadcastAudience === 'admins'
                              ? 'Target Admin Organisations'
                              : 'Target Player Organisations'
                          }
                        />

                        {broadcastAudience === 'admins' && (
                          <div className="space-y-1.5">
                            <Label>Notice Priority</Label>
                            <Tabs
                              selectedKey={adminPriority}
                              onSelectionChange={(k) =>
                                setAdminPriority(String(k) as 'info' | 'important' | 'urgent')
                              }
                            >
                              <Tabs.ListContainer>
                                <Tabs.List aria-label="Admin broadcast priority">
                                  <Tabs.Tab id="info">
                                    <span>Info</span>
                                    <Tabs.Indicator />
                                  </Tabs.Tab>
                                  <Tabs.Tab id="important">
                                    <span>Important</span>
                                    <Tabs.Indicator />
                                  </Tabs.Tab>
                                  <Tabs.Tab id="urgent">
                                    <span>Urgent</span>
                                    <Tabs.Indicator />
                                  </Tabs.Tab>
                                </Tabs.List>
                              </Tabs.ListContainer>
                            </Tabs>
                          </div>
                        )}

                        <TextField isRequired={broadcastAudience === 'users'} fullWidth>
                          <Label>
                            {broadcastAudience === 'admins'
                              ? 'Notice Title (Optional)'
                              : 'Notification Title'}
                          </Label>
                          <Input
                            variant="secondary"
                            value={broadcastTitle}
                            onChange={(e) => setBroadcastTitle(e.target.value)}
                            placeholder={
                              broadcastAudience === 'admins'
                                ? 'e.g. Server Upgrade Notice'
                                : 'e.g. Weekend Mega Cup Live!'
                            }
                          />
                        </TextField>

                        <TextField isRequired fullWidth>
                          <Label>Message Details</Label>
                          <TextArea
                            variant="secondary"
                            rows={4}
                            value={broadcastMessage}
                            onChange={(e) => setBroadcastMessage(e.target.value)}
                            placeholder="Write your broadcast message here..."
                          />
                        </TextField>

                        {broadcastAudience === 'admins' ? (
                          <Card variant="secondary">
                            <Card.Content className="flex flex-row items-center justify-between gap-3 p-3.5">
                              <div>
                                <div className="text-sm font-medium text-foreground">
                                  Also Post in Host Support Chat
                                </div>
                                <div className="text-xs text-muted">
                                  Lights up unread badge on each admin’s Support button
                                </div>
                              </div>
                              <Switch
                                isSelected={alsoSendToSupportChat}
                                onChange={setAlsoSendToSupportChat}
                                aria-label="Also post in host support chat"
                              >
                                <Switch.Content>
                                  <Switch.Control>
                                    <Switch.Thumb />
                                  </Switch.Control>
                                </Switch.Content>
                              </Switch>
                            </Card.Content>
                          </Card>
                        ) : (
                          <>
                            <TextField fullWidth>
                              <Label>Banner Image URL (Optional)</Label>
                              <Input
                                variant="secondary"
                                value={userNotifImageUrl}
                                onChange={(e) => setUserNotifImageUrl(e.target.value)}
                                placeholder="https://..."
                              />
                            </TextField>

                            <div className="space-y-1.5">
                              <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                                <Upload className="size-3.5 text-muted" />
                                Or Upload Banner File
                              </label>
                              <input
                                ref={userNotifFileRef}
                                type="file"
                                accept="image/*"
                                onChange={(e) => setUserNotifImageFile(e.target.files?.[0] || null)}
                                className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                              />
                            </div>
                          </>
                        )}

                        <Button
                          type="submit"
                          variant="primary"
                          fullWidth
                          isDisabled={broadcastSending}
                        >
                          {broadcastSending ? <Spinner size="sm" color="current" /> : <Send className="size-4" />}
                          {broadcastSending
                            ? 'Sending Broadcast...'
                            : broadcastAudience === 'admins'
                              ? 'Send Message to Admins'
                              : 'Send Broadcast to Org Users'}
                        </Button>
                      </form>
                    </Card.Content>
                  </Card>
                </div>

                {/* Broadcast History */}
                <div className="lg:col-span-6 space-y-6">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <Smartphone className="size-4 text-accent" />
                        Mobile App &amp; Web Push (FCM + PWABuilder)
                      </Card.Title>
                      <Card.Description>
                        Configure your Firebase Web Push VAPID public key and check Vercel FCM server delivery status.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="space-y-3">
                      <TextField fullWidth>
                        <Label>Firebase Web Push Certificate (VAPID Public Key)</Label>
                        <Input
                          variant="secondary"
                          value={pushVapidInput}
                          onChange={(e) => setPushVapidInput(e.target.value)}
                          placeholder="Paste VAPID public key from Firebase Console -> Cloud Messaging"
                        />
                      </TextField>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          isDisabled={pushConfigSaving}
                          onPress={async () => {
                            setPushConfigSaving(true);
                            setBroadcastFeedback(null);
                            try {
                              await set(
                                ref(db, 'masterLibrary/pushConfig/vapidKey'),
                                pushVapidInput.trim() || null
                              );
                              clearCachedVapidKey();
                              setBroadcastFeedback({
                                status: 'success',
                                text: pushVapidInput.trim()
                                  ? 'Firebase VAPID public key saved for all organisations.'
                                  : 'Firebase VAPID public key cleared.',
                              });
                            } catch (err: any) {
                              setBroadcastFeedback({
                                status: 'danger',
                                text: err?.message || 'Failed to save VAPID key.',
                              });
                            } finally {
                              setPushConfigSaving(false);
                            }
                          }}
                        >
                          {pushConfigSaving ? 'Saving...' : 'Save VAPID Key'}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          isDisabled={pushServerStatus.checking}
                          onPress={async () => {
                            setPushServerStatus({ checked: false, checking: true });
                            try {
                              const resp = await fetch('/api/push?action=status');
                              const data = await resp.json();
                              setPushServerStatus({
                                checked: true,
                                checking: false,
                                configured: Boolean(data?.configured),
                                hasVapidKey: Boolean(data?.hasVapidKey),
                              });
                            } catch (err: any) {
                              setPushServerStatus({
                                checked: true,
                                checking: false,
                                error: err?.message || 'Failed to check push server.',
                              });
                            }
                          }}
                        >
                          {pushServerStatus.checking ? 'Checking...' : 'Check Server Status'}
                        </Button>
                      </div>
                      {pushServerStatus.checked && (
                        <div className="rounded-xl bg-surface-secondary px-3 py-2 text-xs text-muted">
                          {pushServerStatus.error ? (
                            <span className="text-danger">{pushServerStatus.error}</span>
                          ) : (
                            <span>
                              FCM Service Account:{' '}
                              <strong className={pushServerStatus.configured ? 'text-success' : 'text-warning'}>
                                {pushServerStatus.configured ? 'Connected' : 'Missing FIREBASE_SERVICE_ACCOUNT_JSON on Vercel'}
                              </strong>
                              {' · '}VAPID Key:{' '}
                              <strong className={pushServerStatus.hasVapidKey || pushVapidInput.trim() ? 'text-success' : 'text-warning'}>
                                {pushServerStatus.hasVapidKey || pushVapidInput.trim() ? 'Ready' : 'Not set'}
                              </strong>
                            </span>
                          )}
                        </div>
                      )}
                    </Card.Content>
                  </Card>

                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <History className="size-4 text-accent" />
                        Broadcast History Logs
                      </Card.Title>
                      <Card.Description>
                        Recent messages delivered to admins and org users.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      {broadcastLogs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                          <History className="size-7" />
                          <p className="text-sm">No master broadcasts sent yet.</p>
                        </div>
                      ) : (
                        <Table variant="secondary">
                          <Table.ScrollContainer className="max-h-[520px]">
                            <Table.Content aria-label="Master broadcast history">
                              <Table.Header>
                                <Table.Column>Target</Table.Column>
                                <Table.Column isRowHeader>Title &amp; Message</Table.Column>
                                <Table.Column>Orgs</Table.Column>
                                <Table.Column className="text-right">Action</Table.Column>
                              </Table.Header>
                              <Table.Body>
                                {broadcastLogs.map((log) => (
                                  <Table.Row key={log.id}>
                                    <Table.Cell>
                                      <Chip
                                        size="sm"
                                        variant="soft"
                                        color={log.audience === 'admins' ? 'warning' : 'accent'}
                                      >
                                        {log.audience === 'admins' ? 'Admins' : 'Users'}
                                      </Chip>
                                    </Table.Cell>
                                    <Table.Cell>
                                      <div className="max-w-[220px]">
                                        <div className="truncate text-xs font-semibold text-foreground">
                                          {log.title}
                                        </div>
                                        <div
                                          className="truncate text-[11px] text-muted"
                                          title={log.message}
                                        >
                                          {log.message}
                                        </div>
                                      </div>
                                    </Table.Cell>
                                    <Table.Cell className="whitespace-nowrap text-xs text-muted">
                                      {log.allOrgs ? `All (${log.orgCount})` : `${log.orgCount} orgs`}
                                    </Table.Cell>
                                    <Table.Cell className="text-right">
                                      <Button
                                        isIconOnly
                                        size="sm"
                                        variant="danger-soft"
                                        aria-label="Delete broadcast log"
                                        onPress={() => handleDeleteBroadcastLog(log.id)}
                                      >
                                        <Trash2 className="size-3.5" />
                                      </Button>
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Content>
                          </Table.ScrollContainer>
                        </Table>
                      )}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB 3: CUSTOM MAINTENANCE MODE ─────────────── */}
          {activeTab === 'maintenance' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Host Custom Maintenance Mode
                </h1>
                <p className="text-sm text-muted">
                  Enable a custom maintenance lock screen for selected or all organisations’ users.
                  Org admins cannot override this setting.
                </p>
              </div>

              {maintFeedback && (
                <Alert status={maintFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{maintFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <Wrench className="size-4 text-warning" />
                        Configure Custom Maintenance Lock
                      </Card.Title>
                      <Card.Description>
                        Shown full-screen to players on targeted organisations while active.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="space-y-4">
                      <OrgTargetSelector
                        organisations={organisations}
                        mode={maintTargetMode}
                        onModeChange={setMaintTargetMode}
                        selectedSlugs={maintSelectedOrgs}
                        onSelectedChange={setMaintSelectedOrgs}
                        label="Apply To Organisations"
                      />

                      <RichMaintenanceEditor
                        template={maintTemplate}
                        title={maintTitle}
                        description={maintDescription}
                        endTime={maintEndTime}
                        onChange={(next) => {
                          setMaintTemplate(next.template);
                          setMaintTitle(next.title);
                          setMaintDescription(next.description);
                          setMaintEndTime(next.endTime);
                        }}
                      />

                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <Button
                          type="button"
                          variant="primary"
                          className="flex-1"
                          isDisabled={maintSaving}
                          onPress={() => handleApplyMaintenance(true)}
                        >
                          {maintSaving ? (
                            <Spinner size="sm" color="current" />
                          ) : (
                            <Wrench className="size-4" />
                          )}
                          Enable Custom Maintenance
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="flex-1"
                          isDisabled={maintSaving}
                          onPress={() => handleApplyMaintenance(false)}
                        >
                          Turn Off Maintenance
                        </Button>
                      </div>
                    </Card.Content>
                  </Card>
                </div>

                {/* Live Org Maintenance Status */}
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header className="flex flex-row items-center justify-between gap-2">
                      <div>
                        <Card.Title>Organisation Maintenance Status</Card.Title>
                        <Card.Description>
                          Quick toggle or inspect custom maintenance per organisation.
                        </Card.Description>
                      </div>
                      <Chip
                        size="sm"
                        variant="soft"
                        color={maintenanceCount > 0 ? 'danger' : 'success'}
                      >
                        {maintenanceCount} Active
                      </Chip>
                    </Card.Header>
                    <Card.Content className="space-y-2.5">
                      {organisations.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted">No organisations yet.</p>
                      ) : (
                        <div className="flex max-h-[540px] flex-col gap-2.5 overflow-y-auto pr-1">
                          {organisations.map((org) => {
                            const isEnabled = Boolean(org.masterMaintenance?.enabled);
                            return (
                              <Card key={org.slug} variant="secondary">
                                <Card.Content className="space-y-2 p-3.5">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-semibold text-foreground">
                                          {org.name}
                                        </span>
                                        <Chip
                                          size="sm"
                                          variant="soft"
                                          color={isEnabled ? 'danger' : 'success'}
                                        >
                                          {isEnabled ? 'Maintenance LIVE' : 'Online'}
                                        </Chip>
                                      </div>
                                      <span className="text-xs text-muted">/{org.slug}</span>
                                    </div>
                                    <Switch
                                      isSelected={isEnabled}
                                      onChange={(checked) =>
                                        handleToggleSingleOrgMaintenance(org, checked)
                                      }
                                      aria-label={`Toggle maintenance for ${org.name}`}
                                    >
                                      <Switch.Content>
                                        <Switch.Control>
                                          <Switch.Thumb />
                                        </Switch.Control>
                                      </Switch.Content>
                                    </Switch>
                                  </div>

                                  {isEnabled && org.masterMaintenance && (
                                    <div className="rounded-xl bg-danger/10 p-2.5 text-xs">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-semibold text-danger-soft-foreground">
                                          {org.masterMaintenance.title || 'Scheduled Maintenance'}
                                        </span>
                                        <Chip size="sm" variant="soft" color="warning">
                                          {getMaintenanceTemplate(org.masterMaintenance.template).label}
                                        </Chip>
                                      </div>
                                      {org.masterMaintenance.endTime && (
                                        <div className="mt-1 text-[11px] font-medium text-warning">
                                          Comeback:{' '}
                                          {new Date(
                                            parseMaintenanceEndTime(org.masterMaintenance.endTime) || 0
                                          ).toLocaleString()}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </Card.Content>
                              </Card>
                            );
                          })}
                        </div>
                      )}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB 4: 1ST PRIORITY MARQUEE BROADCAST ─────────────── */}
          {activeTab === 'marquee' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  1st-Priority Marquee Broadcast
                </h1>
                <p className="text-sm text-muted">
                  Publish high-priority scrolling marquee text to selected or all organisations. Always
                  renders first before any org admin announcement.
                </p>
              </div>

              {marqueeFeedback && (
                <Alert status={marqueeFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{marqueeFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <Sparkles className="size-4 text-warning" />
                        Compose Priority Marquee
                      </Card.Title>
                      <Card.Description>
                        Appears flush above the Home promotional banner with 1st priority ordering.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="space-y-4">
                      <OrgTargetSelector
                        organisations={organisations}
                        mode={marqueeTargetMode}
                        onModeChange={setMarqueeTargetMode}
                        selectedSlugs={marqueeSelectedOrgs}
                        onSelectedChange={setMarqueeSelectedOrgs}
                        label="Target Organisations"
                      />

                      <TextField isRequired fullWidth>
                        <Label>Priority Marquee Text</Label>
                        <TextArea
                          variant="secondary"
                          rows={3}
                          value={marqueeText}
                          onChange={(e) => setMarqueeText(e.target.value)}
                          placeholder="e.g. Grand Tournament Series registrations close tonight at 9 PM!"
                        />
                      </TextField>

                      {/* Visual Preview */}
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-muted">Player Home Strip Preview</span>
                        <div className="flex items-center gap-2 overflow-hidden bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 px-3 py-2 text-xs font-bold text-slate-950">
                          <Megaphone className="size-3.5 shrink-0" />
                          <span className="truncate">
                            {marqueeText.trim() || 'Your 1st-priority host broadcast text appears here first'}
                          </span>
                          <span className="shrink-0 font-normal opacity-75">
                            • Org Announcement
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2.5 pt-1">
                        <Button
                          type="button"
                          variant="primary"
                          className="flex-1"
                          isDisabled={marqueeSaving}
                          onPress={() => handleApplyMarquee(true)}
                        >
                          {marqueeSaving ? (
                            <Spinner size="sm" color="current" />
                          ) : (
                            <Radio className="size-4" />
                          )}
                          Publish 1st Priority Marquee
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="flex-1"
                          isDisabled={marqueeSaving}
                          onPress={() => handleApplyMarquee(false)}
                        >
                          Clear Marquee
                        </Button>
                      </div>
                    </Card.Content>
                  </Card>
                </div>

                {/* Live Org Marquee Status */}
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header className="flex flex-row items-center justify-between gap-2">
                      <div>
                        <Card.Title>Organisation Marquee Status</Card.Title>
                        <Card.Description>
                          Inspect or toggle 1st-priority host marquees per organisation.
                        </Card.Description>
                      </div>
                      <Chip
                        size="sm"
                        variant="soft"
                        color={marqueeActiveCount > 0 ? 'warning' : 'default'}
                      >
                        {marqueeActiveCount} Live
                      </Chip>
                    </Card.Header>
                    <Card.Content className="space-y-2.5">
                      {organisations.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted">No organisations yet.</p>
                      ) : (
                        <div className="flex max-h-[540px] flex-col gap-2.5 overflow-y-auto pr-1">
                          {organisations.map((org) => {
                            const isLive = Boolean(
                              org.masterMarquee?.enabled && org.masterMarquee?.text?.trim()
                            );
                            return (
                              <Card key={org.slug} variant="secondary">
                                <Card.Content className="space-y-2 p-3.5">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-semibold text-foreground">
                                          {org.name}
                                        </span>
                                        <Chip
                                          size="sm"
                                          variant="soft"
                                          color={isLive ? 'warning' : 'default'}
                                        >
                                          {isLive ? '1st Priority Live' : 'Inactive'}
                                        </Chip>
                                      </div>
                                      <span className="text-xs text-muted">/{org.slug}</span>
                                    </div>
                                    <Switch
                                      isSelected={isLive}
                                      onChange={(checked) =>
                                        handleToggleSingleOrgMarquee(org, checked)
                                      }
                                      aria-label={`Toggle marquee for ${org.name}`}
                                    >
                                      <Switch.Content>
                                        <Switch.Control>
                                          <Switch.Thumb />
                                        </Switch.Control>
                                      </Switch.Content>
                                    </Switch>
                                  </div>

                                  {isLive && org.masterMarquee?.text && (
                                    <div className="rounded-xl bg-warning/10 p-2.5 text-xs text-warning">
                                      {org.masterMarquee.text}
                                    </div>
                                  )}
                                </Card.Content>
                              </Card>
                            );
                          })}
                        </div>
                      )}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB 5: ANTI-SPAM & OTP CONTROLS ─────────────── */}
          {activeTab === 'antiSpam' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Anti-Spam Abusing &amp; OTP Methods
                </h1>
                <p className="text-sm text-muted">
                  Sticky-disable Anti-Spam Abusing so admins cannot enable it, and control which OTP
                  verification methods are available platform-wide.
                </p>
              </div>

              {antiSpamFeedback && (
                <Alert status={antiSpamFeedback.status}>
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{antiSpamFeedback.text}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-6">
                  {/* Master OTP Methods Switchboard */}
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <Smartphone className="size-4 text-accent" />
                        OTP Verification Methods
                      </Card.Title>
                      <Card.Description>
                        Enable or disable individual mobile verification options across all portals.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="space-y-3">
                      {OTP_METHOD_META.map((method) => {
                        const isEnabled = masterOtpMethods[method.key];
                        return (
                          <Card key={method.key} variant="secondary">
                            <Card.Content className="flex flex-row items-center justify-between gap-3 p-3.5">
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                                  <span>{method.label}</span>
                                  <Chip
                                    size="sm"
                                    variant="soft"
                                    color={method.implementedNow ? 'success' : 'warning'}
                                  >
                                    {method.implementedNow ? 'TextBee Live' : 'Coming Soon'}
                                  </Chip>
                                  <Chip
                                    size="sm"
                                    variant="soft"
                                    color={isEnabled ? 'accent' : 'default'}
                                  >
                                    {isEnabled ? 'Enabled' : 'Disabled'}
                                  </Chip>
                                </div>
                                <p className="text-xs text-muted">{method.subtitle}</p>
                              </div>
                              <Switch
                                isSelected={isEnabled}
                                onChange={(checked) => handleToggleOtpMethod(method.key, checked)}
                                aria-label={`Toggle ${method.label}`}
                              >
                                <Switch.Content>
                                  <Switch.Control>
                                    <Switch.Thumb />
                                  </Switch.Control>
                                </Switch.Content>
                              </Switch>
                            </Card.Content>
                          </Card>
                        );
                      })}

                      <div className="space-y-2 rounded-2xl bg-surface-secondary/60 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-foreground">
                              TextBee Jio SIM Gateway Status
                            </div>
                            <div className="text-[11px] text-muted">
                              Verifies whether TEXTBEE_API_KEY is set on your Vercel server.
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            isDisabled={gatewayStatus.checking}
                            onPress={handleCheckTextBeeStatus}
                          >
                            {gatewayStatus.checking ? 'Checking...' : 'Check Server Connection'}
                          </Button>
                        </div>

                        {gatewayStatus.checked && (
                          <div className="pt-1 text-xs">
                            {gatewayStatus.error ? (
                              <span className="text-danger">{gatewayStatus.error}</span>
                            ) : gatewayStatus.configured ? (
                              <span className="text-success">
                                Connected — TEXTBEE_API_KEY is set
                                {gatewayStatus.hasDeviceId ? ' • Device ID pinned' : ' • Default device'}
                                {gatewayStatus.simSlotConfigured ? ' • SIM slot locked' : ''}
                              </span>
                            ) : (
                              <span className="text-warning">
                                TEXTBEE_API_KEY not found in server environment variables yet.
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </Card.Content>
                  </Card>

                  {/* Sticky Disable Controls */}
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <Lock className="size-4 text-danger" />
                        Sticky-Disable Anti-Spam Abusing
                      </Card.Title>
                      <Card.Description>
                        Prevent selected or all organisation admins from turning on the mobile OTP
                        gate.
                      </Card.Description>
                    </Card.Header>
                    <Card.Content className="space-y-4">
                      <Card variant="secondary">
                        <Card.Content className="flex flex-row items-center justify-between gap-3 p-3.5">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                              Global Platform Sticky-Disable
                              {globalAntiSpamStickyDisabled && (
                                <Chip size="sm" variant="soft" color="danger">
                                  Active Everywhere
                                </Chip>
                              )}
                            </div>
                            <p className="text-xs text-muted">
                              Overrides every organisation at once so no admin can enable Anti-Spam.
                            </p>
                          </div>
                          <Switch
                            isSelected={globalAntiSpamStickyDisabled}
                            onChange={handleToggleGlobalStickyAntiSpam}
                            aria-label="Global sticky disable Anti-Spam"
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </Card.Content>
                      </Card>

                      <OrgTargetSelector
                        organisations={organisations}
                        mode={antiSpamTargetMode}
                        onModeChange={setAntiSpamTargetMode}
                        selectedSlugs={antiSpamSelectedOrgs}
                        onSelectedChange={setAntiSpamSelectedOrgs}
                        label="Per-Organisation Sticky Lock"
                      />

                      <div className="flex flex-wrap gap-2.5">
                        <Button
                          type="button"
                          variant="danger"
                          className="flex-1"
                          isDisabled={antiSpamSaving}
                          onPress={() => handleBulkAntiSpamSticky(true)}
                        >
                          <Lock className="size-4" />
                          {antiSpamSaving ? 'Applying...' : 'Sticky-Disable Selected'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="flex-1"
                          isDisabled={antiSpamSaving}
                          onPress={() => handleBulkAntiSpamSticky(false)}
                        >
                          Allow Admin Control
                        </Button>
                      </div>
                    </Card.Content>
                  </Card>
                </div>

                {/* Live Per-Org Sticky Lock List */}
                <div className="lg:col-span-6">
                  <Card>
                    <Card.Header className="flex flex-row items-center justify-between gap-2">
                      <div>
                        <Card.Title>Organisation Anti-Spam Lock Status</Card.Title>
                        <Card.Description>
                          Sticky-disabled orgs cannot enable Anti-Spam in Global Settings.
                        </Card.Description>
                      </div>
                      <Chip
                        size="sm"
                        variant="soft"
                        color={
                          globalAntiSpamStickyDisabled || stickyDisabledOrgCount > 0
                            ? 'danger'
                            : 'success'
                        }
                      >
                        {globalAntiSpamStickyDisabled
                          ? 'Global Lock ON'
                          : `${stickyDisabledOrgCount} Sticky Locked`}
                      </Chip>
                    </Card.Header>
                    <Card.Content className="space-y-2.5">
                      {organisations.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted">No organisations yet.</p>
                      ) : (
                        <div className="flex max-h-[580px] flex-col gap-2.5 overflow-y-auto pr-1">
                          {organisations.map((org) => {
                            const isSticky = Boolean(org.masterAntiSpam?.stickyDisabled);
                            return (
                              <Card key={org.slug} variant="secondary">
                                <Card.Content className="flex items-center justify-between gap-3 p-3.5">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="truncate text-sm font-semibold text-foreground">
                                        {org.name}
                                      </span>
                                      <Chip
                                        size="sm"
                                        variant="soft"
                                        color={
                                          globalAntiSpamStickyDisabled || isSticky
                                            ? 'danger'
                                            : 'success'
                                        }
                                      >
                                        {globalAntiSpamStickyDisabled
                                          ? 'Global Sticky Lock'
                                          : isSticky
                                            ? 'Sticky Disabled'
                                            : 'Admin Controlled'}
                                      </Chip>
                                    </div>
                                    <span className="text-xs text-muted">/{org.slug}</span>
                                  </div>
                                  <Switch
                                    isSelected={isSticky}
                                    onChange={(checked) =>
                                      handleToggleSingleOrgAntiSpamSticky(org, checked)
                                    }
                                    aria-label={`Sticky disable Anti-Spam for ${org.name}`}
                                  >
                                    <Switch.Content>
                                      <Switch.Control>
                                        <Switch.Thumb />
                                      </Switch.Control>
                                    </Switch.Content>
                                  </Switch>
                                </Card.Content>
                              </Card>
                            );
                          })}
                        </div>
                      )}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB 6: MASTER LIBRARY ─────────────── */}
          {activeTab === 'masterLibrary' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Shared Master Library
                </h1>
                <p className="text-sm text-muted">
                  Push global promotional, profile, match, and shared banners to every organisation
                  (locked from org admin deletion).
                </p>
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <Card>
                    <Card.Header>
                      <Card.Title className="flex items-center gap-2">
                        <CloudUpload className="size-4 text-warning" />
                        Add Global Banner
                      </Card.Title>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleAddMasterBanner} className="space-y-4">
                        {masterLibFeedback && (
                          <Alert status={masterLibFeedback.status}>
                            <Alert.Indicator />
                            <Alert.Content>
                              <Alert.Description>{masterLibFeedback.text}</Alert.Description>
                            </Alert.Content>
                          </Alert>
                        )}

                        <div className="space-y-1.5">
                          <Label>Banner Category</Label>
                          <Select
                            variant="secondary"
                            aria-label="Banner category"
                            selectedKey={newBannerCategory}
                            onSelectionChange={(k) =>
                              setNewBannerCategory(String(k) as MasterLibraryCategory)
                            }
                          >
                            <Select.Trigger>
                              <Select.Value />
                              <Select.Indicator />
                            </Select.Trigger>
                            <Select.Popover>
                              <ListBox>
                                {MASTER_LIBRARY_CATEGORIES.map((c) => (
                                  <ListBox.Item key={c.key} id={c.key} textValue={c.label}>
                                    {c.label}
                                  </ListBox.Item>
                                ))}
                              </ListBox>
                            </Select.Popover>
                          </Select>
                          <p className="text-[11px] text-muted">
                            {MASTER_LIBRARY_CATEGORIES.find((c) => c.key === newBannerCategory)?.hint}
                          </p>
                        </div>

                        <TextField fullWidth>
                          <Label>Title / Label (Optional)</Label>
                          <Input
                            variant="secondary"
                            value={newBannerLabel}
                            onChange={(e) => setNewBannerLabel(e.target.value)}
                            placeholder="e.g. Bermuda Clash Banner"
                          />
                        </TextField>

                        {newBannerCategory === 'promotions' && (
                          <TextField fullWidth>
                            <Label>Redirect Link (Optional)</Label>
                            <Input
                              type="url"
                              variant="secondary"
                              value={newBannerLink}
                              onChange={(e) => setNewBannerLink(e.target.value)}
                              placeholder="https://..."
                            />
                          </TextField>
                        )}

                        <TextField fullWidth>
                          <Label>Image URL</Label>
                          <Input
                            type="url"
                            variant="secondary"
                            value={newBannerUrl}
                            onChange={(e) => setNewBannerUrl(e.target.value)}
                            placeholder="https://..."
                          />
                        </TextField>

                        <div className="space-y-1.5">
                          <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                            <Upload className="size-3.5 text-muted" />
                            Or Upload Image File
                          </label>
                          <input
                            ref={masterBannerFileRef}
                            type="file"
                            accept="image/*"
                            onChange={(e) => setNewBannerFile(e.target.files?.[0] || null)}
                            className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                          />
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          fullWidth
                          isDisabled={masterLibSaving}
                        >
                          {masterLibSaving ? <Spinner size="sm" color="current" /> : <CloudUpload className="size-4" />}
                          {masterLibSaving ? 'Uploading & Syncing...' : 'Add to All Organisations'}
                        </Button>
                      </form>
                    </Card.Content>
                  </Card>
                </div>

                <div className="lg:col-span-8">
                  <Card>
                    <Card.Header className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <Card.Title>Shared Master Banners</Card.Title>
                        <Card.Description>
                          Synced live across all organisations · Protected from org deletion.
                        </Card.Description>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant={masterLibFilter === 'all' ? 'primary' : 'secondary'}
                          onPress={() => setMasterLibFilter('all')}
                        >
                          All ({masterLibItems.length})
                        </Button>
                        {MASTER_LIBRARY_CATEGORIES.map((c) => {
                          const count = masterLibItems.filter((i) => i.category === c.key).length;
                          return (
                            <Button
                              key={c.key}
                              size="sm"
                              variant={masterLibFilter === c.key ? 'primary' : 'secondary'}
                              onPress={() => setMasterLibFilter(c.key)}
                            >
                              {c.label} ({count})
                            </Button>
                          );
                        })}
                      </div>
                    </Card.Header>
                    <Card.Content>
                      {masterLibLoading ? (
                        <div className="flex justify-center py-12">
                          <Spinner size="lg" />
                        </div>
                      ) : (() => {
                        const filtered = masterLibItems.filter(
                          (item) => masterLibFilter === 'all' || item.category === masterLibFilter
                        );
                        if (filtered.length === 0) {
                          return (
                            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                              <Images className="size-8 opacity-60" />
                              <p className="text-sm">No master banners added in this category yet.</p>
                            </div>
                          );
                        }
                        return (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                            {filtered.map((item) => {
                              const catInfo = MASTER_LIBRARY_CATEGORIES.find(
                                (c) => c.key === item.category
                              );
                              return (
                                <Card
                                  key={`${item.category}-${item.id}`}
                                  variant="secondary"
                                  className="overflow-hidden p-0"
                                >
                                  <div className="relative aspect-video bg-black/40">
                                    <img
                                      src={item.url}
                                      alt={item.label || catInfo?.label || 'Master Banner'}
                                      className="size-full object-cover"
                                    />
                                    <div className="absolute top-2 left-2">
                                      <Chip size="sm" variant="primary" color="warning">
                                        {catInfo?.label}
                                      </Chip>
                                    </div>
                                    <div className="absolute top-2 right-2">
                                      <Chip size="sm" variant="soft" color="default">
                                        <Lock className="mr-1 size-3 text-warning" />
                                        Locked
                                      </Chip>
                                    </div>
                                  </div>
                                  <Card.Content className="space-y-2 p-3">
                                    {item.label && (
                                      <div className="truncate text-xs font-semibold text-foreground">
                                        {item.label}
                                      </div>
                                    )}
                                    {item.link && (
                                      <div className="truncate text-[11px] text-accent">
                                        {item.link}
                                      </div>
                                    )}
                                    <div className="flex justify-end gap-1.5 pt-1">
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        onPress={() => handleCopyMasterUrl(item)}
                                      >
                                        <Copy className="size-3" />
                                        {copiedMasterId === `${item.category}-${item.id}`
                                          ? 'Copied'
                                          : 'Copy URL'}
                                      </Button>
                                      <Button
                                        isIconOnly
                                        size="sm"
                                        variant="danger-soft"
                                        aria-label="Delete banner"
                                        onPress={() => handleDeleteMasterBanner(item)}
                                      >
                                        <Trash2 className="size-3.5" />
                                      </Button>
                                    </div>
                                  </Card.Content>
                                </Card>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </Card.Content>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────── TAB 6: SUPPORT CHATS INBOX ─────────────── */}
          {activeTab === 'supportChats' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  Host Support Chats Inbox
                </h1>
                <p className="text-sm text-muted">
                  Direct live messaging threads with tenant administrators.
                </p>
              </div>

              <Card>
                <Card.Content className="p-0">
                  <div className="grid grid-cols-1 md:grid-cols-12">
                    {/* Conversations list */}
                    <div className="border-b border-separator p-4 md:col-span-4 md:border-r md:border-b-0">
                      <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
                        Active Threads ({chatOrgs.length})
                      </div>
                      <div className="flex max-h-[460px] flex-col gap-2 overflow-y-auto">
                        {chatOrgs.length === 0 ? (
                          <p className="py-8 text-center text-xs text-muted">
                            No active support chats yet.
                          </p>
                        ) : (
                          chatOrgs.map((org) => {
                            const selected = selectedChatOrg === org.slug;
                            return (
                              <Button
                                key={org.slug}
                                variant={selected ? 'secondary' : 'ghost'}
                                fullWidth
                                className="h-auto flex-col items-start gap-0.5 px-3 py-2.5 text-left"
                                onPress={() => setSelectedChatOrg(org.slug)}
                              >
                                <span className="truncate text-sm font-semibold text-foreground">
                                  {org.name}
                                </span>
                                <span className="truncate text-xs text-muted">/{org.slug}</span>
                              </Button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Active Thread Window */}
                    <div className="flex flex-col p-4 md:col-span-8">
                      {selectedChatOrg ? (
                        <div className="flex h-full flex-col gap-3">
                          <div className="flex items-center justify-between border-b border-separator pb-2.5">
                            <div className="text-sm font-semibold text-warning">
                              Chatting with{' '}
                              {organisations.find((o) => o.slug === selectedChatOrg)?.name ||
                                selectedChatOrg}
                            </div>
                            <Chip size="sm" variant="soft">
                              /{selectedChatOrg}
                            </Chip>
                          </div>

                          <div className="flex h-80 flex-col gap-2 overflow-y-auto rounded-2xl bg-surface-secondary p-3.5">
                            {chatMessages.length === 0 ? (
                              <p className="my-auto text-center text-xs text-muted">
                                Start the conversation...
                              </p>
                            ) : (
                              chatMessages.map((msg, i) => (
                                <div
                                  key={i}
                                  className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                                    msg.sender === 'host'
                                      ? 'self-end bg-accent text-accent-foreground'
                                      : 'self-start bg-default text-foreground'
                                  }`}
                                >
                                  <p className="m-0 whitespace-pre-wrap">{msg.message}</p>
                                  <span className="mt-1 block text-right text-[10px] opacity-70">
                                    {msg.timestamp
                                      ? new Date(msg.timestamp).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : ''}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>

                          <form onSubmit={handleSendReply} className="flex items-center gap-2">
                            <div className="flex-1">
                              <Input
                                variant="secondary"
                                placeholder="Type a message..."
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                              />
                            </div>
                            <Button type="submit" variant="primary">
                              <Send className="size-4" />
                              Send
                            </Button>
                          </form>
                        </div>
                      ) : (
                        <div className="flex min-h-[360px] items-center justify-center text-sm text-muted">
                          Select an organisation thread to view messages.
                        </div>
                      )}
                    </div>
                  </div>
                </Card.Content>
              </Card>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default MasterPanel;
