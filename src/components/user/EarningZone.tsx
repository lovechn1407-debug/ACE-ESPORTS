import React, { useEffect, useState, useRef } from 'react';
import { ref, get, set, update, push, runTransaction, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { preloadImages } from '../../utils/imageCache';
import {
  DEFAULT_SPIN_RESET_TIME,
  getSpinResetPeriodKey,
  parseResetTime,
  SPIN_WHEEL_ASSETS,
} from '../../utils/spinReset';
import DiamondIcon from '../common/DiamondIcon';

interface EarningZoneProps {
  onBack?: () => void;
}

interface Sector {
  id: string;
  label: string;
  value: number;
  type: 'coin' | 'diamond' | 'google_play' | 'amazon' | 'myntra' | 'custom';
  dailyLimit?: number;
  isShowpiece: boolean;
  imageUrl?: string;
}

const WHEEL_SLOT_COORDS = [
  { left: 49.8, top: 12.1, tooltipSide: 'bottom' as const, alignX: '-50%' },
  { left: 75.6, top: 22.8, tooltipSide: 'bottom' as const, alignX: '-75%' },
  { left: 86.9, top: 49.6, tooltipSide: 'top' as const, alignX: '-82%' },
  { left: 75.6, top: 74.6, tooltipSide: 'top' as const, alignX: '-75%' },
  { left: 49.8, top: 85.4, tooltipSide: 'top' as const, alignX: '-50%' },
  { left: 24.1, top: 74.6, tooltipSide: 'top' as const, alignX: '-25%' },
  { left: 12.7, top: 49.6, tooltipSide: 'top' as const, alignX: '-18%' },
  { left: 24.1, top: 22.8, tooltipSide: 'bottom' as const, alignX: '-25%' },
] as const;

interface Mission {
  id: string;
  title: string;
  type: 'play_matches' | 'booyah_matches' | 'spin_wheel' | 'deposit_cash' | 'withdraw_cash' | 'leaderboard_rank' | 'leaderboard_top50' | 'profile_pic';
  targetValue: number;
  rewardAmount: number;
  rewardType: 'coin' | 'bonus';
  resetLimit: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'none';
}

interface Claim {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  itemLabel: string;
  itemType: string;
  value?: number;
  timestamp: number;
  status: 'pending' | 'completed';
  voucherCode?: string;
  voucherPin?: string;
  pinEnabled?: boolean;
  adminNote?: string;
  processedAt?: number;
}

const EarningZone: React.FC<EarningZoneProps> = ({ onBack: _onBack }) => {
  const { currentUser, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'wheel' | 'missions' | 'vouchers'>('wheel');
  const [loading, setLoading] = useState(true);

  // Config settings
  const [config, setConfig] = useState({
    wheelEnabled: true,
    adCountRequired: 3,
    spinCoinCost: 10,
    dailySpinLimit: 5,
    dailyResetTime: DEFAULT_SPIN_RESET_TIME,
  });
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [userVouchers, setUserVouchers] = useState<Claim[]>([]);

  // Milestones configs & progress
  const milestoneTracks = {
    withdraw: [200, 500, 1000, 5000, 8000, 10000, 15000, 18000, 20000],
    deposit: [100, 250, 500, 1000, 2500, 5000, 10000, 15000, 20000],
    matches: [1, 5, 10, 20, 50, 65, 70, 85, 100],
    wins: [1, 5, 10, 20, 30, 50, 65, 75, 80, 90, 100]
  };
  const [milestonesConfig, setMilestonesConfig] = useState<Record<string, Record<string, { label: string; type: string; value: number }>>>({
    withdraw: {},
    deposit: {},
    matches: {},
    wins: {}
  });
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [totalDeposited, setTotalDeposited] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const [totalWins, setTotalWins] = useState(0);
  const [claimedMilestones, setClaimedMilestones] = useState<Record<string, boolean>>({});
  const [claimingMilestoneKey, setClaimingMilestoneKey] = useState<string | null>(null);
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);

  // User tracking
  const [spinsToday, setSpinsToday] = useState(0);
  const [adsWatched, setAdsWatched] = useState(0);

  // Wheel state variables
  const [spinning, setSpinning] = useState(false);
  const [spinError, setSpinError] = useState<string | null>(null);
  const [wonSector, setWonSector] = useState<Sector | null>(null);
  const [winPopupOpen, setWinPopupOpen] = useState(false);
  const [activeHighlightIdx, setActiveHighlightIdx] = useState<number | null>(null);
  const [resultSlotIdx, setResultSlotIdx] = useState<number | null>(null);
  const [tappedSlotIdx, setTappedSlotIdx] = useState<number | null>(null);
  const spinTimersRef = useRef<number[]>([]);

  // Ad simulation
  const [adOverlayOpen, setAdOverlayOpen] = useState(false);
  const [adCountdown, setAdCountdown] = useState(5);
  const [adLoadingText, setAdLoadingText] = useState('Loading Sponsor Video...');

  // Achievements progress
  const [missionProgress, setMissionProgress] = useState<Record<string, { current: number; claimed: boolean }>>({});
  const [claimLoadingId, setClaimLoadingId] = useState<string | null>(null);

  const fetchUserData = async () => {
    if (!currentUser) return;
    try {
      // 1. Fetch Config
      let resetTimeNorm = DEFAULT_SPIN_RESET_TIME;
      const configSnap = await get(ref(db, 'earningZoneConfig'));
      if (configSnap.exists()) {
        const val = configSnap.val();
        resetTimeNorm = parseResetTime(val.dailyResetTime).normalized;
        setConfig({
          wheelEnabled: val.wheelEnabled ?? true,
          adCountRequired: val.adCountRequired ?? 3,
          spinCoinCost: val.spinCoinCost ?? 10,
          dailySpinLimit: val.dailySpinLimit ?? 5,
          dailyResetTime: resetTimeNorm,
        });

        if (val.wheelSectors) {
          const loadedSectors = Object.entries(val.wheelSectors).map(([id, s]: any) => ({ id, ...s }));
          setSectors(loadedSectors);
          preloadImages([
            ...Object.values(SPIN_WHEEL_ASSETS),
            ...loadedSectors.map((s: any) => s.imageUrl),
          ]);
        } else {
          setSectors([]);
          preloadImages(Object.values(SPIN_WHEEL_ASSETS));
        }

        if (val.milestones) {
          setMilestonesConfig({
            withdraw: val.milestones.withdraw || {},
            deposit: val.milestones.deposit || {},
            matches: val.milestones.matches || {},
            wins: val.milestones.wins || {}
          });
        } else {
          const initialMap: any = { withdraw: {}, deposit: {}, matches: {}, wins: {} };
          milestoneTracks.withdraw.forEach(amt => {
            initialMap.withdraw[amt] = { label: `50 Coins`, type: 'coin', value: 50 };
          });
          milestoneTracks.deposit.forEach(amt => {
            initialMap.deposit[amt] = { label: `50 Coins`, type: 'coin', value: 50 };
          });
          milestoneTracks.matches.forEach(amt => {
            initialMap.matches[amt] = { label: `50 Coins`, type: 'coin', value: 50 };
          });
          milestoneTracks.wins.forEach(amt => {
            initialMap.wins[amt] = { label: `50 Coins`, type: 'coin', value: 50 };
          });
          setMilestonesConfig(initialMap);
        }
      }

      // 2. Fetch Missions
      const missionsSnap = await get(ref(db, 'missionConfig'));
      if (missionsSnap.exists()) {
        setMissions(Object.entries(missionsSnap.val()).map(([id, m]: any) => ({ id, ...m })));
      }

      // 3. Fetch User claims/vouchers
      const claimsSnap = await get(ref(db, 'earningZoneClaims'));
      if (claimsSnap.exists()) {
        const list = Object.entries(claimsSnap.val())
          .map(([id, c]: any) => ({ id, ...c } as Claim))
          .filter(c => c.userId === currentUser.uid);
        setUserVouchers(list);
      }

      // 4. Fetch user transactions (for booyahs & deposits calculation)
      const transRef = ref(db, `transactions/${currentUser.uid}`);
      const transSnap = await get(transRef);
      const allTx = transSnap.exists()
        ? Object.entries(transSnap.val()).map(([id, tx]: any) => ({ id, ...tx }))
        : [];

      const winningsList = allTx.filter((t: any) => t.type === 'tournament_winnings');

      // 5. Fetch User Spin/Ad tracking (resets daily at configured reset time)
      const periodKey = getSpinResetPeriodKey(resetTimeNorm);
      const trackingSnap = await get(ref(db, `users/${currentUser.uid}/earningZoneTracking/${periodKey}`));
      if (trackingSnap.exists()) {
        const val = trackingSnap.val();
        setSpinsToday(val.spinsCount || 0);
        setAdsWatched(val.adsCount || 0);
      } else {
        setSpinsToday(0);
        setAdsWatched(0);
      }

      // Fetch user completed withdrawals & approved deposits to calculate milestone progress
      const [withdrawalsSnap, depositsSnap] = await Promise.all([
        get(ref(db, 'withdrawals')),
        get(ref(db, 'deposits')),
      ]);
      if (withdrawalsSnap.exists()) {
        const list = Object.entries(withdrawalsSnap.val())
          .map(([id, val]: any) => ({ id, ...val }))
          .filter((w: any) => w.userId === currentUser.uid && w.status === 'completed');
        const sum = list.reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0);
        setTotalWithdrawn(sum);
      } else {
        setTotalWithdrawn(0);
      }

      if (depositsSnap.exists()) {
        const depList = Object.entries(depositsSnap.val())
          .map(([id, val]: any) => ({ id, ...val }))
          .filter(
            (d: any) =>
              d.userId === currentUser.uid &&
              (d.status === 'completed' || d.status === 'approved')
          );
        const depSum = depList.reduce((acc: number, curr: any) => acc + (curr.amount || 0), 0);
        setTotalDeposited(depSum);
      } else {
        setTotalDeposited(0);
      }

      // Fetch claimed milestones map
      const claimedMilestonesSnap = await get(ref(db, `users/${currentUser.uid}/claimedMilestones`));
      if (claimedMilestonesSnap.exists()) {
        setClaimedMilestones(claimedMilestonesSnap.val());
      } else {
        setClaimedMilestones({});
      }

      // Calculate achievements progress dynamically
      const progressMap: Record<string, { current: number; claimed: boolean }> = {};
      const claimsConfigSnap = await get(ref(db, `users/${currentUser.uid}/claimedMissions`));
      const claimedMap = claimsConfigSnap.exists() ? claimsConfigSnap.val() : {};

      const playCount = userProfile?.joinedTournaments ? Object.keys(userProfile.joinedTournaments).length : 0;
      const booyahCount = winningsList.filter((t: any) => (t.description || '').toLowerCase().includes('rank 1')).length;
      setTotalMatches(playCount);
      setTotalWins(booyahCount);

      const totalSpinsSnap = await get(ref(db, `users/${currentUser.uid}/totalSpinsCounter`));
      const totalSpinsCount = totalSpinsSnap.exists() ? totalSpinsSnap.val() : 0;

      const depositCount = allTx.filter((t: any) => t.type === 'deposit_approved').length;
      const withdrawCount = allTx.filter((t: any) => t.type === 'withdraw_request').length;
      const hasAvatar = userProfile?.photoURL ? 1 : 0;

      // Mock Rank Leaderboard checked against profile tier/rank
      const isLeaderboardTop3 = (userProfile as any)?.tierLevel <= 3 ? 1 : 0;
      const isLeaderboardTop50 = (userProfile as any)?.tierLevel <= 50 ? 1 : 0;

      missionsSnap.forEach((child) => {
        const m = { id: child.key, ...child.val() } as Mission;
        let current = 0;
        if (m.type === 'play_matches') current = playCount;
        else if (m.type === 'booyah_matches') current = booyahCount;
        else if (m.type === 'spin_wheel') current = totalSpinsCount;
        else if (m.type === 'deposit_cash') current = depositCount;
        else if (m.type === 'withdraw_cash') current = withdrawCount;
        else if (m.type === 'leaderboard_rank') current = isLeaderboardTop3;
        else if (m.type === 'leaderboard_top50') current = isLeaderboardTop50;
        else if (m.type === 'profile_pic') current = hasAvatar;

        progressMap[m.id] = {
          current,
          claimed: !!claimedMap[m.id]
        };
      });

      setMissionProgress(progressMap);

    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserData();
  }, [currentUser, userProfile]);

  useEffect(() => {
    preloadImages(Object.values(SPIN_WHEEL_ASSETS));
    return () => {
      spinTimersRef.current.forEach((t) => window.clearTimeout(t));
      spinTimersRef.current = [];
    };
  }, []);

  // Lock page scrolling when viewing the Lucky Spin screen
  useEffect(() => {
    if (loading || activeTab !== 'wheel') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyHeight = document.body.style.height;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.height = '100dvh';
    document.body.style.overscrollBehavior = 'none';
    window.scrollTo({ top: 0, behavior: 'auto' });
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.height = prevBodyHeight;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [activeTab, loading]);

  // Watch Ad simulation
  const handleWatchAd = () => {
    if (spinning) return;
    setAdCountdown(5);
    setAdLoadingText('Loading Sponsor Video...');
    setAdOverlayOpen(true);

    setTimeout(() => {
      setAdLoadingText('Sponsored Video Playing...');
    }, 1500);

    const countdownInterval = setInterval(() => {
      setAdCountdown(prev => {
        if (prev <= 1) {
          clearInterval(countdownInterval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleCloseAd = async () => {
    if (adCountdown > 0) return;
    setAdOverlayOpen(false);

    try {
      const periodKey = getSpinResetPeriodKey(config.dailyResetTime);
      const userTrackingRef = ref(db, `users/${currentUser?.uid}/earningZoneTracking/${periodKey}`);

      const newAds = adsWatched + 1;
      await update(userTrackingRef, {
        adsCount: newAds
      });
      setAdsWatched(newAds);
    } catch (err: any) {
      console.error(err);
    }
  };

  const wheelSlots = sectors.slice(0, 8);

  const clearSpinTimers = () => {
    spinTimersRef.current.forEach((t) => window.clearTimeout(t));
    spinTimersRef.current = [];
  };

  // Reserve a random eligible item below its confidential daily limit, then run box-by-box highlight
  const handleSpin = async (method: 'ad' | 'coin') => {
    if (spinning || !currentUser || wheelSlots.length === 0) return;
    setSpinError(null);
    setWinPopupOpen(false);
    setWonSector(null);
    setResultSlotIdx(null);
    setTappedSlotIdx(null);

    if (spinsToday >= config.dailySpinLimit) {
      setSpinError('Daily spin limit reached. Come back after the daily reset!');
      return;
    }

    if (method === 'ad' && adsWatched < config.adCountRequired) {
      setSpinError(`Watch ${config.adCountRequired} ads to unlock a free spin!`);
      return;
    }

    if (method === 'coin' && (userProfile?.balance || 0) < config.spinCoinCost) {
      setSpinError(`Insufficient balance. Spin cost is ${config.spinCoinCost} coins.`);
      return;
    }

    setSpinning(true);
    clearSpinTimers();

    try {
      const periodKey = getSpinResetPeriodKey(config.dailyResetTime);
      const winsSnap = await get(ref(db, `earningZoneConfig/sectorDailyWins/${periodKey}`));
      const winsMap: Record<string, number> = winsSnap.exists() ? winsSnap.val() : {};

      // Strictly confidential filtering: items at/above dailyLimit cannot be won, UI stays unchanged
      const candidatePool = wheelSlots.filter((s) => {
        if (s.isShowpiece) return false;
        const limit = Number(s.dailyLimit ?? 100);
        if (limit <= 0) return false;
        return (winsMap[s.id] || 0) < limit;
      });

      if (candidatePool.length === 0) {
        setSpinError('Spin is temporarily unavailable. Please try again later.');
        setSpinning(false);
        return;
      }

      let remainingPool = [...candidatePool];
      let reservedWinner: Sector | null = null;

      while (remainingPool.length > 0 && !reservedWinner) {
        const pickIdx = Math.floor(Math.random() * remainingPool.length);
        const picked = remainingPool[pickIdx];
        const limit = Number(picked.dailyLimit ?? 100);

        const txResult = await runTransaction(
          ref(db, `earningZoneConfig/sectorDailyWins/${periodKey}/${picked.id}`),
          (currentCount) => {
            const count = Number(currentCount || 0);
            if (count >= limit) return; // Aborts if confidential limit just filled
            return count + 1;
          }
        );

        if (txResult.committed) {
          reservedWinner = picked;
        } else {
          remainingPool = remainingPool.filter((item) => item.id !== picked.id);
        }
      }

      if (!reservedWinner) {
        setSpinError('Spin is temporarily unavailable. Please try again later.');
        setSpinning(false);
        return;
      }

      const winSlotIndex = wheelSlots.findIndex((s) => s.id === reservedWinner!.id);
      if (winSlotIndex < 0) {
        setSpinning(false);
        return;
      }

      const slotCount = wheelSlots.length;
      const startIndex = activeHighlightIdx !== null ? activeHighlightIdx % slotCount : 0;
      const loops = 3;
      const stepsToTarget =
        loops * slotCount + ((winSlotIndex - startIndex + slotCount) % slotCount);

      let cumulativeDelay = 0;
      for (let step = 0; step <= stepsToTarget; step++) {
        const progress = stepsToTarget > 0 ? step / stepsToTarget : 1;
        const stepInterval = step === 0 ? 0 : Math.round(55 + 275 * Math.pow(progress, 2.35));
        cumulativeDelay += stepInterval;
        const currentSlot = (startIndex + step) % slotCount;

        const timerId = window.setTimeout(() => {
          setActiveHighlightIdx(currentSlot);
          if (step === stepsToTarget) {
            const finalizeTimerId = window.setTimeout(() => {
              setActiveHighlightIdx(null);
              setResultSlotIdx(winSlotIndex);
              processWinner(reservedWinner!, method, periodKey);
            }, 220);
            spinTimersRef.current.push(finalizeTimerId);
          }
        }, cumulativeDelay);
        spinTimersRef.current.push(timerId);
      }
    } catch (err: any) {
      setSpinError('Spin failed: ' + (err?.message || 'Unknown error'));
      setSpinning(false);
    }
  };

  const processWinner = async (winItem: Sector, method: 'ad' | 'coin', periodKey: string) => {
    try {
      const updates: any = {};

      if (method === 'coin') {
        await runTransaction(ref(db, `users/${currentUser?.uid}`), (prof) => {
          if (prof) {
            prof.balance = (prof.balance || 0) - config.spinCoinCost;
          }
          return prof;
        });

        const feeKey = push(ref(db, `transactions/${currentUser?.uid}`)).key;
        updates[`transactions/${currentUser?.uid}/${feeKey}`] = {
          type: 'earning_zone_spin_fee',
          amount: -config.spinCoinCost,
          description: `Earning Zone Lucky Spin Entry Fee`,
          timestamp: serverTimestamp()
        };
      } else {
        updates[`users/${currentUser?.uid}/earningZoneTracking/${periodKey}/adsCount`] = 0;
        setAdsWatched(0);
      }

      updates[`users/${currentUser?.uid}/earningZoneTracking/${periodKey}/spinsCount`] = spinsToday + 1;
      setSpinsToday(spinsToday + 1);

      const totalSpinsRef = ref(db, `users/${currentUser?.uid}/totalSpinsCounter`);
      let prevSpins = 0;
      const prevSpinsSnap = await get(totalSpinsRef);
      if (prevSpinsSnap.exists()) prevSpins = prevSpinsSnap.val();
      await set(totalSpinsRef, prevSpins + 1);

      if (winItem.type === 'coin') {
        await runTransaction(ref(db, `users/${currentUser?.uid}`), (prof) => {
          if (prof) {
            prof.balance = (prof.balance || 0) + winItem.value;
            prof.winningCash = (prof.winningCash || 0) + winItem.value;
            prof.totalEarnings = (prof.totalEarnings || 0) + winItem.value;
          }
          return prof;
        });

        const winKey = push(ref(db, `transactions/${currentUser?.uid}`)).key;
        updates[`transactions/${currentUser?.uid}/${winKey}`] = {
          type: 'earning_zone_spin_win',
          amount: winItem.value,
          description: `Lucky Spin Reward: ${winItem.label}`,
          timestamp: serverTimestamp()
        };

        setWonSector(winItem);
        setWinPopupOpen(true);
      } else {
        const claimRef = push(ref(db, 'earningZoneClaims'));
        await set(claimRef, {
          userId: currentUser?.uid,
          userName: userProfile?.displayName || currentUser?.email,
          userEmail: currentUser?.email,
          itemLabel: winItem.label,
          itemType: winItem.type,
          value: winItem.value || 0,
          timestamp: serverTimestamp(),
          status: 'pending'
        });

        setWonSector(winItem);
        setWinPopupOpen(true);
      }

      const logRef = push(ref(db, 'earningZoneHistory'));
      updates[`earningZoneHistory/${logRef.key}`] = {
        userId: currentUser?.uid,
        userName: userProfile?.displayName || currentUser?.email,
        userEmail: currentUser?.email,
        itemLabel: winItem.label,
        itemType: winItem.type,
        value: winItem.value,
        timestamp: serverTimestamp()
      };

      await update(ref(db), updates);
      fetchUserData();

    } catch (err: any) {
      alert('Error saving reward: ' + err.message);
    } finally {
      setSpinning(false);
    }
  };

  // Claim mission rewards
  const handleClaimMission = async (mId: string, amount: number, rType: 'coin' | 'bonus') => {
    if (claimLoadingId || !currentUser) return;
    setClaimLoadingId(mId);

    try {
      let alreadyClaimed = false;
      await runTransaction(ref(db, `users/${currentUser.uid}`), (prof) => {
        if (!prof) return prof;
        if (!prof.claimedMissions) {
          prof.claimedMissions = {};
        }
        if (prof.claimedMissions[mId] === true) {
          alreadyClaimed = true;
          return; // Aborts transaction
        }
        prof.claimedMissions[mId] = true;
        prof.balance = (prof.balance || 0) + amount;
        if (rType === 'coin') {
          prof.winningCash = (prof.winningCash || 0) + amount;
        } else {
          prof.bonusCash = (prof.bonusCash || 0) + amount;
        }
        return prof;
      });

      if (alreadyClaimed) {
        alert("This mission reward has already been claimed.");
        return;
      }

      const txRef = push(ref(db, `transactions/${currentUser.uid}`));
      await set(txRef, {
        type: 'mission_reward',
        amount: amount,
        description: `Mission Reward Claimed`,
        timestamp: serverTimestamp()
      });

      alert(`Claimed ${amount} coins reward successfully!`);
      fetchUserData();
    } catch (err: any) {
      alert('Claim failed: ' + err.message);
    } finally {
      setClaimLoadingId(null);
    }
  };

  // Claim milestone rewards
  const handleClaimMilestone = async (
    track: 'withdraw' | 'deposit' | 'matches' | 'wins',
    amt: number
  ) => {
    const claimKey = `${track}_${amt}`;
    if (claimingMilestoneKey || !currentUser) return;

    // Check if unlocked
    let currentValue = 0;
    let trackName = '';
    if (track === 'withdraw') {
      currentValue = totalWithdrawn;
      trackName = 'withdrawal';
    } else if (track === 'deposit') {
      currentValue = totalDeposited;
      trackName = 'deposit';
    } else if (track === 'matches') {
      currentValue = totalMatches;
      trackName = 'matches completed';
    } else {
      currentValue = totalWins;
      trackName = 'match wins';
    }

    if (currentValue < amt) {
      alert(`Locked: You need ${amt} ${trackName} to claim this reward. Currently: ${currentValue}.`);
      return;
    }
    if (claimedMilestones[claimKey]) {
      alert(`Already Claimed: You have already claimed this milestone reward.`);
      return;
    }

    setClaimingMilestoneKey(claimKey);
    try {
      const trackConfig = milestonesConfig[track] || {};
      const reward = trackConfig[amt] || { label: `50 Coins`, type: 'coin', value: 50 };
      const updates: any = {};
      let alreadyClaimed = false;

      if (reward.type === 'coin') {
        // Direct coin payout to user balance
        await runTransaction(ref(db, `users/${currentUser.uid}`), (prof) => {
          if (!prof) return prof;
          if (!prof.claimedMilestones) {
            prof.claimedMilestones = {};
          }
          if (prof.claimedMilestones[claimKey] === true) {
            alreadyClaimed = true;
            return; // Aborts transaction
          }
          prof.claimedMilestones[claimKey] = true;
          prof.balance = (prof.balance || 0) + reward.value;
          prof.winningCash = (prof.winningCash || 0) + reward.value;
          prof.totalEarnings = (prof.totalEarnings || 0) + reward.value;
          return prof;
        });

        if (alreadyClaimed) {
          alert(`Already Claimed: You have already claimed this milestone reward.`);
          return;
        }

        const txKey = push(ref(db, `transactions/${currentUser.uid}`)).key;
        updates[`transactions/${currentUser.uid}/${txKey}`] = {
          type: 'earning_zone_milestone_win',
          amount: reward.value,
          description: `Milestone Reward: ${trackName} ${amt} checkpoint`,
          timestamp: serverTimestamp()
        };

        alert(`Congratulations! You claimed ${reward.value} coins directly to your wallet! 💸`);
      } else {
        // Voucher or custom reward: create a Claim ticket
        await runTransaction(ref(db, `users/${currentUser.uid}`), (prof) => {
          if (!prof) return prof;
          if (!prof.claimedMilestones) {
            prof.claimedMilestones = {};
          }
          if (prof.claimedMilestones[claimKey] === true) {
            alreadyClaimed = true;
            return; // Aborts transaction
          }
          prof.claimedMilestones[claimKey] = true;
          return prof;
        });

        if (alreadyClaimed) {
          alert(`Already Claimed: You have already claimed this milestone reward.`);
          return;
        }

        const claimRef = push(ref(db, 'earningZoneClaims'));
        await set(claimRef, {
          userId: currentUser.uid,
          userName: userProfile?.displayName || currentUser.email,
          userEmail: currentUser.email,
          itemLabel: reward.label,
          itemType: reward.type,
          value: reward.value || 0,
          timestamp: serverTimestamp(),
          status: 'pending'
        });

        alert(`Congratulations! You won "${reward.label}" for reaching the ${amt} ${trackName} checkpoint! Check "My Vouchers" once approved.`);
      }

      // Create history log entry
      const logRef = push(ref(db, 'earningZoneHistory'));
      updates[`earningZoneHistory/${logRef.key}`] = {
        userId: currentUser.uid,
        userName: userProfile?.displayName || currentUser.email,
        userEmail: currentUser.email,
        itemLabel: reward.label,
        itemType: reward.type,
        value: reward.value,
        timestamp: serverTimestamp(),
        milestoneTarget: amt,
        milestoneTrack: track
      };

      await update(ref(db), updates);
      fetchUserData();

    } catch (err: any) {
      alert('Claim milestone failed: ' + err.message);
    } finally {
      setClaimingMilestoneKey(null);
    }
  };

  return (
    <>
      {/* Main Screen Full-Bleed Background for Lucky Spin (no custom container box) */}
      {activeTab === 'wheel' && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: 'var(--header-height, 60px)',
            left: 0,
            right: 0,
            bottom: 0,
            background: '#120822',
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex: 0,
          }}
        >
          {/* Layer 0: mainbg rotated 90 degrees across entire screen */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              containerType: 'size',
            }}
          >
            <img
              src={SPIN_WHEEL_ASSETS.mainBg}
              alt=""
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: '100cqh',
                height: '100cqw',
                maxWidth: 'none',
                objectFit: 'fill',
                transform: 'translate(-50%, -50%) rotate(90deg)',
                display: 'block',
              }}
            />
          </div>

          {/* Layer 1: spinbgbottom anchored at bottom ahead of mainbg */}
          <img
            src={SPIN_WHEEL_ASSETS.bottomBg}
            alt=""
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: 'auto',
              maxHeight: '52%',
              objectFit: 'cover',
              objectPosition: 'bottom center',
              display: 'block',
              zIndex: 1,
            }}
          />
        </div>
      )}

      <section
        className={`section text-start position-relative ${activeTab === 'wheel' ? 'pt-1 pb-0' : 'py-3'}`}
        style={
          activeTab === 'wheel'
            ? {
              zIndex: 2,
              height:
                'calc(100dvh - var(--header-height, 60px) - clamp(106px, 26vw, 126px) - env(safe-area-inset-bottom, 0px))',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }
            : { zIndex: 2 }
        }
      >
        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '4px',
            background: activeTab === 'wheel' ? 'rgba(10, 6, 24, 0.6)' : 'rgba(255, 255, 255, 0.04)',
            backdropFilter: activeTab === 'wheel' ? 'blur(10px)' : undefined,
            borderRadius: '11px',
            padding: '4px',
            marginBottom: activeTab === 'wheel' ? '6px' : '16px',
            flexShrink: 0,
          }}
        >
          {['wheel', 'missions', 'vouchers'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab as any)}
              style={{
                flex: 1,
                background: activeTab === tab ? 'rgba(250, 204, 21, 0.16)' : 'transparent',
                border: 'none',
                borderRadius: '8px',
                color: activeTab === tab ? '#FACC15' : '#94A3B8',
                padding: activeTab === 'wheel' ? '7px 0' : '9px 0',
                fontSize: '0.78rem',
                fontWeight: activeTab === tab ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {tab === 'wheel' && 'Lucky Spin'}
              {tab === 'missions' && 'Daily Missions'}
              {tab === 'vouchers' && 'My Vouchers'}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="placeholder-glow py-5 rounded-3" style={{ height: '300px' }}></div>
        ) : (
          <>
            {/* TAB 1: Lucky Spin Wheel directly over main screen bg (non-scrollable) */}
            {activeTab === 'wheel' && (
              <div
                onClick={() => {
                  if (tappedSlotIdx !== null) setTappedSlotIdx(null);
                }}
                style={{
                  position: 'relative',
                  flex: 1,
                  minHeight: 0,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '2px 0 6px',
                }}
              >
                <style>{`
                  @keyframes luckyResultPop {
                    0% { transform: scale(0.86); filter: brightness(1.4); }
                    60% { transform: scale(1.06); filter: brightness(1.15); }
                    100% { transform: scale(1); filter: brightness(1); }
                  }
                  @keyframes luckyTooltipIn {
                    0% { opacity: 0; transform: translateY(4px) scale(0.95); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                  }
                  @keyframes luckyWinPopupIn {
                    0% { opacity: 0; transform: scale(0.9); }
                    100% { opacity: 1; transform: scale(1); }
                  }
                `}</style>

                {!config.wheelEnabled ? (
                  <div
                    className="py-5 text-center text-white"
                    style={{ position: 'relative', zIndex: 4, margin: 'auto 0' }}
                  >
                    <i className="bi bi-slash-circle fs-1 d-block mb-2 text-warning"></i>
                    <div className="fw-semibold">Lucky Wheel is currently disabled by administration.</div>
                  </div>
                ) : (
                  <>
                    {/* Top Title + Subtle Spins Counter */}
                    <div
                      className="d-flex flex-column align-items-center"
                      style={{ position: 'relative', zIndex: 4 }}
                    >
                      <img
                        src={SPIN_WHEEL_ASSETS.title}
                        alt="Lucky Wheel"
                        style={{
                          width: 'min(62%, 220px)',
                          height: 'auto',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 4px 12px rgba(0, 0, 0, 0.55))',
                        }}
                      />
                      <div
                        style={{
                          marginTop: '4px',
                          padding: '2px 11px',
                          borderRadius: '999px',
                          background: 'rgba(10, 6, 24, 0.65)',
                          color: '#E2E8F0',
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          letterSpacing: '0.02em',
                        }}
                      >
                        Spins Today: <span style={{ color: '#FACC15' }}>{spinsToday} / {config.dailySpinLimit}</span>
                      </div>
                    </div>

                    {/* Center 8-Box Lucky Wheel Structure */}
                    <div
                      style={{
                        position: 'relative',
                        width: 'min(100%, 36dvh, 290px)',
                        aspectRatio: '1 / 1',
                        margin: '2px auto',
                        zIndex: 3,
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={SPIN_WHEEL_ASSETS.structure}
                        alt="Lucky Wheel Structure"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          display: 'block',
                          userSelect: 'none',
                          pointerEvents: 'none',
                        }}
                      />

                      {WHEEL_SLOT_COORDS.map((coord, slotIdx) => {
                        const sector = wheelSlots[slotIdx];
                        if (!sector) return null;

                        const isHighlighted = activeHighlightIdx === slotIdx;
                        const isFinalWinner = resultSlotIdx === slotIdx;
                        const isTapped = tappedSlotIdx === slotIdx;
                        const itemImage =
                          sector.imageUrl ||
                          (sector.type === 'coin' ? SPIN_WHEEL_ASSETS.defaultCoin : '');

                        return (
                          <div
                            key={sector.id}
                            style={{
                              position: 'absolute',
                              left: `${coord.left}%`,
                              top: `${coord.top}%`,
                              width: '26.6%',
                              height: '26.6%',
                              transform: 'translate(-50%, -50%)',
                              zIndex: isTapped ? 20 : isFinalWinner ? 8 : isHighlighted ? 6 : 4,
                            }}
                          >
                            {/* Finalized winning box overlay or active stepping highlight */}
                            {isFinalWinner && (
                              <img
                                src={SPIN_WHEEL_ASSETS.result}
                                alt=""
                                aria-hidden="true"
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'contain',
                                  pointerEvents: 'none',
                                  zIndex: 1,
                                  animation: 'luckyResultPop 0.38s ease-out forwards',
                                }}
                              />
                            )}
                            {!isFinalWinner && isHighlighted && (
                              <img
                                src={SPIN_WHEEL_ASSETS.highlight}
                                alt=""
                                aria-hidden="true"
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'contain',
                                  pointerEvents: 'none',
                                  zIndex: 1,
                                }}
                              />
                            )}

                            {/* Centered interactive item slot inside octagon face */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTappedSlotIdx((prev) => (prev === slotIdx ? null : slotIdx));
                              }}
                              aria-label={sector.label}
                              style={{
                                position: 'absolute',
                                inset: '14%',
                                width: '72%',
                                height: '72%',
                                margin: 0,
                                padding: 0,
                                background: 'transparent',
                                border: 'none',
                                outline: 'none',
                                lineHeight: 1,
                                cursor: 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '2px',
                                zIndex: 2,
                              }}
                            >
                              {sector.type === 'coin' ? (
                                <>
                                  {itemImage && (
                                    <img
                                      src={itemImage}
                                      alt={sector.label}
                                      style={{
                                        width: '58%',
                                        height: '58%',
                                        objectFit: 'contain',
                                        filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.65))',
                                        pointerEvents: 'none',
                                        display: 'block',
                                      }}
                                    />
                                  )}
                                  <span
                                    className="currency-inline"
                                    style={{
                                      fontSize: '0.66rem',
                                      fontWeight: 800,
                                      color: '#FDE047',
                                      textShadow: '0 1px 3px rgba(0, 0, 0, 0.95)',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    <DiamondIcon />{sector.value}
                                  </span>
                                </>
                              ) : (
                                itemImage && (
                                  <img
                                    src={itemImage}
                                    alt={sector.label}
                                    style={{
                                      width: '76%',
                                      height: '76%',
                                      objectFit: 'contain',
                                      filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.7))',
                                      pointerEvents: 'none',
                                      display: 'block',
                                    }}
                                  />
                                )
                              )}
                            </button>

                            {/* Mini popup box showing item name when tapped */}
                            {isTapped && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  position: 'absolute',
                                  left: '50%',
                                  ...(coord.tooltipSide === 'bottom'
                                    ? { top: 'calc(100% + 2px)' }
                                    : { bottom: 'calc(100% + 2px)' }),
                                  transform: `translateX(${coord.alignX})`,
                                  background: 'rgba(11, 13, 24, 0.96)',
                                  color: '#F8FAFC',
                                  padding: '5px 10px',
                                  borderRadius: '8px',
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap',
                                  maxWidth: '165px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.65)',
                                  zIndex: 30,
                                  animation: 'luckyTooltipIn 0.14s ease-out',
                                }}
                              >
                                {sector.label}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Error Alert & Bottom 2 Action Buttons (lifted cleanly above floating footer) */}
                    <div style={{ position: 'relative', zIndex: 4, paddingBottom: '12px' }}>
                      {spinError && (
                        <div
                          className="text-center mb-2 mx-auto"
                          style={{
                            maxWidth: '320px',
                            background: 'rgba(220, 38, 38, 0.88)',
                            color: '#FFFFFF',
                            borderRadius: '10px',
                            padding: '6px 10px',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                          }}
                        >
                          {spinError}
                        </div>
                      )}

                      {(() => {
                        const limitFinished = spinsToday >= config.dailySpinLimit;
                        const adReady =
                          config.adCountRequired <= 0 || adsWatched >= config.adCountRequired;
                        const adBtnActive = !spinning && !limitFinished && adReady;

                        const hasEnoughCoins = (userProfile?.balance || 0) >= config.spinCoinCost;
                        const coinBtnActive = !spinning && !limitFinished && hasEnoughCoins;

                        return (
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: '10px',
                              maxWidth: '336px',
                              margin: '0 auto',
                            }}
                          >
                            {/* Button 1: Watch Ads / Ad Spin */}
                            <button
                              type="button"
                              disabled={spinning}
                              onClick={() => {
                                if (limitFinished) {
                                  setSpinError('Daily spin limit reached. Come back after the daily reset!');
                                  return;
                                }
                                if (!adReady) {
                                  handleWatchAd();
                                } else {
                                  handleSpin('ad');
                                }
                              }}
                              style={{
                                position: 'relative',
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                cursor: spinning ? 'wait' : limitFinished ? 'not-allowed' : 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <img
                                src={
                                  adBtnActive
                                    ? SPIN_WHEEL_ASSETS.activeBtn
                                    : SPIN_WHEEL_ASSETS.disabledBtn
                                }
                                alt=""
                                style={{ width: '100%', height: 'auto', display: 'block' }}
                              />
                              <span
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '4px',
                                  fontSize: '0.74rem',
                                  fontWeight: 800,
                                  letterSpacing: '0.02em',
                                  color: adBtnActive ? '#1C1400' : '#F1F5F9',
                                  textShadow: adBtnActive ? 'none' : '0 1px 3px rgba(0,0,0,0.8)',
                                  textTransform: 'uppercase',
                                  whiteSpace: 'nowrap',
                                  padding: '0 8px',
                                }}
                              >
                                {limitFinished
                                  ? 'Limit Over'
                                  : !adReady
                                    ? `Watch Ad (${adsWatched}/${config.adCountRequired})`
                                    : 'Free Spin'}
                              </span>
                            </button>

                            {/* Button 2: Coin Spin */}
                            <button
                              type="button"
                              disabled={spinning}
                              onClick={() => {
                                if (limitFinished) {
                                  setSpinError('Daily spin limit reached. Come back after the daily reset!');
                                  return;
                                }
                                if (!hasEnoughCoins) {
                                  setSpinError(`Insufficient coins. Spin cost is ${config.spinCoinCost}.`);
                                  return;
                                }
                                handleSpin('coin');
                              }}
                              style={{
                                position: 'relative',
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                cursor: spinning ? 'wait' : coinBtnActive ? 'pointer' : 'not-allowed',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <img
                                src={
                                  coinBtnActive
                                    ? SPIN_WHEEL_ASSETS.activeBtn
                                    : SPIN_WHEEL_ASSETS.disabledBtn
                                }
                                alt=""
                                style={{ width: '100%', height: 'auto', display: 'block' }}
                              />
                              <span
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '4px',
                                  fontSize: '0.74rem',
                                  fontWeight: 800,
                                  letterSpacing: '0.02em',
                                  color: coinBtnActive ? '#1C1400' : '#F1F5F9',
                                  textShadow: coinBtnActive ? 'none' : '0 1px 3px rgba(0,0,0,0.8)',
                                  textTransform: 'uppercase',
                                  whiteSpace: 'nowrap',
                                  padding: '0 8px',
                                }}
                              >
                                {limitFinished
                                  ? 'Limit Over'
                                  : <><span>Spin</span><span className="currency-inline"><DiamondIcon />{config.spinCoinCost}</span></>}
                              </span>
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: Daily Missions */}
            {activeTab === 'missions' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '10px' }}>
                <style>{`
                .ez-scroll-strip::-webkit-scrollbar {
                  display: none;
                }
                .ez-scroll-strip {
                  -ms-overflow-style: none;
                  scrollbar-width: none;
                }
                @keyframes goldSweep {
                  0% { left: -100%; }
                  100% { left: 200%; }
                }
                @keyframes sparkleGlitter {
                  0%, 100% { opacity: 0.2; transform: scale(0.6); }
                  50% { opacity: 1; transform: scale(1.2); }
                }
                .glitter-sparkle {
                  position: absolute;
                  width: 3px;
                  height: 3px;
                  background: #ffffff;
                  border-radius: 50%;
                  box-shadow: 0 0 5px #facc15, 0 0 2px #ffffff;
                  animation: sparkleGlitter 1.5s infinite ease-in-out;
                  pointer-events: none;
                  z-index: 6;
                }
              `}</style>

                {/* Daily Missions Header & Cards */}
                <div
                  style={{
                    borderRadius: '16px',
                    padding: '16px 14px',
                    background:
                      'radial-gradient(ellipse 90% 80% at 0% 0%, rgba(250, 204, 21, 0.14) 0%, transparent 58%), radial-gradient(ellipse 80% 70% at 100% 100%, rgba(56, 189, 248, 0.08) 0%, transparent 60%), linear-gradient(160deg, rgba(30, 41, 59, 0.72) 0%, rgba(11, 17, 32, 0.94) 100%)',
                    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.34)',
                    border: 'none',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '10px',
                          background: 'rgba(250, 204, 21, 0.14)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#FACC15',
                        }}
                      >
                        <i className="bi bi-lightning-charge-fill"></i>
                      </span>
                      <div>
                        <h6 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 800, color: '#F8FAFC' }}>
                          Daily Missions
                        </h6>
                        <div style={{ fontSize: '0.66rem', color: '#94A3B8' }}>
                          Complete objectives to earn instant wallet cash
                        </div>
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: 'rgba(250, 204, 21, 0.12)',
                        color: '#FACC15',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                      }}
                    >
                      {missions.length} Active
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {missions.length > 0 ? (
                      missions.map((m) => {
                        const progress = missionProgress[m.id] || { current: 0, claimed: false };
                        const percent = Math.min(100, (progress.current / m.targetValue) * 100);
                        const isCompleted = progress.current >= m.targetValue;

                        return (
                          <div
                            key={m.id}
                            style={{
                              background: progress.claimed
                                ? 'rgba(15, 23, 42, 0.55)'
                                : isCompleted
                                  ? 'radial-gradient(ellipse 85% 110% at 0% 0%, rgba(250, 204, 21, 0.16) 0%, transparent 60%), rgba(15, 23, 42, 0.85)'
                                  : 'radial-gradient(ellipse 85% 110% at 100% 0%, rgba(56, 189, 248, 0.1) 0%, transparent 60%), rgba(15, 23, 42, 0.78)',
                              border: 'none',
                              borderRadius: '12px',
                              padding: '12px 14px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px',
                              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.22)',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#F1F5F9' }}>
                                  {m.title}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: '#94A3B8', marginTop: '2px' }}>
                                  Reward:{' '}
                                  <span style={{ color: '#34D399', fontWeight: 700 }}>
                                    <span className="currency-inline"><DiamondIcon />{m.rewardAmount}</span> {m.rewardType.toUpperCase()}
                                  </span>
                                </div>
                              </div>

                              {progress.claimed ? (
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '999px',
                                    background: 'rgba(16, 185, 129, 0.12)',
                                    fontSize: '0.68rem',
                                    color: '#34D399',
                                    fontWeight: 700,
                                    flexShrink: 0,
                                  }}
                                >
                                  <i className="bi bi-check-circle-fill me-1"></i>Claimed
                                </span>
                              ) : isCompleted ? (
                                <button
                                  type="button"
                                  className="btn btn-xs btn-success py-1 px-3 text-xs fw-bold animate-pulse"
                                  onClick={() => handleClaimMission(m.id, m.rewardAmount, m.rewardType)}
                                  disabled={claimLoadingId === m.id}
                                  style={{ flexShrink: 0 }}
                                >
                                  {claimLoadingId === m.id ? 'Claiming...' : 'CLAIM'}
                                </button>
                              ) : (
                                <span
                                  style={{
                                    padding: '4px 9px',
                                    borderRadius: '999px',
                                    background: 'rgba(255, 255, 255, 0.05)',
                                    fontSize: '0.68rem',
                                    color: '#CBD5E1',
                                    fontWeight: 700,
                                    flexShrink: 0,
                                  }}
                                >
                                  {progress.current} / {m.targetValue}
                                </span>
                              )}
                            </div>

                            {!progress.claimed && (
                              <div
                                style={{
                                  height: '6px',
                                  background: 'rgba(255, 255, 255, 0.06)',
                                  borderRadius: '99px',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${percent}%`,
                                    height: '100%',
                                    borderRadius: '99px',
                                    transition: 'width 0.4s ease',
                                    background: isCompleted
                                      ? 'linear-gradient(90deg, #FACC15, #10B981)'
                                      : 'linear-gradient(90deg, #38BDF8, #818CF8)',
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div
                        className="text-center py-4"
                        style={{
                          color: '#94A3B8',
                          fontSize: '0.8rem',
                          borderRadius: '12px',
                          background: 'rgba(15, 23, 42, 0.55)',
                        }}
                      >
                        <i className="bi bi-card-checklist fs-3 d-block mb-2 text-warning"></i>
                        No daily missions active. Check back later!
                      </div>
                    )}
                  </div>
                </div>

                {/* Milestone Checkpoints Sections (Full-bleed with left & right screen-edge blur) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {[
                    {
                      key: 'withdraw' as const,
                      label: 'Withdrawal Milestones',
                      icon: 'bi bi-trophy-fill',
                      accent: '#FACC15',
                      ambientGlow: 'rgba(250, 204, 21, 0.16)',
                      tracker: totalWithdrawn,
                      unitLabel: <><DiamondIcon />{totalWithdrawn}</>,
                    },
                    {
                      key: 'deposit' as const,
                      label: 'Deposit Milestones',
                      icon: 'bi bi-wallet2',
                      accent: '#34D399',
                      ambientGlow: 'rgba(16, 185, 129, 0.16)',
                      tracker: totalDeposited,
                      unitLabel: <><DiamondIcon />{totalDeposited}</>,
                    },
                    {
                      key: 'matches' as const,
                      label: 'Matches Completed Milestones',
                      icon: 'bi bi-controller',
                      accent: '#38BDF8',
                      ambientGlow: 'rgba(56, 189, 248, 0.16)',
                      tracker: totalMatches,
                      unitLabel: `${totalMatches} Matches`,
                    },
                    {
                      key: 'wins' as const,
                      label: 'Match Wins Checkpoints',
                      icon: 'bi bi-shield-fill-check',
                      accent: '#C084FC',
                      ambientGlow: 'rgba(168, 85, 247, 0.17)',
                      tracker: totalWins,
                      unitLabel: `${totalWins} Wins`,
                    },
                  ].map((track) => {
                    const amounts = milestoneTracks[track.key] || [];
                    const trackConfig = milestonesConfig[track.key] || {};

                    return (
                      <div
                        key={track.key}
                        style={{
                          marginLeft: 'calc(var(--page-pad, 15px) * -1)',
                          marginRight: 'calc(var(--page-pad, 15px) * -1)',
                          width: 'calc(100% + (var(--page-pad, 15px) * 2))',
                          background: `radial-gradient(ellipse 85% 90% at 0% 0%, ${track.ambientGlow} 0%, transparent 58%), radial-gradient(ellipse 75% 80% at 100% 100%, ${track.ambientGlow} 0%, transparent 62%), linear-gradient(170deg, rgba(24, 34, 54, 0.85) 0%, rgba(10, 15, 28, 0.96) 100%)`,
                          border: 'none',
                          padding: '16px 0 12px',
                          boxShadow: '0 10px 26px rgba(0, 0, 0, 0.3)',
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '14px',
                            padding: '0 var(--page-pad, 15px)',
                          }}
                        >
                          <h6
                            style={{
                              margin: 0,
                              fontSize: '0.84rem',
                              fontWeight: 800,
                              color: '#F8FAFC',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                            }}
                          >
                            <i className={track.icon} style={{ color: track.accent }}></i>
                            {track.label}
                          </h6>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color: track.accent,
                              background: 'rgba(0, 0, 0, 0.28)',
                              padding: '3px 10px',
                              borderRadius: '999px',
                            }}
                          >
                            Total: {track.unitLabel}
                          </span>
                        </div>

                        {/* Horizontal scroll strip with edge fade mask applied only to sliding items */}
                        <div
                          style={{
                            position: 'relative',
                            width: '100%',
                            maskImage:
                              'linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.45) 14px, black 34px, black calc(100% - 34px), rgba(0, 0, 0, 0.45) calc(100% - 14px), transparent 100%)',
                            WebkitMaskImage:
                              'linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.45) 14px, black 34px, black calc(100% - 34px), rgba(0, 0, 0, 0.45) calc(100% - 14px), transparent 100%)',
                          }}
                        >
                          <div
                            className="ez-scroll-strip"
                            style={{
                              overflowX: 'auto',
                              padding: '2px 22px 10px',
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '0',
                              width: '100%',
                            }}
                          >
                            {amounts.map((amt, idx) => {
                              const isReached = track.tracker >= amt;
                              const claimKey = `${track.key}_${amt}`;
                              const isClaimed = claimedMilestones[claimKey] === true;
                              const reward = trackConfig[amt] || { label: '50 Coins', type: 'coin', value: 50 };

                              const nextAmt = amounts[idx + 1];
                              const isLineActive = track.tracker >= nextAmt;
                              const rewardType = String(reward.type || '').toLowerCase();
                              const isVoucher = ['amazon', 'google_play', 'myntra'].includes(rewardType);
                              const rewardImage =
                                rewardType.includes('amazon')
                                  ? '/voucher_img/Amazon_icon.png'
                                  : rewardType.includes('myntra')
                                    ? '/voucher_img/myntra-logo.webp'
                                    : rewardType.includes('google')
                                      ? '/voucher_img/google-play.png'
                                      : rewardType === 'coin'
                                        ? '/images/lucky_wheel/coin.png'
                                        : '';

                              return (
                                <div key={amt} style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                                  <div
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      width: '120px',
                                      textAlign: 'center',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <div
                                      onClick={() => {
                                        if (isReached && !isClaimed) {
                                          handleClaimMilestone(track.key, amt);
                                        }
                                      }}
                                      style={{
                                        width: '44px',
                                        height: '44px',
                                        borderRadius: '0px',
                                        backgroundImage: isVoucher
                                          ? "url('/images/lucky_wheel_itembg_red.webp')"
                                          : "url('/images/lucky_wheel_itembg_white.webp')",
                                        backgroundSize: '100% 100%',
                                        backgroundRepeat: 'no-repeat',
                                        backgroundPosition: 'center',
                                        border: `0.5px solid ${track.accent}`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: isReached && !isClaimed ? 'pointer' : 'default',
                                        boxShadow: isReached && !isClaimed ? `0 0 14px ${track.ambientGlow}` : 'none',
                                        position: 'relative',
                                        zIndex: 2,
                                        transition: 'all 0.2s ease',
                                        overflow: 'hidden',
                                        filter: isReached ? 'none' : 'brightness(0.5) grayscale(40%)',
                                      }}
                                      className={isReached && !isClaimed ? 'animate-pulse' : ''}
                                    >
                                      {isVoucher && (
                                        <>
                                          <div className="glitter-sparkle" style={{ top: '6px', left: '10px', animationDelay: '0s' }} />
                                          <div className="glitter-sparkle" style={{ bottom: '8px', right: '12px', animationDelay: '0.4s' }} />
                                          <div className="glitter-sparkle" style={{ top: '24px', right: '6px', animationDelay: '0.8s' }} />
                                          <div
                                            style={{
                                              position: 'absolute',
                                              top: 0,
                                              left: '-100%',
                                              width: '40%',
                                              height: '100%',
                                              background: 'linear-gradient(90deg, transparent, rgba(255, 215, 0, 0.6), transparent)',
                                              transform: 'skewX(-25deg)',
                                              animation: 'goldSweep 2.5s infinite linear',
                                              pointerEvents: 'none',
                                              zIndex: 5,
                                            }}
                                          />
                                        </>
                                      )}

                                      {rewardImage ? (
                                        <img
                                          src={rewardImage}
                                          alt={reward.type}
                                          style={{
                                            width: '26px',
                                            height: '26px',
                                            objectFit: 'contain',
                                            filter: isReached ? 'none' : 'grayscale(100%) opacity(0.35)',
                                            borderRadius: '4px',
                                            position: 'relative',
                                            zIndex: 4,
                                          }}
                                        />
                                      ) : (
                                        <i
                                          className={rewardType === 'diamond' ? 'bi bi-suit-diamond-fill' : 'bi bi-gift-fill'}
                                          style={{
                                            fontSize: '1.05rem',
                                            color: isReached ? (rewardType === 'diamond' ? '#22D3EE' : track.accent) : '#475569',
                                            opacity: isReached ? 1 : 0.35,
                                          }}
                                        ></i>
                                      )}

                                      {isClaimed && (
                                        <span
                                          aria-label="Claimed"
                                          style={{
                                            position: 'absolute',
                                            right: '0px',
                                            bottom: '0px',
                                            width: '16px',
                                            height: '16px',
                                            borderRadius: '50%',
                                            background: '#10B981',
                                            border: '1.5px solid #0B1120',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            zIndex: 6,
                                          }}
                                        >
                                          <i className="bi bi-check-lg" style={{ fontSize: '0.6rem', color: '#FFFFFF' }}></i>
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ marginTop: '8px' }}>
                                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: isReached ? '#F8FAFC' : '#64748B' }}>
                                        {track.key === 'withdraw' || track.key === 'deposit'
                                          ? <span className="currency-inline"><DiamondIcon />{amt}</span>
                                          : `${amt} ${track.key === 'wins' ? 'Wins' : 'Matches'}`}
                                      </div>
                                      <div
                                        style={{
                                          fontSize: '0.62rem',
                                          color: isClaimed ? '#64748B' : isReached ? '#34D399' : '#475569',
                                          fontWeight: 600,
                                          marginTop: '2px',
                                          textOverflow: 'ellipsis',
                                          overflow: 'hidden',
                                          whiteSpace: 'nowrap',
                                          maxWidth: '110px',
                                        }}
                                      >
                                        {reward.label}
                                      </div>

                                      <div style={{ marginTop: '6px' }}>
                                        {isClaimed ? (
                                          <span style={{ fontSize: '0.58rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>
                                            Claimed
                                          </span>
                                        ) : isReached ? (
                                          <button
                                            type="button"
                                            onClick={() => handleClaimMilestone(track.key, amt)}
                                            disabled={claimingMilestoneKey === claimKey}
                                            style={{
                                              border: 'none',
                                              borderRadius: '4px',
                                              background: 'var(--accent-color)',
                                              color: '#0f172a',
                                              fontSize: '0.58rem',
                                              fontWeight: 800,
                                              padding: '2px 8px',
                                              textTransform: 'uppercase',
                                              cursor: 'pointer',
                                            }}
                                          >
                                            {claimingMilestoneKey === claimKey ? '...' : 'Claim'}
                                          </button>
                                        ) : (
                                          <span style={{ fontSize: '0.55rem', color: '#475569', fontWeight: 600 }}>
                                            Locked
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {idx < amounts.length - 1 && (
                                    <div
                                      style={{
                                        position: 'absolute',
                                        top: '20px',
                                        left: '82px',
                                        width: '76px',
                                        height: '4px',
                                        background: isLineActive
                                          ? `linear-gradient(to right, ${track.accent}, #34D399)`
                                          : isReached
                                            ? 'rgba(250, 204, 21, 0.3)'
                                            : 'rgba(255, 255, 255, 0.05)',
                                        zIndex: 1,
                                      }}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: My Vouchers */}
            {activeTab === 'vouchers' && (
              <div style={{ paddingBottom: '12px' }}>
                <style>{`
                .voucher-premium-card {
                  position: relative;
                  background: linear-gradient(155deg, rgba(30, 41, 59, 0.78) 0%, rgba(11, 17, 32, 0.94) 100%);
                  border: none;
                  border-radius: 16px;
                  overflow: hidden;
                  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.32);
                  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease;
                }
                .voucher-premium-card:hover {
                  transform: translateY(-2px);
                  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.42);
                }
                .v-glow-dot {
                  width: 6px;
                  height: 6px;
                  border-radius: 50%;
                  display: inline-block;
                  margin-right: 6px;
                }
                .v-glow-dot.ready {
                  background: #10B981;
                  box-shadow: 0 0 8px #10B981;
                }
                .v-glow-dot.pending {
                  background: #F59E0B;
                  box-shadow: 0 0 8px #F59E0B;
                }
                .v-copy-btn {
                  background: rgba(255, 255, 255, 0.08);
                  border: none;
                  color: #F1F5F9;
                  border-radius: 10px;
                  padding: 7px 12px;
                  font-size: 0.74rem;
                  font-weight: 700;
                  cursor: pointer;
                  transition: all 0.2s ease;
                }
                .v-copy-btn:hover {
                  background: rgba(255, 255, 255, 0.16);
                  color: #FFFFFF;
                }
                .logo-img-wrapper {
                  width: 120px;
                  height: 44px;
                  display: flex;
                  align-items: center;
                  justify-content: flex-start;
                  background: transparent;
                }
                .logo-img-wrapper img {
                  max-width: 100%;
                  max-height: 100%;
                  object-fit: contain;
                }
              `}</style>

                {userVouchers.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    {userVouchers.map((v) => {
                      const isPending = v.status === 'pending';
                      const isCopied = copiedVoucherId === v.id;
                      const dateStr = new Date(v.timestamp).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });

                      type BK = 'amazon' | 'google_play' | 'myntra' | 'diamond' | 'default';
                      const BM: Record<BK, { accent: string; tag: string; logoImg?: string; logoEmoji: string; logoFilter?: string; }> = {
                        amazon: {
                          accent: '#FF9900',
                          tag: 'Amazon Pay',
                          logoImg: '/voucher_img/Amazon_logo.svg.webp',
                          logoEmoji: '🛒',
                          logoFilter: 'brightness(0) invert(1)',
                        },
                        google_play: {
                          accent: '#00E676',
                          tag: 'Google Play',
                          logoImg: '/voucher_img/Google_Play_2022_logo.svg.webp',
                          logoEmoji: '▶',
                        },
                        myntra: {
                          accent: '#FF4D8D',
                          tag: 'Myntra',
                          logoImg: '/voucher_img/Myntra_logo.png',
                          logoEmoji: 'M',
                        },
                        diamond: {
                          accent: '#00E5FF',
                          tag: 'Game Diamonds',
                          logoEmoji: '💎',
                        },
                        default: {
                          accent: '#FACC15',
                          tag: 'Gift Voucher',
                          logoEmoji: '🎁',
                        },
                      };

                      const bk: BK = (['amazon', 'google_play', 'myntra', 'diamond'] as BK[]).includes(v.itemType as BK)
                        ? v.itemType as BK : 'default';
                      const b = BM[bk];

                      const getVoucherValue = (claim: Claim) => {
                        if (claim.value !== undefined && claim.value > 0) return claim.value;
                        const numMatch = claim.itemLabel.match(/\d+/);
                        return numMatch ? parseInt(numMatch[0], 10) : 50;
                      };

                      return (
                        <div
                          key={v.id}
                          className="voucher-premium-card"
                          style={{
                            background: `radial-gradient(ellipse 85% 95% at 0% 0%, ${b.accent}24 0%, transparent 62%), radial-gradient(ellipse 75% 85% at 100% 100%, ${b.accent}14 0%, transparent 65%), linear-gradient(155deg, rgba(30, 41, 59, 0.78) 0%, rgba(11, 17, 32, 0.94) 100%)`,
                          }}
                        >
                          {/* Subtle Left Ambient Bar */}
                          <div
                            aria-hidden="true"
                            style={{
                              position: 'absolute',
                              top: '12px',
                              bottom: '12px',
                              left: 0,
                              width: '3.5px',
                              borderRadius: '0 4px 4px 0',
                              background: `linear-gradient(180deg, ${b.accent}, transparent)`,
                            }}
                          />

                          <div style={{ padding: '18px 18px 18px 20px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                <div
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    background: isPending ? 'rgba(245, 158, 11, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                                    padding: '4px 10px',
                                    borderRadius: '999px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    color: isPending ? '#FBBF24' : '#34D399',
                                  }}
                                >
                                  <span className={`v-glow-dot ${isPending ? 'pending' : 'ready'}`}></span>
                                  {isPending ? 'Pending' : 'Ready'}
                                </div>
                                <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
                                  {dateStr}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: '1.65rem',
                                  fontWeight: 900,
                                  lineHeight: 1.15,
                                  background: `linear-gradient(135deg, ${b.accent} 0%, #FFFFFF 100%)`,
                                  WebkitBackgroundClip: 'text',
                                  WebkitTextFillColor: 'transparent',
                                }}
                              >
                                <DiamondIcon />{getVoucherValue(v)}
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
                              <div className="logo-img-wrapper">
                                {b.logoImg ? (
                                  <img
                                    src={b.logoImg}
                                    alt={bk}
                                    style={{
                                      filter: b.logoFilter || 'none',
                                    }}
                                  />
                                ) : (
                                  <span style={{ fontSize: '1.9rem' }}>{b.logoEmoji}</span>
                                )}
                              </div>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  color: '#CBD5E1',
                                  textAlign: 'right',
                                }}
                              >
                                {v.itemLabel}
                              </span>
                            </div>

                            {!isPending ? (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  background: 'rgba(2, 6, 23, 0.58)',
                                  border: 'none',
                                  borderRadius: '12px',
                                  padding: '11px 14px',
                                  gap: '12px',
                                }}
                              >
                                <div style={{ display: 'flex', gap: '20px', flex: 1, minWidth: 0, alignItems: 'center' }}>
                                  <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                                    <span style={{ fontSize: '0.6rem', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>
                                      Redeem Code
                                    </span>
                                    <span
                                      style={{
                                        fontFamily: 'monospace',
                                        fontSize: '0.94rem',
                                        fontWeight: 700,
                                        color: '#FFFFFF',
                                        letterSpacing: '1px',
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {v.voucherCode}
                                    </span>
                                  </div>
                                  {v.pinEnabled && v.voucherPin && (
                                    <div
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        borderLeft: '1px solid rgba(255, 255, 255, 0.1)',
                                        paddingLeft: '16px',
                                        flexShrink: 0,
                                      }}
                                    >
                                      <span style={{ fontSize: '0.6rem', color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>
                                        PIN
                                      </span>
                                      <span
                                        style={{
                                          fontFamily: 'monospace',
                                          fontSize: '0.94rem',
                                          fontWeight: 700,
                                          color: b.accent,
                                          letterSpacing: '1px',
                                        }}
                                      >
                                        {v.voucherPin}
                                      </span>
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  className="v-copy-btn"
                                  style={{
                                    flexShrink: 0,
                                    background: isCopied ? 'rgba(16, 185, 129, 0.22)' : undefined,
                                    color: isCopied ? '#34D399' : undefined,
                                  }}
                                  onClick={() => {
                                    navigator.clipboard.writeText(v.voucherCode || '');
                                    setCopiedVoucherId(v.id);
                                    window.setTimeout(
                                      () => setCopiedVoucherId((prev) => (prev === v.id ? null : prev)),
                                      1600
                                    );
                                  }}
                                >
                                  <i className={`bi ${isCopied ? 'bi-check2' : 'bi-clipboard'} me-1`}></i>
                                  {isCopied ? 'Copied' : 'Copy'}
                                </button>
                              </div>
                            ) : (
                              <div
                                style={{
                                  background: 'rgba(255, 255, 255, 0.03)',
                                  border: 'none',
                                  borderRadius: '12px',
                                  padding: '12px',
                                  textAlign: 'center',
                                  fontSize: '0.75rem',
                                  color: '#94A3B8',
                                }}
                              >
                                <i className="bi bi-hourglass-split me-1.5" style={{ color: b.accent }}></i>
                                Generating redeem code. Usually approved within 2–4 hours.
                              </div>
                            )}

                            {v.adminNote && (
                              <div
                                style={{
                                  marginTop: '12px',
                                  fontSize: '0.72rem',
                                  color: '#CBD5E1',
                                  background: 'rgba(255, 255, 255, 0.03)',
                                  padding: '9px 12px',
                                  borderRadius: '10px',
                                  border: 'none',
                                }}
                              >
                                <strong style={{ color: b.accent }}>Note: </strong>
                                {v.adminNote}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '48px 24px',
                      background:
                        'radial-gradient(ellipse 85% 80% at 50% 0%, rgba(250, 204, 21, 0.12) 0%, transparent 65%), linear-gradient(165deg, rgba(30, 41, 59, 0.72) 0%, rgba(11, 17, 32, 0.94) 100%)',
                      borderRadius: '18px',
                      border: 'none',
                      boxShadow: '0 10px 28px rgba(0, 0, 0, 0.3)',
                    }}
                  >
                    <div
                      style={{
                        width: '56px',
                        height: '56px',
                        margin: '0 auto 14px',
                        borderRadius: '16px',
                        background: 'rgba(250, 204, 21, 0.14)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FACC15',
                        fontSize: '1.6rem',
                      }}
                    >
                      <i className="bi bi-ticket-perforated-fill"></i>
                    </div>
                    <div style={{ fontWeight: 800, color: '#F1F5F9', fontSize: '1rem', marginBottom: '6px' }}>
                      No Vouchers Yet
                    </div>
                    <div style={{ color: '#94A3B8', fontSize: '0.8rem', maxWidth: '260px', margin: '0 auto' }}>
                      Spin the Lucky Wheel or unlock milestones to win gift cards &amp; redeem codes!
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Strip Win Result Popup */}
        {winPopupOpen && wonSector && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10050,
              background: 'rgba(2, 4, 12, 0.88)',
              backdropFilter: 'blur(7px)',
              WebkitBackdropFilter: 'blur(7px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '18px',
              padding: '16px 0',
              animation: 'winBackdropFade 0.28s ease-out forwards',
            }}
          >
            <style>{`
            @keyframes winBackdropFade {
              0% { opacity: 0; }
              100% { opacity: 1; }
            }
            @keyframes winTitleDrop {
              0% { opacity: 0; transform: translateY(-14px) scale(0.9); }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes winStripReveal {
              0% { opacity: 0; transform: scaleX(0.75) scaleY(0.86); filter: brightness(1.35); }
              65% { opacity: 1; transform: scaleX(1.015) scaleY(1.03); filter: brightness(1.1); }
              100% { opacity: 1; transform: scale(1); filter: brightness(1); }
            }
            @keyframes winOkayUp {
              0% { opacity: 0; transform: translateY(14px) scale(0.92); }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes winParticleTwinkle {
              0%, 100% { opacity: 0.25; transform: translateY(0) scale(0.75); }
              50% { opacity: 1; transform: translateY(-4px) scale(1.25); }
            }
          `}</style>

            {/* Congratulations Title Above Strip */}
            <div
              style={{
                fontSize: '1.4rem',
                fontWeight: 900,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#FDE047',
                textShadow: '0 2px 16px rgba(250, 204, 21, 0.5), 0 2px 6px rgba(0, 0, 0, 0.92)',
                textAlign: 'center',
                padding: '0 16px',
                animation: 'winTitleDrop 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              Congratulations!
            </div>

            {/* Full-Width Edge-to-Edge Win Strip Banner (winstripbg) */}
            <div
              style={{
                position: 'relative',
                width: '100%',
                left: 0,
                right: 0,
                minHeight: '84px',
                backgroundImage: `url(${SPIN_WHEEL_ASSETS.winStripBg})`,
                backgroundSize: '100% 100%',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
                borderTop: '2px solid #FACC15',
                borderBottom: '2px solid #FACC15',
                boxShadow:
                  '0 0 18px rgba(250, 204, 21, 0.38), 0 12px 34px rgba(139, 92, 246, 0.45)',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                overflow: 'hidden',
                animation: 'winStripReveal 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              {/* Dotted Golden Particle Effects */}
              {[
                { top: '12%', left: '8%', size: 3, delay: '0s', gold: true },
                { top: '76%', left: '14%', size: 4, delay: '0.35s', gold: false },
                { top: '22%', left: '26%', size: 3, delay: '0.6s', gold: true },
                { top: '82%', left: '34%', size: 3, delay: '0.15s', gold: true },
                { top: '15%', left: '46%', size: 4, delay: '0.8s', gold: false },
                { top: '74%', left: '54%', size: 3, delay: '0.45s', gold: true },
                { top: '18%', left: '66%', size: 3, delay: '0.25s', gold: true },
                { top: '80%', left: '74%', size: 4, delay: '0.7s', gold: false },
                { top: '14%', left: '84%', size: 3, delay: '0.5s', gold: true },
                { top: '72%', left: '92%', size: 3, delay: '0.1s', gold: true },
                { top: '46%', left: '20%', size: 2.5, delay: '0.9s', gold: false },
                { top: '48%', left: '80%', size: 2.5, delay: '0.4s', gold: true },
              ].map((p, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: p.top,
                    left: p.left,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    borderRadius: '50%',
                    background: p.gold ? '#FDE047' : '#FFFFFF',
                    boxShadow: p.gold
                      ? '0 0 8px #FACC15, 0 0 3px #FFFFFF'
                      : '0 0 7px #FFFFFF, 0 0 4px #FDE047',
                    animation: `winParticleTwinkle 1.6s ${p.delay} infinite ease-in-out`,
                    pointerEvents: 'none',
                    zIndex: 1,
                  }}
                />
              ))}

              {/* Strip Inner Content Container */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 2,
                  width: '100%',
                  maxWidth: '460px',
                  margin: '0 auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                {/* Slightly Bigger Winning Item Image on Left */}
                <div
                  style={{
                    width: '58px',
                    height: '58px',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src={
                      wonSector.imageUrl ||
                      (wonSector.type === 'coin' ? SPIN_WHEEL_ASSETS.defaultCoin : '')
                    }
                    alt={wonSector.label}
                    style={{
                      width: '56px',
                      height: '56px',
                      objectFit: 'contain',
                      filter: 'drop-shadow(0 3px 8px rgba(0, 0, 0, 0.8))',
                    }}
                  />
                </div>

                {/* Center-Aligned Winning Content Text */}
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    textAlign: 'center',
                    paddingRight: '24px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '1.04rem',
                      fontWeight: 800,
                      color: '#FFFFFF',
                      lineHeight: 1.25,
                      textShadow: '0 2px 8px rgba(0, 0, 0, 0.9)',
                      wordBreak: 'break-word',
                    }}
                  >
                    {wonSector.type === 'coin' ? <><span className="currency-inline"><DiamondIcon />{wonSector.value}</span> Coins</> : wonSector.label}
                  </div>
                  {wonSector.type !== 'coin' && (
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: '#F3E8FF',
                        marginTop: '3px',
                        fontWeight: 600,
                        textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)',
                      }}
                    >
                      Added to My Vouchers
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Okay Button to Close Popup */}
            <button
              type="button"
              onClick={() => setWinPopupOpen(false)}
              style={{
                position: 'relative',
                width: '168px',
                border: 'none',
                background: 'transparent',
                padding: 0,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: '4px',
                animation: 'winOkayUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              <img
                src={SPIN_WHEEL_ASSETS.activeBtn}
                alt=""
                style={{ width: '100%', height: 'auto', display: 'block' }}
              />
              <span
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  color: '#1C1400',
                  textTransform: 'uppercase',
                }}
              >
                Okay
              </span>
            </button>
          </div>
        )}

        {/* Simulated Advertisement Overlay */}
        {adOverlayOpen && (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: '#070C15', zIndex: 10000,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            padding: '20px'
          }}>
            <div style={{
              width: '100%', maxWidth: '380px',
              background: 'linear-gradient(135deg, #0f172a 0%, #020617 100%)',
              border: '1px solid var(--accent-color)',
              borderRadius: '12px',
              position: 'relative',
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 0 20px rgba(250, 204, 21, 0.15)',
              aspectRatio: '9 / 16'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'rgba(0,0,0,0.4)', zIndex: 2 }}>
                <span style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 600 }}>Sponsored Video Ad</span>
                <span style={{ fontSize: '0.7rem', color: '#FACC15', fontWeight: 700 }}>
                  {adCountdown > 0 ? `Reward in ${adCountdown}s` : 'Ready to claim reward!'}
                </span>
              </div>

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2, padding: '30px' }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'rgba(250,204,21,0.06)', border: '2px solid #FACC15', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FACC15', fontSize: '1.5rem', marginBottom: '16px' }} className="animate-pulse">
                  <i className="bi bi-play-fill"></i>
                </div>
                <h5 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#E2E8F0', margin: '0 0 8px', textAlign: 'center' }}>
                  Gamer Arena App Sponsor
                </h5>
                <p style={{ fontSize: '0.74rem', color: '#64748B', textAlign: 'center', margin: 0 }}>
                  Download & play daily games to win real cash prizes instantly!
                </p>
              </div>

              <div style={{ padding: '14px', background: 'rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', gap: '8px', zIndex: 2 }}>
                <div style={{ fontSize: '0.64rem', color: '#94A3B8', textAlign: 'center' }}>
                  {adLoadingText}
                </div>
                <button
                  type="button"
                  onClick={handleCloseAd}
                  disabled={adCountdown > 0}
                  style={{
                    width: '100%',
                    background: adCountdown > 0 ? 'rgba(255,255,255,0.05)' : 'var(--accent-color)',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '10px',
                    color: adCountdown > 0 ? '#64748B' : '#0F172A',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: adCountdown > 0 ? 'not-allowed' : 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {adCountdown > 0 ? `Skip in ${adCountdown}s` : 'Claim reward & close'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default EarningZone;