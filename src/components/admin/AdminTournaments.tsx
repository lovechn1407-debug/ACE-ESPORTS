import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ref, get, set, update, remove, runTransaction, push, serverTimestamp, onValue } from 'firebase/database';
import { db } from '../../firebase';
import { getCurrentOrg, isDemoMode } from '../../firebase-database-wrapper';
import { getRandomLibraryAvatar, useImageLibraryAvatars } from '../../utils/avatarLibrary';
import { makeSvgPlaceholder } from '../../utils/imageCache';
import {
  dispatchServerPushNotification,
  triggerScheduledPushCheck,
} from '../../utils/pushNotifications';
import { uploadImageOptimized } from '../../utils/uploadImage';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  Skeleton,
  Spinner,
  Switch,
  Table,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  Ban,
  Calendar,
  CalendarClock,
  Check,
  Clock,
  CornerDownRight,
  ExternalLink,
  Eye,
  Gamepad2,
  Image as ImageIcon,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UploadCloud,
  UserMinus,
  Users,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import {
  buildExternalItemSearchUrls,
  loadFfItemCatalog,
  searchFfItems,
  type BannedItem,
  type FfSearchResult,
} from '../../utils/ffItemSearch';

interface Game {
  id: string;
  name: string;
}

interface Tournament {
  id: string;
  name: string;
  gameId: string;
  startTime: number;
  status: 'upcoming' | 'ongoing' | 'completed' | 'result' | 'cancelled';
  mode: 'Solo' | 'Duo' | 'Squad';
  map?: string;
  entryFee: number;
  prizePool: number;
  perKillPrize: number;
  maxPlayers: number;
  tags?: string[];
  bannerUrl?: string;
  description?: string;
  roomId?: string;
  roomPassword?: string;
  showIdPass?: boolean;
  roomScheduleEnabled?: boolean;
  roomScheduleTime?: number | null;
  roomScheduleExecutedAt?: number | null;
  startPushSentAt?: number | null;
  manualIdPassPushSentAt?: number | null;
  prizeDistribution?: Record<string, number> | string;
  bannedItems?: BannedItem[];
  registeredPlayers?: Record<string, any>;
}

function toLocalDateTimeInput(ts: number): string {
  const date = new Date(ts);
  const tzoffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzoffset).toISOString().slice(0, 16);
}

function buildRoomCredsNotification(
  matchName: string,
  rawRoomId?: string | null,
  rawRoomPass?: string | null
): { title: string; body: string } {
  const idStr = typeof rawRoomId === 'string' ? rawRoomId.trim() : '';
  const passStr = typeof rawRoomPass === 'string' ? rawRoomPass.trim() : '';
  const parts: string[] = [];
  if (idStr) parts.push(`Room ID: ${idStr}`);
  if (passStr) parts.push(`Password: ${passStr}`);
  return {
    title: `Room ID & Password — ${matchName}`,
    body:
      parts.length > 0
        ? parts.join(' | ')
        : `Room credentials for "${matchName}" are now live in the match.`,
  };
}

const FfResultThumb: React.FC<{
  urls: string[];
  alt: string;
  className?: string;
  onWorkingUrl?: (url: string) => void;
}> = ({ urls, alt, className, onWorkingUrl }) => {
  const [idx, setIdx] = useState(0);
  const currentUrl = urls[idx];

  useEffect(() => {
    setIdx(0);
  }, [urls]);

  if (!currentUrl) {
    return (
      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface text-muted">
        <ImageIcon size={18} />
      </div>
    );
  }

  return (
    <img
      src={currentUrl}
      alt={alt}
      loading="lazy"
      data-no-retry="true"
      className={className || 'h-12 w-12 object-contain'}
      onLoad={() => onWorkingUrl?.(currentUrl)}
      onError={() => {
        if (idx + 1 < urls.length) {
          setIdx(idx + 1);
        } else {
          setIdx(urls.length);
        }
      }}
    />
  );
};

const DEFAULT_MAP_OPTIONS = [
  'Bermuda',
  'Bermuda Remastered',
  'Iron Cage',
  'Purgatory',
  'Nexterra',
  'Kalahari',
  'Lavik',
  'Sanhok',
  'Craftland',
];
const CUSTOM_MAP_OPTION = '__custom__';

const STATUS_COLOR_MAP: Record<
  Tournament['status'],
  'accent' | 'success' | 'warning' | 'danger' | 'default'
> = {
  upcoming: 'accent',
  ongoing: 'success',
  completed: 'default',
  result: 'warning',
  cancelled: 'danger',
};

const AdminTournaments: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('tournaments', 'create');
  const canEdit = canControl('tournaments', 'edit');
  const canDelete = canControl('tournaments', 'delete');
  const canViewPlayers = canControl('tournaments', 'viewPlayers');
  const canRemovePlayer = canControl('tournaments', 'removePlayer');
  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const libraryAvatars = useImageLibraryAvatars();
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!org) return;
    const orgRef = ref(db, `organisations/${org}`);
    const unsubscribe = onValue(orgRef, (snap) => {
      if (snap.exists()) {
        setOrgDetails(snap.val());
      }
    });
    return () => unsubscribe();
  }, [org]);

  useEffect(() => {
    Promise.all([
      get(ref(db, 'masterLibrary/matchBanners')),
      get(ref(db, 'matchBannerLibrary')),
    ])
      .then(([masterSnap, orgSnap]) => {
        const seen = new Set<string>();
        const combined: { id: string; url: string; label?: string; isMaster?: boolean }[] = [];

        if (masterSnap.exists()) {
          Object.entries(masterSnap.val()).forEach(([id, raw]: [string, any]) => {
            const url = typeof raw === 'string' ? raw : (raw?.url || raw?.imageUrl || '');
            if (url && !seen.has(url)) {
              seen.add(url);
              combined.push({
                id: `master-${id}`,
                url,
                label: typeof raw === 'object' ? raw?.label || '' : '',
                isMaster: true,
              });
            }
          });
        }
        if (orgSnap.exists()) {
          Object.entries(orgSnap.val()).forEach(([id, raw]: [string, any]) => {
            const url = typeof raw === 'string' ? raw : (raw?.url || raw?.imageUrl || '');
            if (url && !seen.has(url)) {
              seen.add(url);
              combined.push({ id, url, isMaster: false });
            }
          });
        }
        setMasterMatchBanners(combined);
      })
      .catch((err) => console.error(err));
  }, []);

  const isSubExpired = orgDetails?.subExpiry ? Date.now() > orgDetails.subExpiry : false;
  const unlockedTabs = orgDetails?.unlockedTabsWhenExpired || [
    'withdrawals',
    'deposits',
    'notifications',
    'earningZone',
    'users',
    'settings',
  ];
  const isTournamentsLocked = isSubExpired && !unlockedTabs.includes('tournaments');

  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [gameId, setGameId] = useState('');
  const [startTimeStr, setStartTimeStr] = useState('');
  const [status, setStatus] = useState<
    'upcoming' | 'ongoing' | 'completed' | 'result' | 'cancelled'
  >('upcoming');
  const [mode, setMode] = useState<'Solo' | 'Duo' | 'Squad'>('Solo');
  const [entryFee, setEntryFee] = useState(0);
  const [prizePool, setPrizePool] = useState(0);
  const [perKillPrize, setPerKillPrize] = useState(0);
  const [maxPlayers, setMaxPlayers] = useState(0);
  const [mapSelection, setMapSelection] = useState('');
  const [customMapName, setCustomMapName] = useState('');
  const [savedCustomMaps, setSavedCustomMaps] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('admin_custom_maps');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
    } catch {
      return [];
    }
  });
  const [tagsStr, setTagsStr] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [description, setDescription] = useState('');
  const [roomId, setRoomId] = useState('');
  const [bannerUploading, setBannerUploading] = useState(false);
  const [masterMatchBanners, setMasterMatchBanners] = useState<{ id: string; url: string; label?: string; isMaster?: boolean }[]>([]);
  const [showMasterBannerPicker, setShowMasterBannerPicker] = useState(false);
  const bannerFileInputRef = React.useRef<HTMLInputElement>(null);
  const [roomPassword, setRoomPassword] = useState('');
  const [showIdPass, setShowIdPass] = useState(false);
  const [roomScheduleEnabled, setRoomScheduleEnabled] = useState(false);
  const [roomScheduleTimeStr, setRoomScheduleTimeStr] = useState('');
  const [showCardPreview, setShowCardPreview] = useState(false);

  // Quick ID/Password & Schedule modal state
  const [scheduleTarget, setScheduleTarget] = useState<Tournament | null>(null);
  const [quickRoomId, setQuickRoomId] = useState('');
  const [quickRoomPass, setQuickRoomPass] = useState('');
  const [quickShowIdPass, setQuickShowIdPass] = useState(false);
  const [quickScheduleEnabled, setQuickScheduleEnabled] = useState(false);
  const [quickScheduleTimeStr, setQuickScheduleTimeStr] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickErr, setQuickErr] = useState('');
  const [prizeDistStr, setPrizeDistStr] = useState('');
  const [bannedItems, setBannedItems] = useState<BannedItem[]>([]);

  // Add Banned Item modal & item search state
  const [showBannedItemModal, setShowBannedItemModal] = useState(false);
  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [searchResults, setSearchResults] = useState<FfSearchResult[]>([]);
  const [workingUrlsMap, setWorkingUrlsMap] = useState<Record<string, string>>({});
  const [selectedSearchItemId, setSelectedSearchItemId] = useState('');
  const [bannedImgInput, setBannedImgInput] = useState('');
  const [bannedNameInput, setBannedNameInput] = useState('');
  const [bannedDescInput, setBannedDescInput] = useState('');
  const [bannedModalErr, setBannedModalErr] = useState('');

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(
    null
  );

  const [showPlayersModal, setShowPlayersModal] = useState(false);
  const [selectedTourney, setSelectedTourney] = useState<Tournament | null>(null);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [registeredPlayersList, setRegisteredPlayersList] = useState<any[]>([]);

  const [removingPlayer, setRemovingPlayer] = useState<any | null>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [removeLoading, setRemoveLoading] = useState(false);

  const fetchGamesAndTournaments = async () => {
    setLoading(true);
    try {
      const [gSnap, tSnap, customMapsSnap] = await Promise.all([
        get(ref(db, 'games')),
        get(ref(db, 'tournaments')),
        get(ref(db, 'settings/customMaps')),
      ]);

      const mergedCustomMaps = new Set<string>(savedCustomMaps);
      if (customMapsSnap.exists()) {
        const val = customMapsSnap.val();
        const arr = Array.isArray(val) ? val : Object.values(val || {});
        arr.forEach((m: any) => {
          if (typeof m === 'string' && m.trim()) mergedCustomMaps.add(m.trim());
        });
      }

      if (gSnap.exists()) {
        const list = Object.entries(gSnap.val()).map(([id, val]: any) => ({
          id,
          name: val.name,
        }));
        setGames(list);
      }

      if (tSnap.exists()) {
        const list = Object.entries(tSnap.val()).map(([id, val]: any) => ({
          id,
          ...val,
        }));
        list.forEach((t: any) => {
          if (typeof t.map === 'string' && t.map.trim()) {
            mergedCustomMaps.add(t.map.trim());
          }
        });
        list.sort((a, b) => b.startTime - a.startTime);
        setTournaments(list);
      } else {
        setTournaments([]);
      }

      const defaultLower = new Set(DEFAULT_MAP_OPTIONS.map((m) => m.toLowerCase()));
      const filteredCustom = Array.from(mergedCustomMaps).filter(
        (m) => !defaultLower.has(m.toLowerCase())
      );
      setSavedCustomMaps(filteredCustom);
      try {
        localStorage.setItem('admin_custom_maps', JSON.stringify(filteredCustom));
      } catch {
        // ignore quota errors
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGamesAndTournaments();
  }, []);

  const notifyRegisteredMatchPlayers = async (
    tournamentId: string,
    registeredPlayers: Record<string, any> | undefined,
    title: string,
    body: string,
    roomCreds?: { roomId?: string | null; roomPassword?: string | null }
  ) => {
    const uids =
      registeredPlayers && typeof registeredPlayers === 'object'
        ? Object.keys(registeredPlayers)
        : [];
    if (uids.length === 0) return null;

    const cleanId = typeof roomCreds?.roomId === 'string' ? roomCreds.roomId.trim() : '';
    const cleanPass =
      typeof roomCreds?.roomPassword === 'string' ? roomCreds.roomPassword.trim() : '';

    await Promise.allSettled(
      uids.map((uid) => {
        const notifRef = push(ref(db, `users/${uid}/notifications`));
        return set(notifRef, {
          title,
          message: body,
          ...(cleanId ? { roomId: cleanId } : {}),
          ...(cleanPass ? { roomPassword: cleanPass } : {}),
          timestamp: serverTimestamp(),
          read: false,
        });
      })
    );

    const orgSlug = org || getCurrentOrg() || 'default';
    return dispatchServerPushNotification({
      targetType: 'tournamentPlayers',
      org: orgSlug,
      tournamentId,
      title,
      body,
      url: `/${orgSlug}`,
      ...(cleanId ? { roomId: cleanId } : {}),
      ...(cleanPass ? { roomPassword: cleanPass } : {}),
    });
  };

  useEffect(() => {
    if (tournaments.length === 0) return;

    const checkDueTournaments = async () => {
      const now = Date.now();
      const dueUnlock = tournaments.filter(
        (t) =>
          t.status === 'upcoming' &&
          t.roomScheduleEnabled === true &&
          typeof t.roomScheduleTime === 'number' &&
          t.roomScheduleTime > 0 &&
          now >= t.roomScheduleTime &&
          !t.showIdPass &&
          !t.roomScheduleExecutedAt
      );
      const dueStart = tournaments.filter(
        (t) =>
          t.status === 'upcoming' &&
          typeof t.startTime === 'number' &&
          t.startTime > 0 &&
          now >= t.startTime &&
          now - t.startTime <= 2 * 60 * 60 * 1000 &&
          !t.startPushSentAt
      );
      if (dueUnlock.length === 0 && dueStart.length === 0) return;

      const orgSlug = org || getCurrentOrg() || 'default';
      if (isDemoMode() || orgSlug === 'demo') {
        for (const t of dueUnlock) {
          await update(ref(db, `tournaments/${t.id}`), {
            showIdPass: true,
            roomScheduleExecutedAt: now,
            manualIdPassPushSentAt: now,
          });
          const credMsg = buildRoomCredsNotification(t.name, t.roomId, t.roomPassword);
          await notifyRegisteredMatchPlayers(
            t.id,
            t.registeredPlayers,
            credMsg.title,
            credMsg.body,
            { roomId: t.roomId, roomPassword: t.roomPassword }
          );
        }
        for (const t of dueStart) {
          await update(ref(db, `tournaments/${t.id}`), { startPushSentAt: now });
          const idStr = typeof t.roomId === 'string' ? t.roomId.trim() : '';
          const passStr = typeof t.roomPassword === 'string' ? t.roomPassword.trim() : '';
          const credParts: string[] = [];
          if (t.showIdPass) {
            if (idStr) credParts.push(`Room ID: ${idStr}`);
            if (passStr) credParts.push(`Password: ${passStr}`);
          }
          const startBody =
            credParts.length > 0
              ? `"${t.name}" is starting now! ${credParts.join(' | ')}`
              : `"${t.name}" has reached its scheduled start time. Join the room now!`;
          await notifyRegisteredMatchPlayers(
            t.id,
            t.registeredPlayers,
            `Match Starting Now — ${t.name}`,
            startBody,
            t.showIdPass ? { roomId: t.roomId, roomPassword: t.roomPassword } : undefined
          );
        }
        fetchGamesAndTournaments();
        return;
      }

      const res = await triggerScheduledPushCheck(orgSlug, true);
      if ((res.roomUnlockedCount || 0) > 0 || (res.startNotifiedCount || 0) > 0) {
        fetchGamesAndTournaments();
      }
    };

    void checkDueTournaments();
    const timer = window.setInterval(() => {
      void checkDueTournaments();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [tournaments, org]);

  const handleOpenPlayers = async (t: Tournament) => {
    if (!canViewPlayers) return;
    setSelectedTourney(t);
    setShowPlayersModal(true);
    setLoadingPlayers(true);
    setRegisteredPlayersList([]);
    try {
      const playersRef = ref(db, `tournaments/${t.id}/registeredPlayers`);
      const snapshot = await get(playersRef);
      if (snapshot.exists()) {
        const playersData = snapshot.val();
        const uids = Object.keys(playersData);

        const promises = uids.map((uid) => get(ref(db, `users/${uid}`)));
        const snaps = await Promise.all(promises);

        const list: any[] = [];
        snaps.forEach((s, idx) => {
          const uid = uids[idx];
          const reg = playersData[uid];
          const teammates: { username: string; gameUid: string }[] = [];

          if (reg.teammateUsername)
            teammates.push({
              username: reg.teammateUsername,
              gameUid: reg.teammateGameUid || 'N/A',
            });
          if (reg.teammate2Username)
            teammates.push({
              username: reg.teammate2Username,
              gameUid: reg.teammate2GameUid || 'N/A',
            });
          if (reg.teammate3Username)
            teammates.push({
              username: reg.teammate3Username,
              gameUid: reg.teammate3GameUid || 'N/A',
            });

          list.push(
            s.exists()
              ? {
                uid,
                displayName: s.val().displayName || 'Player',
                email: s.val().email || '',
                photoURL: s.val().photoURL,
                balance: s.val().balance || 0,
                username: reg.username,
                gameUid: reg.gameUid,
                entryFeePaid:
                  reg.entryFeeDeducted !== undefined
                    ? Number(reg.entryFeeDeducted)
                    : Number(t.entryFee),
                teammates,
              }
              : {
                uid,
                displayName: 'Unknown Player',
                username: reg.username,
                gameUid: reg.gameUid,
                entryFeePaid: Number(t.entryFee),
                teammates,
              }
          );
        });
        setRegisteredPlayersList(list);
      }
    } catch (err) {
      console.error('Error fetching registered players:', err);
    } finally {
      setLoadingPlayers(false);
    }
  };

  const handleRemovePlayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRemovePlayer || !selectedTourney || !removingPlayer) return;
    if (!removeReason.trim()) {
      setFeedback({ status: 'danger', text: 'Please enter a reason for player removal.' });
      return;
    }

    setRemoveLoading(true);
    const refundAmt = Number(removingPlayer.entryFeePaid) || 0;

    try {
      const userRef = ref(db, `users/${removingPlayer.uid}`);
      await runTransaction(userRef, (profData) => {
        if (profData) {
          if (refundAmt > 0) {
            profData.balance = (profData.balance || 0) + refundAmt;
          }
          if (profData.joinedTournaments) {
            delete profData.joinedTournaments[selectedTourney.id];
          }
        }
        return profData;
      });

      if (refundAmt > 0) {
        const txKey = push(ref(db, `transactions/${removingPlayer.uid}`)).key;
        await set(ref(db, `transactions/${removingPlayer.uid}/${txKey}`), {
          type: 'admin_refund',
          amount: refundAmt,
          description: `Refund for Tournament: ${selectedTourney.name} (Removed: ${removeReason.trim()})`,
          timestamp: serverTimestamp(),
        });
      }

      await remove(
        ref(db, `tournaments/${selectedTourney.id}/registeredPlayers/${removingPlayer.uid}`)
      );

      const notifKey = push(ref(db, `users/${removingPlayer.uid}/notifications`)).key;
      await set(ref(db, `users/${removingPlayer.uid}/notifications/${notifKey}`), {
        title: 'Match Registration Cancelled',
        message: `You have been removed from the match "${selectedTourney.name}" by the Administrator. Reason: "${removeReason.trim()}". A refund of ₹${refundAmt} has been credited back to your wallet.`,
        timestamp: serverTimestamp(),
        read: false,
      });

      setFeedback({
        status: 'success',
        text: `Player removed from tournament and ₹${refundAmt} refunded.`,
      });
      setShowRemoveConfirm(false);
      setRemovingPlayer(null);
      setRemoveReason('');

      handleOpenPlayers(selectedTourney);
      fetchGamesAndTournaments();
    } catch (err: any) {
      console.error(err);
      setFeedback({ status: 'danger', text: 'Failed to remove player: ' + err.message });
    } finally {
      setRemoveLoading(false);
    }
  };

  const parsePrizeDistribution = (str: string): Record<string, number> => {
    const obj: Record<string, number> = {};
    if (!str.trim()) return obj;
    const lines = str.split('\n');
    lines.forEach((line) => {
      const parts = line.split(':');
      if (parts.length === 2) {
        const rank = parts[0].replaceAll('.', '').replaceAll('$', '').replaceAll('#', '').replaceAll('[', '').replaceAll(']', '').replaceAll('/', '').trim();
        const prize = parseFloat(parts[1].trim());
        if (rank && !isNaN(prize)) {
          obj[rank] = prize;
        }
      }
    });
    return obj;
  };

  const formatPrizeDistribution = (dist: Record<string, number> | string | undefined): string => {
    if (!dist) return '';
    if (typeof dist === 'string') return dist;
    return Object.entries(dist)
      .map(([rank, prize]) => `${rank}: ${prize}`)
      .join('\n');
  };

  const handleOpenAdd = () => {
    if (!canCreate) return;
    setEditId(null);
    setName('');
    setGameId(games[0]?.id || '');
    const now = new Date();
    now.setHours(now.getHours() + 1);
    setStartTimeStr(toLocalDateTimeInput(now.getTime()));
    const defaultRoomTime = new Date(now.getTime() - 15 * 60 * 1000);
    setRoomScheduleEnabled(false);
    setRoomScheduleTimeStr(toLocalDateTimeInput(defaultRoomTime.getTime()));

    setStatus('upcoming');
    setMode('Solo');
    setEntryFee(10);
    setPrizePool(100);
    setPerKillPrize(2);
    setMaxPlayers(50);
    setMapSelection('');
    setCustomMapName('');
    setTagsStr('');
    setBannerUrl('');
    setDescription(
      '1. Hacker/Cheaters are banned.\n2. Team-up leads to disqualification.\n3. Take screenshot of your match result.'
    );
    setRoomId('');
    setRoomPassword('');
    setShowIdPass(false);
    setPrizeDistStr('1: 50\n2: 30\n3: 20');
    setBannedItems([]);
    setMsg(null);
    setShowModal(true);
  };

  const handleOpenEdit = (t: Tournament) => {
    if (!canEdit) return;
    setEditId(t.id);
    setName(t.name);
    setGameId(t.gameId);

    setStartTimeStr(toLocalDateTimeInput(t.startTime));
    setRoomScheduleEnabled(Boolean(t.roomScheduleEnabled));
    const fallbackSchedTs = t.startTime ? t.startTime - 15 * 60 * 1000 : Date.now() + 30 * 60 * 1000;
    setRoomScheduleTimeStr(
      toLocalDateTimeInput(
        typeof t.roomScheduleTime === 'number' && t.roomScheduleTime > 0
          ? t.roomScheduleTime
          : fallbackSchedTs
      )
    );

    setStatus(t.status);
    setMode(t.mode || 'Solo');
    setEntryFee(t.entryFee);
    setPrizePool(t.prizePool);
    setPerKillPrize(t.perKillPrize);
    setMaxPlayers(t.maxPlayers);
    const existingMap = (t.map || '').trim();
    setMapSelection(existingMap || '');
    setCustomMapName('');
    setTagsStr((t.tags || []).join(', '));
    setBannerUrl(t.bannerUrl || '');
    setDescription(t.description || '');
    setRoomId(t.roomId || '');
    setRoomPassword(t.roomPassword || '');
    setShowIdPass(t.showIdPass || false);
    setPrizeDistStr(formatPrizeDistribution(t.prizeDistribution));
    setBannedItems(Array.isArray(t.bannedItems) ? t.bannedItems : []);
    setMsg(null);
    setShowModal(true);
  };

  useEffect(() => {
    if (!showBannedItemModal) return;
    let active = true;
    const trimmed = itemSearchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      setCatalogError('');
      try {
        const catalog = await loadFfItemCatalog();
        if (!active) return;
        setSearchResults(searchFfItems(catalog, trimmed, 48));
      } catch (err: any) {
        if (!active) return;
        setCatalogError(err?.message || 'Unable to load item archive.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [showBannedItemModal, itemSearchQuery]);

  const handleOpenAddBannedItem = () => {
    setItemSearchQuery('');
    setSearchResults([]);
    setSelectedSearchItemId('');
    setBannedImgInput('');
    setBannedNameInput('');
    setBannedDescInput('');
    setBannedModalErr('');
    setCatalogError('');
    setShowBannedItemModal(true);
    // Warm up item index cache in background immediately when opening modal
    loadFfItemCatalog().catch(() => {});
  };

  const handleConfirmBannedItem = () => {
    const imgUrl = bannedImgInput.trim();
    const itemName = bannedNameInput.trim();
    if (!imgUrl) {
      setBannedModalErr('Please search & select an item image (or enter an image URL).');
      return;
    }
    if (!itemName) {
      setBannedModalErr('Please type the banned item name.');
      return;
    }
    const newItem: BannedItem = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: itemName,
      imageUrl: imgUrl,
      ...(bannedDescInput.trim() ? { description: bannedDescInput.trim() } : {}),
      ...(selectedSearchItemId ? { itemID: selectedSearchItemId } : {}),
    };
    setBannedItems((prev) => [...prev, newItem]);
    setShowBannedItemModal(false);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBannerUploading(true);
    try {
      const url = await uploadImageOptimized(file, { maxDimension: 1440 });
      setBannerUrl(url);

      try {
        await push(ref(db, 'matchBannerLibrary'), url);
        setMasterMatchBanners((prev) => [
          ...prev,
          { id: Math.random().toString(36).slice(2, 9), url, isMaster: false },
        ]);
      } catch (dbErr) {
        console.error('Failed to add uploaded banner to Match Banner Library:', dbErr);
      }
      setMsg({ text: 'Banner uploaded and saved to Match Banner Library!', type: 'success' });
    } catch (err: any) {
      setMsg({ text: 'Upload failed: ' + err.message, type: 'danger' });
    } finally {
      setBannerUploading(false);
      if (bannerFileInputRef.current) bannerFileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) return;
    if (
      !confirm('Are you sure you want to delete this tournament? This will also remove all logs.')
    ) {
      return;
    }
    setFeedback(null);
    try {
      const tSnap = await get(ref(db, `tournaments/${id}`));
      if (tSnap.exists()) {
        const tVal = tSnap.val();
        if (tVal.registeredPlayers && Object.keys(tVal.registeredPlayers).length > 0) {
          setFeedback({
            status: 'danger',
            text: 'Cannot delete: Players are registered. Please cancel the tournament to refund them first.',
          });
          return;
        }
      }
      await remove(ref(db, `tournaments/${id}`));
      setFeedback({ status: 'success', text: 'Tournament deleted.' });
      fetchGamesAndTournaments();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Delete failed: ' + err.message });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedMap =
      mapSelection === CUSTOM_MAP_OPTION ? customMapName.trim() : mapSelection.trim();

    if (!name.trim() || !gameId || !startTimeStr || !resolvedMap) {
      setMsg({ text: 'Name, game, start time, and map name are required.', type: 'warning' });
      return;
    }

    setSaving(true);
    setMsg(null);

    const timestamp = new Date(startTimeStr).getTime();
    const parsedRoomSchedTs =
      roomScheduleEnabled && roomScheduleTimeStr ? new Date(roomScheduleTimeStr).getTime() : NaN;
    if (roomScheduleEnabled && (!Number.isFinite(parsedRoomSchedTs) || parsedRoomSchedTs <= 0)) {
      setSaving(false);
      setMsg({ text: 'Please select a valid schedule date & time for Room ID & Password.', type: 'danger' });
      return;
    }

    const prevTourney = editId ? tournaments.find((item) => item.id === editId) : undefined;
    const wasShowingIdPass = Boolean(prevTourney?.showIdPass);
    const tags = tagsStr
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const prizeDistribution = parsePrizeDistribution(prizeDistStr);

    const tData: any = {
      name: name.trim(),
      gameId,
      startTime: timestamp,
      status,
      mode,
      map: resolvedMap,
      entryFee: Number(entryFee) || 0,
      prizePool: Number(prizePool) || 0,
      perKillPrize: Number(perKillPrize) || 0,
      maxPlayers: Number(maxPlayers) || 0,
      tags,
      bannerUrl: bannerUrl.trim() || null,
      description: description.trim(),
      roomId: roomId.trim() || null,
      roomPassword: roomPassword.trim() || null,
      showIdPass,
      roomScheduleEnabled: !showIdPass && roomScheduleEnabled,
      roomScheduleTime:
        !showIdPass && roomScheduleEnabled && Number.isFinite(parsedRoomSchedTs)
          ? parsedRoomSchedTs
          : null,
      ...(showIdPass ||
      !roomScheduleEnabled ||
      (prevTourney?.roomScheduleTime && prevTourney.roomScheduleTime !== parsedRoomSchedTs)
        ? { roomScheduleExecutedAt: null }
        : {}),
      prizeDistribution,
      bannedItems,
    };

    try {
      let savedTournamentId = editId || '';
      let registeredMapForNotify = prevTourney?.registeredPlayers;
      if (editId) {
        if (status === 'cancelled') {
          const tSnap = await get(ref(db, `tournaments/${editId}`));
          if (tSnap.exists()) {
            const tVal = tSnap.val();
            if (tVal.status !== 'cancelled') {
              const regPlayers = tVal.registeredPlayers || {};
              const uids = Object.keys(regPlayers);
              for (const uid of uids) {
                const refundAmt =
                  Number(
                    regPlayers[uid].amountPaid !== undefined
                      ? regPlayers[uid].amountPaid
                      : tVal.entryFee
                  ) || 0;
                if (refundAmt > 0) {
                  const userRef = ref(db, `users/${uid}`);
                  await runTransaction(userRef, (profData) => {
                    if (profData) {
                      profData.balance = (profData.balance || 0) + refundAmt;
                      if (profData.joinedTournaments) {
                        delete profData.joinedTournaments[editId];
                      }
                    }
                    return profData;
                  });

                  const txKey = push(ref(db, `transactions/${uid}`)).key;
                  await set(ref(db, `transactions/${uid}/${txKey}`), {
                    type: 'match_cancelled_refund',
                    amount: refundAmt,
                    description: `Refund for Cancelled Match: ${tVal.name}`,
                    timestamp: serverTimestamp(),
                  });

                  const notifKey = push(ref(db, `users/${uid}/notifications`)).key;
                  await set(ref(db, `users/${uid}/notifications/${notifKey}`), {
                    title: 'Match Cancelled & Refunded',
                    message: `The match "${tVal.name}" has been cancelled by the administrator. A full refund of ₹${refundAmt} has been credited to your wallet.`,
                    timestamp: serverTimestamp(),
                    read: false,
                  });
                }
              }
              tData.cancelledAt = Date.now();
            } else if (tVal.cancelledAt) {
              tData.cancelledAt = tVal.cancelledAt;
            }
          }
        }

        tData.updatedAt = serverTimestamp();
        if (!wasShowingIdPass && showIdPass) {
          tData.manualIdPassPushSentAt = Date.now();
        }
        await update(ref(db, `tournaments/${editId}`), tData);
      } else {
        tData.createdAt = serverTimestamp();
        tData.registeredPlayers = {};
        const newRef = push(ref(db, 'tournaments'));
        savedTournamentId = newRef.key || '';
        await set(newRef, tData);
      }

      let pushInfo = '';
      if (!wasShowingIdPass && showIdPass && savedTournamentId) {
        const credMsg = buildRoomCredsNotification(name.trim(), roomId, roomPassword);
        const pushRes = await notifyRegisteredMatchPlayers(
          savedTournamentId,
          registeredMapForNotify,
          credMsg.title,
          credMsg.body,
          { roomId, roomPassword }
        );
        if (pushRes?.configured && pushRes.sentCount > 0) {
          pushInfo = ` Push sent to ${pushRes.sentCount} registered player device${pushRes.sentCount === 1 ? '' : 's'}.`;
        }
      }

      setFeedback({ status: 'success', text: `Tournament saved successfully!${pushInfo}` });

      // Persist newly typed custom map so it appears directly in dropdown next time
      const allKnownMaps = [...DEFAULT_MAP_OPTIONS, ...savedCustomMaps];
      if (!allKnownMaps.some((m) => m.toLowerCase() === resolvedMap.toLowerCase())) {
        const nextCustomMaps = [...savedCustomMaps, resolvedMap];
        setSavedCustomMaps(nextCustomMaps);
        try {
          localStorage.setItem('admin_custom_maps', JSON.stringify(nextCustomMaps));
          await set(ref(db, 'settings/customMaps'), nextCustomMaps);
        } catch (mapErr) {
          console.error('Failed to persist custom map name:', mapErr);
        }
      }

      setShowModal(false);
      fetchGamesAndTournaments();
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Saving failed.', type: 'danger' });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenQuickSchedule = (t: Tournament) => {
    if (!canEdit) return;
    setScheduleTarget(t);
    setQuickRoomId(t.roomId || '');
    setQuickRoomPass(t.roomPassword || '');
    setQuickShowIdPass(Boolean(t.showIdPass));
    setQuickScheduleEnabled(Boolean(t.roomScheduleEnabled));
    const fallbackTs = t.startTime ? t.startTime - 15 * 60 * 1000 : Date.now() + 15 * 60 * 1000;
    setQuickScheduleTimeStr(
      toLocalDateTimeInput(
        typeof t.roomScheduleTime === 'number' && t.roomScheduleTime > 0
          ? t.roomScheduleTime
          : fallbackTs
      )
    );
    setQuickErr('');
  };

  const handleSaveQuickSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    setQuickErr('');
    const parsedSched =
      !quickShowIdPass && quickScheduleEnabled && quickScheduleTimeStr
        ? new Date(quickScheduleTimeStr).getTime()
        : NaN;
    if (!quickShowIdPass && quickScheduleEnabled && (!Number.isFinite(parsedSched) || parsedSched <= 0)) {
      setQuickErr('Select a valid date & time to schedule ID & Password reveal.');
      return;
    }

    setQuickSaving(true);
    try {
      const wasShowing = Boolean(scheduleTarget.showIdPass);
      const updates: Record<string, any> = {
        roomId: quickRoomId.trim() || null,
        roomPassword: quickRoomPass.trim() || null,
        showIdPass: quickShowIdPass,
        roomScheduleEnabled: !quickShowIdPass && quickScheduleEnabled,
        roomScheduleTime:
          !quickShowIdPass && quickScheduleEnabled && Number.isFinite(parsedSched)
            ? parsedSched
            : null,
        updatedAt: serverTimestamp(),
      };
      if (
        quickShowIdPass ||
        !quickScheduleEnabled ||
        scheduleTarget.roomScheduleTime !== parsedSched
      ) {
        updates.roomScheduleExecutedAt = null;
      }
      if (!wasShowing && quickShowIdPass) {
        updates.manualIdPassPushSentAt = Date.now();
      }

      await update(ref(db, `tournaments/${scheduleTarget.id}`), updates);

      let statusNote = 'ID & Password schedule updated.';
      if (!wasShowing && quickShowIdPass) {
        const credMsg = buildRoomCredsNotification(
          scheduleTarget.name,
          quickRoomId,
          quickRoomPass
        );
        const pushRes = await notifyRegisteredMatchPlayers(
          scheduleTarget.id,
          scheduleTarget.registeredPlayers,
          credMsg.title,
          credMsg.body,
          { roomId: quickRoomId, roomPassword: quickRoomPass }
        );
        const pushCount = pushRes?.configured && pushRes.sentCount > 0 ? pushRes.sentCount : 0;
        statusNote = pushCount
          ? `ID & Password shown! Push delivered to ${pushCount} device${pushCount === 1 ? '' : 's'}.`
          : 'ID & Password shown and registered players notified!';
      } else if (!quickShowIdPass && quickScheduleEnabled && Number.isFinite(parsedSched)) {
        statusNote = `ID & Password scheduled to auto-show at ${new Date(parsedSched).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}.`;
      }

      setFeedback({ status: 'success', text: statusNote });
      setScheduleTarget(null);
      fetchGamesAndTournaments();
    } catch (err: any) {
      setQuickErr(err?.message || 'Failed to save ID & Password settings.');
    } finally {
      setQuickSaving(false);
    }
  };

  const getGameName = (id: string) => {
    const game = games.find((g) => g.id === id);
    return game ? game.name : 'Unknown Game';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Manage Tournaments
          </h1>
          <p className="text-sm text-muted">
            Create matches, publish Room ID &amp; password, configure prizes, and audit rosters.
          </p>
        </div>

        {!isTournamentsLocked && canCreate && (
          <Button variant="primary" size="sm" onPress={handleOpenAdd}>
            <Plus size={16} />
            Create Tournament
          </Button>
        )}
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <Card>
          <Card.Content className="p-0 sm:p-2">
            <Table variant="secondary">
              <Table.ScrollContainer>
                <Table.Content aria-label="Tournaments management table">
                  <Table.Header>
                    <Table.Column isRowHeader>Tournament Name</Table.Column>
                    <Table.Column>Game</Table.Column>
                    <Table.Column>Entry Fee</Table.Column>
                    <Table.Column>Prize Pool</Table.Column>
                    <Table.Column>Spots</Table.Column>
                    <Table.Column>Status</Table.Column>
                    <Table.Column>Starts At</Table.Column>
                    <Table.Column className="text-right">Actions</Table.Column>
                  </Table.Header>
                  <Table.Body
                    renderEmptyState={() => (
                      <div className="py-12 text-center text-sm text-muted">
                        No tournaments created.
                      </div>
                    )}
                  >
                    {tournaments.map((t) => {
                      const regCount = t.registeredPlayers
                        ? Object.keys(t.registeredPlayers).length
                        : 0;
                      const isFull = regCount >= t.maxPlayers;

                      return (
                        <Table.Row key={t.id}>
                          <Table.Cell className="font-medium text-foreground">{t.name}</Table.Cell>
                          <Table.Cell className="text-xs text-muted">
                            {getGameName(t.gameId)}
                          </Table.Cell>
                          <Table.Cell className="tabular-nums">₹{t.entryFee}</Table.Cell>
                          <Table.Cell className="font-semibold text-accent tabular-nums">
                            ₹{t.prizePool}
                          </Table.Cell>
                          <Table.Cell className="text-xs tabular-nums">
                            <span className={isFull ? 'font-semibold text-danger' : 'text-muted'}>
                              {regCount}
                            </span>{' '}
                            / <span className="font-semibold text-foreground">{t.maxPlayers}</span>
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={STATUS_COLOR_MAP[t.status] || 'default'}
                              variant="soft"
                              size="sm"
                            >
                              {t.status.toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {new Date(t.startTime).toLocaleString([], {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="flex items-center justify-end gap-2">
                              {canViewPlayers && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  isDisabled={isTournamentsLocked}
                                  onPress={() => handleOpenPlayers(t)}
                                >
                                  <Users size={14} />
                                  Players
                                </Button>
                              )}
                              {canEdit && (
                                <Button
                                  variant={t.showIdPass ? 'primary' : t.roomScheduleEnabled ? 'secondary' : 'tertiary'}
                                  size="sm"
                                  isDisabled={isTournamentsLocked}
                                  onPress={() => handleOpenQuickSchedule(t)}
                                  aria-label={`Schedule ID and Password for ${t.name}`}
                                >
                                  {t.showIdPass ? (
                                    <KeyRound size={14} />
                                  ) : (
                                    <CalendarClock size={14} />
                                  )}
                                  {t.showIdPass
                                    ? 'ID Live'
                                    : t.roomScheduleEnabled
                                    ? 'Scheduled'
                                    : 'Schedule ID'}
                                </Button>
                              )}
                              {canEdit && (
                                <Button
                                  isIconOnly
                                  variant="tertiary"
                                  size="sm"
                                  isDisabled={isTournamentsLocked}
                                  aria-label={`Edit ${t.name}`}
                                  onPress={() => handleOpenEdit(t)}
                                >
                                  <Pencil size={14} />
                                </Button>
                              )}
                              {canDelete && (
                                <Button
                                  isIconOnly
                                  variant="danger-soft"
                                  size="sm"
                                  aria-label={`Delete ${t.name}`}
                                  onPress={() => handleDelete(t.id)}
                                >
                                  <Trash2 size={14} />
                                </Button>
                              )}
                            </div>
                          </Table.Cell>
                        </Table.Row>
                      );
                    })}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          </Card.Content>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal isOpen={showModal} onOpenChange={(open) => !open && setShowModal(false)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>{editId ? 'Edit Tournament' : 'Create Tournament'}</Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="space-y-5 pt-2">
                  {msg && (
                    <Alert status={msg.type}>
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description>{msg.text}</Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField isRequired fullWidth>
                      <Label>Tournament Name</Label>
                      <Input
                        variant="secondary"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Daily Bermuda Rush"
                      />
                    </TextField>

                    <Select
                      variant="secondary"
                      selectedKey={gameId || undefined}
                      onSelectionChange={(k) => k && setGameId(String(k))}
                      placeholder="-- Select Game --"
                      fullWidth
                    >
                      <Label>Game Category</Label>
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {games.map((g) => (
                            <ListBox.Item key={g.id} id={g.id} textValue={g.name}>
                              {g.name}
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <TextField isRequired fullWidth>
                      <Label>Start Time</Label>
                      <Input
                        variant="secondary"
                        type="datetime-local"
                        value={startTimeStr}
                        onChange={(e) => setStartTimeStr(e.target.value)}
                      />
                    </TextField>

                    <Select
                      variant="secondary"
                      selectedKey={status}
                      onSelectionChange={(k) =>
                        k && setStatus(String(k) as Tournament['status'])
                      }
                      fullWidth
                    >
                      <Label>Match Status</Label>
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item id="upcoming" textValue="Upcoming">
                            Upcoming
                          </ListBox.Item>
                          <ListBox.Item id="ongoing" textValue="Ongoing">
                            Ongoing
                          </ListBox.Item>
                          <ListBox.Item id="completed" textValue="Completed">
                            Completed
                          </ListBox.Item>
                          <ListBox.Item id="result" textValue="Result Declared">
                            Result Declared
                          </ListBox.Item>
                          <ListBox.Item id="cancelled" textValue="Cancelled">
                            Cancelled
                          </ListBox.Item>
                        </ListBox>
                      </Select.Popover>
                    </Select>

                    <Select
                      variant="secondary"
                      selectedKey={mode}
                      onSelectionChange={(k) => k && setMode(String(k) as Tournament['mode'])}
                      fullWidth
                    >
                      <Label>Match Mode</Label>
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item id="Solo" textValue="Solo Mode">
                            Solo Mode
                          </ListBox.Item>
                          <ListBox.Item id="Duo" textValue="Duo Mode">
                            Duo Mode
                          </ListBox.Item>
                          <ListBox.Item id="Squad" textValue="Squad Mode (4 Players)">
                            Squad Mode (4 Players)
                          </ListBox.Item>
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <TextField isRequired fullWidth>
                      <Label>Entry Fee (₹)</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(entryFee)}
                        onChange={(e) => setEntryFee(Number(e.target.value))}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>Prize Pool (₹)</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(prizePool)}
                        onChange={(e) => setPrizePool(Number(e.target.value))}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>Per Kill (₹)</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(perKillPrize)}
                        onChange={(e) => setPerKillPrize(Number(e.target.value))}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>Max Players</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(maxPlayers)}
                        onChange={(e) => setMaxPlayers(Number(e.target.value))}
                      />
                    </TextField>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Select
                      variant="secondary"
                      isRequired
                      selectedKey={mapSelection || undefined}
                      onSelectionChange={(k) => {
                        const val = k ? String(k) : '';
                        setMapSelection(val);
                        if (val !== CUSTOM_MAP_OPTION) setCustomMapName('');
                      }}
                      placeholder="-- Select Map --"
                      fullWidth
                    >
                      <Label>Map Name</Label>
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {[...DEFAULT_MAP_OPTIONS, ...savedCustomMaps].map((m) => (
                            <ListBox.Item key={m} id={m} textValue={m}>
                              {m}
                            </ListBox.Item>
                          ))}
                          <ListBox.Item
                            key={CUSTOM_MAP_OPTION}
                            id={CUSTOM_MAP_OPTION}
                            textValue="Type your Own"
                          >
                            Type your Own...
                          </ListBox.Item>
                        </ListBox>
                      </Select.Popover>
                    </Select>

                    {mapSelection === CUSTOM_MAP_OPTION ? (
                      <TextField isRequired fullWidth>
                        <Label>Custom Map Name</Label>
                        <Input
                          variant="secondary"
                          value={customMapName}
                          onChange={(e) => setCustomMapName(e.target.value)}
                          placeholder="Enter custom map name"
                          autoFocus
                        />
                      </TextField>
                    ) : (
                      <TextField fullWidth>
                        <Label>Custom Tags (comma-separated)</Label>
                        <Input
                          variant="secondary"
                          value={tagsStr}
                          onChange={(e) => setTagsStr(e.target.value)}
                          placeholder="Optional custom tags"
                        />
                      </TextField>
                    )}
                  </div>

                  {mapSelection === CUSTOM_MAP_OPTION && (
                    <TextField fullWidth>
                      <Label>Custom Tags (comma-separated)</Label>
                      <Input
                        variant="secondary"
                        value={tagsStr}
                        onChange={(e) => setTagsStr(e.target.value)}
                        placeholder="Optional custom tags"
                      />
                    </TextField>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">
                        Tournament Banner
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onPress={() => bannerFileInputRef.current?.click()}
                          isDisabled={bannerUploading}
                        >
                          {bannerUploading ? (
                            <Spinner size="sm" color="current" />
                          ) : (
                            <UploadCloud size={14} />
                          )}
                          {bannerUploading ? 'Uploading...' : 'Upload Banner'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onPress={() => setShowMasterBannerPicker(true)}
                        >
                          <ImageIcon size={14} />
                          Select from Library ({masterMatchBanners.length})
                        </Button>
                        <input
                          ref={bannerFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleBannerUpload}
                        />
                      </div>
                    </div>

                    {bannerUrl && (
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-secondary p-2.5">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <img
                            src={bannerUrl}
                            alt="Banner Preview"
                            className="h-11 w-20 shrink-0 rounded-lg object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <span className="truncate text-xs text-muted">{bannerUrl}</span>
                        </div>
                        <Button
                          type="button"
                          variant="danger-soft"
                          size="sm"
                          onPress={() => setBannerUrl('')}
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 rounded-2xl bg-surface-secondary p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <TextField fullWidth>
                        <Label>Custom Room ID</Label>
                        <Input
                          value={roomId}
                          onChange={(e) => setRoomId(e.target.value)}
                          placeholder="Room ID"
                        />
                      </TextField>
                      <TextField fullWidth>
                        <Label>Room Password</Label>
                        <Input
                          value={roomPassword}
                          onChange={(e) => setRoomPassword(e.target.value)}
                          placeholder="Password"
                        />
                      </TextField>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-sm font-medium text-foreground">
                        Show Room Credentials to Players
                      </span>
                      <Switch
                        isSelected={showIdPass}
                        onChange={(val) => {
                          setShowIdPass(val);
                          if (val) setRoomScheduleEnabled(false);
                        }}
                        aria-label="Show credentials to players"
                      >
                        <Switch.Content>
                          <Switch.Control>
                            <Switch.Thumb />
                          </Switch.Control>
                        </Switch.Content>
                      </Switch>
                    </div>
                    {!showIdPass && (
                      <div className="space-y-2.5 border-t border-white/10 pt-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <CalendarClock size={14} className="text-accent" />
                              Schedule Auto-Show ID &amp; Password
                            </div>
                            <p className="text-[11px] text-muted">
                              Automatically turns ON Show Credentials at the chosen time and sends a push alert to registered players.
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant={roomScheduleEnabled ? 'primary' : 'tertiary'}
                            onPress={() => setRoomScheduleEnabled((prev) => !prev)}
                          >
                            <Clock size={13} />
                            {roomScheduleEnabled ? 'Scheduled' : 'Schedule'}
                          </Button>
                        </div>
                        {roomScheduleEnabled && (
                          <div className="space-y-2">
                            <Input
                              variant="secondary"
                              type="datetime-local"
                              value={roomScheduleTimeStr}
                              onChange={(e) => setRoomScheduleTimeStr(e.target.value)}
                            />
                            {startTimeStr && (
                              <div className="flex flex-wrap gap-1.5">
                                {[15, 10, 5].map((mins) => (
                                  <Button
                                    key={mins}
                                    type="button"
                                    size="sm"
                                    variant="tertiary"
                                    className="h-7 px-2.5 text-xs"
                                    onPress={() => {
                                      const base = new Date(startTimeStr).getTime();
                                      if (Number.isFinite(base)) {
                                        setRoomScheduleTimeStr(toLocalDateTimeInput(base - mins * 60 * 1000));
                                      }
                                    }}
                                  >
                                    {mins}m before start
                                  </Button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField fullWidth>
                      <Label>Prize Payout Mapping (&quot;Rank: Prize&quot;)</Label>
                      <TextArea
                        variant="secondary"
                        rows={4}
                        className="font-mono text-xs"
                        value={prizeDistStr}
                        onChange={(e) => setPrizeDistStr(e.target.value)}
                        placeholder={'1: 50\n2: 30\n3: 20'}
                      />
                    </TextField>

                    <TextField fullWidth>
                      <Label>Guidelines &amp; Rules</Label>
                      <TextArea
                        variant="secondary"
                        rows={4}
                        className="text-xs"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Rules list..."
                      />
                    </TextField>
                  </div>

                  {/* Banned Items Section */}
                  <div className="space-y-3 rounded-2xl bg-surface-secondary p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                          <Ban size={15} className="text-danger" />
                          Banned Items ({bannedItems.length})
                        </div>
                        <p className="text-xs text-muted">
                          Displayed in a 3-column grid inside the player Rules page.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onPress={handleOpenAddBannedItem}
                      >
                        <Plus size={14} />
                        Add Item
                      </Button>
                    </div>

                    {bannedItems.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {bannedItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2.5 rounded-xl bg-surface p-2.5"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-10 w-10 shrink-0 rounded-lg bg-surface-secondary object-contain p-1"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-foreground">
                                  {item.name}
                                </div>
                                {item.description && (
                                  <div className="truncate text-[11px] text-muted">
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            </div>
                            <Button
                              type="button"
                              isIconOnly
                              size="sm"
                              variant="danger-soft"
                              aria-label={`Remove ${item.name}`}
                              onPress={() =>
                                setBannedItems((prev) => prev.filter((x) => x.id !== item.id))
                              }
                            >
                              <Trash2 size={13} />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Modal.Body>
                <Modal.Footer className="gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onPress={() => setShowModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="tertiary"
                    onPress={() => setShowCardPreview(true)}
                  >
                    <Eye size={14} />
                    Preview Card
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={saving}>
                    {saving && <Spinner size="sm" color="current" />}
                    {saving ? 'Saving...' : 'Save'}
                  </Button>
                </Modal.Footer>
              </form>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Master Match Banners Read-Only Picker */}
      <Modal
        isOpen={showMasterBannerPicker}
        onOpenChange={(open) => !open && setShowMasterBannerPicker(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>Select Match Banner</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                {masterMatchBanners.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted">
                    No banners found in Match Banner Library yet. Upload one above or in Image Library.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {masterMatchBanners.map((b) => {
                      const isSelected = b.url === bannerUrl;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setBannerUrl(b.url);
                            setShowMasterBannerPicker(false);
                          }}
                          className="group relative aspect-video cursor-pointer overflow-hidden rounded-xl bg-surface-secondary"
                        >
                          <img
                            src={b.url}
                            alt={b.label || 'Match Banner'}
                            className="h-full w-full object-cover transition-transform group-hover:scale-105"
                          />
                          {b.label && (
                            <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                              {b.label}
                            </span>
                          )}
                          {isSelected && (
                            <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white">
                              <Check size={14} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={() => setShowMasterBannerPicker(false)}>
                  Close
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Add Banned Item Modal (ItemID2 + ff-item image search) */}
      <Modal
        isOpen={showBannedItemModal}
        onOpenChange={(open) => !open && setShowBannedItemModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2">
                  <Ban size={16} className="text-danger" />
                  Add Banned Item
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-4 pt-2">
                {bannedModalErr && (
                  <Alert status="danger">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Description>{bannedModalErr}</Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Search Item Image (ItemID2 &amp; FF-Item Index)</Label>
                    <div className="flex items-center gap-2 text-xs">
                      <a
                        href={buildExternalItemSearchUrls(itemSearchQuery).itemId2Url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        ItemID2 <ExternalLink size={11} />
                      </a>
                      <span className="text-muted">·</span>
                      <a
                        href={buildExternalItemSearchUrls(itemSearchQuery).ffItemUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        FF-Item <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      variant="secondary"
                      value={itemSearchQuery}
                      onChange={(e) => {
                        setItemSearchQuery(e.target.value);
                        setBannedModalErr('');
                      }}
                      placeholder="Search e.g. AWM, M1887, Gloo Wall, Landmine, Flashbang, Chrono..."
                    />
                  </div>
                  {!itemSearchQuery.trim() && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {['AWM', 'M1887', 'Double Vector', 'Landmine', 'Flashbang', 'Gloo Wall', 'Vest'].map(
                        (quickTerm) => (
                          <Button
                            key={quickTerm}
                            type="button"
                            size="sm"
                            variant="tertiary"
                            className="h-7 px-2.5 text-xs"
                            onPress={() => setItemSearchQuery(quickTerm)}
                          >
                            <Search size={11} />
                            {quickTerm}
                          </Button>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Search Results Gallery */}
                {catalogError && (
                  <Alert status="warning">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Description>
                        Could not fetch remote catalog ({catalogError}). You can paste any image URL manually below.
                      </Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}

                {catalogLoading ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-surface-secondary py-10 text-xs text-muted">
                    <Spinner size="sm" />
                    Searching item catalog...
                  </div>
                ) : itemSearchQuery.trim() ? (
                  searchResults.length === 0 ? (
                    <div className="rounded-2xl bg-surface-secondary py-8 text-center text-xs text-muted">
                      No matching items found for &ldquo;{itemSearchQuery}&rdquo;. Try another keyword or paste a custom image URL below.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-2xl bg-surface-secondary p-2.5">
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                        {searchResults.map((res) => {
                          const resolvedUrl =
                            workingUrlsMap[res.itemID] || res.candidateUrls[0] || '';
                          const isSelected =
                            selectedSearchItemId === res.itemID &&
                            bannedImgInput === resolvedUrl;
                          return (
                            <button
                              key={res.itemID}
                              type="button"
                              onClick={() => {
                                setSelectedSearchItemId(res.itemID);
                                setBannedImgInput(resolvedUrl);
                                if (!bannedNameInput.trim()) {
                                  setBannedNameInput(res.name);
                                }
                                setBannedModalErr('');
                              }}
                              className={`relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl p-2 text-center transition-colors ${
                                isSelected
                                  ? 'bg-accent/20 ring-2 ring-accent'
                                  : 'bg-surface hover:bg-surface-tertiary'
                              }`}
                            >
                              <FfResultThumb
                                urls={res.candidateUrls}
                                alt={res.name}
                                className="h-12 w-12 object-contain"
                                onWorkingUrl={(okUrl) =>
                                  setWorkingUrlsMap((prev) =>
                                    prev[res.itemID] === okUrl
                                      ? prev
                                      : { ...prev, [res.itemID]: okUrl }
                                  )
                                }
                              />
                              <span className="line-clamp-2 w-full text-[11px] leading-tight font-medium text-foreground">
                                {res.name}
                              </span>
                              <span className="font-mono text-[10px] text-muted">
                                #{res.itemID}
                              </span>
                              {isSelected && (
                                <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-white">
                                  <Check size={12} />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : null}

                {/* Selected Item Details Form */}
                <div className="space-y-3 rounded-2xl bg-surface-secondary p-3.5">
                  <div className="flex items-center gap-3">
                    {bannedImgInput ? (
                      <img
                        src={bannedImgInput}
                        alt={bannedNameInput || 'Selected item'}
                        className="h-14 w-14 shrink-0 rounded-xl bg-surface object-contain p-1.5"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface text-muted">
                        <ImageIcon size={20} />
                      </div>
                    )}
                    <TextField fullWidth>
                      <Label>Image URL (auto-filled when selecting an item above)</Label>
                      <Input
                        variant="secondary"
                        value={bannedImgInput}
                        onChange={(e) => {
                          setBannedImgInput(e.target.value);
                          setBannedModalErr('');
                        }}
                        placeholder="https://..."
                      />
                    </TextField>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <TextField isRequired fullWidth>
                      <Label>Item Name</Label>
                      <Input
                        variant="secondary"
                        value={bannedNameInput}
                        onChange={(e) => {
                          setBannedNameInput(e.target.value);
                          setBannedModalErr('');
                        }}
                        placeholder="e.g. AWM / Gloo Wall / Landmine"
                      />
                    </TextField>

                    <TextField fullWidth>
                      <Label>Additional Description (Optional)</Label>
                      <Input
                        variant="secondary"
                        value={bannedDescInput}
                        onChange={(e) => setBannedDescInput(e.target.value)}
                        placeholder="e.g. Strictly prohibited in Clash Squad"
                      />
                    </TextField>
                  </div>
                </div>
              </Modal.Body>
              <Modal.Footer className="gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onPress={() => setShowBannedItemModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onPress={handleConfirmBannedItem}
                >
                  <Check size={14} />
                  Confirm
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Match Card Preview Modal */}
      <Modal
        isOpen={showCardPreview}
        onOpenChange={(open) => !open && setShowCardPreview(false)}
      >
        <Modal.Backdrop>
          <Modal.Container size="sm">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>Match Card Preview</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <Card variant="secondary" className="overflow-hidden border-0">
                  <div className="relative aspect-video w-full overflow-hidden">
                    <img
                      src={
                        bannerUrl ||
                        makeSvgPlaceholder('Match Banner')
                      }
                      alt="Tournament Banner"
                      className="h-full w-full object-cover"
                      style={{
                        WebkitMaskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 34%, rgba(0,0,0,0.86) 48%, rgba(0,0,0,0.56) 63%, rgba(0,0,0,0.25) 78%, rgba(0,0,0,0.07) 90%, rgba(0,0,0,0.015) 96%, rgba(0,0,0,0) 100%)',
                        maskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 34%, rgba(0,0,0,0.86) 48%, rgba(0,0,0,0.56) 63%, rgba(0,0,0,0.25) 78%, rgba(0,0,0,0.07) 90%, rgba(0,0,0,0.015) 96%, rgba(0,0,0,0) 100%)',
                      }}
                    />
                    {(mapSelection === CUSTOM_MAP_OPTION ? customMapName.trim() : mapSelection.trim()) && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '116px',
                          height: '27px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0 12px',
                          background: 'linear-gradient(115deg, #FEF08A 0%, #FACC15 48%, #F59E0B 100%)',
                          color: '#090D16',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          borderBottomRightRadius: '16px',
                        }}
                      >
                        <span className="truncate">
                          {mapSelection === CUSTOM_MAP_OPTION
                            ? customMapName.trim()
                            : mapSelection.trim()}
                        </span>
                      </div>
                    )}
                    {mode && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          right: 0,
                          width: '116px',
                          height: '27px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '0 12px',
                          background: 'linear-gradient(245deg, #FEF08A 0%, #FACC15 48%, #F59E0B 100%)',
                          color: '#090D16',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          borderBottomLeftRadius: '16px',
                        }}
                      >
                        <span className="truncate">{mode}</span>
                      </div>
                    )}
                  </div>
                  <Card.Content className="relative z-10 -mt-12 space-y-3 overflow-hidden p-4 pt-2.5">
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        overflow: 'hidden',
                        pointerEvents: 'none',
                        zIndex: 0,
                        WebkitMaskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.45) 18%, rgba(0,0,0,0.9) 34%, rgba(0,0,0,0.52) 66%, rgba(0,0,0,0.12) 88%, rgba(0,0,0,0) 100%)',
                        maskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.45) 18%, rgba(0,0,0,0.9) 34%, rgba(0,0,0,0.52) 66%, rgba(0,0,0,0.12) 88%, rgba(0,0,0,0) 100%)',
                      }}
                    >
                      <img
                        src={bannerUrl || makeSvgPlaceholder('Match Banner')}
                        alt=""
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          transform: 'scaleY(-1) scale(1.28)',
                          filter: 'blur(22px) saturate(1.2)',
                          opacity: 0.15,
                        }}
                      />
                    </div>
                    <div className="relative z-10 flex items-center gap-2">
                      <h3 className="flex min-w-0 items-center gap-1.5 text-base font-semibold text-foreground">
                        <Gamepad2 size={16} className="shrink-0 text-accent" />
                        <span className="truncate">{name || 'Bermuda Grand Cup'}</span>
                      </h3>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                          <Calendar size={13} className="shrink-0" />
                          <span className="truncate">
                            {startTimeStr
                              ? new Date(startTimeStr).toLocaleString([], {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                              : '07/15/2026, 18:00'}
                          </span>
                        </p>
                        <Chip color="warning" variant="soft" size="sm" className="shrink-0">
                          02d 14h 30m
                        </Chip>
                      </div>
                      {tagsStr.split(',').map((s) => s.trim()).filter(Boolean).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {tagsStr
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((tag, idx) => (
                              <Chip key={`${tag}-${idx}`} variant="soft" size="sm">
                                {tag}
                              </Chip>
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 divide-x divide-dashed divide-white/15 rounded-xl bg-surface p-3 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <span className="mb-1 block text-[11px] text-muted">Prize Pool</span>
                        <strong className="inline-flex min-h-6 items-center gap-1 text-sm text-warning">
                          <Trophy size={13} />₹{prizePool || 0}
                        </strong>
                      </div>
                      <div className="flex flex-col items-center justify-center">
                        <span className="mb-1 block text-[11px] text-muted">Per Kill</span>
                        <strong className="inline-flex min-h-6 items-center text-sm text-foreground">₹{perKillPrize || 0}</strong>
                      </div>
                      <div className="flex flex-col items-center justify-center">
                        <span className="mb-1 block text-[11px] text-muted">Entry Fee</span>
                        <strong className="inline-flex min-h-6 items-center text-sm text-accent">
                          {entryFee > 0 ? `₹${entryFee}` : 'Free'}
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-muted">
                        <span>{maxPlayers || 100} Spots Left</span>
                        <span>0 / {maxPlayers || 100}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                        <div className="h-full w-0 rounded-full bg-warning" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Button variant="secondary" size="sm" isDisabled>
                        Rules
                      </Button>
                      <Button variant="primary" size="sm" isDisabled>
                        ₹{entryFee} Join
                      </Button>
                    </div>
                  </Card.Content>
                </Card>
              </Modal.Body>
              <Modal.Footer>
                <Button variant="secondary" onPress={() => setShowCardPreview(false)}>
                  Close Preview
                </Button>
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Registered Players Modal */}
      <Modal
        isOpen={showPlayersModal && Boolean(selectedTourney)}
        onOpenChange={(open) => !open && setShowPlayersModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              {selectedTourney && (
                <>
                  <Modal.Header>
                    <Modal.Heading>Match Registration Roster</Modal.Heading>
                    <p className="text-xs text-muted">{selectedTourney.name}</p>
                  </Modal.Header>
                  <Modal.Body className="space-y-4">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <Card variant="secondary">
                        <Card.Content className="p-3">
                          <span className="block text-[11px] text-muted uppercase">Total Spots</span>
                          <strong className="text-base text-foreground tabular-nums">
                            {selectedTourney.maxPlayers}
                          </strong>
                        </Card.Content>
                      </Card>
                      <Card variant="secondary">
                        <Card.Content className="p-3">
                          <span className="block text-[11px] text-muted uppercase">Joined</span>
                          <strong className="text-base text-success tabular-nums">
                            {registeredPlayersList.length}
                          </strong>
                        </Card.Content>
                      </Card>
                      <Card variant="secondary">
                        <Card.Content className="p-3">
                          <span className="block text-[11px] text-muted uppercase">Remaining</span>
                          <strong className="text-base text-accent tabular-nums">
                            {Math.max(
                              0,
                              selectedTourney.maxPlayers - registeredPlayersList.length
                            )}
                          </strong>
                        </Card.Content>
                      </Card>
                    </div>

                    {loadingPlayers ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted">
                        <Spinner size="lg" />
                        <span className="text-xs">Retrieving player entries...</span>
                      </div>
                    ) : registeredPlayersList.length > 0 ? (
                      <div className="space-y-3">
                        {registeredPlayersList.map((player, idx) => (
                          <Card key={player.uid} variant="secondary">
                            <Card.Content className="space-y-2 p-3">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <Avatar size="sm">
                                    <Avatar.Image
                                      src={
                                        player.photoURL ||
                                        getRandomLibraryAvatar(
                                          libraryAvatars,
                                          `admin-tourney-player-${player.uid}`,
                                          player.displayName
                                        )
                                      }
                                      alt={player.displayName}
                                    />
                                    <Avatar.Fallback>
                                      {(player.displayName || 'P').slice(0, 2).toUpperCase()}
                                    </Avatar.Fallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="truncate text-sm font-semibold text-foreground">
                                        {player.displayName}
                                      </span>
                                      <Chip color="warning" variant="soft" size="sm">
                                        #{idx + 1}
                                      </Chip>
                                      {player.teammates?.length > 0 && (
                                        <Chip variant="soft" size="sm">
                                          {player.teammates.length === 1 ? 'Duo' : 'Squad'}
                                        </Chip>
                                      )}
                                    </div>
                                    <div className="text-xs text-accent">
                                      {player.username}{' '}
                                      <span className="text-muted">· {player.gameUid}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  <Chip color="success" variant="soft" size="sm">
                                    ₹{player.entryFeePaid}
                                  </Chip>
                                  {canRemovePlayer && (
                                    <Button
                                      isIconOnly
                                      variant="danger-soft"
                                      size="sm"
                                      aria-label={`Remove ${player.displayName}`}
                                      onPress={() => {
                                        setRemovingPlayer(player);
                                        setRemoveReason('');
                                        setShowRemoveConfirm(true);
                                      }}
                                    >
                                      <UserMinus size={14} />
                                    </Button>
                                  )}
                                </div>
                              </div>

                              {player.teammates?.length > 0 && (
                                <div className="space-y-1.5 border-l border-separator pl-4 ml-4">
                                  {player.teammates.map((tm: any, tmIdx: number) => (
                                    <div
                                      key={tmIdx}
                                      className="flex items-center gap-2 text-xs text-muted"
                                    >
                                      <CornerDownRight size={13} />
                                      <span className="font-medium text-foreground">
                                        {tm.username}
                                      </span>
                                      <span>· UID: {tm.gameUid}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </Card.Content>
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <div className="py-10 text-center text-sm text-muted">
                        No registered participants in this match yet.
                      </div>
                    )}
                  </Modal.Body>
                  <Modal.Footer>
                    <Button variant="secondary" fullWidth onPress={() => setShowPlayersModal(false)}>
                      Close Roster
                    </Button>
                  </Modal.Footer>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Remove Player & Refund Modal */}
      <Modal
        isOpen={showRemoveConfirm && Boolean(selectedTourney) && Boolean(removingPlayer)}
        onOpenChange={(open) => !open && setShowRemoveConfirm(false)}
      >
        <Modal.Backdrop>
          <Modal.Container size="sm">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {selectedTourney && removingPlayer && (
                <>
                  <Modal.Header>
                    <Modal.Heading className="text-danger">Confirm Player Removal</Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleRemovePlayerSubmit}>
                    <Modal.Body className="space-y-4">
                      <Alert status="danger">
                        <Alert.Indicator />
                        <Alert.Content>
                          <Alert.Description>
                            Removing <strong>{removingPlayer.displayName}</strong> (
                            {removingPlayer.username}) refunds{' '}
                            <strong>₹{removingPlayer.entryFeePaid}</strong> to their wallet.
                          </Alert.Description>
                        </Alert.Content>
                      </Alert>

                      <TextField isRequired fullWidth>
                        <Label>Reason for Removal (Sent to Player)</Label>
                        <TextArea
                          variant="secondary"
                          rows={3}
                          value={removeReason}
                          onChange={(e) => setRemoveReason(e.target.value)}
                          placeholder="e.g. Incomplete profile / Wrong game name / Code of conduct violation"
                        />
                      </TextField>
                    </Modal.Body>
                    <Modal.Footer className="gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onPress={() => setShowRemoveConfirm(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="danger" isDisabled={removeLoading}>
                        {removeLoading && <Spinner size="sm" color="current" />}
                        {removeLoading ? 'Removing & Refunding...' : 'Confirm Remove'}
                      </Button>
                    </Modal.Footer>
                  </form>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Quick ID & Password Schedule Modal */}
      <Modal
        isOpen={Boolean(scheduleTarget)}
        onOpenChange={(open) => !open && setScheduleTarget(null)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="sm">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {scheduleTarget && (
                <>
                  <Modal.Header>
                    <Modal.Heading className="flex items-center gap-2">
                      <CalendarClock size={16} className="text-accent" />
                      ID &amp; Password — {scheduleTarget.name}
                    </Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleSaveQuickSchedule}>
                    <Modal.Body className="space-y-4">
                      {quickErr && (
                        <Alert status="danger">
                          <Alert.Indicator />
                          <Alert.Content>
                            <Alert.Description>{quickErr}</Alert.Description>
                          </Alert.Content>
                        </Alert>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <TextField fullWidth>
                          <Label>Room ID</Label>
                          <Input
                            variant="secondary"
                            value={quickRoomId}
                            onChange={(e) => setQuickRoomId(e.target.value)}
                            placeholder="Room ID"
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label>Room Password</Label>
                          <Input
                            variant="secondary"
                            value={quickRoomPass}
                            onChange={(e) => setQuickRoomPass(e.target.value)}
                            placeholder="Password"
                          />
                        </TextField>
                      </div>

                      <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-secondary p-3">
                        <div>
                          <div className="text-sm font-medium text-foreground">
                            Show ID &amp; Password Now
                          </div>
                          <div className="text-[11px] text-muted">
                            Turning ON sends instant push alert to joined players
                          </div>
                        </div>
                        <Switch
                          isSelected={quickShowIdPass}
                          onChange={(val) => {
                            setQuickShowIdPass(val);
                            if (val) setQuickScheduleEnabled(false);
                          }}
                          aria-label="Show Room ID and Password now"
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </div>

                      {!quickShowIdPass && (
                        <div className="space-y-3 rounded-xl bg-surface-secondary p-3">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium text-foreground">
                                Schedule Auto-Show
                              </div>
                              <div className="text-[11px] text-muted">
                                Automatically switches ON at this exact time &amp; sends push
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={quickScheduleEnabled ? 'primary' : 'tertiary'}
                              onPress={() => setQuickScheduleEnabled((p) => !p)}
                            >
                              <Clock size={13} />
                              {quickScheduleEnabled ? 'Enabled' : 'Schedule'}
                            </Button>
                          </div>

                          {quickScheduleEnabled && (
                            <div className="space-y-2">
                              <Input
                                variant="secondary"
                                type="datetime-local"
                                value={quickScheduleTimeStr}
                                onChange={(e) => setQuickScheduleTimeStr(e.target.value)}
                              />
                              {scheduleTarget.startTime > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {[15, 10, 5].map((mins) => (
                                    <Button
                                      key={mins}
                                      type="button"
                                      size="sm"
                                      variant="tertiary"
                                      className="h-7 px-2.5 text-xs"
                                      onPress={() =>
                                        setQuickScheduleTimeStr(
                                          toLocalDateTimeInput(
                                            scheduleTarget.startTime - mins * 60 * 1000
                                          )
                                        )
                                      }
                                    >
                                      {mins}m before match
                                    </Button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </Modal.Body>
                    <Modal.Footer className="gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onPress={() => setScheduleTarget(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" isDisabled={quickSaving}>
                        {quickSaving && <Spinner size="sm" color="current" />}
                        {quickSaving ? 'Saving...' : 'Save Settings'}
                      </Button>
                    </Modal.Footer>
                  </form>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminTournaments;
