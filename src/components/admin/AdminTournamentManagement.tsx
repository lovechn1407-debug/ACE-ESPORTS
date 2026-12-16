import React, { useEffect, useRef, useState } from 'react';
import { ref, get, update, push, serverTimestamp } from 'firebase/database';
import { db, auth } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  Skeleton,
  Spinner,
  Tabs,
  TextField,
} from '@heroui/react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  CornerDownRight,
  GripVertical,
  Inbox,
  ListOrdered,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface Tournament {
  id: string;
  name: string;
  status: string;
  mode?: string;
  perKillPrize: number;
  entryFee: number;
  winningsCredited?: boolean;
  winningsCreditedAt?: number;
  createdAt?: number;
  startTime?: number;
  prizeDistribution?: Record<string, number>;
  registeredPlayers?: Record<string, any>;
  fullResults?: any[];
  maxKillsPlayers?: number | string;
  minKills?: number;
  blacklistedTeams?: Record<string, any>;
}

interface PlayerRow {
  uid: string;
  displayName: string;
  username: string;
  gameUid: string;
  photoURL?: string;
  balance: number;
  winningCash: number;
  totalEarnings: number;
  totalMatches: number;
  wonMatches: number;
  kills: number;
  leaderKills: number;
  teammateUsername?: string;
  teammateGameUid?: string;
  teammateKills: number;
  teammate2Username?: string;
  teammate2GameUid?: string;
  teammate2Kills: number;
  teammate3Username?: string;
  teammate3GameUid?: string;
  teammate3Kills: number;
  extraAmount: number;
  rank: string;
  blacklisted?: boolean;
  blacklistReason?: string;
}

const fmtTime = (ts?: number) => {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const AdminTournamentManagement: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canEditScores = canControl('score', 'editScores');
  const canBlacklist = canControl('score', 'blacklist');
  const canDistributeBlacklist = canControl('score', 'distributeBlacklist');
  const canCreditWinnings = canControl('score', 'creditWinnings');
  const canRefundMatch = canControl('score', 'refundMatch');

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedTourney, setSelectedTourney] = useState<Tournament | null>(null);

  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [msg, setMsg] = useState<{
    text: string;
    type: 'success' | 'danger' | 'accent';
  } | null>(null);

  const [activeFilterTab, setActiveFilterTab] = useState<'pending' | 'completed'>('pending');
  const [maxKillsPlayers, setMaxKillsPlayers] = useState<string>('All');
  const [minKills, setMinKills] = useState<number>(0);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const [blacklistMode, setBlacklistMode] = useState(false);
  const [blacklistChecked, setBlacklistChecked] = useState<string[]>([]);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [blacklistConfirmLoading, setBlacklistConfirmLoading] = useState(false);

  const [showDistributeModal, setShowDistributeModal] = useState(false);
  const [distributeLeaderKills, setDistributeLeaderKills] = useState<Record<string, number>>({});
  const [distributeTm1Kills, setDistributeTm1Kills] = useState<Record<string, number>>({});
  const [distributeTm2Kills, setDistributeTm2Kills] = useState<Record<string, number>>({});
  const [distributeTm3Kills, setDistributeTm3Kills] = useState<Record<string, number>>({});
  const [distributeLoading, setDistributeLoading] = useState(false);

  const scoreEditorRef = useRef<HTMLDivElement>(null);

  const isLocked = Boolean(
    selectedTourney?.winningsCredited ||
      selectedTourney?.status === 'refunded' ||
      selectedTourney?.status === 'cancelled'
  );
  const isScoreEditingLocked = isLocked || !canEditScores;

  useEffect(() => {
    const fetchTourneys = async () => {
      try {
        const snapshot = await get(ref(db, 'tournaments'));
        if (snapshot.exists()) {
          const list = Object.entries(snapshot.val())
            .map(([id, val]: any) => ({
              id,
              ...val,
            }))
            .filter((t: any) => ['ongoing', 'completed', 'result'].includes(t.status));

          list.sort((a, b) => (b.startTime || 0) - (a.startTime || 0));
          setTournaments(list);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchTourneys();
  }, []);

  const handleSelectTournament = async (id: string) => {
    setSelectedId(id);
    setPlayers([]);
    setSelectedTourney(null);
    setMsg(null);
    setBlacklistMode(false);
    setBlacklistChecked([]);
    setBlacklistReason('');

    if (!id) return;

    setLoading(true);
    try {
      const tSnap = await get(ref(db, `tournaments/${id}`));
      if (!tSnap.exists()) throw new Error('Tournament not found.');
      const t = { id, ...tSnap.val() } as Tournament;
      setSelectedTourney(t);
      setMaxKillsPlayers(t.maxKillsPlayers !== undefined ? String(t.maxKillsPlayers) : 'All');
      setMinKills(t.minKills !== undefined ? Number(t.minKills) : 0);

      const registered = t.registeredPlayers || {};
      const uids = Object.keys(registered);

      if (uids.length === 0) {
        setLoading(false);
        return;
      }

      const resultsMap: Record<string, any> = {};
      (t.fullResults || []).forEach((res) => {
        resultsMap[res.uid] = res;
      });

      const blacklisted = t.blacklistedTeams || {};

      const promises = uids.map((uid) => get(ref(db, `users/${uid}`)));
      const snaps = await Promise.all(promises);

      const playerRows: PlayerRow[] = snaps.map((s, index) => {
        const uid = uids[index];
        const regData = registered[uid];
        const resData = resultsMap[uid] || {};
        const bData = blacklisted[uid];

        const leaderKills = resData.leaderKills ?? (resData.kills ?? 0);
        const teammateKills = resData.teammateKills ?? 0;
        const teammate2Kills = resData.teammate2Kills ?? 0;
        const teammate3Kills = resData.teammate3Kills ?? 0;
        const totalKills =
          leaderKills +
          (regData.teammateUsername ? teammateKills : 0) +
          (regData.teammate2Username ? teammate2Kills : 0) +
          (regData.teammate3Username ? teammate3Kills : 0);

        if (s.exists()) {
          const u = s.val();
          return {
            uid,
            displayName: u.displayName || 'Player',
            photoURL: u.photoURL,
            username: regData.username || 'N/A',
            gameUid: regData.gameUid || 'N/A',
            balance: u.balance || 0,
            winningCash: u.winningCash || 0,
            totalEarnings: u.totalEarnings || 0,
            totalMatches: u.totalMatches || 0,
            wonMatches: u.wonMatches || 0,
            kills: totalKills,
            leaderKills,
            teammateUsername: regData.teammateUsername,
            teammateGameUid: regData.teammateGameUid,
            teammateKills,
            teammate2Username: regData.teammate2Username,
            teammate2GameUid: regData.teammate2GameUid,
            teammate2Kills,
            teammate3Username: regData.teammate3Username,
            teammate3GameUid: regData.teammate3GameUid,
            teammate3Kills,
            extraAmount: resData.extraAmount ?? 0,
            rank: resData.rank != null ? String(resData.rank) : '',
            blacklisted: !!bData,
            blacklistReason: bData?.reason || '',
          };
        }

        return {
          uid,
          displayName: 'Deleted User',
          username: regData.username || 'N/A',
          gameUid: regData.gameUid || 'N/A',
          balance: 0,
          winningCash: 0,
          totalEarnings: 0,
          totalMatches: 0,
          wonMatches: 0,
          kills: totalKills,
          leaderKills,
          teammateUsername: regData.teammateUsername,
          teammateGameUid: regData.teammateGameUid,
          teammateKills,
          teammate2Username: regData.teammate2Username,
          teammate2GameUid: regData.teammate2GameUid,
          teammate2Kills,
          teammate3Username: regData.teammate3Username,
          teammate3GameUid: regData.teammate3GameUid,
          teammate3Kills,
          extraAmount: 0,
          rank: '',
          blacklisted: !!bData,
          blacklistReason: bData?.reason || '',
        };
      });

      setPlayers(playerRows);

      if (t.winningsCredited) {
        setMsg({
          text: 'Winnings have been credited for this match. Editing is locked.',
          type: 'accent',
        });
      } else if (t.status === 'refunded' || t.status === 'cancelled') {
        setMsg({ text: `This match is ${t.status}. Actions locked.`, type: 'accent' });
      }

      setTimeout(() => {
        scoreEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Failed to load players.', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const updatePlayerField = (
    uid: string,
    field:
      | 'kills'
      | 'leaderKills'
      | 'teammateKills'
      | 'teammate2Kills'
      | 'teammate3Kills'
      | 'extraAmount'
      | 'rank',
    val: any
  ) => {
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.uid === uid) {
          const next = { ...p, [field]: val };
          const lKills = Number(next.leaderKills) || 0;
          const tm1Kills = next.teammateUsername ? Number(next.teammateKills) || 0 : 0;
          const tm2Kills = next.teammate2Username ? Number(next.teammate2Kills) || 0 : 0;
          const tm3Kills = next.teammate3Username ? Number(next.teammate3Kills) || 0 : 0;
          next.kills = lKills + tm1Kills + tm2Kills + tm3Kills;
          return next;
        }
        return p;
      })
    );
  };

  const calculateRowWinnings = (p: PlayerRow): number => {
    if (!selectedTourney) return 0;
    if (p.blacklisted) return 0;

    const perKill = selectedTourney.perKillPrize || 0;

    let qualifiesForKills = true;
    const rankNum = parseInt(p.rank);

    if (maxKillsPlayers !== 'All') {
      const maxRankVal = parseInt(maxKillsPlayers);
      if (isNaN(rankNum) || rankNum > maxRankVal) {
        qualifiesForKills = false;
      }
    }

    if (p.kills < minKills) {
      qualifiesForKills = false;
    }

    const killsAmt = qualifiesForKills ? p.kills * perKill : 0;

    let rankAmt = 0;
    const dist = selectedTourney.prizeDistribution || {};

    if (!isNaN(rankNum) && rankNum > 0) {
      if (dist[String(rankNum)] !== undefined) {
        rankAmt = Number(dist[String(rankNum)]) || 0;
      } else {
        for (const key of Object.keys(dist)) {
          const parts = key.split(/[-to]/).map((x) => parseInt(x.trim()));
          if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
            const start = Math.min(parts[0], parts[1]);
            const end = Math.max(parts[0], parts[1]);
            if (rankNum >= start && rankNum <= end) {
              rankAmt = Number(dist[key]) || 0;
              break;
            }
          }
        }
      }
    }

    return killsAmt + Number(p.extraAmount || 0) + rankAmt;
  };

  const handleSortByKills = () => {
    if (isScoreEditingLocked) return;
    const sorted = [...players].sort((a, b) => b.kills - a.kills);
    setPlayers(sorted);
  };

  const handleAutoAssignRanks = () => {
    if (isScoreEditingLocked) return;
    setPlayers((prev) =>
      prev.map((p, idx) => ({
        ...p,
        rank: p.blacklisted ? '' : String(idx + 1),
      }))
    );
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    if (isScoreEditingLocked) return;
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index || isScoreEditingLocked) return;

    const list = [...players];
    const draggedItem = list[draggedIndex];
    list.splice(draggedIndex, 1);
    list.splice(index, 0, draggedItem);

    const updated = list.map((p, idx) => ({
      ...p,
      rank: p.blacklisted ? '' : String(idx + 1),
    }));

    setPlayers(updated);
    setDraggedIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const handleToggleBlacklistCheck = (uid: string, checked: boolean) => {
    setBlacklistChecked((prev) =>
      checked ? [...prev.filter((x) => x !== uid), uid] : prev.filter((x) => x !== uid)
    );
  };

  const handleConfirmBlacklist = async () => {
    if (!canBlacklist || !selectedTourney || blacklistChecked.length === 0) return;
    if (
      !confirm(
        `Disqualify ${blacklistChecked.length} team(s)? They will receive ₹0 and cannot be edited. This is saved to the database.`
      )
    ) {
      return;
    }

    setBlacklistConfirmLoading(true);
    try {
      const updates: any = {};
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      const actor = loggedInStaff?.id || auth.currentUser?.email || 'admin';

      blacklistChecked.forEach((uid) => {
        const p = players.find((x) => x.uid === uid);
        updates[`tournaments/${selectedTourney.id}/blacklistedTeams/${uid}`] = {
          displayName: p?.displayName || uid,
          reason: blacklistReason.trim() || null,
          blacklistedAt: Date.now(),
          blacklistedBy: actor,
        };
      });

      await update(ref(db), updates);

      setPlayers((prev) =>
        prev.map((p) => {
          if (blacklistChecked.includes(p.uid)) {
            return {
              ...p,
              blacklisted: true,
              blacklistReason: blacklistReason.trim(),
              rank: '',
              extraAmount: 0,
            };
          }
          return p;
        })
      );

      setBlacklistMode(false);
      setBlacklistChecked([]);
      setBlacklistReason('');
      setMsg({
        text: `${blacklistChecked.length} team(s) blacklisted/disqualified successfully.`,
        type: 'success',
      });
    } catch (err: any) {
      setMsg({ text: 'Blacklist failed: ' + err.message, type: 'danger' });
    } finally {
      setBlacklistConfirmLoading(false);
    }
  };

  const handleRemoveBlacklist = async (uid: string) => {
    if (!selectedTourney) return;
    if (
      !confirm(
        'Remove blacklist/disqualification for this team? They will be re-enabled for scoring.'
      )
    ) {
      return;
    }
    try {
      await update(ref(db), {
        [`tournaments/${selectedTourney.id}/blacklistedTeams/${uid}`]: null,
      });
      setPlayers((prev) =>
        prev.map((p) => (p.uid === uid ? { ...p, blacklisted: false, blacklistReason: '' } : p))
      );
      setMsg({ text: 'Blacklist removed. Team re-enabled.', type: 'success' });
    } catch (err: any) {
      setMsg({ text: 'Remove blacklist failed: ' + err.message, type: 'danger' });
    }
  };

  const computeBlacklistHypotheticalPrize = (): number => {
    if (!selectedTourney) return 0;
    const blPlayers = players.filter((p) => p.blacklisted);
    let total = 0;

    blPlayers.forEach((p) => {
      const perKill = selectedTourney.perKillPrize || 0;
      const lk = distributeLeaderKills[p.uid] || 0;
      const t1k = p.teammateUsername ? distributeTm1Kills[p.uid] || 0 : 0;
      const t2k = p.teammate2Username ? distributeTm2Kills[p.uid] || 0 : 0;
      const t3k = p.teammate3Username ? distributeTm3Kills[p.uid] || 0 : 0;
      const teamKills = lk + t1k + t2k + t3k;
      total += teamKills * perKill;
    });
    return total;
  };

  const handleDistributeBlacklistMoney = async () => {
    if (!canDistributeBlacklist || !selectedTourney) return;
    const amount = computeBlacklistHypotheticalPrize();
    if (amount <= 0) {
      setMsg({
        text: 'No amount to distribute. Enter kill counts for the blacklisted team(s) first.',
        type: 'danger',
      });
      return;
    }

    const nonBlacklisted = players.filter((p) => !p.blacklisted);
    if (nonBlacklisted.length === 0) {
      setMsg({ text: 'No non-blacklisted players to distribute money to.', type: 'danger' });
      return;
    }

    const share = amount / nonBlacklisted.length;
    if (
      !confirm(
        `Distribute ₹${amount.toFixed(2)} equally among ${nonBlacklisted.length} remaining players (₹${share.toFixed(2)} each) as bonus?`
      )
    ) {
      return;
    }

    setDistributeLoading(true);
    try {
      setPlayers((prev) =>
        prev.map((p) => {
          if (!p.blacklisted) {
            return { ...p, extraAmount: (p.extraAmount || 0) + share };
          }
          return p;
        })
      );
      setShowDistributeModal(false);
      setDistributeLeaderKills({});
      setDistributeTm1Kills({});
      setDistributeTm2Kills({});
      setDistributeTm3Kills({});
      setMsg({
        text: `₹${amount.toFixed(2)} distributed as bonus among ${nonBlacklisted.length} players (₹${share.toFixed(2)} each). Remember to save by crediting winnings.`,
        type: 'success',
      });
    } catch (err: any) {
      setMsg({ text: 'Distribution failed: ' + err.message, type: 'danger' });
    } finally {
      setDistributeLoading(false);
    }
  };

  const handleCreditWinnings = async () => {
    if (!canCreditWinnings || !selectedTourney || players.length === 0) return;
    if (
      !confirm(
        `Are you sure you want to credit winnings for "${selectedTourney.name}"? This action is permanent and cannot be undone.`
      )
    ) {
      return;
    }

    setActionLoading(true);
    setMsg(null);

    const updates: any = {};
    const fullResults: any[] = [];
    let totalCredited = 0;
    let playersCount = 0;

    try {
      const promises = players.map((p) => get(ref(db, `users/${p.uid}`)));
      const snaps = await Promise.all(promises);
      const freshUserMap: Record<string, any> = {};
      snaps.forEach((s) => {
        if (s.exists()) freshUserMap[s.key!] = s.val();
      });

      players.forEach((p) => {
        const freshUser = freshUserMap[p.uid];
        if (!freshUser) return;

        const rankNum = parseInt(p.rank) || 0;
        const totalPrize = p.blacklisted ? 0 : calculateRowWinnings(p);

        const matchHistoryData = {
          tournamentId: selectedTourney.id,
          tournamentName: selectedTourney.name,
          rank: rankNum,
          kills: p.kills,
          earnings: totalPrize,
          date: serverTimestamp(),
          blacklisted: p.blacklisted || false,
        };
        updates[`users/${p.uid}/matchHistory/${selectedTourney.id}`] = matchHistoryData;

        const teammatesResultList: any[] = [];
        if (p.teammateUsername) {
          teammatesResultList.push({
            username: p.teammateUsername,
            gameUid: p.teammateGameUid || 'N/A',
            kills: Number(p.teammateKills) || 0,
          });
        }
        if (p.teammate2Username) {
          teammatesResultList.push({
            username: p.teammate2Username,
            gameUid: p.teammate2GameUid || 'N/A',
            kills: Number(p.teammate2Kills) || 0,
          });
        }
        if (p.teammate3Username) {
          teammatesResultList.push({
            username: p.teammate3Username,
            gameUid: p.teammate3GameUid || 'N/A',
            kills: Number(p.teammate3Kills) || 0,
          });
        }

        const unfairBonus = p.blacklisted ? 0 : Number(p.extraAmount || 0);

        fullResults.push({
          uid: p.uid,
          displayName: freshUser.displayName || 'Player',
          inGameUsername: p.username,
          photoURL:
            freshUser.photoURL ||
            `https://ui-avatars.com/api/?name=${encodeURIComponent(freshUser.displayName || 'Player')}`,
          appliedBadgeUrl: freshUser.appliedBadgeUrl || '',
          appliedBadgeEffect: freshUser.appliedBadgeEffect || '',
          appliedBadgeColor: freshUser.appliedBadgeColor || '',
          appliedFrameUrl: freshUser.appliedFrameUrl || '',
          appliedFrameEffect: freshUser.appliedFrameEffect || '',
          appliedFrameColor: freshUser.appliedFrameColor || '',
          rank: rankNum,
          kills: p.kills,
          leaderKills: Number(p.leaderKills) || 0,
          teammateKills: Number(p.teammateKills) || 0,
          teammate2Kills: Number(p.teammate2Kills) || 0,
          teammate3Kills: Number(p.teammate3Kills) || 0,
          teammates: teammatesResultList,
          extraAmount: Number(p.extraAmount) || 0,
          winnings: totalPrize,
          blacklisted: p.blacklisted || false,
          blacklistReason: p.blacklistReason || '',
          unfairBonus: p.blacklisted ? 0 : unfairBonus,
        });

        updates[`users/${p.uid}/totalMatches`] = (freshUser.totalMatches || 0) + 1;
        if (rankNum === 1 && !p.blacklisted) {
          updates[`users/${p.uid}/wonMatches`] = (freshUser.wonMatches || 0) + 1;
        }

        if (totalPrize > 0) {
          const newBalance = (freshUser.balance || 0) + totalPrize;
          const newWinning = (freshUser.winningCash || 0) + totalPrize;
          const newTotalEarn = (freshUser.totalEarnings || 0) + totalPrize;

          updates[`users/${p.uid}/balance`] = newBalance;
          updates[`users/${p.uid}/winningCash`] = newWinning;
          updates[`users/${p.uid}/totalEarnings`] = newTotalEarn;

          const txKey = push(ref(db, `transactions/${p.uid}`)).key;
          updates[`transactions/${p.uid}/${txKey}`] = {
            type: 'tournament_winnings',
            amount: totalPrize,
            description: `Winnings: ${p.kills} Kills + Rank ${rankNum} in ${selectedTourney.name}`,
            timestamp: serverTimestamp(),
            tournamentId: selectedTourney.id,
            balanceAfter: newBalance,
          };

          totalCredited += totalPrize;
          playersCount++;
        }
      });

      updates[`tournaments/${selectedTourney.id}/winningsCredited`] = true;
      updates[`tournaments/${selectedTourney.id}/winningsCreditedAt`] = Date.now();
      updates[`tournaments/${selectedTourney.id}/status`] = 'result';
      updates[`tournaments/${selectedTourney.id}/maxKillsPlayers`] =
        maxKillsPlayers === 'All' ? 'All' : Number(maxKillsPlayers);
      updates[`tournaments/${selectedTourney.id}/minKills`] = minKills;

      fullResults.sort((a, b) => (a.rank || 999) - (b.rank || 999));
      updates[`tournaments/${selectedTourney.id}/fullResults`] = fullResults;

      await update(ref(db), updates);

      const logRef = push(ref(db, 'adminLogs'));
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      await update(ref(db), {
        [`adminLogs/${logRef.key}`]: {
          actor: loggedInStaff?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaff ? 'staff' : 'admin',
          event: 'credit_winnings',
          description: `Credited winnings for match: ${selectedTourney.name}. Max Kills Players: ${maxKillsPlayers}, Min Kills: ${minKills}`,
          tournamentId: selectedTourney.id,
          amount: totalCredited,
          timestamp: Date.now(),
        },
      }).catch(() => {});

      setMsg({
        text: `Winnings credited! ₹${totalCredited.toFixed(2)} split among ${playersCount} players.`,
        type: 'success',
      });
      handleSelectTournament(selectedTourney.id);
    } catch (err: any) {
      console.error(err);
      setMsg({ text: 'Crediting failed: ' + err.message, type: 'danger' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefundMatch = async () => {
    if (!canRefundMatch || !selectedTourney) return;
    if (selectedTourney.status === 'refunded' || selectedTourney.status === 'cancelled') {
      setMsg({ text: `Match is already marked as ${selectedTourney.status}.`, type: 'accent' });
      return;
    }

    if (
      !confirm(
        `Are you sure you want to refund all registration fees for "${selectedTourney.name}"? This will return entry fees to players and cancel winnings. This action cannot be reversed.`
      )
    ) {
      return;
    }

    setActionLoading(true);
    setMsg(null);

    try {
      const tRef = ref(db, `tournaments/${selectedTourney.id}`);
      const tSnap = await get(tRef);
      if (!tSnap.exists()) throw new Error('Tournament not found.');
      const tourney = tSnap.val();

      if (tourney.status === 'refunded' || tourney.status === 'cancelled') {
        throw new Error('This match has already been cancelled/refunded.');
      }

      const registered = tourney.registeredPlayers || {};
      const regUids = Object.keys(registered);
      const results = tourney.fullResults || [];

      if (regUids.length === 0) {
        throw new Error('No players found in this match.');
      }

      const allUidsToFetch = new Set<string>([
        ...regUids,
        ...results.map((r: any) => r.uid).filter(Boolean),
      ]);
      const promises = Array.from(allUidsToFetch).map((uid) => get(ref(db, `users/${uid}`)));
      const snaps = await Promise.all(promises);
      const freshUserMap: Record<string, any> = {};
      snaps.forEach((s) => {
        if (s.exists()) freshUserMap[s.key!] = s.val();
      });

      const updates: any = {};

      regUids.forEach((uid) => {
        const user = freshUserMap[uid];
        if (!user) return;

        const regData = registered[uid];
        const refundAmt = regData.amountPaid ?? tourney.entryFee ?? 0;

        if (refundAmt > 0) {
          const newBalance = (user.balance || 0) + refundAmt;
          updates[`users/${uid}/balance`] = newBalance;

          const txKey = push(ref(db, `transactions/${uid}`)).key;
          updates[`transactions/${uid}/${txKey}`] = {
            type: 'refund',
            amount: refundAmt,
            description: `Refund for cancelled match: ${selectedTourney.name}`,
            timestamp: serverTimestamp(),
            balanceAfter: newBalance,
            tournamentId: selectedTourney.id,
          };

          const notifKey = push(ref(db, `users/${uid}/notifications`)).key;
          updates[`users/${uid}/notifications/${notifKey}`] = {
            title: 'Match Refunded',
            message: `Match '${selectedTourney.name}' has been cancelled. Entry fee ₹${refundAmt.toFixed(2)} has been refunded to your wallet.`,
            timestamp: serverTimestamp(),
          };
        }
      });

      results.forEach((res: any) => {
        const user = freshUserMap[res.uid];
        if (!user || !res.winnings || res.winnings <= 0) return;

        const currentBal = updates[`users/${res.uid}/balance`] ?? user.balance;
        const currentWin = user.winningCash || 0;

        const newBalance = Math.max(0, currentBal - res.winnings);
        const newWinning = Math.max(0, currentWin - res.winnings);

        updates[`users/${res.uid}/balance`] = newBalance;
        updates[`users/${res.uid}/winningCash`] = newWinning;

        const txKey = push(ref(db, `transactions/${res.uid}`)).key;
        updates[`transactions/${res.uid}/${txKey}`] = {
          type: 'winnings_deducted',
          amount: -res.winnings,
          description: `Winnings normalized for cancelled match: ${selectedTourney.name}`,
          timestamp: serverTimestamp(),
          balanceAfter: newBalance,
          tournamentId: selectedTourney.id,
        };
      });

      updates[`tournaments/${selectedTourney.id}/status`] = 'refunded';

      await update(ref(db), updates);

      const logRefRefund = push(ref(db, 'adminLogs'));
      const loggedInStaffStrRef = sessionStorage.getItem('loggedInStaff');
      const loggedInStaffRef = loggedInStaffStrRef ? JSON.parse(loggedInStaffStrRef) : null;
      await update(ref(db), {
        [`adminLogs/${logRefRefund.key}`]: {
          actor: loggedInStaffRef?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaffRef ? 'staff' : 'admin',
          event: 'refund_match',
          description: `Refunded match and reversed winnings for: ${selectedTourney.name}`,
          tournamentId: selectedTourney.id,
          critical: true,
          timestamp: Date.now(),
        },
      }).catch(() => {});

      setMsg({ text: 'Match cancelled and refunded successfully.', type: 'success' });
      handleSelectTournament(selectedTourney.id);
    } catch (err: any) {
      console.error(err);
      setMsg({ text: 'Refund failed: ' + err.message, type: 'danger' });
    } finally {
      setActionLoading(false);
    }
  };

  const pendingTourneys = tournaments.filter((t) => !t.winningsCredited);
  const completedTourneys = tournaments.filter((t) => t.winningsCredited);
  const visibleTourneys = activeFilterTab === 'pending' ? pendingTourneys : completedTourneys;
  const blacklistedPlayers = players.filter((p) => p.blacklisted);

  const getModeColor = (m?: string): 'accent' | 'warning' | 'success' => {
    if (m === 'Squad') return 'accent';
    if (m === 'Duo') return 'warning';
    return 'success';
  };

  const getStatusChip = (
    st: string,
    credited?: boolean
  ): { color: 'success' | 'warning' | 'danger' | 'default'; label: string } => {
    if (credited) return { color: 'success', label: 'CREDITED' };
    if (st === 'ongoing') return { color: 'warning', label: 'ONGOING' };
    if (st === 'result') return { color: 'success', label: 'RESULT' };
    if (st === 'refunded' || st === 'cancelled')
      return { color: 'danger', label: st.toUpperCase() };
    return { color: 'default', label: st.toUpperCase() };
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Match Scores &amp; Winnings Distribution
        </h1>
        <p className="text-sm text-muted">
          Enter team kills, drag-reorder rankings, disqualify cheaters, and credit player payouts.
        </p>
      </div>

      <Tabs
        selectedKey={activeFilterTab}
        onSelectionChange={(k) => {
          setActiveFilterTab(String(k) as 'pending' | 'completed');
          setSelectedId('');
          setSelectedTourney(null);
          setPlayers([]);
        }}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Tournament scoring queue">
            <Tabs.Tab id="pending">
              <span className="inline-flex items-center gap-1.5">
                Pending Scores
                <Chip color="warning" variant="soft" size="sm">
                  {pendingTourneys.length}
                </Chip>
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="completed">
              <span className="inline-flex items-center gap-1.5">
                Completed Matches
                <Chip color="success" variant="soft" size="sm">
                  {completedTourneys.length}
                </Chip>
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      {/* Match List Selector */}
      <Card>
        <Card.Header className="flex flex-row items-center justify-between gap-3">
          <div>
            <Card.Title>Select a Match to Manage</Card.Title>
            <Card.Description>Choose an ongoing or completed tournament below.</Card.Description>
          </div>
          <Chip variant="soft" size="sm">
            {visibleTourneys.length} matches
          </Chip>
        </Card.Header>
        <Card.Content>
          {visibleTourneys.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted">
              <Inbox size={30} />
              <p className="text-sm">No matches in this category</p>
            </div>
          ) : (
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {visibleTourneys.map((t) => {
                const isSelected = selectedId === t.id;
                const sc = getStatusChip(t.status, t.winningsCredited);
                const blCount = t.blacklistedTeams ? Object.keys(t.blacklistedTeams).length : 0;

                return (
                  <Card key={t.id} variant={isSelected ? 'tertiary' : 'secondary'}>
                    <Card.Content className="flex flex-row flex-wrap items-center justify-between gap-4 p-3.5">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-semibold text-foreground">{t.name}</span>
                          {t.mode && (
                            <Chip color={getModeColor(t.mode)} variant="soft" size="sm">
                              {t.mode.toUpperCase()}
                            </Chip>
                          )}
                          <Chip color={sc.color} variant="soft" size="sm">
                            {sc.label}
                          </Chip>
                          {blCount > 0 && (
                            <Chip color="danger" variant="soft" size="sm">
                              {blCount} BLACKLISTED
                            </Chip>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                          <span>Created: {fmtTime(t.createdAt || t.startTime)}</span>
                          <span>Completed: {fmtTime(t.winningsCreditedAt)}</span>
                          <span className="font-mono">ID: {t.id}</span>
                        </div>
                      </div>

                      <Button
                        variant={isSelected ? 'primary' : 'tertiary'}
                        size="sm"
                        isDisabled={loading && selectedId === t.id}
                        onPress={() => handleSelectTournament(t.id)}
                      >
                        {loading && selectedId === t.id ? (
                          <Spinner size="sm" color="current" />
                        ) : (
                          <Pencil size={14} />
                        )}
                        {isSelected ? 'Selected' : 'Manage Scores'}
                      </Button>
                    </Card.Content>
                  </Card>
                );
              })}
            </div>
          )}
        </Card.Content>
      </Card>

      {msg && (
        <Alert status={msg.type}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{msg.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {selectedId && (
        <div ref={scoreEditorRef}>
          {loading ? (
            <Skeleton className="h-64 rounded-2xl" />
          ) : (
            <Card>
              <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <Card.Title>Registered Players &amp; Score Inputs</Card.Title>
                  <Card.Description>
                    Drag team rows via grip icon to re-order rank 1 to N.
                  </Card.Description>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isLocked && (
                    <>
                      {canBlacklist && (
                        <Button
                          variant={blacklistMode ? 'danger' : 'danger-soft'}
                          size="sm"
                          onPress={() => {
                            setBlacklistMode((prev) => !prev);
                            setBlacklistChecked([]);
                            setBlacklistReason('');
                          }}
                        >
                          <Ban size={14} />
                          {blacklistMode ? 'Cancel Blacklist' : 'Blacklist'}
                        </Button>
                      )}

                      {blacklistedPlayers.length > 0 && canDistributeBlacklist && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onPress={() => setShowDistributeModal(true)}
                        >
                          <ArrowLeftRight size={14} />
                          Distribute Blacklist Money
                        </Button>
                      )}
                    </>
                  )}

                  {canRefundMatch && (
                    <Button
                      variant="danger"
                      size="sm"
                      onPress={handleRefundMatch}
                      isDisabled={actionLoading || selectedTourney?.status === 'refunded'}
                    >
                      <RotateCcw size={14} />
                      Refund Match
                    </Button>
                  )}

                  {canCreditWinnings && (
                    <Button
                      variant="primary"
                      size="sm"
                      onPress={handleCreditWinnings}
                      isDisabled={actionLoading || isLocked}
                    >
                      <CheckCircle2 size={14} />
                      Credit All Winnings
                    </Button>
                  )}
                </div>
              </Card.Header>

              <Card.Content className="space-y-4">
                {blacklistMode && !isLocked && (
                  <Card variant="secondary">
                    <Card.Content className="flex flex-row flex-wrap items-center gap-3 p-3.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-danger">
                        <Ban size={14} />
                        Blacklist Mode — check team(s) to disqualify
                      </span>
                      <div className="min-w-[200px] flex-1">
                        <Input
                          placeholder="Reason (optional, e.g. Hacking detected)"
                          value={blacklistReason}
                          onChange={(e) => setBlacklistReason(e.target.value)}
                        />
                      </div>
                      <Button
                        variant="danger"
                        size="sm"
                        onPress={handleConfirmBlacklist}
                        isDisabled={blacklistChecked.length === 0 || blacklistConfirmLoading}
                      >
                        {blacklistConfirmLoading && <Spinner size="sm" color="current" />}
                        Confirm Disqualify ({blacklistChecked.length})
                      </Button>
                    </Card.Content>
                  </Card>
                )}

                <Card variant="secondary">
                  <Card.Content className="grid grid-cols-1 items-end gap-4 p-4 md:grid-cols-12">
                    <div className="md:col-span-3">
                      <Select
                        variant="secondary"
                        isDisabled={isScoreEditingLocked}
                        selectedKey={maxKillsPlayers}
                        onSelectionChange={(k) => k && setMaxKillsPlayers(String(k))}
                        fullWidth
                      >
                        <Label>Max Players for Kill Winnings</Label>
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            <ListBox.Item id="All" textValue="All Players">
                              All Players
                            </ListBox.Item>
                            {Array.from({ length: 50 }, (_, i) => String(i + 1)).map((val) => (
                              <ListBox.Item key={val} id={val} textValue={`Top ${val} Players`}>
                                Top {val} Players
                              </ListBox.Item>
                            ))}
                          </ListBox>
                        </Select.Popover>
                      </Select>
                    </div>

                    <div className="md:col-span-3">
                      <TextField isDisabled={isScoreEditingLocked} fullWidth>
                        <Label>Min Kills for Crediting</Label>
                        <Input
                          type="number"
                          min={0}
                          value={String(minKills)}
                          onChange={(e) => setMinKills(Math.max(0, parseInt(e.target.value) || 0))}
                        />
                      </TextField>
                    </div>

                    <div className="flex flex-wrap justify-start gap-2 md:col-span-6 md:justify-end">
                      <Button
                        variant="secondary"
                        size="sm"
                        onPress={handleSortByKills}
                        isDisabled={isScoreEditingLocked || players.length === 0}
                      >
                        <ArrowDownUp size={14} />
                        Sort by Kills
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onPress={handleAutoAssignRanks}
                        isDisabled={isScoreEditingLocked || players.length === 0}
                      >
                        <ListOrdered size={14} />
                        Auto Rank 1 to N
                      </Button>
                    </div>
                  </Card.Content>
                </Card>

                <div className="overflow-x-auto rounded-xl bg-surface-secondary">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-separator text-xs font-semibold tracking-wider text-muted uppercase">
                        {blacklistMode && <th className="w-10 px-3 py-3 text-center">Pick</th>}
                        <th className="px-4 py-3">Team Member</th>
                        <th className="px-3 py-3">Game IGN &amp; UID</th>
                        <th className="px-3 py-3">Per Kill</th>
                        <th className="px-3 py-3 text-center">Individual Kills</th>
                        <th className="px-3 py-3 text-center">Total Kills</th>
                        <th className="px-3 py-3 text-center">Bonus Prize (₹)</th>
                        <th className="px-3 py-3 text-center">Rank</th>
                        <th className="px-4 py-3 text-right">Calculated Prize</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-separator">
                      {players.length > 0 ? (
                        players.map((p, idx) => {
                          const isCurrentlyDragging = draggedIndex === idx;
                          const isBlacklisted = Boolean(p.blacklisted);
                          const isChecked = blacklistChecked.includes(p.uid);
                          const rowOpacity = isBlacklisted ? 'opacity-50' : '';

                          const rankNum = parseInt(p.rank);
                          let rankAmt = 0;
                          const dist = selectedTourney?.prizeDistribution || {};
                          if (!isNaN(rankNum) && rankNum > 0) {
                            if (dist[String(rankNum)] !== undefined) {
                              rankAmt = Number(dist[String(rankNum)]) || 0;
                            } else {
                              for (const key of Object.keys(dist)) {
                                const parts = key.split(/[-to]/).map((x) => parseInt(x.trim()));
                                if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                                  const start = Math.min(parts[0], parts[1]);
                                  const end = Math.max(parts[0], parts[1]);
                                  if (rankNum >= start && rankNum <= end) {
                                    rankAmt = Number(dist[key]) || 0;
                                    break;
                                  }
                                }
                              }
                            }
                          }

                          const listInfo: string[] = [];
                          const perKill = selectedTourney?.perKillPrize || 0;
                          let qualifiesForKills = true;
                          if (maxKillsPlayers !== 'All') {
                            const maxRankVal = parseInt(maxKillsPlayers);
                            if (isNaN(rankNum) || rankNum > maxRankVal) {
                              qualifiesForKills = false;
                              listInfo.push(`Exceeds Top ${maxKillsPlayers}`);
                            }
                          }
                          if (p.kills < minKills) {
                            qualifiesForKills = false;
                            listInfo.push(`Kills < ${minKills}`);
                          }
                          const killsAmt = qualifiesForKills ? p.kills * perKill : 0;

                          return (
                            <React.Fragment key={p.uid}>
                              <tr
                                draggable={!isLocked && !isBlacklisted}
                                onDragStart={(e) => handleDragStart(e, idx)}
                                onDragOver={handleDragOver}
                                onDrop={(e) => handleDrop(e, idx)}
                                onDragEnd={handleDragEnd}
                                className={`transition-colors hover:bg-surface ${
                                  isCurrentlyDragging ? 'bg-accent/10 opacity-50' : ''
                                } ${isBlacklisted ? 'bg-danger/10' : ''}`}
                              >
                                {blacklistMode && (
                                  <td className="px-3 py-3 text-center">
                                    {!isBlacklisted && (
                                      <Checkbox
                                        variant="secondary"
                                        aria-label={`Select ${p.displayName}`}
                                        isSelected={isChecked}
                                        onChange={(chk) => handleToggleBlacklistCheck(p.uid, chk)}
                                      >
                                        <Checkbox.Content>
                                          <Checkbox.Control>
                                            <Checkbox.Indicator />
                                          </Checkbox.Control>
                                        </Checkbox.Content>
                                      </Checkbox>
                                    )}
                                  </td>
                                )}

                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    {!isScoreEditingLocked && !isBlacklisted && (
                                      <span
                                        className="cursor-grab text-muted hover:text-warning"
                                        title="Drag to reorder/change rank"
                                      >
                                        <GripVertical size={16} />
                                      </span>
                                    )}
                                    <div className="space-y-1">
                                      <div
                                        className={`font-semibold text-foreground ${rowOpacity}`}
                                      >
                                        {p.displayName}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1">
                                        <Chip color="success" variant="soft" size="sm">
                                          LEADER
                                        </Chip>
                                        {isBlacklisted && (
                                          <Chip color="danger" variant="soft" size="sm">
                                            DISQUALIFIED
                                          </Chip>
                                        )}
                                      </div>
                                      {isBlacklisted && p.blacklistReason && (
                                        <div className="text-[11px] italic text-danger">
                                          Reason: {p.blacklistReason}
                                        </div>
                                      )}
                                      {isBlacklisted && !isLocked && canBlacklist && (
                                        <Button
                                          variant="danger-soft"
                                          size="sm"
                                          onPress={() => handleRemoveBlacklist(p.uid)}
                                        >
                                          Remove Blacklist
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className={`px-3 py-3 ${rowOpacity}`}>
                                  <div className="text-xs font-semibold text-accent">
                                    {p.username}
                                  </div>
                                  <div className="font-mono text-xs text-muted">{p.gameUid}</div>
                                </td>

                                <td className={`px-3 py-3 tabular-nums ${rowOpacity}`}>
                                  ₹{selectedTourney?.perKillPrize || 0}
                                </td>

                                <td className={`px-3 py-3 ${rowOpacity}`}>
                                  <Input
                                    type="number"
                                    className="mx-auto w-20 text-center"
                                    value={String(p.leaderKills)}
                                    onChange={(e) =>
                                      updatePlayerField(
                                        p.uid,
                                        'leaderKills',
                                        Math.max(0, Number(e.target.value))
                                      )
                                    }
                                    disabled={isScoreEditingLocked || isBlacklisted}
                                  />
                                </td>

                                <td
                                  className={`px-3 py-3 text-center text-base font-bold text-warning tabular-nums ${rowOpacity}`}
                                >
                                  {p.kills}
                                </td>

                                <td className={`px-3 py-3 ${rowOpacity}`}>
                                  <Input
                                    type="number"
                                    className="mx-auto w-24 text-center"
                                    value={p.extraAmount ? String(p.extraAmount) : ''}
                                    onChange={(e) =>
                                      updatePlayerField(
                                        p.uid,
                                        'extraAmount',
                                        Math.max(0, parseFloat(e.target.value) || 0)
                                      )
                                    }
                                    disabled={isScoreEditingLocked || isBlacklisted}
                                  />
                                </td>

                                <td className={`px-3 py-3 ${rowOpacity}`}>
                                  <Input
                                    type="number"
                                    className="mx-auto w-20 text-center"
                                    value={p.rank}
                                    onChange={(e) => updatePlayerField(p.uid, 'rank', e.target.value)}
                                    placeholder="Rank"
                                    disabled={isScoreEditingLocked || isBlacklisted}
                                  />
                                </td>

                                <td className={`px-4 py-3 text-right ${rowOpacity}`}>
                                  {isBlacklisted ? (
                                    <span className="font-bold text-danger tabular-nums">₹0.00</span>
                                  ) : (
                                    <div>
                                      <div className="text-base font-bold text-warning tabular-nums">
                                        ₹{calculateRowWinnings(p).toFixed(2)}
                                      </div>
                                      <div className="mt-0.5 space-y-0.5 text-[11px]">
                                        {perKill > 0 &&
                                          p.kills > 0 &&
                                          (listInfo.length > 0 ? (
                                            <div className="font-semibold text-danger">
                                              No Kills Reward ({listInfo.join(', ')})
                                            </div>
                                          ) : (
                                            <div className="text-success">
                                              Kills: +₹{killsAmt.toFixed(2)}
                                            </div>
                                          ))}
                                        {rankAmt > 0 && (
                                          <div className="text-accent">
                                            Rank {rankNum} Prize: +₹{rankAmt.toFixed(2)}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              </tr>

                              {p.teammateUsername && (
                                <tr className="bg-surface/60">
                                  {blacklistMode && <td />}
                                  <td className="py-2 pr-3 pl-10 text-xs text-muted">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CornerDownRight size={13} />
                                      Teammate 1
                                    </span>
                                  </td>
                                  <td className="px-3 py-2">
                                    <div className="text-xs font-medium text-foreground">
                                      {p.teammateUsername}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted">
                                      {p.teammateGameUid || 'N/A'}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-muted">—</td>
                                  <td className="px-3 py-2">
                                    <Input
                                      type="number"
                                      className="mx-auto w-20 text-center"
                                      value={String(p.teammateKills)}
                                      onChange={(e) =>
                                        updatePlayerField(
                                          p.uid,
                                          'teammateKills',
                                          Math.max(0, Number(e.target.value))
                                        )
                                      }
                                      disabled={isScoreEditingLocked || isBlacklisted}
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-4 py-2 text-right text-muted">—</td>
                                </tr>
                              )}

                              {p.teammate2Username && (
                                <tr className="bg-surface/60">
                                  {blacklistMode && <td />}
                                  <td className="py-2 pr-3 pl-10 text-xs text-muted">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CornerDownRight size={13} />
                                      Teammate 2
                                    </span>
                                  </td>
                                  <td className="px-3 py-2">
                                    <div className="text-xs font-medium text-foreground">
                                      {p.teammate2Username}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted">
                                      {p.teammate2GameUid || 'N/A'}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-muted">—</td>
                                  <td className="px-3 py-2">
                                    <Input
                                      type="number"
                                      className="mx-auto w-20 text-center"
                                      value={String(p.teammate2Kills)}
                                      onChange={(e) =>
                                        updatePlayerField(
                                          p.uid,
                                          'teammate2Kills',
                                          Math.max(0, Number(e.target.value))
                                        )
                                      }
                                      disabled={isScoreEditingLocked || isBlacklisted}
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-4 py-2 text-right text-muted">—</td>
                                </tr>
                              )}

                              {p.teammate3Username && (
                                <tr className="bg-surface/60">
                                  {blacklistMode && <td />}
                                  <td className="py-2 pr-3 pl-10 text-xs text-muted">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CornerDownRight size={13} />
                                      Teammate 3
                                    </span>
                                  </td>
                                  <td className="px-3 py-2">
                                    <div className="text-xs font-medium text-foreground">
                                      {p.teammate3Username}
                                    </div>
                                    <div className="font-mono text-[11px] text-muted">
                                      {p.teammate3GameUid || 'N/A'}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-muted">—</td>
                                  <td className="px-3 py-2">
                                    <Input
                                      type="number"
                                      className="mx-auto w-20 text-center"
                                      value={String(p.teammate3Kills)}
                                      onChange={(e) =>
                                        updatePlayerField(
                                          p.uid,
                                          'teammate3Kills',
                                          Math.max(0, Number(e.target.value))
                                        )
                                      }
                                      disabled={isScoreEditingLocked || isBlacklisted}
                                    />
                                  </td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-3 py-2 text-center text-muted">—</td>
                                  <td className="px-4 py-2 text-right text-muted">—</td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={blacklistMode ? 9 : 8}
                            className="py-10 text-center text-sm text-muted"
                          >
                            No teams registered for this match.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card.Content>
            </Card>
          )}
        </div>
      )}

      {/* Distribute Blacklist Money Modal */}
      <Modal
        isOpen={showDistributeModal && Boolean(selectedTourney)}
        onOpenChange={(open) => !open && setShowDistributeModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-xl">
              <Modal.CloseTrigger />
              {selectedTourney && (
                <>
                  <Modal.Header>
                    <Modal.Heading>Distribute Blacklist Money</Modal.Heading>
                    <p className="text-xs text-muted">
                      Enter the blacklisted team&apos;s kill counts to compute redistribution.
                    </p>
                  </Modal.Header>
                  <Modal.Body className="space-y-4">
                    {blacklistedPlayers.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted">
                        No blacklisted teams found.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs text-muted">
                          The hypothetical kill prize is calculated and split equally among{' '}
                          <strong className="text-warning">
                            {players.filter((p) => !p.blacklisted).length}
                          </strong>{' '}
                          non-blacklisted players as a bonus.
                        </p>

                        <div className="space-y-3">
                          {blacklistedPlayers.map((p) => (
                            <Card key={p.uid} variant="secondary">
                              <Card.Content className="space-y-3 p-3.5">
                                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-danger">
                                  <Ban size={14} />
                                  <span>{p.displayName}</span>
                                  {p.blacklistReason && (
                                    <span className="text-xs font-normal italic opacity-80">
                                      ({p.blacklistReason})
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                  <TextField fullWidth>
                                    <Label className="text-xs">Leader Kills</Label>
                                    <Input
                                      type="number"
                                      min={0}
                                      value={String(distributeLeaderKills[p.uid] || '')}
                                      onChange={(e) =>
                                        setDistributeLeaderKills((prev) => ({
                                          ...prev,
                                          [p.uid]: Math.max(0, parseInt(e.target.value) || 0),
                                        }))
                                      }
                                    />
                                  </TextField>

                                  {p.teammateUsername && (
                                    <TextField fullWidth>
                                      <Label className="text-xs">TM1 Kills</Label>
                                      <Input
                                        type="number"
                                        min={0}
                                        value={String(distributeTm1Kills[p.uid] || '')}
                                        onChange={(e) =>
                                          setDistributeTm1Kills((prev) => ({
                                            ...prev,
                                            [p.uid]: Math.max(0, parseInt(e.target.value) || 0),
                                          }))
                                        }
                                      />
                                    </TextField>
                                  )}

                                  {p.teammate2Username && (
                                    <TextField fullWidth>
                                      <Label className="text-xs">TM2 Kills</Label>
                                      <Input
                                        type="number"
                                        min={0}
                                        value={String(distributeTm2Kills[p.uid] || '')}
                                        onChange={(e) =>
                                          setDistributeTm2Kills((prev) => ({
                                            ...prev,
                                            [p.uid]: Math.max(0, parseInt(e.target.value) || 0),
                                          }))
                                        }
                                      />
                                    </TextField>
                                  )}

                                  {p.teammate3Username && (
                                    <TextField fullWidth>
                                      <Label className="text-xs">TM3 Kills</Label>
                                      <Input
                                        type="number"
                                        min={0}
                                        value={String(distributeTm3Kills[p.uid] || '')}
                                        onChange={(e) =>
                                          setDistributeTm3Kills((prev) => ({
                                            ...prev,
                                            [p.uid]: Math.max(0, parseInt(e.target.value) || 0),
                                          }))
                                        }
                                      />
                                    </TextField>
                                  )}
                                </div>
                              </Card.Content>
                            </Card>
                          ))}
                        </div>

                        <Alert status="warning">
                          <Alert.Indicator />
                          <Alert.Content>
                            <Alert.Title>
                              Total to distribute: ₹{computeBlacklistHypotheticalPrize().toFixed(2)}
                            </Alert.Title>
                            {players.filter((p) => !p.blacklisted).length > 0 &&
                              computeBlacklistHypotheticalPrize() > 0 && (
                                <Alert.Description>
                                  ₹
                                  {(
                                    computeBlacklistHypotheticalPrize() /
                                    players.filter((p) => !p.blacklisted).length
                                  ).toFixed(2)}{' '}
                                  each across {players.filter((p) => !p.blacklisted).length} teams
                                </Alert.Description>
                              )}
                          </Alert.Content>
                        </Alert>
                      </>
                    )}
                  </Modal.Body>
                  <Modal.Footer className="gap-2">
                    <Button variant="secondary" onPress={() => setShowDistributeModal(false)}>
                      Cancel
                    </Button>
                    {blacklistedPlayers.length > 0 && (
                      <Button
                        variant="primary"
                        onPress={handleDistributeBlacklistMoney}
                        isDisabled={distributeLoading || computeBlacklistHypotheticalPrize() <= 0}
                      >
                        {distributeLoading && <Spinner size="sm" color="current" />}
                        Distribute Money
                      </Button>
                    )}
                  </Modal.Footer>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminTournamentManagement;
