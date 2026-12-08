import React, { useEffect, useState } from 'react';
import { 
  ref, 
  get, 
  set, 
  update, 
  push, 
  runTransaction,
  serverTimestamp 
} from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import MatchResultsModal from './MatchResultsModal';
import type { BannedItem } from '../../utils/ffItemSearch';
import { getRandomLibraryAvatar, useImageLibraryAvatars } from '../../utils/avatarLibrary';
import { useBackModal } from '../../hooks/useBackNav';
import { makeSvgPlaceholder, preloadImages } from '../../utils/imageCache';
import { getCachedRtdb, setCachedRtdb } from '../../utils/rtdbCache';
import { uploadImageOptimized } from '../../utils/uploadImage';
import StripMarqueeText from '../common/StripMarqueeText';

interface TournamentsProps {
  gameId: string;
  gameName: string;
  onOpenChat: (tournamentId: string, tournamentName: string) => void;
  onBack: () => void;
  initialSelectedTournamentId?: string | null;
  initialModalType?: 'rules' | 'players' | 'idpass' | null;
}

interface Tournament {
  id: string;
  name: string;
  gameId: string;
  mode: string;
  map?: string;
  tags?: string[];
  entryFee: number;
  perKillPrize: number;
  prizePool: number;
  startTime: number;
  status: 'upcoming' | 'ongoing' | 'completed' | 'result' | 'cancelled';
  bannerUrl?: string;
  maxPlayers?: number;
  description?: string;
  prizeDistribution?: Record<string, any> | string;
  roomId?: string;
  roomPassword?: string;
  showIdPass?: boolean;
  bannedItems?: BannedItem[];
  registeredPlayers?: Record<string, any>;
  fullResults?: any[];
}

const KNOWN_MAP_NAMES = [
  'Bermuda Remastered',
  'Bermuda',
  'Iron Cage',
  'Purgatory',
  'Nexterra',
  'Kalahari',
  'Lavik',
  'Livik',
  'Sanhok',
  'Craftland',
  'Erangel',
  'Miramar',
  'Vikendi',
];

const resolveTournamentMapLabel = (t: { map?: string; tags?: string[]; name?: string }): string => {
  const explicit = (t.map || '').trim();
  if (explicit) return explicit;
  const searchPool = [...(t.tags || []), t.name || ''].join(' ').toLowerCase();
  const matched = KNOWN_MAP_NAMES.find((m) => searchPool.includes(m.toLowerCase()));
  return matched || '';
};

/** Convert "#RRGGBB" → "R, G, B" for CSS rgba() */
const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

const Tournaments: React.FC<TournamentsProps> = ({ 
  gameId, 
  gameName, 
  onOpenChat, 
  onBack,
  initialSelectedTournamentId = null,
  initialModalType = null
}) => {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);
  const libraryAvatars = useImageLibraryAvatars();

  useEffect(() => {
    console.log('Loading matches for', gameName, 'back action:', !!onBack);
  }, [gameName, onBack]);

  const [activeTab, setActiveTab] = useState<'upcoming' | 'ongoing' | 'completed'>('upcoming');
  const tourneyCacheKey = `tournaments_${gameId}_${activeTab}`;
  const cachedTourneys = getCachedRtdb<Tournament[]>(tourneyCacheKey);
  const [tournaments, setTournaments] = useState<Tournament[]>(() => cachedTourneys || []);
  const [loading, setLoading] = useState(!cachedTourneys);
  const [registrationMode, setRegistrationMode] = useState<'manual' | 'api'>('manual');

  // Modal active objects
  const [selectedTourney, setSelectedTourney] = useState<Tournament | null>(null);
  
  // Modals visibility toggles (backed by browser history so System Back closes open modals)
  const detailsModal = useBackModal(false, () => setActiveBannedInfo(null));
  const showDetailsModal = detailsModal.isOpen;
  const [activeBannedInfo, setActiveBannedInfo] = useState<BannedItem | null>(null);
  const joinModal = useBackModal(false);
  const showJoinModal = joinModal.isOpen;
  const idPassModal = useBackModal(false, () => setCopiedCredField(null));
  const showIdPassModal = idPassModal.isOpen;
  const [copiedCredField, setCopiedCredField] = useState<'id' | 'pass' | 'both' | null>(null);
  const playersModal = useBackModal(false);
  const showPlayersModal = playersModal.isOpen;
  const resultsModal = useBackModal(false);
  const showResultsModal = resultsModal.isOpen;
  const reportModal = useBackModal(false);
  const showReportModal = reportModal.isOpen;

  // Join Tournament form states
  const [joinUsername, setJoinUsername] = useState('');
  const [joinGameUid, setJoinGameUid] = useState('');
  const [joinTeammateName, setJoinTeammateName] = useState('');
  const [joinTeammateUid, setJoinTeammateUid] = useState('');
  const [joinTeammate2Name, setJoinTeammate2Name] = useState('');
  const [joinTeammate2Uid, setJoinTeammate2Uid] = useState('');
  const [joinTeammate3Name, setJoinTeammate3Name] = useState('');
  const [joinTeammate3Uid, setJoinTeammate3Uid] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);
  const [joinMsg, setJoinMsg] = useState<string>('');
  const [joinLoading, setJoinLoading] = useState(false);

  // UID Fetch / Player Info states
  const [fetchedPlayer, setFetchedPlayer] = useState<{
    nickname: string;
    level: number;
    rankingName: string;
    banStatus: string;
    region: string;
    levelProgress: string;
  } | null>(null);
  const [fetchingUid, setFetchingUid] = useState(false);
  const [fetchError, setFetchError] = useState<string>('');

  // Players list state
  const [registeredPlayersList, setRegisteredPlayersList] = useState<any[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);

  // Cancelled matches local dismissal tracking
  const [dismissedTournaments, setDismissedTournaments] = useState<string[]>([]);

  const handleDismissCancelled = (id: string) => {
    localStorage.setItem(`dismissed_cancelled_match_${id}`, 'true');
    setDismissedTournaments([...dismissedTournaments, id]);
  };

  // Reporting states
  const [accusedPlayerUid, setAccusedPlayerUid] = useState('');
  const [accusedTeammateUsername, setAccusedTeammateUsername] = useState('');
  const [accusedTeammateGameUid, setAccusedTeammateGameUid] = useState('');
  const [selectedTargetType, setSelectedTargetType] = useState<'leader' | 'teammate' | null>(null);
  const [reportType, setReportType] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [reportMsg, setReportMsg] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Fetch tournaments + settings
  useEffect(() => {
    const existingCache = getCachedRtdb<Tournament[]>(tourneyCacheKey);
    if (existingCache) {
      setTournaments(existingCache);
      setLoading(false);
      preloadImages(existingCache.map((t) => t.bannerUrl));
    } else {
      setLoading(true);
    }
    const fetchData = async () => {
      try {
        const [tourneysSnap, settingsSnap] = await Promise.all([
          get(ref(db, 'tournaments')),
          get(ref(db, 'settings/registrationMode'))
        ]);

        if (settingsSnap.exists()) {
          setRegistrationMode(settingsSnap.val() as 'manual' | 'api');
        }

        if (tourneysSnap.exists()) {
          const list: Tournament[] = Object.entries(tourneysSnap.val())
            .map(([id, val]: any) => ({ id, ...val }))
            .filter((t: any) => t.gameId === gameId)
            .filter((t: any) => {
              if (activeTab === 'upcoming') {
                if (t.status === 'upcoming') return true;
                const wasRegistered = currentUser && t.registeredPlayers && t.registeredPlayers[currentUser.uid];
                const isRecentCancelled = t.status === 'cancelled' && t.cancelledAt && (Date.now() - t.cancelledAt < 5 * 60 * 60 * 1000);
                const notDismissed = !dismissedTournaments.includes(t.id) && !localStorage.getItem(`dismissed_cancelled_match_${t.id}`);
                return wasRegistered && isRecentCancelled && notDismissed;
              }
              if (activeTab === 'ongoing') return t.status === 'ongoing';
              return t.status === 'completed' || t.status === 'result' || t.status === 'cancelled';
            });

          list.sort((a, b) => {
            if (activeTab === 'upcoming') return a.startTime - b.startTime;
            return b.startTime - a.startTime;
          });

          setSetTournaments(list);
          setCachedRtdb(tourneyCacheKey, list);
          preloadImages(list.map((t) => t.bannerUrl));
        } else {
          setSetTournaments([]);
          setCachedRtdb(tourneyCacheKey, []);
        }
      } catch (err) {
        console.error('Error loading tournaments:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [gameId, activeTab, dismissedTournaments]);

  // Hacky wrapper to fix state type checks
  const setSetTournaments = (val: Tournament[]) => {
    setTournaments(val);
  };

  const getTimeRemaining = (startTime: number) => {
    const diff = startTime - Date.now();
    if (diff <= 0) return 'Starting Soon';
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    let out = '';
    if (days > 0) out += `${days}d `;
    if (hours > 0 || days > 0) out += `${hours}h `;
    out += `${minutes}m`;
    return out.trim();
  };

  // Open Details Modal
  const handleOpenDetails = (t: Tournament) => {
    setSelectedTourney(t);
    detailsModal.open();
  };

  // Open ID & Password Modal
  const handleOpenIdPass = (t: Tournament) => {
    setSelectedTourney(t);
    idPassModal.open();
  };

  // Fetch and Open Players Modal
  const handleOpenPlayers = async (t: Tournament, skipHistoryPush = false) => {
    setSelectedTourney(t);
    if (skipHistoryPush) playersModal.setIsOpen(true);
    else playersModal.open();
    setLoadingPlayers(true);
    setRegisteredPlayersList([]);
    try {
      const playersRef = ref(db, `tournaments/${t.id}/registeredPlayers`);
      const snapshot = await get(playersRef);
      if (snapshot.exists()) {
        const playersData = snapshot.val();
        const uids = Object.keys(playersData);
        
        const promises = uids.map(uid => get(ref(db, `users/${uid}`)));
        const snaps = await Promise.all(promises);

        const list: any[] = [];
        snaps.forEach((s, idx) => {
          const uid = uids[idx];
          const reg = playersData[uid];
          const teammates: any[] = [];

          if (reg.teammateUsername) {
            teammates.push({
              username: reg.teammateUsername,
              gameUid: reg.teammateGameUid || 'N/A'
            });
          }
          if (reg.teammate2Username) {
            teammates.push({
              username: reg.teammate2Username,
              gameUid: reg.teammate2GameUid || 'N/A'
            });
          }
          if (reg.teammate3Username) {
            teammates.push({
              username: reg.teammate3Username,
              gameUid: reg.teammate3GameUid || 'N/A'
            });
          }

          const mainPlayer = s.exists() ? {
            uid,
            displayName: s.val().displayName || 'Player',
            photoURL: s.val().photoURL,
            appliedBadgeUrl:    s.val().appliedBadgeUrl    || '',
            appliedBadgeEffect: s.val().appliedBadgeEffect || 'light-sweep',
            appliedBadgeColor:  s.val().appliedBadgeColor  || '#FFFFFF',
            username: reg.username,
            gameUid: reg.gameUid,
            role: s.val().isAdmin ? 'ADMIN' : '',
            teammates
          } : {
            uid,
            displayName: 'Unknown Player',
            username: reg.username,
            gameUid: reg.gameUid,
            appliedBadgeUrl: '',
            appliedBadgeEffect: 'light-sweep',
            appliedBadgeColor: '#FFFFFF',
            role: '',
            teammates
          };
          
          list.push(mainPlayer);
        });
        setRegisteredPlayersList(list);
      }
    } catch (err) {
      console.error('Error fetching registered players:', err);
    } finally {
      setLoadingPlayers(false);
    }
  };

  // Open Results Modal
  const handleOpenResults = (t: Tournament) => {
    setSelectedTourney(t);
    resultsModal.open();
  };

  // Open Report Modal
  const handleOpenReport = () => {
    setAccusedPlayerUid('');
    setAccusedTeammateUsername('');
    setAccusedTeammateGameUid('');
    setSelectedTargetType(null);
    setReportType('');
    setReportDesc('');
    setEvidenceFile(null);
    setReportMsg(null);
    reportModal.open();
  };

  // Apply Coupon
  const handleApplyCoupon = async () => {
    const code = couponCode.toUpperCase().trim();
    if (!code || !selectedTourney) {
      setCouponMsg({ text: 'Please enter a code.', type: 'danger' });
      return;
    }
    setCouponMsg(null);

    try {
      const [cSnap, uSnap] = await Promise.all([
        get(ref(db, `coupons/${code}`)),
        get(ref(db, `users/${currentUser?.uid}/usedCoupons/${code}`))
      ]);

      if (!cSnap.exists()) throw new Error('Invalid coupon code.');
      const coupon = cSnap.val();

      if (coupon.status !== 'active') throw new Error('This coupon is inactive.');
      if ((coupon.timesUsed || 0) >= coupon.maxUses) throw new Error('Coupon has reached its limit.');
      if (uSnap.exists()) throw new Error('You have already used this coupon.');
      if (selectedTourney.entryFee < coupon.minEntryFee) {
        throw new Error(`Minimum entry fee for this code is ₹${coupon.minEntryFee}.`);
      }

      let discount = 0;
      if (coupon.discountType === 'percentage') {
        discount = (selectedTourney.entryFee * coupon.discountValue) / 100;
      } else {
        discount = coupon.discountValue;
      }

      setAppliedCoupon({ code, discount });
      setCouponMsg({ 
        text: `Success! ₹${discount.toFixed(2)} discount applied.`, 
        type: 'success' 
      });
    } catch (err: any) {
      setCouponMsg({ text: err.message || 'Coupon verification failed.', type: 'danger' });
      setAppliedCoupon(null);
    }
  };

  // Fetch Player Info from API
  const handleFetchPlayerInfo = async () => {
    const uid = joinGameUid.trim();
    if (!uid) {
      setFetchError('Please enter your game UID first.');
      return;
    }
    setFetchingUid(true);
    setFetchError('');
    setFetchedPlayer(null);

    try {
      const res = await fetch(`https://info.killersharmabot.online/player-info?uid=${uid}`);
      if (!res.ok) throw new Error('Failed to fetch player info. Check UID.');
      const data = await res.json();
      const info = data?.basicInfo;
      if (!info) throw new Error('Invalid response from server.');

      setFetchedPlayer({
        nickname: info.nickname || 'Unknown',
        level: info.level || 0,
        rankingName: info.rankingName || 'Unranked',
        banStatus: info.banStatus || 'Normal',
        region: info.region || 'N/A',
        levelProgress: info.levelProgress || '0%'
      });

      // Auto-fill the username with the fetched nickname
      if (info.banStatus !== 'Banned') {
        setJoinUsername(info.nickname || '');
      }
    } catch (err: any) {
      setFetchError(err.message || 'Could not fetch player data.');
    } finally {
      setFetchingUid(false);
    }
  };

  // Open Join Form Modal
  const handleOpenJoin = (t: Tournament) => {
    if (isBlocked) return;
    if (!currentUser) {
      alert('Please login to join.');
      return;
    }
    setSelectedTourney(t);
    setJoinUsername('');
    setJoinGameUid('');
    setJoinTeammateName('');
    setJoinTeammateUid('');
    setJoinTeammate2Name('');
    setJoinTeammate2Uid('');
    setJoinTeammate3Name('');
    setJoinTeammate3Uid('');
    setCouponCode('');
    setAppliedCoupon(null);
    setCouponMsg(null);
    setJoinMsg('');
    setFetchedPlayer(null);
    setFetchError('');
    joinModal.open();
  };

  // Submit Join Registration Transaction
  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTourney || !currentUser || !userProfile) return;
    if (isBanActive(userProfile)) {
      setJoinMsg('Your account is blocked by administration and cannot join matches.');
      return;
    }

    const isDuo = selectedTourney.mode === 'Duo';
    const isSquad = selectedTourney.mode === 'Squad';

    if (!joinUsername.trim() || !joinGameUid.trim()) {
      setJoinMsg('In-Game Username and UID are required.');
      return;
    }

    if (isDuo && (!joinTeammateName.trim() || !joinTeammateUid.trim())) {
      setJoinMsg("Teammate's details are required for Duo mode.");
      return;
    }

    if (isSquad && (
      !joinTeammateName.trim() || !joinTeammateUid.trim() ||
      !joinTeammate2Name.trim() || !joinTeammate2Uid.trim() ||
      !joinTeammate3Name.trim() || !joinTeammate3Uid.trim()
    )) {
      setJoinMsg("All 3 teammates' details are required for Squad mode.");
      return;
    }

    if (joinLoading) return; // Mutex
    setJoinLoading(true);
    setJoinMsg('');

    const userRef = ref(db, `users/${currentUser.uid}`);

    try {
      // Re-fetch tournament to get fresh entry fee
      const tSnap = await get(ref(db, `tournaments/${selectedTourney.id}`));
      if (!tSnap.exists()) throw new Error('Tournament no longer exists.');
      const freshTourney = tSnap.val();
      
      let fee = freshTourney.entryFee || 0;
      let totalFee = fee;
      
      if (appliedCoupon) {
        // Re-validate coupon freshness
        const cSnap = await get(ref(db, `coupons/${appliedCoupon.code}`));
        if (!cSnap.exists()) throw new Error('Coupon no longer exists.');
        const freshCoupon = cSnap.val();
        
        if (freshCoupon.status !== 'active') throw new Error('Coupon is now inactive.');
        if ((freshCoupon.timesUsed || 0) >= freshCoupon.maxUses) throw new Error('Coupon limit reached.');
        if (fee < freshCoupon.minEntryFee) throw new Error(`Minimum entry fee for coupon is ₹${freshCoupon.minEntryFee}.`);
        
        let discount = freshCoupon.discountType === 'percentage' 
          ? (fee * freshCoupon.discountValue) / 100 
          : freshCoupon.discountValue;
          
        totalFee = Math.max(0, fee - discount);
      }
      await runTransaction(userRef, (profData) => {
        if (!profData) throw new Error('User profile not found.');
        if (isBanActive(profData)) {
          throw new Error('Your account has been blocked by administration.');
        }
        if ((profData.balance || 0) < totalFee) throw new Error('Insufficient balance.');
        if (profData.joinedTournaments?.[selectedTourney.id]) {
          throw new Error('You have already joined this match.');
        }

        profData.balance = (profData.balance || 0) - totalFee;
        if (!profData.joinedTournaments) profData.joinedTournaments = {};
        profData.joinedTournaments[selectedTourney.id] = true;

        if (appliedCoupon) {
          if (!profData.usedCoupons) profData.usedCoupons = {};
          profData.usedCoupons[appliedCoupon.code] = true;
        }

        return profData;
      });

      // Write registration record to tournament node
      const registrationData: any = {
        joinedAt: serverTimestamp(),
        username: joinUsername.trim(),
        gameUid: joinGameUid.trim(),
        amountPaid: totalFee
      };

      if (isDuo || isSquad) {
        registrationData.teammateUsername = joinTeammateName.trim();
        registrationData.teammateGameUid = joinTeammateUid.trim();
      }
      if (isSquad) {
        registrationData.teammate2Username = joinTeammate2Name.trim();
        registrationData.teammate2GameUid = joinTeammate2Uid.trim();
        registrationData.teammate3Username = joinTeammate3Name.trim();
        registrationData.teammate3GameUid = joinTeammate3Uid.trim();
      }

      const updates: any = {};
      updates[`tournaments/${selectedTourney.id}/registeredPlayers/${currentUser.uid}`] = registrationData;

      if (appliedCoupon) {
        // Increment coupon timesUsed
        const couponRef = ref(db, `coupons/${appliedCoupon.code}/timesUsed`);
        await runTransaction(couponRef, (count) => (count || 0) + 1);
      }

      await update(ref(db), updates);

      // Record transaction
      const txKey = push(ref(db, `transactions/${currentUser.uid}`)).key;
      await set(ref(db, `transactions/${currentUser.uid}/${txKey}`), {
        type: 'tournament_join',
        amount: -totalFee,
        description: `Joined match: ${selectedTourney.name}`,
        timestamp: serverTimestamp(),
        balanceAfter: (userProfile.balance || 0) - totalFee,
        tournamentId: selectedTourney.id
      });

      alert(`Successfully registered! ₹${totalFee.toFixed(2)} deducted.`);
      joinModal.close();

      // Refresh list
      const tRef = ref(db, `tournaments/${selectedTourney.id}`);
      const snap = await get(tRef);
      if (snap.exists()) {
        const updated = { id: selectedTourney.id, ...snap.val() };
        setSetTournaments(tournaments.map(x => x.id === selectedTourney.id ? updated : x));
      }
    } catch (err: any) {
      console.error(err);
      setJoinMsg(err.message || 'Registration failed.');
    } finally {
      setJoinLoading(false);
    }
  };

  // Submit Player Cheating Report
  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTourney || !currentUser || !userProfile || !accusedPlayerUid) return;

    setReportLoading(true);
    setReportMsg(null);
    let imageUrl = null;

    try {
      if (evidenceFile) {
        imageUrl = await uploadImageOptimized(evidenceFile, { maxDimension: 1440 });
      }

      const leaderEntry = selectedTourney.fullResults?.find(x => x.uid === accusedPlayerUid);
      const leaderName = leaderEntry?.displayName || 'Player';
      const accusedDisplayName = accusedTeammateUsername
        ? `${leaderName} (Teammate: ${accusedTeammateUsername})`
        : leaderName;

      const reportData: any = {
        reporterUid: currentUser.uid,
        reporterName: userProfile.displayName,
        reportType: reportType,
        description: reportDesc,
        imageUrl: imageUrl,
        timestamp: serverTimestamp(),
        status: 'pending'
      };

      if (accusedTeammateUsername) {
        reportData.accusedTeammateUsername = accusedTeammateUsername;
        reportData.accusedTeammateGameUid = accusedTeammateGameUid;
      }

      const accusedPlayerRef = ref(db, `reports/${selectedTourney.id}/${accusedPlayerUid}`);
      
      // Update details once
      await update(accusedPlayerRef, {
        accusedPlayerName: accusedDisplayName,
        status: 'pending'
      });

      // Push report entry
      const reportListRef = ref(db, `reports/${selectedTourney.id}/${accusedPlayerUid}/reports`);
      const newReportRef = push(reportListRef);
      await set(newReportRef, reportData);

      setReportMsg({ text: 'Report submitted successfully!', type: 'success' });
      setTimeout(() => reportModal.close(), 2000);
    } catch (err: any) {
      console.error(err);
      setReportMsg({ text: err.message || 'Failed to submit report.', type: 'danger' });
    } finally {
      setReportLoading(false);
    }
  };

  // Trigger auto-open modals if deep-linked from home battles list
  useEffect(() => {
    if (tournaments.length > 0 && initialSelectedTournamentId) {
      const match = tournaments.find(x => x.id === initialSelectedTournamentId);
      if (match) {
        setSelectedTourney(match);
        if (initialModalType === 'rules') {
          detailsModal.setIsOpen(true);
        } else if (initialModalType === 'players') {
          handleOpenPlayers(match, true);
        } else if (initialModalType === 'idpass') {
          idPassModal.setIsOpen(true);
        }
      }
    }
  }, [tournaments, initialSelectedTournamentId, initialModalType]);

  return (
    <section className="section">
      {/* Tabs list */}
      <div className="tournament-tabs">
        <button 
          className={`tab-item ${activeTab === 'upcoming' ? 'active' : ''}`}
          onClick={() => setActiveTab('upcoming')}
        >
          <i className="bi bi-calendar-event-fill"></i> Upcoming
        </button>
        <button 
          className={`tab-item ${activeTab === 'ongoing' ? 'active' : ''}`}
          onClick={() => setActiveTab('ongoing')}
        >
          <i className="bi bi-play-circle-fill"></i> Ongoing
        </button>
        <button 
          className={`tab-item ${activeTab === 'completed' ? 'active' : ''}`}
          onClick={() => setActiveTab('completed')}
        >
          <i className="bi bi-trophy-fill"></i> Results
        </button>
      </div>

      {loading ? (
        <div className="placeholder-glow py-5 rounded-3" style={{ height: '300px' }}></div>
      ) : (
        <div className="tournaments-list">
          {tournaments.length > 0 ? (
            tournaments.map(t => {
              const regCount = t.registeredPlayers 
                ? Object.keys(t.registeredPlayers).length
                : 0;
              const maxP = t.maxPlayers || 0;
              const spotsL = maxP > 0 ? Math.max(0, maxP - regCount) : Infinity;
              const isFull = maxP > 0 && spotsL <= 0;
              const isJoined = currentUser && userProfile?.joinedTournaments?.[t.id];
              const showIdBtn = t.status === 'ongoing' || 
                (t.status === 'upcoming' && t.showIdPass && Date.now() > t.startTime - 900000);

              let timerTxt = t.status?.toUpperCase() || 'N/A';
              if (t.status === 'cancelled') timerTxt = 'CANCELLED';
              else if (t.status === 'upcoming') timerTxt = getTimeRemaining(t.startTime);
              else if (t.status === 'ongoing') timerTxt = 'LIVE';
              else if (t.status === 'completed' || t.status === 'result') timerTxt = 'ENDED';

              let spotsTxt = 'Unlimited Spots';
              let progP = 0;
              if (maxP > 0) {
                spotsTxt = `${spotsL} Spots Left (${regCount}/${maxP})`;
                progP = Math.min(100, (regCount / maxP) * 100);
              }

              const bannerUrl = t.bannerUrl || makeSvgPlaceholder(t.name || 'Tournament');
              const mapLabel = resolveTournamentMapLabel(t);

              return (
                <div className="tournament-card" key={t.id}>
                  <div className="tournament-banner-section">
                    <img src={bannerUrl} alt="Tournament Banner" className="tournament-banner-image" />
                    <div className="tournament-banner-fade" />
                    {mapLabel && (
                      <div className="match-map-strip">
                        <StripMarqueeText text={mapLabel} />
                      </div>
                    )}
                    {t.mode && (
                      <div className="match-mode-strip">
                        <StripMarqueeText text={t.mode} />
                      </div>
                    )}
                  </div>
                  
                  <div className="tournament-card-content">
                    <div className="tournament-content-reflection" aria-hidden="true">
                      <img src={bannerUrl} alt="" />
                    </div>
                    <div className="tournament-card-header">
                      <h3 className="tournament-card-title m-0 min-w-0 flex-grow-1">
                        <i className="bi bi-joystick text-accent shrink-0"></i>
                        <span className="text-truncate">{t.name}</span>
                      </h3>
                    </div>
                    
                    <div className="tournament-date-row">
                      <p className="tournament-card-date">
                        <i className="bi bi-calendar-event shrink-0"></i>
                        <span className="text-truncate">
                          {new Date(t.startTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      </p>
                      <div className="tournament-card-timer shrink-0" style={{ color: t.status === 'cancelled' ? '#EF4444' : undefined }}>{timerTxt}</div>
                    </div>

                    {Array.isArray(t.tags) && t.tags.length > 0 && (
                      <div className="tournament-card-tags mb-2">
                        {t.tags.map((tag, i) => (
                          <span key={`${tag}-${i}`}>{tag}</span>
                        ))}
                      </div>
                    )}
                    
                    <div className="tournament-card-info">
                      <div className="info-item">
                        <span>Prize Pool</span>
                        <strong>
                          <i className="bi bi-trophy-fill text-accent prize-icon"></i>
                          <span className="prize-pool-sweep">₹{t.prizePool}</span>
                        </strong>
                      </div>
                      <div className="info-item">
                        <span>Per Kill</span>
                        <strong>₹{t.perKillPrize}</strong>
                      </div>
                      <div className="info-item">
                        <span>Entry Fee</span>
                        <strong className={t.entryFee > 0 ? 'text-info' : ''}>
                          {t.entryFee > 0 ? `₹${t.entryFee}` : 'Free'}
                        </strong>
                      </div>
                    </div>

                    {t.status === 'cancelled' ? (
                      <div 
                        className="w-100 mt-3 d-flex justify-content-between align-items-center" 
                        style={{ 
                          borderRadius: '8px', 
                          padding: '10px 12px', 
                          border: '1px solid rgba(239, 68, 68, 0.2)', 
                          background: 'rgba(239, 68, 68, 0.06)' 
                        }}
                      >
                        <div className="text-start">
                          <strong className="text-danger small d-block mb-0.5" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                            <i className="bi bi-x-circle-fill me-1.5"></i>Match Cancelled
                          </strong>
                          <span className="text-secondary" style={{ fontSize: '0.7rem', display: 'block', lineHeight: '1.3' }}>
                            A refund of ₹{t.entryFee} has been credited to your wallet.
                          </span>
                        </div>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDismissCancelled(t.id); }} 
                          className="btn btn-sm btn-link text-secondary p-0 text-decoration-none ms-2"
                          style={{ fontSize: '1.25rem', lineHeight: '1', fontWeight: 'bold' }}
                          title="Dismiss notice"
                        >
                          &times;
                        </button>
                      </div>
                    ) : (
                      <>
                        {maxP > 0 && (
                          <div className="tournament-card-spots">
                            <div className="d-flex justify-content-between mb-1">
                              <span>{spotsTxt}</span>
                            </div>
                            <div className="progress">
                              <div 
                                className="progress-bar" 
                                style={{ width: `${progP}%` }}
                              ></div>
                            </div>
                          </div>
                        )}

                        <div className="tournament-card-actions">
                          <button 
                            className="btn-custom btn-custom-secondary btn-sm"
                            onClick={() => handleOpenDetails(t)}
                          >
                            Rules
                          </button>

                          {isJoined ? (
                            <>
                              <button 
                                className="btn-custom btn-custom-primary btn-sm btn-view-players"
                                onClick={() => handleOpenPlayers(t)}
                              >
                                <i className="bi bi-eye-fill"></i> View Players
                              </button>
                              
                              {(t.status === 'upcoming' || t.status === 'ongoing') && (
                                <button 
                                  className="btn-custom btn-custom-secondary btn-sm btn-chat"
                                  onClick={() => onOpenChat(t.id, t.name)}
                                >
                                  <i className="bi bi-chat-dots-fill"></i> Chat
                                </button>
                              )}
                            </>
                          ) : t.status === 'upcoming' ? (
                            <button 
                              className={`btn-custom btn-sm btn-join ${isBlocked ? 'btn-custom-secondary btn-disabled' : 'btn-custom-accent'}`}
                              onClick={() => handleOpenJoin(t)}
                              disabled={isFull || isBlocked}
                              title={isBlocked ? 'Joining disabled: Account blocked' : undefined}
                            >
                              {isBlocked ? (
                                <>
                                  <i className="bi bi-lock-fill me-1"></i>
                                  {`₹${t.entryFee} Join`}
                                </>
                              ) : isFull ? (
                                'Match Full'
                              ) : (
                                `₹${t.entryFee} Join`
                              )}
                            </button>
                          ) : (
                            <button 
                              className="btn-custom btn-custom-secondary btn-sm btn-disabled"
                              disabled
                            >
                              Closed
                            </button>
                          )}

                          {(t.status === 'completed' || t.status === 'result') && (
                            <button 
                              className="btn-custom btn-custom-accent btn-sm"
                              onClick={() => handleOpenResults(t)}
                            >
                              Results
                            </button>
                          )}
                        </div>

                        {isJoined && showIdBtn && (
                          <button 
                            className="btn-custom btn-idpass w-100 mt-2 btn-sm"
                            onClick={() => handleOpenIdPass(t)}
                          >
                            <i className="bi bi-key-fill"></i> View ID & Pass
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-secondary text-center py-5 bg-dark-subtle rounded-3">No tournaments found in this section.</p>
          )}
        </div>
      )}

      {/* Rules Details Modal Overlay */}
      {showDetailsModal && selectedTourney && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) { detailsModal.close(); setActiveBannedInfo(null); } }}
          className="position-fixed top-0 start-0 w-100 h-100"
          style={{
            zIndex: 1050,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
          }}
        >
          {/* Bottom sheet */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            maxHeight: '91vh',
            background: '#0D1526',
            border: 'none',
            borderRadius: '16px 16px 0 0',
            display: 'flex', flexDirection: 'column',
            animation: 'mhSlideUp 0.3s cubic-bezier(0.22,1,0.36,1)',
            overflow: 'hidden',
          }}>
            {/* Floating drag handle & close trigger over top banner */}
            <div style={{
              position: 'absolute', top: '10px', left: '50%', transform: 'translateX(-50%)',
              width: '38px', height: '3.5px', background: 'rgba(255,255,255,0.28)',
              borderRadius: '99px', zIndex: 20, pointerEvents: 'none',
            }} />
            <button
              onClick={() => { detailsModal.close(); setActiveBannedInfo(null); }}
              style={{
                position: 'absolute', top: '12px', right: '14px', zIndex: 20,
                width: '32px', height: '32px', borderRadius: '999px',
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
                border: 'none', color: '#E2E8F0', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
              aria-label="Close Factsheet"
            >
              <i className="bi bi-x-lg" style={{ fontSize: '0.78rem' }}></i>
            </button>

            {/* Scrollable details */}
            <div style={{ flex: 1, overflowY: 'auto', position: 'relative', paddingBottom: '22px' }}>
              {/* Top slightly darkened banner with smooth gradient dissolve */}
              {(() => {
                const factsheetBanner = selectedTourney.bannerUrl || makeSvgPlaceholder(selectedTourney.name || 'Tournament');
                return (
                  <>
                    <div style={{
                      position: 'relative', width: '100%', height: '190px',
                      overflow: 'hidden', background: 'transparent', zIndex: 1,
                    }}>
                      <img
                        src={factsheetBanner}
                        alt={selectedTourney.name}
                        style={{
                          width: '100%', height: '100%', objectFit: 'cover', display: 'block',
                          filter: 'brightness(0.68) contrast(1.06)',
                          WebkitMaskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 30%, rgba(0,0,0,0.85) 46%, rgba(0,0,0,0.54) 62%, rgba(0,0,0,0.24) 78%, rgba(0,0,0,0.06) 90%, rgba(0,0,0,0) 100%)',
                          maskImage:
                            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 30%, rgba(0,0,0,0.85) 46%, rgba(0,0,0,0.54) 62%, rgba(0,0,0,0.24) 78%, rgba(0,0,0,0.06) 90%, rgba(0,0,0,0) 100%)',
                        }}
                      />
                    </div>

                    {/* Blurred flipped reflection behind top factsheet content */}
                    <div
                      className="tournament-content-reflection"
                      aria-hidden="true"
                      style={{ top: '132px', height: '320px', bottom: 'auto' }}
                    >
                      <img src={factsheetBanner} alt="" />
                    </div>
                  </>
                );
              })()}

              <div style={{ position: 'relative', zIndex: 2, marginTop: '-58px', padding: '0 15px' }}>
                <div style={{
                  fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em',
                  textTransform: 'uppercase', color: '#FACC15', marginBottom: '3px',
                  textShadow: '0 1px 6px rgba(0,0,0,0.85)',
                }}>
                  Match Factsheet
                </div>
                <h5 style={{
                  fontWeight: 800, fontSize: '1.12rem', color: '#F8FAFC',
                  marginBottom: '14px', letterSpacing: '-0.01em',
                  textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                }}>
                  {selectedTourney.name}
                </h5>

                {/* Grid of parameters (borderless) */}
                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px',
                  marginBottom: '12px'
                }}>
                  <div style={{
                    padding: '11px 8px', borderRadius: '10px',
                    background: 'rgba(255,255,255,0.045)', border: 'none', textAlign: 'center',
                  }}>
                    <i className="bi bi-controller" style={{ color: '#38BDF8', fontSize: '1.05rem', display: 'block', marginBottom: '4px' }}></i>
                    <div style={{ fontSize: '0.62rem', color: '#64748B', textTransform: 'uppercase', fontWeight: 600 }}>Mode</div>
                    <strong style={{ fontSize: '0.78rem', color: '#E2E8F0', display: 'block', marginTop: '2px' }}>{selectedTourney.mode}</strong>
                  </div>
                  <div style={{
                    padding: '11px 8px', borderRadius: '10px',
                    background: 'rgba(255,255,255,0.045)', border: 'none', textAlign: 'center',
                  }}>
                    <i className="bi bi-map" style={{ color: '#4ADE80', fontSize: '1.05rem', display: 'block', marginBottom: '4px' }}></i>
                    <div style={{ fontSize: '0.62rem', color: '#64748B', textTransform: 'uppercase', fontWeight: 600 }}>Map</div>
                    <strong style={{ fontSize: '0.78rem', color: '#E2E8F0', display: 'block', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedTourney.map || 'Erangel'}
                    </strong>
                  </div>
                  <div style={{
                    padding: '11px 8px', borderRadius: '10px',
                    background: 'rgba(255,255,255,0.045)', border: 'none', textAlign: 'center',
                  }}>
                    <i className="bi bi-ticket-perforated" style={{ color: '#FACC15', fontSize: '1.05rem', display: 'block', marginBottom: '4px' }}></i>
                    <div style={{ fontSize: '0.62rem', color: '#64748B', textTransform: 'uppercase', fontWeight: 600 }}>Entry Fee</div>
                    <strong style={{ fontSize: '0.78rem', color: '#FDE68A', display: 'block', marginTop: '2px' }}>
                      {selectedTourney.entryFee > 0 ? `₹${selectedTourney.entryFee}` : 'Free'}
                    </strong>
                  </div>
                </div>

                {/* Pool distributions (borderless) */}
                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px',
                  marginBottom: '16px'
                }}>
                  <div style={{
                    padding: '11px 14px', borderRadius: '10px',
                    background: 'linear-gradient(135deg, rgba(239,68,68,0.14) 0%, rgba(239,68,68,0.04) 100%)',
                    border: 'none', display: 'flex', alignItems: 'center', gap: '10px',
                  }}>
                    <i className="bi bi-crosshair" style={{ color: '#F87171', fontSize: '1.2rem' }}></i>
                    <div>
                      <span style={{ fontSize: '0.62rem', color: '#94A3B8', display: 'block' }}>Per Kill Reward</span>
                      <strong style={{ fontSize: '1.15rem', fontWeight: 800, color: '#F87171', lineHeight: '1.2', display: 'block' }}>₹{selectedTourney.perKillPrize}</strong>
                    </div>
                  </div>
                  <div style={{
                    padding: '11px 14px', borderRadius: '10px',
                    background: 'linear-gradient(135deg, rgba(34,197,94,0.14) 0%, rgba(34,197,94,0.04) 100%)',
                    border: 'none', display: 'flex', alignItems: 'center', gap: '10px',
                  }}>
                    <i className="bi bi-wallet2" style={{ color: '#4ADE80', fontSize: '1.2rem' }}></i>
                    <div>
                      <span style={{ fontSize: '0.62rem', color: '#94A3B8', display: 'block' }}>Total Prize Pool</span>
                      <strong style={{ fontSize: '1.15rem', fontWeight: 800, color: '#4ADE80', lineHeight: '1.2', display: 'block' }}>₹{selectedTourney.prizePool}</strong>
                    </div>
                  </div>
                </div>

                {/* Payout distribution cards stack (borderless) */}
                <h6 style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '18px 0 10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="bi bi-trophy-fill" style={{ color: '#FACC15', fontSize: '0.85rem' }}></i> Prize Distribution
                </h6>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '20px' }}>
                  {selectedTourney.prizeDistribution && typeof selectedTourney.prizeDistribution === 'object' ? (() => {
                    const getSortRank = (k: string): number => {
                      const firstNum = parseInt(k.split(/[-to]/)[0]);
                      return isNaN(firstNum) ? 999 : firstNum;
                    };

                    return Object.entries(selectedTourney.prizeDistribution)
                      .sort(([a], [b]) => getSortRank(a) - getSortRank(b))
                      .map(([rankStr, prize]) => {
                        const parsedNum = parseInt(rankStr.trim());
                        const isRange = rankStr.includes('-') || rankStr.toLowerCase().includes('to');

                        let rsColor = '#64748B';
                        let rsBg = 'rgba(255,255,255,0.03)';
                        let rsIcon = 'bi-hash';

                        if (!isRange && !isNaN(parsedNum)) {
                          if (parsedNum === 1) {
                            rsColor = '#FACC15';
                            rsBg = 'linear-gradient(90deg, rgba(250,204,21,0.12) 0%, rgba(250,204,21,0.03) 100%)';
                            rsIcon = 'bi-trophy-fill';
                          } else if (parsedNum === 2) {
                            rsColor = '#CBD5E1';
                            rsBg = 'linear-gradient(90deg, rgba(148,163,184,0.1) 0%, rgba(148,163,184,0.03) 100%)';
                            rsIcon = 'bi-award-fill';
                          } else if (parsedNum === 3) {
                            rsColor = '#FB923C';
                            rsBg = 'linear-gradient(90deg, rgba(251,146,60,0.1) 0%, rgba(251,146,60,0.03) 100%)';
                            rsIcon = 'bi-award-fill';
                          }
                        } else if (isRange) {
                          if (parsedNum === 1) {
                            rsColor = '#FACC15';
                            rsBg = 'linear-gradient(90deg, rgba(250,204,21,0.12) 0%, rgba(250,204,21,0.03) 100%)';
                            rsIcon = 'bi-trophy-fill';
                          } else {
                            rsColor = '#94A3B8';
                            rsIcon = 'bi-award-fill';
                          }
                        }

                        return (
                          <div
                            key={rankStr}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              padding: '9px 12px', borderRadius: '8px',
                              background: rsBg, border: 'none',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <i className={`bi ${rsIcon}`} style={{ color: rsColor, fontSize: '0.85rem' }}></i>
                              <span style={{ fontSize: '0.8rem', color: (parsedNum <= 3 || isRange) ? '#E2E8F0' : '#94A3B8', fontWeight: (parsedNum <= 3 || isRange) ? 600 : 500 }}>
                                Rank {rankStr}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: (parsedNum === 1 || isRange) ? '#FACC15' : '#E2E8F0' }}>₹{Number(prize).toFixed(0)}</span>
                          </div>
                        );
                      });
                  })() : (
                    <div style={{
                      padding: '10px 12px', background: 'rgba(255,255,255,0.035)', border: 'none',
                      borderRadius: '10px', fontSize: '0.78rem', color: '#CBD5E1', whiteSpace: 'pre-line'
                    }}>
                      {String(selectedTourney.prizeDistribution || 'Standard payouts')}
                    </div>
                  )}
                </div>

                {/* Match rules (borderless) */}
                <h6 style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '18px 0 10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="bi bi-file-earmark-ruled" style={{ color: '#FACC15', fontSize: '0.85rem' }}></i> Rules &amp; Regulations
                </h6>
                <div style={{
                  color: '#CBD5E1', padding: '12px 14px', background: 'rgba(255,255,255,0.035)',
                  border: 'none', borderRadius: '10px', fontSize: '0.78rem', whiteSpace: 'pre-line', lineHeight: '1.6'
                }}>
                  {selectedTourney.description || '• Cheating / hacking is strictly prohibited.\n• Team-up leads to instant ban without refund.\n• Room ID and Password will be shared 15 mins prior.'}
                </div>

                {/* Banned Items (3-column N-row grid, borderless) */}
                {Array.isArray(selectedTourney.bannedItems) && selectedTourney.bannedItems.length > 0 && (
                  <div style={{ marginTop: '20px' }}>
                    <h6 style={{
                      fontSize: '0.78rem', fontWeight: 700, color: '#FCA5A5',
                      textTransform: 'uppercase', letterSpacing: '0.04em',
                      margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: '6px'
                    }}>
                      <i className="bi bi-slash-circle-fill" style={{ color: '#EF4444', fontSize: '0.85rem' }}></i>
                      Banned Items ({selectedTourney.bannedItems.length})
                    </h6>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: '8px',
                    }}>
                      {selectedTourney.bannedItems.map((item, idx) => {
                        const hasDesc = Boolean(item.description && item.description.trim());
                        const isInfoActive = activeBannedInfo?.id === item.id;
                        return (
                          <div
                            key={item.id || `${item.name}_${idx}`}
                            onClick={() => {
                              if (hasDesc) {
                                setActiveBannedInfo((prev) => (prev?.id === item.id ? null : item));
                              }
                            }}
                            style={{
                              position: 'relative',
                              aspectRatio: '132 / 169',
                              padding: '8px 6px 9px',
                              borderRadius: '10px',
                              background: isInfoActive ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.08)',
                              border: 'none',
                              boxShadow: isInfoActive ? '0 0 0 2px #FACC15' : 'none',
                              overflow: 'hidden',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '4px',
                              textAlign: 'center',
                              cursor: hasDesc ? 'pointer' : 'default',
                            }}
                          >
                            {hasDesc && (
                              <button
                                type="button"
                                aria-label={`View info for ${item.name}`}
                                title={item.description}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveBannedInfo((prev) => (prev?.id === item.id ? null : item));
                                }}
                                style={{
                                  position: 'absolute', top: '5px', right: '5px', zIndex: 2,
                                  width: '19px', height: '19px', borderRadius: '999px',
                                  background: isInfoActive ? '#FACC15' : '#FEF08A',
                                  border: 'none',
                                  color: '#0F172A',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  padding: 0, cursor: 'pointer', fontSize: '0.68rem', fontWeight: 800,
                                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
                                }}
                              >
                                <i className="bi bi-info-lg"></i>
                              </button>
                            )}

                            <div style={{
                              width: '100%',
                              flex: '1 1 auto',
                              minHeight: 0,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '4px 4px 2px',
                            }}>
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                style={{
                                  width: '88%',
                                  height: '88%',
                                  maxWidth: '94px',
                                  maxHeight: '94px',
                                  objectFit: 'contain',
                                }}
                              />
                            </div>

                            <div style={{
                              width: '100%',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              color: '#FFFFFF',
                              textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)',
                              lineHeight: '1.15',
                              wordBreak: 'break-word',
                              overflow: 'hidden',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                            }}>
                              {item.name}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {activeBannedInfo && activeBannedInfo.description && (
                      <div style={{
                        marginTop: '10px', padding: '10px 12px', borderRadius: '10px',
                        background: 'rgba(239,68,68,0.12)', border: 'none',
                        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <img
                            src={activeBannedInfo.imageUrl}
                            alt={activeBannedInfo.name}
                            style={{ width: '34px', height: '34px', objectFit: 'contain', flexShrink: 0, borderRadius: '6px', background: 'rgba(15,23,42,0.6)', padding: '3px' }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#FCA5A5' }}>
                              {activeBannedInfo.name}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#E2E8F0', lineHeight: '1.4' }}>
                              {activeBannedInfo.description}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveBannedInfo(null)}
                          style={{
                            background: 'transparent', border: 'none', color: '#94A3B8',
                            cursor: 'pointer', padding: '2px', fontSize: '0.8rem', flexShrink: 0
                          }}
                          aria-label="Close item note"
                        >
                          <i className="bi bi-x-lg"></i>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '8px', padding: '12px 16px', background: 'rgba(13, 21, 38, 0.92)', flexShrink: 0 }}>
              <button
                className="btn-custom btn-custom-secondary w-100"
                onClick={() => { detailsModal.close(); setActiveBannedInfo(null); }}
                style={{ borderRadius: '8px', border: 'none', fontSize: '0.82rem', padding: '10px' }}
              >
                Close Factsheet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ID & Password Modal Overlay */}
      {showIdPassModal && selectedTourney && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) idPassModal.close();
          }}
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{
            zIndex: 1050,
            padding: '16px',
            background: 'rgba(0,0,0,0.74)',
            backdropFilter: 'blur(7px)',
            WebkitBackdropFilter: 'blur(7px)',
          }}
        >
          {(() => {
            const roomBanner = selectedTourney.bannerUrl || makeSvgPlaceholder(selectedTourney.name || 'Tournament');
            const mapText = resolveTournamentMapLabel(selectedTourney);
            const hasId = Boolean(selectedTourney.roomId && selectedTourney.roomId.trim());
            const hasPass = Boolean(selectedTourney.roomPassword && selectedTourney.roomPassword.trim());

            const handleCopyCred = (field: 'id' | 'pass' | 'both', value: string) => {
              if (!value) return;
              navigator.clipboard?.writeText(value).catch(() => undefined);
              setCopiedCredField(field);
              window.setTimeout(() => {
                setCopiedCredField((prev) => (prev === field ? null : prev));
              }, 1800);
            };

            return (
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: '400px',
                  background: '#0D1526',
                  border: 'none',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  boxShadow: '0 22px 48px rgba(0, 0, 0, 0.58)',
                  animation: 'fadeIn 0.22s ease',
                }}
              >
                <button
                  type="button"
                  onClick={idPassModal.close}
                  aria-label="Close Room Access"
                  style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    zIndex: 10,
                    width: '30px',
                    height: '30px',
                    borderRadius: '999px',
                    background: 'rgba(15, 23, 42, 0.72)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    border: 'none',
                    color: '#E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
                </button>

                {/* Top darkened banner hero */}
                <div style={{ position: 'relative', width: '100%', height: '130px', overflow: 'hidden', zIndex: 1 }}>
                  <img
                    src={roomBanner}
                    alt={selectedTourney.name}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      filter: 'brightness(0.66) contrast(1.06)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 28%, rgba(0,0,0,0.82) 48%, rgba(0,0,0,0.48) 68%, rgba(0,0,0,0.16) 86%, rgba(0,0,0,0) 100%)',
                      maskImage:
                        'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 28%, rgba(0,0,0,0.82) 48%, rgba(0,0,0,0.48) 68%, rgba(0,0,0,0.16) 86%, rgba(0,0,0,0) 100%)',
                    }}
                  />
                </div>

                {/* Blurred flipped reflection behind credentials */}
                <div
                  className="tournament-content-reflection"
                  aria-hidden="true"
                  style={{ top: '86px', height: '270px', bottom: 'auto' }}
                >
                  <img src={roomBanner} alt="" />
                </div>

                <div style={{ position: 'relative', zIndex: 2, marginTop: '-46px', padding: '0 16px 18px' }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase',
                    color: '#FACC15',
                    marginBottom: '3px',
                    textShadow: '0 1px 6px rgba(0,0,0,0.85)',
                  }}>
                    <i className="bi bi-key-fill"></i>
                    <span>Room Access</span>
                  </div>

                  <h5 style={{
                    margin: '0 0 4px',
                    fontSize: '1.05rem',
                    fontWeight: 800,
                    color: '#F8FAFC',
                    textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {selectedTourney.name}
                  </h5>

                  <div style={{ fontSize: '0.73rem', color: '#94A3B8', marginBottom: '14px' }}>
                    {[mapText, selectedTourney.mode].filter(Boolean).join(' • ')}
                  </div>

                  <div style={{
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'rgba(250, 204, 21, 0.09)',
                    border: 'none',
                    color: '#FDE68A',
                    fontSize: '0.74rem',
                    lineHeight: '1.4',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <i className="bi bi-info-circle-fill shrink-0" style={{ color: '#FACC15' }}></i>
                    <span>Copy and enter these credentials inside the custom room lobby.</span>
                  </div>

                  {/* Room ID Card */}
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '11px',
                    background: 'rgba(255, 255, 255, 0.055)',
                    border: 'none',
                    marginBottom: '9px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.06em', color: '#94A3B8', display: 'block', marginBottom: '2px' }}>
                        ROOM ID
                      </span>
                      <strong
                        className="font-monospace"
                        style={{
                          fontSize: '1.08rem',
                          fontWeight: 800,
                          color: hasId ? '#FFFFFF' : '#64748B',
                          letterSpacing: '0.03em',
                          wordBreak: 'break-all',
                        }}
                      >
                        {hasId ? selectedTourney.roomId : 'Not updated yet'}
                      </strong>
                    </div>
                    {hasId && (
                      <button
                        type="button"
                        onClick={() => handleCopyCred('id', selectedTourney.roomId || '')}
                        style={{
                          flexShrink: 0,
                          border: 'none',
                          borderRadius: '8px',
                          padding: '7px 12px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: copiedCredField === 'id' ? 'rgba(16, 185, 129, 0.22)' : 'linear-gradient(135deg, #FEF08A 0%, #FACC15 100%)',
                          color: copiedCredField === 'id' ? '#34D399' : '#0F172A',
                        }}
                      >
                        <i className={`bi ${copiedCredField === 'id' ? 'bi-check-lg' : 'bi-clipboard'}`}></i>
                        {copiedCredField === 'id' ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>

                  {/* Room Password Card */}
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '11px',
                    background: 'rgba(255, 255, 255, 0.055)',
                    border: 'none',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.06em', color: '#94A3B8', display: 'block', marginBottom: '2px' }}>
                        ROOM PASSWORD
                      </span>
                      <strong
                        className="font-monospace"
                        style={{
                          fontSize: '1.08rem',
                          fontWeight: 800,
                          color: hasPass ? '#FFFFFF' : '#64748B',
                          letterSpacing: '0.03em',
                          wordBreak: 'break-all',
                        }}
                      >
                        {hasPass ? selectedTourney.roomPassword : 'Not updated yet'}
                      </strong>
                    </div>
                    {hasPass && (
                      <button
                        type="button"
                        onClick={() => handleCopyCred('pass', selectedTourney.roomPassword || '')}
                        style={{
                          flexShrink: 0,
                          border: 'none',
                          borderRadius: '8px',
                          padding: '7px 12px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          background: copiedCredField === 'pass' ? 'rgba(16, 185, 129, 0.22)' : 'linear-gradient(135deg, #FEF08A 0%, #FACC15 100%)',
                          color: copiedCredField === 'pass' ? '#34D399' : '#0F172A',
                        }}
                      >
                        <i className={`bi ${copiedCredField === 'pass' ? 'bi-check-lg' : 'bi-clipboard'}`}></i>
                        {copiedCredField === 'pass' ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>

                  {hasId && hasPass && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCred('both', `Room ID: ${selectedTourney.roomId}\nPassword: ${selectedTourney.roomPassword}`)
                      }
                      style={{
                        width: '100%',
                        border: 'none',
                        borderRadius: '9px',
                        padding: '9px 12px',
                        marginBottom: '12px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        background: copiedCredField === 'both' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                        color: copiedCredField === 'both' ? '#34D399' : '#E2E8F0',
                      }}
                    >
                      <i className={`bi ${copiedCredField === 'both' ? 'bi-check2-all' : 'bi-copy'}`}></i>
                      {copiedCredField === 'both' ? 'Room ID & Password Copied' : 'Copy Both ID & Password'}
                    </button>
                  )}

                  <div style={{
                    padding: '9px 12px',
                    borderRadius: '9px',
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: 'none',
                    color: '#FCA5A5',
                    fontSize: '0.72rem',
                    lineHeight: '1.35',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <i className="bi bi-exclamation-triangle-fill shrink-0" style={{ color: '#F87171' }}></i>
                    <span>Sharing credentials with other players will result in a permanent ban.</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Joined Players Modal Overlay */}
      {showPlayersModal && selectedTourney && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) playersModal.close(); }}
          className="position-fixed top-0 start-0 w-100 h-100"
          style={{
            zIndex: 1050,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
          }}
        >
          {/* Bottom sheet */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            maxHeight: '91vh',
            background: '#0D1526',
            borderTop: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '14px 14px 0 0',
            display: 'flex', flexDirection: 'column',
            animation: 'mhSlideUp 0.3s cubic-bezier(0.22,1,0.36,1)',
            overflow: 'hidden',
          }}>
            {/* Drag handle */}
            <div style={{ width: '36px', height: '3px', background: 'rgba(255,255,255,0.12)', borderRadius: '99px', margin: '10px auto 0', flexShrink: 0 }} />

            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '14px 18px 12px',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              flexShrink: 0,
            }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#E2E8F0', letterSpacing: '-0.01em' }}>
                  Match Roster
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '1px' }}>
                  Joined: <span style={{ color: 'var(--accent-color)', fontWeight: 600 }}>{registeredPlayersList.length}</span> / {selectedTourney.maxPlayers || 100}
                </div>
              </div>
              <button
                onClick={playersModal.close}
                style={{
                  width: '30px', height: '30px', borderRadius: '6px',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)',
                  color: '#64748B', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
              </button>
            </div>

            {/* Scrollable list */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px 24px' }}>
              {loadingPlayers ? (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '60px 0' }}>
                  <div className="spinner-border text-warning" style={{ width: '1.5rem', height: '1.5rem' }}></div>
                </div>
              ) : (
                <div>
                  {registeredPlayersList.length > 0 ? (
                    selectedTourney.mode === 'Solo' ? (
                      /* ───── SOLO MODE LIST ───── */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {registeredPlayersList.map((player, idx) => (
                          <div
                            key={player.uid}
                            className="player-list-item-custom animate-fade-in"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 14px',
                              borderRadius: '8px',
                              background: "url('/images/list_item_bg.webp') no-repeat center center",
                              backgroundSize: 'cover',
                              border: '1px solid rgba(124, 58, 237, 0.1)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <span style={{ fontSize: '0.9rem', color: '#FFFFFF', fontWeight: 800, width: '22px', textAlign: 'center' }}>
                                #{idx + 1}
                              </span>
                              
                              <div style={{ width: '38px', height: '38px', flexShrink: 0 }}>
                                <img 
                                  src={
                                    player.photoURL ||
                                    getRandomLibraryAvatar(
                                      libraryAvatars,
                                      `solo-player-${selectedTourney?.id || gameId}-${player.uid}`,
                                      player.username || player.displayName
                                    )
                                  } 
                                  alt="avatar" 
                                  className="w-100 h-100 object-fit-cover"
                                  style={{ border: '0.5px solid rgba(255,255,255,0.15)', borderRadius: '0px' }}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = getRandomLibraryAvatar(
                                      libraryAvatars,
                                      `solo-player-err-${player.uid}`,
                                      player.username || player.displayName
                                    );
                                  }}
                                />
                              </div>

                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <span style={{ fontSize: '0.85rem', fontWeight: 650, color: '#FACC15' }}>
                                    {player.username}
                                  </span>
                                  {player.appliedBadgeUrl && (
                                    <span
                                      className="badge-sweep-wrap"
                                      data-effect={player.appliedBadgeEffect || 'light-sweep'}
                                      style={{
                                        position: 'relative',
                                        bottom: '0',
                                        right: '0',
                                        width: '18px',
                                        height: '18px',
                                        flexShrink: 0,
                                        alignSelf: 'center',
                                        ['--badge-color' as any]: hexToRgbStr(player.appliedBadgeColor || '#FFFFFF'),
                                      }}
                                    >
                                      <img src={player.appliedBadgeUrl} alt="Badge" style={{ width: '18px', height: '18px', objectFit: 'contain', display: 'block' }} />
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.66rem', color: '#94A3B8', marginTop: '1px' }}>
                                  UID: {player.gameUid}
                                </div>
                              </div>
                            </div>

                            <span style={{
                              fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600,
                              background: 'rgba(255,255,255,0.02)',
                              border: '1px solid rgba(255,255,255,0.05)',
                              padding: '2px 8px', borderRadius: '4px'
                            }}>
                              {player.displayName}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : selectedTourney.mode === 'Duo' ? (
                      /* ───── DUO MODE (EXACT 2.png) ───── */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {registeredPlayersList.map((team, idx) => (
                          <div 
                            key={team.uid}
                            className="animate-fade-in"
                            style={{
                              display: 'flex',
                              alignItems: 'stretch',
                              borderRadius: '4px',
                              overflow: 'hidden',
                              border: '1px solid rgba(124, 58, 237, 0.15)',
                              boxShadow: '0 4px 10px rgba(0,0,0,0.3)'
                            }}
                          >
                            {/* Left vertical index block */}
                            <div style={{
                              width: '42px',
                              background: '#7c3aed', // Purple vertical index strip
                              color: '#FFFFFF',
                              fontWeight: 'bold',
                              fontSize: '0.98rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              #{idx + 1}
                            </div>

                            {/* Right content column */}
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                              {/* Leader row */}
                              <div 
                                style={{
                                  background: "url('/images/list_item_bg.webp') no-repeat center center",
                                  backgroundSize: 'cover',
                                  padding: '8px 14px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  borderBottom: '1px solid rgba(124, 58, 237, 0.15)'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                  <div style={{ width: '38px', height: '38px', flexShrink: 0 }}>
                                    <img 
                                      src={
                                        team.photoURL ||
                                        getRandomLibraryAvatar(
                                          libraryAvatars,
                                          `duo-leader-${selectedTourney?.id || gameId}-${team.uid}`,
                                          team.username || team.displayName
                                        )
                                      } 
                                      alt="avatar" 
                                      className="w-100 h-100 object-fit-cover"
                                      style={{ border: '0.5px solid rgba(255,255,255,0.15)', borderRadius: '0px' }}
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).src = getRandomLibraryAvatar(
                                          libraryAvatars,
                                          `duo-leader-err-${team.uid}`,
                                          team.username || team.displayName
                                        );
                                      }}
                                    />
                                  </div>

                                  <div style={{ minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                      <span style={{ fontSize: '0.9rem', fontWeight: 'bold', color: '#FACC15', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                        {team.username}
                                      </span>
                                      {team.appliedBadgeUrl && (
                                        <span
                                          className="badge-sweep-wrap"
                                          data-effect={team.appliedBadgeEffect || 'light-sweep'}
                                          style={{
                                            position: 'relative',
                                            bottom: '0',
                                            right: '0',
                                            width: '18px',
                                            height: '18px',
                                            flexShrink: 0,
                                            alignSelf: 'center',
                                            ['--badge-color' as any]: hexToRgbStr(team.appliedBadgeColor || '#FFFFFF'),
                                          }}
                                        >
                                          <img src={team.appliedBadgeUrl} alt="Badge" style={{ width: '18px', height: '18px', objectFit: 'contain', display: 'block' }} />
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '1px' }}>
                                      UID: {team.gameUid}
                                    </div>
                                  </div>
                                </div>

                                {team.role && (
                                  <span style={{
                                    border: '1px solid rgba(250, 204, 21, 0.6)',
                                    color: '#FACC15',
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    fontSize: '0.62rem',
                                    fontWeight: 'bold',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em',
                                    background: 'rgba(250, 204, 21, 0.05)'
                                  }}>
                                    {team.role}
                                  </span>
                                )}
                              </div>

                              {/* Teammate row */}
                              {team.teammates && team.teammates[0] ? (
                                <div 
                                  style={{
                                    background: '#1F123C', // exact teammate row background
                                    padding: '6px 14px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between'
                                  }}
                                >
                                  <span style={{ fontSize: '0.82rem', fontWeight: 'bold', color: '#FFFFFF' }}>
                                    {team.teammates[0].username}
                                  </span>
                                  <span style={{ fontSize: '0.7rem', color: '#94A3B8', fontFamily: 'monospace' }}>
                                    {team.teammates[0].gameUid}
                                  </span>
                                </div>
                              ) : (
                                <div 
                                  style={{
                                    background: '#1F123C',
                                    padding: '6px 14px',
                                    fontSize: '0.74rem',
                                    color: '#64748B',
                                    fontStyle: 'italic'
                                  }}
                                >
                                  No Teammate registered
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* ───── SQUAD MODE (EXACT 1.png) ───── */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {registeredPlayersList.map((team, idx) => (
                          <div 
                            key={team.uid}
                            className="animate-fade-in"
                            style={{
                              borderRadius: '4px',
                              overflow: 'hidden',
                              boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
                              border: '1px solid rgba(124, 58, 237, 0.15)'
                            }}
                          >
                            {/* Leader Row */}
                            <div 
                              style={{
                                background: "url('/images/list_item_bg.webp') no-repeat center center",
                                backgroundSize: 'cover',
                                padding: '8px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                borderBottom: '1px solid rgba(124, 58, 237, 0.12)'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                {/* Index (inside top card) */}
                                <span style={{ fontSize: '0.95rem', fontWeight: 'bold', color: '#FFFFFF', minWidth: '24px' }}>
                                  #{idx + 1}
                                </span>
                                
                                <div style={{ width: '38px', height: '38px', flexShrink: 0 }}>
                                  <img 
                                    src={
                                      team.photoURL ||
                                      getRandomLibraryAvatar(
                                        libraryAvatars,
                                        `squad-leader-${selectedTourney?.id || gameId}-${team.uid}`,
                                        team.username || team.displayName
                                      )
                                    } 
                                    alt="avatar" 
                                    className="w-100 h-100 object-fit-cover"
                                    style={{ border: '0.5px solid rgba(255,255,255,0.15)', borderRadius: '0px' }}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = getRandomLibraryAvatar(
                                        libraryAvatars,
                                        `squad-leader-err-${team.uid}`,
                                        team.username || team.displayName
                                      );
                                    }}
                                  />
                                </div>

                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <span style={{ fontSize: '0.9rem', fontWeight: 'bold', color: '#FACC15', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                      {team.username}
                                    </span>
                                    {team.appliedBadgeUrl && (
                                      <span
                                        className="badge-sweep-wrap"
                                        data-effect={team.appliedBadgeEffect || 'light-sweep'}
                                        style={{
                                          position: 'relative',
                                          bottom: '0',
                                          right: '0',
                                          width: '18px',
                                          height: '18px',
                                          flexShrink: 0,
                                          alignSelf: 'center',
                                          ['--badge-color' as any]: hexToRgbStr(team.appliedBadgeColor || '#FFFFFF'),
                                        }}
                                      >
                                        <img src={team.appliedBadgeUrl} alt="Badge" style={{ width: '18px', height: '18px', objectFit: 'contain', display: 'block' }} />
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '1px' }}>
                                    UID: {team.gameUid}
                                  </div>
                                </div>
                              </div>

                              {team.role && (
                                <span style={{
                                  border: '1px solid rgba(250, 204, 21, 0.6)',
                                  color: '#FACC15',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontSize: '0.62rem',
                                  fontWeight: 'bold',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  background: 'rgba(250, 204, 21, 0.05)'
                                }}>
                                  {team.role}
                                </span>
                              )}
                            </div>

                            {/* Teammates horizontal grid (Columns: 2, 3, 4) */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', background: '#0D1526', borderTop: 'none' }}>
                              {[0, 1, 2].map((tIdx) => {
                                const mate = team.teammates ? team.teammates[tIdx] : null;
                                return (
                                  <div 
                                    key={tIdx}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'stretch',
                                      background: '#1F123C', // Teammate container background
                                      borderRight: tIdx < 2 ? '1px solid rgba(124, 58, 237, 0.15)' : 'none',
                                      minWidth: 0
                                    }}
                                  >
                                    {/* Number block (2, 3, 4) */}
                                    <div style={{
                                      width: '24px',
                                      background: '#581C87', // Dark purple index block for teammates
                                      color: '#FFFFFF',
                                      fontWeight: 'bold',
                                      fontSize: '0.78rem',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0
                                    }}>
                                      {tIdx + 2}
                                    </div>
                                    
                                    {/* Name and UID */}
                                    <div style={{ padding: '4px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
                                      <span style={{ fontSize: '0.76rem', fontWeight: 'bold', color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {mate ? mate.username : '---'}
                                      </span>
                                      <span style={{ fontSize: '0.58rem', color: '#94A3B8', marginTop: '1px', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {mate ? mate.gameUid : '---'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )
                  ) : (
                    <div style={{ textAlign: 'center', padding: '50px 0', color: '#64748B' }}>
                      <i className="bi bi-people" style={{ fontSize: '2rem', display: 'block', marginBottom: '8px' }}></i>
                      <div style={{ fontSize: '0.78rem' }}>No players have joined this match yet.</div>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            <div style={{ display: 'flex', gap: '8px', padding: '14px 18px', borderTop: '1px solid rgba(255,255,255,0.06)', flexShrink: 0 }}>
              <button
                className="btn-custom btn-custom-secondary w-100"
                onClick={playersModal.close}
                style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
              >
                Close Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registration Details Form Modal Overlay */}
      {showJoinModal && selectedTourney && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) joinModal.close(); }}
          className="position-fixed top-0 start-0 w-100 h-100"
          style={{
            zIndex: 1050,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
          }}
        >
          {/* Bottom sheet */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            maxHeight: '92vh',
            background: '#0D1526',
            borderTop: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '14px 14px 0 0',
            display: 'flex', flexDirection: 'column',
            animation: 'mhSlideUp 0.3s cubic-bezier(0.22,1,0.36,1)',
            overflow: 'hidden',
          }}>
            {/* Drag handle */}
            <div style={{ width: '36px', height: '3px', background: 'rgba(255,255,255,0.12)', borderRadius: '99px', margin: '10px auto 0', flexShrink: 0 }} />

            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '14px 18px 12px',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              flexShrink: 0,
            }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#E2E8F0', letterSpacing: '-0.01em' }}>
                  Register for Match
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '1px', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', maxWidth: '280px' }}>
                  {selectedTourney.name}
                </div>
              </div>
              <button
                onClick={joinModal.close}
                style={{
                  width: '30px', height: '30px', borderRadius: '6px',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)',
                  color: '#64748B', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
              </button>
            </div>

            {/* Scrollable details */}
            <form onSubmit={handleJoinSubmit} style={{ flex: 1, overflowY: 'auto', padding: '12px 14px 24px', display: 'flex', flexDirection: 'column' }}>
              {joinMsg && (
                <div className="alert alert-danger py-2 px-3 border-0 rounded-2 small mb-3" style={{ fontSize: '0.75rem' }}>
                  <i className="bi bi-exclamation-triangle-fill me-2"></i>{joinMsg}
                </div>
              )}

              {/* Wallet Balance Widget Card */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(59, 130, 246, 0.02) 100%)',
                border: '1px solid rgba(59, 130, 246, 0.15)',
                borderRadius: '8px', padding: '12px 16px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <i className="bi bi-wallet2" style={{ color: '#38BDF8', fontSize: '1.05rem' }}></i>
                  <div>
                    <span style={{ fontSize: '0.62rem', color: '#64748B', display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Your Balance</span>
                    <strong style={{ fontSize: '0.9rem', color: '#CBD5E1' }}>₹{userProfile?.balance?.toFixed(2) || '0.00'}</strong>
                  </div>
                </div>
                <span style={{ fontSize: '0.62rem', background: 'rgba(56, 189, 248, 0.12)', color: '#38BDF8', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>Esports Wallet</span>
              </div>

              {/* Entry Fee Ledger Summary */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(250, 204, 21, 0.06) 0%, rgba(250, 204, 21, 0.02) 100%)',
                border: '1px solid rgba(250, 204, 21, 0.15)',
                borderRadius: '8px', padding: '12px 14px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginBottom: '16px'
              }}>
                <span style={{ fontSize: '0.74rem', color: '#94A3B8' }}>Deduction Entry Fee</span>
                <strong style={{ fontSize: '1rem', color: '#FACC15' }}>
                  ₹{(() => {
                    const fee = selectedTourney.entryFee;
                    const baseFee = fee;
                    return appliedCoupon ? Math.max(0, baseFee - appliedCoupon.discount).toFixed(0) : baseFee.toFixed(0);
                  })()}
                </strong>
              </div>

              {registrationMode === 'api' ? (
                /* ───── API VERIFY MODE ───── */
                <>
                  {/* UID Entry + Fetch */}
                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#94A3B8', marginBottom: '6px' }}>Your Game UID</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="text"
                        className="form-control"
                        value={joinGameUid}
                        onChange={(e) => { setJoinGameUid(e.target.value); setFetchedPlayer(null); setFetchError(''); }}
                        placeholder="Enter Free Fire UID"
                        required
                        style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.8rem' }}
                      />
                      <button
                        type="button"
                        className="btn btn-custom-accent px-3 flex-shrink-0"
                        onClick={handleFetchPlayerInfo}
                        disabled={fetchingUid || !joinGameUid.trim()}
                        style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                      >
                        {fetchingUid ? (
                          <span className="spinner-border spinner-border-sm" style={{ width: '14px', height: '14px' }}></span>
                        ) : (
                          <><i className="bi bi-search me-1"></i>Verify</>
                        )}
                      </button>
                    </div>
                    {fetchError && (
                      <div style={{ marginTop: '6px', padding: '8px 10px', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.12)', borderRadius: '6px', fontSize: '0.72rem', color: '#F87171' }}>
                        <i className="bi bi-exclamation-circle-fill me-1.5"></i>{fetchError}
                      </div>
                    )}
                  </div>

                  {/* Fetched Player Card */}
                  {fetchedPlayer && (
                    fetchedPlayer.banStatus === 'Banned' ? (
                      <div style={{ padding: '12px 14px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.15)', borderRadius: '6px', marginBottom: '16px', textAlign: 'start' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <i className="bi bi-shield-slash-fill" style={{ color: '#EF4444', fontSize: '1rem' }}></i>
                          <strong style={{ color: '#EF4444', fontSize: '0.8rem' }}>Account Suspended / Banned</strong>
                        </div>
                        <p style={{ fontSize: '0.72rem', color: '#94A3B8', margin: '0 0 10px' }}>UID <strong style={{ color: '#E2E8F0' }}>{joinGameUid}</strong> has been blacklisted for security policies. Resubmit with a normal account.</p>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-warning w-100"
                          onClick={() => { setFetchedPlayer(null); setJoinGameUid(''); setFetchError(''); }}
                          style={{ fontSize: '0.7rem', padding: '6px', borderRadius: '4px' }}
                        >
                          Try Another UID
                        </button>
                      </div>
                    ) : (
                      <div className="uid-player-card" style={{ marginBottom: '16px' }}>
                        <div className="d-flex align-items-center justify-content-between mb-3">
                          <div className="d-flex align-items-center gap-3">
                            <div className="uid-avatar-circle">
                              <img 
                                src={getRandomLibraryAvatar(
                                  libraryAvatars,
                                  `uid-verify-${joinGameUid}`,
                                  fetchedPlayer.nickname || joinGameUid
                                )}
                                alt="avatar"
                                className="w-100 h-100 object-fit-cover"
                              />
                            </div>
                            <div>
                              <div className="text-white fw-bold" style={{ fontSize: '0.82rem' }}>{fetchedPlayer.nickname}</div>
                              <div className="text-secondary" style={{ fontSize: '0.68rem' }}>UID: {joinGameUid} &bull; {fetchedPlayer.region}</div>
                            </div>
                          </div>
                          <span className="uid-verified-badge"><i className="bi bi-patch-check-fill me-1"></i>Verified</span>
                        </div>
                        <div className="row g-2 text-center">
                          <div className="col-4">
                            <div className="uid-stat-block">
                              <span className="uid-stat-label">Level</span>
                              <strong className="uid-stat-value text-accent" style={{ fontSize: '0.8rem' }}>{fetchedPlayer.level}</strong>
                            </div>
                          </div>
                          <div className="col-8">
                            <div className="uid-stat-block">
                              <span className="uid-stat-label">Rank Division</span>
                              <strong className="uid-stat-value text-warning" style={{ fontSize: '0.75rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fetchedPlayer.rankingName}</strong>
                            </div>
                          </div>
                        </div>
                        <div className="mt-2">
                          <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.62rem' }}>
                            <span className="text-secondary">Exp Progress</span>
                            <span className="text-accent font-monospace">{fetchedPlayer.levelProgress}</span>
                          </div>
                          <div className="progress" style={{ height: '4px', background: 'rgba(255,255,255,0.06)' }}>
                            <div className="progress-bar" style={{ width: fetchedPlayer.levelProgress, background: 'linear-gradient(to right, var(--accent-color), #fb923c)' }}></div>
                          </div>
                        </div>
                      </div>
                    )
                  )}

                  {/* Promo Coupons + Duo Details — only loaded after verification */}
                  {fetchedPlayer && fetchedPlayer.banStatus !== 'Banned' && (
                    <>
                      {/* Coupon Code section */}
                      <div style={{
                        padding: '12px 14px', background: 'rgba(255,255,255,0.015)',
                        border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '12px'
                      }}>
                        <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>Promo Coupon Code</label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            type="text"
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value)}
                            placeholder="Enter Promo Code"
                            style={{ flex: 1, background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 10px' }}
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-custom-secondary"
                            onClick={handleApplyCoupon}
                            style={{ fontSize: '0.74rem', padding: '6px 12px', borderRadius: '6px' }}
                          >
                            Apply
                          </button>
                        </div>
                        {couponMsg && (
                          <div style={{ fontSize: '0.7rem', marginTop: '6px', color: couponMsg.type === 'success' ? '#10B981' : '#EF4444' }}>
                            <i className={`bi bi-${couponMsg.type === 'success' ? 'check-circle' : 'exclamation-circle'}-fill me-1`}></i>
                            {couponMsg.text}
                          </div>
                        )}
                      </div>

                      {/* Duo Details Box */}
                      {selectedTourney.mode === 'Duo' && (
                        <div style={{
                          padding: '14px', background: 'rgba(255,255,255,0.015)',
                          border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '12px'
                        }}>
                          <h6 style={{ fontSize: '0.74rem', fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px' }}>Teammate Register IGN</h6>
                          <div className="mb-2">
                            <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748B', marginBottom: '4px' }}>Teammate Username (IGN)</label>
                            <input
                              type="text"
                              value={joinTeammateName}
                              onChange={(e) => setJoinTeammateName(e.target.value)}
                              placeholder="Teammate Game IGN"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.78rem', padding: '7px 10px' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748B', marginBottom: '4px' }}>Teammate UID</label>
                            <input
                              type="text"
                              value={joinTeammateUid}
                              onChange={(e) => setJoinTeammateUid(e.target.value)}
                              placeholder="Teammate Free Fire UID"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.78rem', padding: '7px 10px' }}
                            />
                          </div>
                        </div>
                      )}



                      {/* Footer Actions */}
                      <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                        <button
                          type="button"
                          className="btn-custom btn-custom-secondary w-100"
                          onClick={joinModal.close}
                          style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-custom btn-custom-accent w-100"
                          disabled={joinLoading}
                          style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                        >
                          {joinLoading ? 'Checking balance...' : <><i className="bi bi-check-lg me-1"></i>Confirm Join</>}
                        </button>
                      </div>
                    </>
                  )}

                  {!fetchedPlayer && (
                    <button
                      type="button"
                      className="btn-custom btn-custom-secondary w-100 mt-auto"
                      onClick={joinModal.close}
                      style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                    >
                      Cancel Registration
                    </button>
                  )}
                </>
              ) : (
                /* ───── MANUAL ENTRY MODE ───── */
                <>
                  <div style={{ marginBottom: '14px' }}>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#94A3B8', marginBottom: '6px' }}>Your Game Username (IGN)</label>
                    <input
                      type="text"
                      className="form-control"
                      value={joinUsername}
                      onChange={(e) => setJoinUsername(e.target.value)}
                      placeholder="In-Game nickname"
                      required
                      style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.8rem' }}
                    />
                  </div>

                  <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#94A3B8', marginBottom: '6px' }}>Your Free Fire UID</label>
                    <input
                      type="text"
                      className="form-control"
                      value={joinGameUid}
                      onChange={(e) => setJoinGameUid(e.target.value)}
                      placeholder="e.g. 2453801299"
                      required
                      style={{ background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.8rem' }}
                    />
                  </div>

                  {/* Promo Coupons box */}
                  <div style={{
                    padding: '12px 14px', background: 'rgba(255,255,255,0.015)',
                    border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '12px'
                  }}>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>Promo Coupon Code</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder="Enter Promo Code"
                        style={{ flex: 1, background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 10px' }}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-custom-secondary"
                        onClick={handleApplyCoupon}
                        style={{ fontSize: '0.74rem', padding: '6px 12px', borderRadius: '6px' }}
                      >
                        Apply
                      </button>
                    </div>
                    {couponMsg && (
                      <div style={{ fontSize: '0.7rem', marginTop: '6px', color: couponMsg.type === 'success' ? '#10B981' : '#EF4444' }}>
                        <i className={`bi bi-${couponMsg.type === 'success' ? 'check-circle' : 'exclamation-circle'}-fill me-1`}></i>
                        {couponMsg.text}
                      </div>
                    )}
                  </div>

                  {/* Duo Details Box */}
                  {selectedTourney.mode === 'Duo' && (
                    <div style={{
                      padding: '14px', background: 'rgba(255,255,255,0.015)',
                      border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '12px'
                    }}>
                      <h6 style={{ fontSize: '0.74rem', fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '10px' }}>Teammate Register IGN</h6>
                      <div className="mb-2">
                        <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748B', marginBottom: '4px' }}>Teammate Username (IGN)</label>
                        <input
                          type="text"
                          value={joinTeammateName}
                          onChange={(e) => setJoinTeammateName(e.target.value)}
                          placeholder="Teammate Game IGN"
                          required
                          style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.78rem', padding: '7px 10px' }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.65rem', color: '#64748B', marginBottom: '4px' }}>Teammate UID</label>
                        <input
                          type="text"
                          value={joinTeammateUid}
                          onChange={(e) => setJoinTeammateUid(e.target.value)}
                          placeholder="Teammate Free Fire UID"
                          required
                          style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.78rem', padding: '7px 10px' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Squad Details Box */}
                  {selectedTourney.mode === 'Squad' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                      {/* Teammate 1 */}
                      <div style={{
                        padding: '10px 12px', background: 'rgba(255,255,255,0.015)',
                        border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px'
                      }}>
                        <h6 style={{ fontSize: '0.7rem', fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>Teammate 1 Details</h6>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammateName}
                              onChange={(e) => setJoinTeammateName(e.target.value)}
                              placeholder="IGN"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammateUid}
                              onChange={(e) => setJoinTeammateUid(e.target.value)}
                              placeholder="UID"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Teammate 2 */}
                      <div style={{
                        padding: '10px 12px', background: 'rgba(255,255,255,0.015)',
                        border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px'
                      }}>
                        <h6 style={{ fontSize: '0.7rem', fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>Teammate 2 Details</h6>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammate2Name}
                              onChange={(e) => setJoinTeammate2Name(e.target.value)}
                              placeholder="IGN"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammate2Uid}
                              onChange={(e) => setJoinTeammate2Uid(e.target.value)}
                              placeholder="UID"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Teammate 3 */}
                      <div style={{
                        padding: '10px 12px', background: 'rgba(255,255,255,0.015)',
                        border: '1px solid rgba(255,255,255,0.04)', borderRadius: '8px'
                      }}>
                        <h6 style={{ fontSize: '0.7rem', fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>Teammate 3 Details</h6>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammate3Name}
                              onChange={(e) => setJoinTeammate3Name(e.target.value)}
                              placeholder="IGN"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <input
                              type="text"
                              value={joinTeammate3Uid}
                              onChange={(e) => setJoinTeammate3Uid(e.target.value)}
                              placeholder="UID"
                              required
                              style={{ width: '100%', background: '#090F1B', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', fontSize: '0.76rem', padding: '6px 8px' }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}



                  {/* Footer Actions */}
                  <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn-custom btn-custom-secondary w-100"
                      onClick={joinModal.close}
                      style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-custom btn-custom-accent w-100"
                      disabled={joinLoading}
                      style={{ borderRadius: '6px', fontSize: '0.8rem', padding: '10px' }}
                    >
                      {joinLoading ? 'Registering...' : <><i className="bi bi-check-lg me-1"></i>Register</>}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Results Modal — uses shared MatchResultsModal component */}
      {showResultsModal && selectedTourney && (
        <MatchResultsModal
          tournamentId={selectedTourney.id}
          tournamentName={selectedTourney.name}
          onClose={resultsModal.close}
          onReportClick={
            currentUser && selectedTourney.fullResults?.some(p => p.uid === currentUser.uid)
              ? handleOpenReport
              : undefined
          }
        />
      )}

      {/* Redesigned Report Player Modal */}
      {showReportModal && selectedTourney && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) reportModal.close(); }}
          className="position-fixed top-0 start-0 w-100 h-100"
          style={{ zIndex: 1080, background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
        >
          {/* Bottom sheet */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            maxHeight: '92vh',
            background: 'linear-gradient(180deg, #0F1526 0%, #0A0F1E 100%)',
            borderTop: '1px solid rgba(239,68,68,0.2)',
            borderRadius: '20px 20px 0 0',
            display: 'flex', flexDirection: 'column',
            overflow: 'hidden',
            animation: 'mhSlideUp 0.3s cubic-bezier(0.22,1,0.36,1)',
          }}>

            {/* Drag Handle */}
            <div style={{ width: '36px', height: '4px', background: 'rgba(239,68,68,0.3)', borderRadius: '99px', margin: '12px auto 0', flexShrink: 0 }} />

            {/* Header */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '12px',
              padding: '16px 20px 14px',
              borderBottom: '1px solid rgba(255,255,255,0.05)',
              flexShrink: 0,
            }}>
              <div style={{
                width: '38px', height: '38px', borderRadius: '10px',
                background: 'rgba(239,68,68,0.12)',
                border: '1px solid rgba(239,68,68,0.25)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <i className="bi bi-flag-fill" style={{ color: '#F87171', fontSize: '1rem' }}></i>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: '#F1F5F9' }}>Report a Player</div>
                <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '1px' }}>
                  {selectedTourney.name}
                </div>
              </div>
              <button
                onClick={reportModal.close}
                style={{
                  width: '32px', height: '32px', borderRadius: '8px',
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
                  color: '#64748B', cursor: 'pointer', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                }}
              >
                <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
              </button>
            </div>

            {/* Scrollable form */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px 8px' }}>
              <form id="report-form" onSubmit={handleReportSubmit}>

                {/* Alert */}
                {reportMsg && (
                  <div style={{
                    padding: '10px 14px', borderRadius: '8px', marginBottom: '16px',
                    fontSize: '0.8rem', fontWeight: 600,
                    background: reportMsg.type === 'success' ? 'rgba(74,222,128,0.1)' : 'rgba(239,68,68,0.1)',
                    border: `1px solid ${reportMsg.type === 'success' ? 'rgba(74,222,128,0.25)' : 'rgba(239,68,68,0.25)'}`,
                    color: reportMsg.type === 'success' ? '#4ADE80' : '#F87171',
                    display: 'flex', alignItems: 'center', gap: '8px',
                  }}>
                    <i className={`bi ${reportMsg.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}`}></i>
                    {reportMsg.text}
                  </div>
                )}

                 {/* Select Player */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '10px' }}>
                    Select Player/Team to Report
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '320px', overflowY: 'auto' }}>
                    {selectedTourney.fullResults
                      ?.filter(p => p.uid !== currentUser?.uid)
                      .map((p, idx) => {
                        const isSelected = accusedPlayerUid === p.uid;
                        const isTeamMode = selectedTourney.mode === 'Duo' || selectedTourney.mode === 'Squad';
                        const teammates = p.teammates || [];

                        return (
                          <div
                            key={p.uid}
                            style={{
                              borderRadius: '6px',
                              overflow: 'hidden',
                              border: isSelected 
                                ? '1.5px solid #EF4444' 
                                : '1px solid rgba(124, 58, 237, 0.15)',
                              background: isSelected 
                                ? 'rgba(239, 68, 68, 0.04)' 
                                : 'rgba(15, 21, 38, 0.7)',
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              transition: 'all 0.15s',
                            }}
                            onClick={() => {
                              setAccusedPlayerUid(p.uid);
                              if (!isTeamMode) {
                                setSelectedTargetType('leader');
                                setAccusedTeammateUsername('');
                                setAccusedTeammateGameUid('');
                              } else {
                                setSelectedTargetType(null);
                                setAccusedTeammateUsername('');
                                setAccusedTeammateGameUid('');
                              }
                            }}
                          >
                            {/* Main Leader Row */}
                            <div
                              style={{
                                background: "url('/images/list_item_bg.webp') no-repeat center center",
                                backgroundSize: 'cover',
                                padding: '8px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                borderBottom: isTeamMode && teammates.length > 0 ? '1px solid rgba(124, 58, 237, 0.15)' : 'none',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                <span style={{ fontSize: '0.85rem', color: isSelected ? '#EF4444' : '#FFFFFF', fontWeight: 800, width: '22px', textAlign: 'center' }}>
                                  #{idx + 1}
                                </span>
                                
                                <div style={{ width: '36px', height: '36px', flexShrink: 0 }}>
                                  <img 
                                    src={
                                      p.photoURL ||
                                      getRandomLibraryAvatar(
                                        libraryAvatars,
                                        `report-player-${p.uid}`,
                                        p.inGameUsername || p.displayName
                                      )
                                    } 
                                    alt="avatar" 
                                    style={{ width: '36px', height: '36px', objectFit: 'cover', border: '0.5px solid rgba(255,255,255,0.15)', borderRadius: '0px' }}
                                  />
                                </div>

                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <span style={{ fontSize: '0.85rem', fontWeight: 650, color: '#FACC15', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                      {p.inGameUsername || p.displayName}
                                    </span>
                                    {p.appliedBadgeUrl && (
                                      <span
                                        className="badge-sweep-wrap"
                                        data-effect={p.appliedBadgeEffect || 'light-sweep'}
                                        style={{
                                          position: 'relative',
                                          bottom: '0',
                                          right: '0',
                                          width: '16px',
                                          height: '16px',
                                          flexShrink: 0,
                                          alignSelf: 'center',
                                          ['--badge-color' as any]: hexToRgbStr(p.appliedBadgeColor || '#FFFFFF'),
                                        }}
                                      >
                                        <img src={p.appliedBadgeUrl} alt="Badge" style={{ width: '16px', height: '16px', objectFit: 'contain', display: 'block' }} />
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.66rem', color: '#94A3B8', marginTop: '1px' }}>
                                    {isTeamMode ? 'Leader' : `UID: ${p.gameUid || 'N/A'}`}
                                  </div>
                                </div>
                              </div>

                              <span style={{
                                fontSize: '0.74rem', color: '#94A3B8', fontWeight: 600,
                                background: 'rgba(255,255,255,0.02)',
                                border: '1px solid rgba(255,255,255,0.05)',
                                padding: '2px 8px', borderRadius: '4px'
                              }}>
                                {p.displayName}
                              </span>
                            </div>

                            {/* Teammates Preview List (unselected state) */}
                            {isTeamMode && teammates.length > 0 && !isSelected && (
                              <div style={{ background: 'rgba(0,0,0,0.15)', padding: '6px 14px 6px 48px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                                {teammates.map((tm: any, tmIdx: number) => (
                                  <span key={tmIdx} style={{ fontSize: '0.68rem', color: '#64748B' }}>
                                    ↳ {tm.username}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Accused Individual Member Selection (only when selected and Duo/Squad) */}
                            {isTeamMode && isSelected && (
                              <div 
                                style={{ 
                                  background: 'rgba(239, 68, 68, 0.05)', 
                                  padding: '12px 14px', 
                                  borderTop: '1px solid rgba(239, 68, 68, 0.15)' 
                                }}
                                onClick={(e) => e.stopPropagation()} // Prevent card deselect
                              >
                                <div style={{ fontSize: '0.7rem', color: '#F87171', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: '8px' }}>
                                  Which player in this team was cheating?
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  {/* Leader selection option */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedTargetType('leader');
                                      setAccusedTeammateUsername('');
                                      setAccusedTeammateGameUid('');
                                    }}
                                    style={{
                                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                      padding: '8px 12px', borderRadius: '6px',
                                      border: selectedTargetType === 'leader' 
                                        ? '1px solid #EF4444' 
                                        : '1px solid rgba(255,255,255,0.06)',
                                      background: selectedTargetType === 'leader' 
                                        ? 'rgba(239, 68, 68, 0.12)' 
                                        : 'rgba(255,255,255,0.03)',
                                      color: '#FFFFFF', fontSize: '0.76rem', cursor: 'pointer', textAlign: 'left',
                                    }}
                                  >
                                    <div>
                                      <strong>{p.inGameUsername || p.displayName}</strong>
                                      <span style={{ marginLeft: '6px', fontSize: '0.6rem', color: '#64748B' }}>(Team Leader)</span>
                                    </div>
                                    {selectedTargetType === 'leader' && (
                                      <i className="bi bi-check-circle-fill" style={{ color: '#EF4444' }}></i>
                                    )}
                                  </button>

                                  {/* Teammates selection options */}
                                  {teammates.map((tm: any, tmIdx: number) => {
                                    const isTmSelected = selectedTargetType === 'teammate' && accusedTeammateUsername === tm.username;
                                    return (
                                      <button
                                        key={tmIdx}
                                        type="button"
                                        onClick={() => {
                                          setSelectedTargetType('teammate');
                                          setAccusedTeammateUsername(tm.username);
                                          setAccusedTeammateGameUid(tm.gameUid || 'N/A');
                                        }}
                                        style={{
                                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                          padding: '8px 12px', borderRadius: '6px',
                                          border: isTmSelected 
                                            ? '1px solid #EF4444' 
                                            : '1px solid rgba(255,255,255,0.06)',
                                          background: isTmSelected 
                                            ? 'rgba(239, 68, 68, 0.12)' 
                                            : 'rgba(255,255,255,0.03)',
                                          color: '#FFFFFF', fontSize: '0.76rem', cursor: 'pointer', textAlign: 'left',
                                        }}
                                      >
                                        <div>
                                          <strong>{tm.username}</strong>
                                          <span style={{ marginLeft: '6px', fontSize: '0.6rem', color: '#64748B' }}>(Teammate {tmIdx + 1})</span>
                                        </div>
                                        {isTmSelected && (
                                          <i className="bi bi-check-circle-fill" style={{ color: '#EF4444' }}></i>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                          </div>
                        );
                      })
                    }
                  </div>
                </div>

                {/* Reason Pills */}
                <div style={{ marginBottom: '18px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '10px' }}>
                    Reason
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {['Hacker / Panel User', 'Glitch User', 'Violence / Abusing'].map(r => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setReportType(r)}
                        style={{
                          padding: '7px 14px',
                          borderRadius: '20px',
                          border: reportType === r ? '1px solid rgba(239,68,68,0.5)' : '1px solid rgba(255,255,255,0.08)',
                          background: reportType === r ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.04)',
                          color: reportType === r ? '#F87171' : '#94A3B8',
                          fontSize: '0.75rem', fontWeight: 600,
                          cursor: 'pointer', transition: 'all 0.15s',
                        }}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Description */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Details / Evidence Description
                  </div>
                  <textarea
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                    placeholder="Describe what happened — include timestamps, room ID, round number..."
                    required
                    rows={3}
                    style={{
                      width: '100%', resize: 'none',
                      padding: '10px 13px',
                      borderRadius: '10px',
                      border: '1px solid rgba(255,255,255,0.08)',
                      background: 'rgba(255,255,255,0.04)',
                      color: '#E2E8F0', fontSize: '0.82rem',
                      outline: 'none', boxSizing: 'border-box',
                      lineHeight: '1.5',
                    }}
                  />
                </div>

                {/* Evidence Screenshot */}
                <div style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Evidence Screenshot <span style={{ textTransform: 'none', color: '#334155', fontSize: '0.7rem', fontWeight: 400 }}>(Optional)</span>
                  </div>
                  <label style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '10px 14px', borderRadius: '10px',
                    border: '1px dashed rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                  }}>
                    <i className="bi bi-image" style={{ color: '#475569', fontSize: '1.1rem', flexShrink: 0 }}></i>
                    <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                      {evidenceFile ? evidenceFile.name : 'Tap to upload screenshot...'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

              </form>
            </div>

            {/* Footer Buttons */}
            <div style={{
              display: 'flex', gap: '10px',
              padding: '14px 20px 24px',
              borderTop: '1px solid rgba(255,255,255,0.05)',
              flexShrink: 0, background: 'rgba(0,0,0,0.15)',
            }}>
              <button
                type="button"
                onClick={reportModal.close}
                style={{
                  flex: 1, padding: '12px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.08)',
                  background: 'rgba(255,255,255,0.05)',
                  color: '#94A3B8', fontWeight: 600, fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                ← Back
              </button>
              <button
                type="submit"
                form="report-form"
                disabled={reportLoading || !accusedPlayerUid || !selectedTargetType || !reportType || !reportDesc.trim()}
                style={{
                  flex: 2, padding: '12px',
                  borderRadius: '10px',
                  border: 'none',
                  background: reportLoading || !accusedPlayerUid || !selectedTargetType || !reportType || !reportDesc.trim()
                    ? 'rgba(239,68,68,0.25)'
                    : 'linear-gradient(135deg, #EF4444, #B91C1C)',
                  color: '#FFFFFF', fontWeight: 700, fontSize: '0.85rem',
                  cursor: (reportLoading || !accusedPlayerUid || !selectedTargetType || !reportType || !reportDesc.trim()) ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  transition: 'opacity 0.2s',
                }}
              >
                {reportLoading ? (
                  <><div style={{ width: '14px', height: '14px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#FFF', animation: 'spin 0.7s linear infinite' }} />Submitting...</>
                ) : (
                  <><i className="bi bi-flag-fill" style={{ fontSize: '0.75rem' }}></i>Submit Report</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes mhSlideUp {
          from { transform: translateY(40px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </section>
  );
};

export default Tournaments;

