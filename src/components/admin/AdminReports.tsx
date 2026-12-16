import React, { useEffect, useState } from 'react';
import { ref, get, set, update, push, remove, onValue, serverTimestamp } from 'firebase/database';
import { db, auth } from '../../firebase';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Chip,
  Label,
  ListBox,
  Modal,
  Select,
  Separator,
  Skeleton,
  Spinner,
  Table,
  Tabs,
} from '@heroui/react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ExternalLink,
  Flag,
  Phone,
  PhoneOff,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCog,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { getRandomLibraryAvatar, useImageLibraryAvatars } from '../../utils/avatarLibrary';
import { formatBanCountdown, isBanActive, isTemporaryBanActive } from '../../utils/banStatus';
import type {
  BlacklistedNumberRecord,
  BlacklistedNumberUsageRecord,
} from '../../utils/antiSpam';
import { syncUserBanBlacklist } from '../../utils/antiSpam';

const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

interface ReportDetail {
  reporterName: string;
  reporterUid: string;
  reportType: string;
  description: string;
  imageUrl?: string;
  accusedTeammateUsername?: string;
  accusedTeammateGameUid?: string;
}

interface AccusedPlayer {
  uid: string;
  accusedPlayerName: string;
  status: 'pending' | 'resolved';
  replySent?: boolean;
  reports: ReportDetail[];
  photoURL?: string;
  username?: string;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
}

interface TournamentReportGroup {
  tournamentId: string;
  tournamentName: string;
  accusedList: AccusedPlayer[];
  totalReportCount: number;
  status: 'pending' | 'resolved';
}

interface BannedAccountEntry {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  mobileNumber?: string;
  mobileVerified?: boolean;
  banType?: string;
  blockUntil?: number | null;
  blockReason?: string;
  blockedAt?: number;
  isDeletedProfile?: boolean;
}

interface AdminReportsProps {
  onManageUser?: (uid: string) => void;
}

const AdminReports: React.FC<AdminReportsProps> = ({ onManageUser }) => {
  const { canControl } = useAdminPermissions();
  const canReply = canControl('reports', 'reply');
  const canResolve = canControl('reports', 'resolve');
  const canRefund = canControl('reports', 'refund');

  const [reportGroups, setReportGroups] = useState<TournamentReportGroup[]>([]);
  const libraryAvatars = useImageLibraryAvatars();
  const [filterStatus, setFilterStatus] = useState<'pending' | 'resolved'>('pending');
  const [loading, setLoading] = useState(true);

  const [selectedGroup, setSelectedGroup] = useState<TournamentReportGroup | null>(null);
  const [activeReportTab, setActiveReportTab] = useState<'disputes' | 'suspicious' | 'banned'>(
    'disputes'
  );
  const [suspiciousUsageList, setSuspiciousUsageList] = useState<BlacklistedNumberUsageRecord[]>([]);
  const [suspiciousLoading, setSuspiciousLoading] = useState(true);
  const [actingSuspiciousId, setActingSuspiciousId] = useState<string | null>(null);
  const [bannedAccounts, setBannedAccounts] = useState<BannedAccountEntry[]>([]);
  const [bannedLoading, setBannedLoading] = useState(true);

  const [replyType, setReplyType] = useState<Record<string, 'banned' | 'insufficient'>>({});
  const [submittingReply, setSubmittingReply] = useState<Record<string, boolean>>({});
  const [refunding, setRefunding] = useState(false);
  const [resolvingUid, setResolvingUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const snap = await get(ref(db, 'reports'));
      if (!snap.exists()) {
        setReportGroups([]);
        setLoading(false);
        return;
      }

      const rawReports = snap.val();
      const tournamentIds = Object.keys(rawReports);

      const namesMap: Record<string, string> = {};
      const allAccusedUids = new Set<string>();

      const tPromises = tournamentIds.map((id) => get(ref(db, `tournaments/${id}`)));
      const tSnaps = await Promise.all(tPromises);
      tSnaps.forEach((s) => {
        if (s.exists()) {
          namesMap[s.key!] = s.val().name || 'Unknown Match';
        }
      });

      for (const tournamentId of tournamentIds) {
        const accusedMap = rawReports[tournamentId];
        for (const accusedUid in accusedMap) {
          allAccusedUids.add(accusedUid);
        }
      }

      const userPromises = Array.from(allAccusedUids).map((uid) => get(ref(db, `users/${uid}`)));
      const userSnaps = await Promise.all(userPromises);
      const userMap: Record<string, any> = {};
      userSnaps.forEach((s) => {
        if (s.exists()) userMap[s.key!] = s.val();
      });

      const groups: TournamentReportGroup[] = [];

      for (const tournamentId of tournamentIds) {
        const accusedMap = rawReports[tournamentId];
        const accusedList: AccusedPlayer[] = [];
        let totalCount = 0;
        let groupResolved = true;

        for (const accusedUid in accusedMap) {
          const val = accusedMap[accusedUid];
          const reports = Object.values(val.reports || {}) as ReportDetail[];
          totalCount += reports.length;

          if (val.status !== 'resolved') {
            groupResolved = false;
          }

          const uData = userMap[accusedUid] || {};

          accusedList.push({
            uid: accusedUid,
            accusedPlayerName: val.accusedPlayerName || 'Player',
            status: val.status || 'pending',
            replySent: val.replySent || false,
            reports,
            photoURL: uData.photoURL,
            username: uData.username || 'N/A',
            appliedBadgeUrl: uData.appliedBadgeUrl || '',
            appliedBadgeEffect: uData.appliedBadgeEffect || '',
            appliedBadgeColor: uData.appliedBadgeColor || '',
          });
        }

        groups.push({
          tournamentId,
          tournamentName: namesMap[tournamentId] || tournamentId,
          accusedList,
          totalReportCount: totalCount,
          status: groupResolved ? 'resolved' : 'pending',
        });
      }

      setReportGroups(groups);
    } catch (err) {
      console.error('Error fetching reports:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  useEffect(() => {
    const suspRef = ref(db, 'suspiciousActivity/blacklistedNumberUsage');
    const unsub = onValue(
      suspRef,
      (snap) => {
        if (snap.exists() && snap.val() && typeof snap.val() === 'object') {
          const items = Object.entries(snap.val())
            .filter(([, v]: [string, any]) => Boolean(v && typeof v === 'object' && v.violationType !== 'duplicate'))
            .map(([id, v]: [string, any]) => ({
              id,
              ...v,
            })) as BlacklistedNumberUsageRecord[];
          items.sort((a, b) => (b.attemptedAt || 0) - (a.attemptedAt || 0));
          setSuspiciousUsageList(items);
        } else {
          setSuspiciousUsageList([]);
        }
        setSuspiciousLoading(false);
      },
      (err) => {
        console.error('Error subscribing to suspicious activity:', err);
        setSuspiciousLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let rawUsers: Record<string, any> = {};
    let rawBlacklisted: Record<string, BlacklistedNumberRecord> = {};

    const rebuildBannedAccounts = () => {
      const map = new Map<string, BannedAccountEntry>();

      Object.entries(rawUsers).forEach(([uid, u]) => {
        if (!u || typeof u !== 'object') return;
        if (!isBanActive(u)) return;
        map.set(uid, {
          uid,
          displayName: u.displayName || 'Player',
          email: u.email || '',
          photoURL: u.photoURL,
          mobileNumber: u.mobileNumber || '',
          mobileVerified: Boolean(u.mobileVerified),
          banType: u.banType || 'permanent',
          blockUntil: u.blockUntil ?? null,
          blockReason: u.blockReason || '',
          blockedAt: typeof u.blockedAt === 'number' ? u.blockedAt : 0,
          isDeletedProfile: false,
        });
      });

      // Include deleted banned accounts whose phone number remains blacklisted
      Object.values(rawBlacklisted).forEach((bl) => {
        if (!bl || typeof bl !== 'object' || !bl.uid) return;
        const existing = map.get(bl.uid);
        if (existing) {
          if (!existing.mobileNumber && bl.phone) {
            existing.mobileNumber = bl.phone;
          }
        } else if (!rawUsers[bl.uid]) {
          map.set(bl.uid, {
            uid: bl.uid,
            displayName: bl.displayName || 'Deleted Player',
            email: bl.email || '',
            photoURL: bl.photoURL,
            mobileNumber: bl.phone || '',
            mobileVerified: true,
            banType: bl.banType || 'permanent',
            blockUntil: null,
            blockReason: bl.blockReason || '',
            blockedAt: typeof bl.bannedAt === 'number' ? bl.bannedAt : 0,
            isDeletedProfile: true,
          });
        }
      });

      const list = Array.from(map.values());
      list.sort((a, b) => (b.blockedAt || 0) - (a.blockedAt || 0));
      setBannedAccounts(list);
      setBannedLoading(false);
    };

    const unsubUsers = onValue(
      ref(db, 'users'),
      (snap) => {
        rawUsers = snap.exists() && snap.val() ? snap.val() : {};
        rebuildBannedAccounts();
      },
      () => setBannedLoading(false)
    );

    const unsubBl = onValue(
      ref(db, 'blacklistedNumbers'),
      (snap) => {
        rawBlacklisted = snap.exists() && snap.val() ? snap.val() : {};
        rebuildBannedAccounts();
      },
      () => setBannedLoading(false)
    );

    return () => {
      unsubUsers();
      unsubBl();
    };
  }, []);

  const handleMarkSuspiciousReviewed = async (recordId: string) => {
    setActingSuspiciousId(recordId);
    try {
      await update(ref(db, `suspiciousActivity/blacklistedNumberUsage/${recordId}`), {
        status: 'reviewed',
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to update status: ' + err.message });
    } finally {
      setActingSuspiciousId(null);
    }
  };

  const handleDeleteSuspiciousRecord = async (recordId: string) => {
    if (!confirm('Remove this suspicious activity log entry?')) return;
    setActingSuspiciousId(recordId);
    try {
      await remove(ref(db, `suspiciousActivity/blacklistedNumberUsage/${recordId}`));
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to remove log: ' + err.message });
    } finally {
      setActingSuspiciousId(null);
    }
  };

  const handleBanSuspiciousAccount = async (record: BlacklistedNumberUsageRecord) => {
    const targetUid = record.attemptingUser?.uid;
    if (!targetUid) return;
    if (
      !confirm(
        `Ban account "${record.attemptingUser.displayName || targetUid}" for attempting to verify with blacklisted number ${record.suspiciousNumber}?`
      )
    ) {
      return;
    }
    setActingSuspiciousId(record.id);
    setFeedback(null);
    try {
      const reason = `Anti-Spam violation: attempted verification with blacklisted mobile number (${record.suspiciousNumber}) linked to banned account ${record.associatedBannedAccount.displayName || record.associatedBannedAccount.uid}.`;
      const userSnap = await get(ref(db, `users/${targetUid}`));
      const userData = userSnap.exists() ? userSnap.val() : {};

      await update(ref(db, `users/${targetUid}`), {
        status: 'blocked',
        banType: 'permanent',
        blockUntil: null,
        blockReason: reason,
        blockedAt: serverTimestamp(),
      });

      await syncUserBanBlacklist(
        db,
        {
          uid: targetUid,
          displayName: userData.displayName || record.attemptingUser.displayName,
          email: userData.email || record.attemptingUser.email,
          gameUid: userData.gameUid || record.attemptingUser.gameUid,
          photoURL: userData.photoURL || record.attemptingUser.photoURL,
          mobileNumber: userData.mobileNumber || record.attemptingUser.currentMobileNumber || undefined,
        },
        true,
        { banType: 'permanent', blockReason: reason, blockedAt: Date.now() }
      );

      const notifKey = push(ref(db, `users/${targetUid}/notifications`)).key;
      if (notifKey) {
        await set(ref(db, `users/${targetUid}/notifications/${notifKey}`), {
          title: 'Account Permanently Blocked',
          message: reason,
          timestamp: serverTimestamp(),
        });
      }

      await update(ref(db, `suspiciousActivity/blacklistedNumberUsage/${record.id}`), {
        status: 'reviewed',
      });

      setFeedback({
        status: 'success',
        text: `Banned account ${record.attemptingUser.displayName || targetUid} and marked suspicious log as reviewed.`,
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to ban account: ' + err.message });
    } finally {
      setActingSuspiciousId(null);
    }
  };

  const handleSendReply = async (accused: AccusedPlayer) => {
    if (!canReply || !selectedGroup) return;
    const type = replyType[accused.uid] || 'banned';
    setFeedback(null);
    setSubmittingReply((prev) => ({ ...prev, [accused.uid]: true }));
    try {
      const updates: any = {};
      let notifTitle = '';
      let notifMsg = '';

      for (const r of accused.reports) {
        if (type === 'banned') {
          notifTitle = 'Dispute Resolved: Cheater Banned';
          notifMsg = `Dear ${r.reporterName}, the player ${accused.accusedPlayerName} (${accused.uid}) you reported has been Banned. The match entry fees may be refunded within 24 hours.`;
        } else {
          notifTitle = 'Dispute Resolved: Insufficient Evidence';
          notifMsg = `Dear ${r.reporterName}, your report against ${accused.accusedPlayerName} has been dismissed due to insufficient evidence.`;
        }

        const newNotifKey = push(ref(db, `users/${r.reporterUid}/notifications`)).key;
        updates[`users/${r.reporterUid}/notifications/${newNotifKey}`] = {
          title: notifTitle,
          message: notifMsg,
          timestamp: serverTimestamp(),
        };
      }

      updates[`reports/${selectedGroup.tournamentId}/${accused.uid}/replySent`] = true;

      await update(ref(db), updates);
      setFeedback({ status: 'success', text: 'Replies dispatched to all reporters.' });

      accused.replySent = true;
      setReportGroups([...reportGroups]);
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to send reply: ' + err.message });
    } finally {
      setSubmittingReply((prev) => ({ ...prev, [accused.uid]: false }));
    }
  };

  const handleResolveDirect = async (accusedUid: string) => {
    if (!canResolve || !selectedGroup) return;
    if (!confirm('Mark this dispute resolved without making refunds?')) return;

    setResolvingUid(accusedUid);
    setFeedback(null);
    try {
      await update(ref(db, `reports/${selectedGroup.tournamentId}/${accusedUid}`), {
        status: 'resolved',
      });
      setFeedback({ status: 'success', text: 'Report marked as resolved.' });
      fetchReports();
      setSelectedGroup(null);
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Resolve failed: ' + err.message });
    } finally {
      setResolvingUid(null);
    }
  };

  const handleRefundMatch = async (accusedUid: string) => {
    if (!canRefund || !selectedGroup) return;
    if (
      !confirm(
        'Are you sure you want to refund entry fees to all players in this match and deduct winner payouts? This action is irreversible.'
      )
    ) {
      return;
    }

    setRefunding(true);
    setFeedback(null);
    try {
      const tSnap = await get(ref(db, `tournaments/${selectedGroup.tournamentId}`));
      if (!tSnap.exists()) throw new Error('Tournament details not found.');

      const tournament = tSnap.val();
      if (tournament.status === 'refunded') {
        throw new Error('This match has already been cancelled/refunded.');
      }

      const entryFee = tournament.entryFee || 0;
      const registeredPlayers = Object.keys(tournament.registeredPlayers || {});
      const fullResults = tournament.fullResults || [];

      if (registeredPlayers.length === 0) throw new Error('No registered players found.');

      const allUids = new Set<string>([
        ...registeredPlayers,
        ...fullResults.map((r: any) => r.uid).filter(Boolean),
      ]);
      const userPromises = Array.from(allUids).map((uid) => get(ref(db, `users/${uid}`)));
      const userSnaps = await Promise.all(userPromises);
      const allUsersData: Record<string, any> = {};
      userSnaps.forEach((snap) => {
        if (snap.exists()) allUsersData[snap.key!] = snap.val();
      });

      const updates: Record<string, any> = {};

      for (const uid of registeredPlayers) {
        const userProfile = allUsersData[uid];
        if (!userProfile || uid === accusedUid) continue;

        const regInfo = tournament.registeredPlayers?.[uid] || {};
        const refundAmt = regInfo.amountPaid !== undefined ? regInfo.amountPaid : entryFee;

        if (refundAmt > 0) {
          const newBal = (userProfile.balance || 0) + refundAmt;
          updates[`users/${uid}/balance`] = newBal;

          const txKey = push(ref(db, `transactions/${uid}`)).key;
          updates[`transactions/${uid}/${txKey}`] = {
            type: 'refund',
            amount: refundAmt,
            description: `Refund: ${tournament.name || 'Match'}`,
            timestamp: serverTimestamp(),
            balanceAfter: newBal,
            tournamentId: selectedGroup.tournamentId,
          };

          const notifKey = push(ref(db, `users/${uid}/notifications`)).key;
          updates[`users/${uid}/notifications/${notifKey}`] = {
            title: 'Match Refunded',
            message: `Entry fee of ₹${refundAmt} refunded for '${tournament.name || 'Match'}' due to a fair play violation.`,
            timestamp: serverTimestamp(),
          };
        }
      }

      for (const res of fullResults) {
        const userProfile = allUsersData[res.uid];
        if (!userProfile || res.winnings <= 0) continue;

        const currentBal = updates[`users/${res.uid}/balance`] ?? userProfile.balance;
        const currentWin = userProfile.winningCash || 0;

        const newBal = currentBal - res.winnings;
        const newWin = Math.max(0, currentWin - res.winnings);

        updates[`users/${res.uid}/balance`] = newBal;
        updates[`users/${res.uid}/winningCash`] = newWin;

        const txKey = push(ref(db, `transactions/${res.uid}`)).key;
        updates[`transactions/${res.uid}/${txKey}`] = {
          type: 'winnings_deducted',
          amount: -res.winnings,
          description: `Winnings Deducted: ${tournament.name || 'Match'}`,
          timestamp: serverTimestamp(),
          balanceAfter: newBal,
          tournamentId: selectedGroup.tournamentId,
        };
      }

      updates[`tournaments/${selectedGroup.tournamentId}/status`] = 'refunded';
      updates[`reports/${selectedGroup.tournamentId}/${accusedUid}/status`] = 'resolved';

      await update(ref(db), updates);

      const logRef = push(ref(db, 'adminLogs'));
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      await update(ref(db), {
        [`adminLogs/${logRef.key}`]: {
          actor: loggedInStaff?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaff ? 'staff' : 'admin',
          event: 'refund_dispute',
          description: `Refunded match and reversed winnings for tournament ${selectedGroup.tournamentId} (accused: ${accusedUid})`,
          tournamentId: selectedGroup.tournamentId,
          critical: true,
          timestamp: Date.now(),
        },
      }).catch(() => {});

      setFeedback({
        status: 'success',
        text: 'Refund and winnings rollback completed successfully.',
      });
      fetchReports();
      setSelectedGroup(null);
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Refund failed: ' + err.message });
    } finally {
      setRefunding(false);
    }
  };

  const filteredGroups = reportGroups.filter((g) => g.status === filterStatus);
  const openSuspiciousCount = suspiciousUsageList.filter((item) => item.status !== 'reviewed').length;

  return (
    <div className="space-y-6">
      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {!selectedGroup && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            selectedKey={activeReportTab}
            onSelectionChange={(k) =>
              setActiveReportTab(String(k) as 'disputes' | 'suspicious' | 'banned')
            }
          >
            <Tabs.ListContainer>
              <Tabs.List aria-label="Reports sections">
                <Tabs.Tab id="disputes">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Flag size={14} />
                    Match Disputes
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
                <Tabs.Tab id="suspicious">
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <ShieldAlert size={14} />
                    Suspicious Activity
                    {openSuspiciousCount > 0 && (
                      <Chip size="sm" color="danger" variant="soft">
                        {openSuspiciousCount}
                      </Chip>
                    )}
                  </span>
                  <Tabs.Indicator />
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
          </Tabs>

          <Button
            size="sm"
            variant={activeReportTab === 'banned' ? 'danger' : 'danger-soft'}
            onPress={() => setActiveReportTab('banned')}
          >
            <Ban size={14} />
            Banned Accounts
            <Chip size="sm" variant="soft" color="danger">
              {bannedAccounts.length}
            </Chip>
          </Button>
        </div>
      )}

      {!selectedGroup && activeReportTab === 'banned' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
                <Ban size={20} className="text-danger" />
                Banned Accounts &amp; Blacklisted Numbers
              </h1>
              <p className="text-sm text-muted">
                Inspect suspended accounts and their registered/blacklisted mobile numbers. Deleted
                banned accounts remain blacklisted automatically.
              </p>
            </div>
            <Chip color="danger" variant="soft">
              {bannedAccounts.length} Accounts
            </Chip>
          </div>

          {bannedLoading ? (
            <Skeleton className="h-72 rounded-2xl" />
          ) : (
            <Card>
              <Card.Content className="p-0 sm:p-2">
                <Table variant="secondary">
                  <Table.ScrollContainer>
                    <Table.Content aria-label="Banned accounts table">
                      <Table.Header>
                        <Table.Column isRowHeader>Player</Table.Column>
                        <Table.Column>Mobile Number</Table.Column>
                        <Table.Column>Ban Status</Table.Column>
                        <Table.Column>Reason</Table.Column>
                        <Table.Column className="text-right">Action</Table.Column>
                      </Table.Header>
                      <Table.Body
                        renderEmptyState={() => (
                          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                            <ShieldCheck size={32} className="text-success" />
                            <p className="text-sm">No banned accounts found.</p>
                          </div>
                        )}
                      >
                        {bannedAccounts.map((acc) => {
                          const isTemp = isTemporaryBanActive({
                            status: 'blocked',
                            banType: acc.banType,
                            blockUntil: acc.blockUntil,
                          });
                          return (
                            <Table.Row key={acc.uid}>
                              <Table.Cell>
                                <div className="flex items-center gap-2.5">
                                  <Avatar size="sm">
                                    <Avatar.Image
                                      src={
                                        acc.photoURL ||
                                        getRandomLibraryAvatar(
                                          libraryAvatars,
                                          `banned-acc-${acc.uid}`,
                                          acc.displayName
                                        )
                                      }
                                      alt={acc.displayName}
                                    />
                                    <Avatar.Fallback>
                                      {(acc.displayName || 'P').slice(0, 2).toUpperCase()}
                                    </Avatar.Fallback>
                                  </Avatar>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                                      <span className="truncate">{acc.displayName}</span>
                                      {acc.isDeletedProfile && (
                                        <Chip size="sm" variant="soft" color="default">
                                          Deleted
                                        </Chip>
                                      )}
                                    </div>
                                    <div className="truncate text-xs text-muted">
                                      {acc.email || acc.uid}
                                    </div>
                                  </div>
                                </div>
                              </Table.Cell>
                              <Table.Cell>
                                {acc.mobileNumber ? (
                                  <Chip size="sm" color="danger" variant="soft" className="font-mono">
                                    <Phone size={11} />
                                    {acc.mobileNumber}
                                  </Chip>
                                ) : (
                                  <span className="text-xs text-muted">No mobile on file</span>
                                )}
                              </Table.Cell>
                              <Table.Cell>
                                <div className="space-y-0.5">
                                  <Chip
                                    size="sm"
                                    color={isTemp ? 'warning' : 'danger'}
                                    variant="soft"
                                  >
                                    {isTemp ? 'TEMP BAN' : 'PERMANENT'}
                                  </Chip>
                                  {isTemp && typeof acc.blockUntil === 'number' && (
                                    <div className="font-mono text-[11px] text-warning tabular-nums">
                                      {formatBanCountdown(acc.blockUntil)}
                                    </div>
                                  )}
                                </div>
                              </Table.Cell>
                              <Table.Cell className="max-w-xs text-xs text-muted">
                                {acc.blockReason || 'N/A'}
                              </Table.Cell>
                              <Table.Cell className="text-right">
                                {acc.isDeletedProfile ? (
                                  <Chip size="sm" variant="soft" color="warning">
                                    Number Kept Blacklisted
                                  </Chip>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onPress={() => onManageUser?.(acc.uid)}
                                  >
                                    <UserCog size={14} />
                                    Manage
                                    <ExternalLink size={12} />
                                  </Button>
                                )}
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
        </div>
      ) : !selectedGroup && activeReportTab === 'suspicious' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
                <PhoneOff size={20} className="text-danger" />
                Suspicious Activity &mdash; Blacklisted Number Usage
              </h1>
              <p className="text-sm text-muted">
                Accounts that attempted to verify using a mobile number blacklisted from a banned
                player account.
              </p>
            </div>
            <Chip color={openSuspiciousCount > 0 ? 'danger' : 'success'} variant="soft">
              {openSuspiciousCount} Open Alerts
            </Chip>
          </div>

          {suspiciousLoading ? (
            <Skeleton className="h-72 rounded-2xl" />
          ) : suspiciousUsageList.length === 0 ? (
            <Card>
              <Card.Content className="flex flex-col items-center justify-center gap-2 py-14 text-center text-muted">
                <ShieldCheck size={34} className="text-success" />
                <p className="text-sm font-medium text-foreground">No suspicious number activity</p>
                <p className="max-w-md text-xs text-muted">
                  Whenever a player tries to verify an account with a blacklisted mobile number,
                  both the attempting account and the linked banned account will appear here.
                </p>
              </Card.Content>
            </Card>
          ) : (
            <div className="space-y-4">
              {suspiciousUsageList.map((entry) => {
                const isReviewed = entry.status === 'reviewed';
                const acting = actingSuspiciousId === entry.id;
                return (
                  <Card key={entry.id}>
                    <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Chip
                          color={entry.violationType === 'duplicate' ? 'warning' : 'danger'}
                          variant="soft"
                          size="sm"
                        >
                          <PhoneOff size={12} />
                          {entry.violationType === 'duplicate'
                            ? `Duplicate Number: ${entry.suspiciousNumber}`
                            : `Blacklisted Number: ${entry.suspiciousNumber}`}
                        </Chip>
                        <Chip color="default" variant="soft" size="sm">
                          Method: {(entry.attemptedMethod || 'sms').toUpperCase()}
                        </Chip>
                        <span className="text-xs text-muted">
                          {entry.attemptedAt
                            ? new Date(entry.attemptedAt).toLocaleString(undefined, {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : 'N/A'}
                        </span>
                      </div>

                      <Chip
                        color={isReviewed ? 'success' : 'warning'}
                        variant="soft"
                        size="sm"
                      >
                        {isReviewed ? 'REVIEWED' : 'OPEN ALERT'}
                      </Chip>
                    </Card.Header>

                    <Card.Content className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {/* Attempting User Account Details */}
                        <Card variant="secondary">
                          <Card.Header>
                            <Card.Title className="text-xs tracking-wider text-warning uppercase">
                              Attempting Account Details
                            </Card.Title>
                          </Card.Header>
                          <Card.Content className="space-y-2 text-xs">
                            <div className="flex items-center gap-2.5 pb-1">
                              <Avatar size="sm">
                                <Avatar.Image
                                  src={
                                    entry.attemptingUser?.photoURL ||
                                    getRandomLibraryAvatar(
                                      libraryAvatars,
                                      `susp-try-${entry.attemptingUser?.uid}`,
                                      entry.attemptingUser?.displayName
                                    )
                                  }
                                  alt={entry.attemptingUser?.displayName || 'User'}
                                />
                                <Avatar.Fallback>
                                  {(entry.attemptingUser?.displayName || 'U')
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </Avatar.Fallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-foreground">
                                  {entry.attemptingUser?.displayName || 'Player'}
                                </div>
                                <div className="truncate text-[11px] text-muted">
                                  {entry.attemptingUser?.email || 'No email'}
                                </div>
                              </div>
                            </div>

                            <Separator />

                            <div className="flex justify-between gap-2">
                              <span className="text-muted">Account UID</span>
                              <span className="truncate font-mono text-foreground">
                                {entry.attemptingUser?.uid}
                              </span>
                            </div>
                            {entry.attemptingUser?.gameUid && (
                              <div className="flex justify-between gap-2">
                                <span className="text-muted">Game UID</span>
                                <span className="font-mono text-foreground">
                                  {entry.attemptingUser.gameUid}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between gap-2">
                              <span className="text-muted">New / Current Mobile</span>
                              <span className="font-mono text-foreground">
                                {entry.attemptingUser?.currentMobileNumber || 'None'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted">Entered Suspicious No.</span>
                              <span className="font-mono font-semibold text-danger">
                                {entry.suspiciousNumber}
                              </span>
                            </div>
                          </Card.Content>
                        </Card>

                        {/* Linked Associated Account Details */}
                        <Card variant="secondary">
                          <Card.Header>
                            <Card.Title className="text-xs tracking-wider text-danger uppercase">
                              {entry.violationType === 'duplicate'
                                ? 'Existing Linked Account'
                                : 'Blacklisted Number Associated Account'}
                            </Card.Title>
                          </Card.Header>
                          <Card.Content className="space-y-2 text-xs">
                            <div className="flex items-center gap-2.5 pb-1">
                              <Avatar size="sm">
                                <Avatar.Image
                                  src={
                                    entry.associatedBannedAccount?.photoURL ||
                                    getRandomLibraryAvatar(
                                      libraryAvatars,
                                      `susp-ban-${entry.associatedBannedAccount?.uid}`,
                                      entry.associatedBannedAccount?.displayName
                                    )
                                  }
                                  alt={entry.associatedBannedAccount?.displayName || 'Banned'}
                                />
                                <Avatar.Fallback>
                                  {(entry.associatedBannedAccount?.displayName || 'B')
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </Avatar.Fallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-foreground">
                                  {entry.associatedBannedAccount?.displayName || 'Banned Account'}
                                </div>
                                <div className="truncate text-[11px] text-muted">
                                  {entry.associatedBannedAccount?.email || 'No email'}
                                </div>
                              </div>
                            </div>

                            <Separator />

                            <div className="flex justify-between gap-2">
                              <span className="text-muted">Associated UID</span>
                              <span className="truncate font-mono text-foreground">
                                {entry.associatedBannedAccount?.uid}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted">Account Status</span>
                              <span className="font-semibold uppercase text-danger">
                                {entry.associatedBannedAccount?.banType || 'permanent'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-muted">Note / Reason</span>
                              <span className="text-right text-foreground">
                                {entry.associatedBannedAccount?.blockReason || 'N/A'}
                              </span>
                            </div>
                          </Card.Content>
                        </Card>
                      </div>

                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="danger"
                          isDisabled={acting}
                          onPress={() => handleBanSuspiciousAccount(entry)}
                        >
                          <Ban size={14} />
                          {acting ? 'Working...' : 'Ban Attempting Account'}
                        </Button>
                        {!isReviewed && (
                          <Button
                            size="sm"
                            variant="secondary"
                            isDisabled={acting}
                            onPress={() => handleMarkSuspiciousReviewed(entry.id)}
                          >
                            <CheckCircle2 size={14} />
                            Mark Reviewed
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger-soft"
                          isDisabled={acting}
                          onPress={() => handleDeleteSuspiciousRecord(entry.id)}
                        >
                          <Trash2 size={14} />
                          Remove Log
                        </Button>
                      </div>
                    </Card.Content>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : selectedGroup ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" onPress={() => setSelectedGroup(null)}>
              <ArrowLeft size={15} />
              Back to List
            </Button>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Dispute Details: {selectedGroup.tournamentName}
              </h1>
              <p className="text-xs text-muted">
                Review filed evidence, dispatch replies, or execute a full match refund.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            {selectedGroup.accusedList.map((accused) => {
              const isResolved = accused.status === 'resolved';
              return (
                <Card key={accused.uid}>
                  <Card.Header className="flex flex-row flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar size="md">
                        <Avatar.Image
                          src={
                            accused.photoURL ||
                            getRandomLibraryAvatar(
                              libraryAvatars,
                              `admin-report-${accused.uid}`,
                              accused.username || accused.accusedPlayerName
                            )
                          }
                          alt={accused.accusedPlayerName}
                        />
                        <Avatar.Fallback>
                          {(accused.username || accused.accusedPlayerName || 'P')
                            .slice(0, 2)
                            .toUpperCase()}
                        </Avatar.Fallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Card.Title className="truncate">
                            {accused.username || accused.accusedPlayerName}
                          </Card.Title>
                          {accused.appliedBadgeUrl && (
                            <span
                              className="badge-sweep-wrap relative inline-block h-[18px] w-[18px] shrink-0"
                              data-effect={accused.appliedBadgeEffect || 'light-sweep'}
                              style={{
                                ['--badge-color' as any]: hexToRgbStr(
                                  accused.appliedBadgeColor || '#FFFFFF'
                                ),
                              }}
                            >
                              <img
                                src={accused.appliedBadgeUrl}
                                alt="Badge"
                                className="h-[18px] w-[18px] object-contain"
                              />
                            </span>
                          )}
                        </div>
                        <Card.Description className="font-mono text-xs">
                          UID: {accused.uid} · IGN: {accused.accusedPlayerName}
                        </Card.Description>
                      </div>
                    </div>

                    <Chip color={isResolved ? 'success' : 'warning'} variant="soft" size="sm">
                      {accused.status.toUpperCase()}
                    </Chip>
                  </Card.Header>

                  <Card.Content className="space-y-5">
                    <div className="space-y-3">
                      <h2 className="text-sm font-semibold text-accent">
                        Filed Complaints ({accused.reports.length})
                      </h2>
                      <div className="space-y-3">
                        {accused.reports.map((r, i) => (
                          <Card key={i} variant="secondary">
                            <Card.Content className="space-y-2.5 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-warning">
                                  Filed by: {r.reporterName}
                                </span>
                                <Chip variant="soft" size="sm">
                                  {r.reportType}
                                </Chip>
                              </div>

                              {r.accusedTeammateUsername && (
                                <Alert status="danger">
                                  <Alert.Indicator />
                                  <Alert.Content>
                                    <Alert.Description>
                                      <strong>Cheater Target:</strong> {r.accusedTeammateUsername}{' '}
                                      (UID: {r.accusedTeammateGameUid})
                                    </Alert.Description>
                                  </Alert.Content>
                                </Alert>
                              )}

                              <p className="text-sm text-muted">
                                {r.description || 'No description provided.'}
                              </p>

                              {r.imageUrl && (
                                <div className="space-y-1.5">
                                  <span className="block text-xs text-muted">
                                    Attached Evidence (click to expand):
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setLightboxUrl(r.imageUrl!)}
                                    className="cursor-zoom-in overflow-hidden rounded-xl bg-surface p-1 transition-opacity hover:opacity-90"
                                  >
                                    <img
                                      src={r.imageUrl}
                                      alt="Evidence"
                                      className="h-24 w-auto rounded-lg object-cover"
                                    />
                                  </button>
                                </div>
                              )}
                            </Card.Content>
                          </Card>
                        ))}
                      </div>
                    </div>

                    {!isResolved && (
                      <Card variant="secondary">
                        <Card.Header>
                          <Card.Title className="flex items-center gap-2 text-sm text-danger">
                            <ShieldOff size={15} />
                            Admin Resolution Center
                          </Card.Title>
                        </Card.Header>
                        <Card.Content>
                          <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-12">
                            {canReply && (
                              <>
                                <div className="lg:col-span-5">
                                  <Select
                                    variant="secondary"
                                    isDisabled={accused.replySent}
                                    selectedKey={replyType[accused.uid] || 'banned'}
                                    onSelectionChange={(k) =>
                                      k &&
                                      setReplyType((prev) => ({
                                        ...prev,
                                        [accused.uid]: String(k) as 'banned' | 'insufficient',
                                      }))
                                    }
                                    fullWidth
                                  >
                                    <Label>Dispatch Reply Message Template</Label>
                                    <Select.Trigger>
                                      <Select.Value />
                                      <Select.Indicator />
                                    </Select.Trigger>
                                    <Select.Popover>
                                      <ListBox>
                                        <ListBox.Item
                                          id="banned"
                                          textValue="Cheating Confirmed (Banned & Refund pending)"
                                        >
                                          Cheating Confirmed (Banned &amp; Refund pending)
                                        </ListBox.Item>
                                        <ListBox.Item
                                          id="insufficient"
                                          textValue="Insufficient Evidence (Case dismissed)"
                                        >
                                          Insufficient Evidence (Case dismissed)
                                        </ListBox.Item>
                                      </ListBox>
                                    </Select.Popover>
                                  </Select>
                                </div>

                                <div className="lg:col-span-3">
                                  <Button
                                    variant="primary"
                                    fullWidth
                                    onPress={() => handleSendReply(accused)}
                                    isDisabled={accused.replySent || submittingReply[accused.uid]}
                                  >
                                    {submittingReply[accused.uid] ? (
                                      <Spinner size="sm" color="current" />
                                    ) : (
                                      <Send size={14} />
                                    )}
                                    {submittingReply[accused.uid]
                                      ? 'Sending...'
                                      : accused.replySent
                                        ? 'Replies Sent'
                                        : 'Send Replies'}
                                  </Button>
                                </div>
                              </>
                            )}

                            {canResolve && (
                              <div className="lg:col-span-2">
                                <Button
                                  variant="secondary"
                                  fullWidth
                                  onPress={() => handleResolveDirect(accused.uid)}
                                  isDisabled={resolvingUid === accused.uid}
                                >
                                  {resolvingUid === accused.uid ? 'Resolving...' : 'Resolve Case'}
                                </Button>
                              </div>
                            )}

                            {canRefund && (
                              <div className="lg:col-span-2">
                                <Button
                                  variant="danger"
                                  fullWidth
                                  onPress={() => handleRefundMatch(accused.uid)}
                                  isDisabled={refunding}
                                >
                                  {refunding ? 'Refunding...' : 'Refund Match'}
                                </Button>
                              </div>
                            )}
                          </div>
                        </Card.Content>
                      </Card>
                    )}
                  </Card.Content>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Player Disputes &amp; Reports
              </h1>
              <p className="text-sm text-muted">
                Inspect match cheating complaints and manage dispute refunds.
              </p>
            </div>

            <div className="w-48">
              <Select
                variant="secondary"
                aria-label="Filter disputes by status"
                selectedKey={filterStatus}
                onSelectionChange={(k) =>
                  k && setFilterStatus(String(k) as 'pending' | 'resolved')
                }
                fullWidth
              >
                <Select.Trigger>
                  <Select.Value />
                  <Select.Indicator />
                </Select.Trigger>
                <Select.Popover>
                  <ListBox>
                    <ListBox.Item id="pending" textValue="Pending Cases">
                      Pending Cases
                    </ListBox.Item>
                    <ListBox.Item id="resolved" textValue="Resolved Cases">
                      Resolved Cases
                    </ListBox.Item>
                  </ListBox>
                </Select.Popover>
              </Select>
            </div>
          </div>

          {loading ? (
            <Skeleton className="h-72 rounded-2xl" />
          ) : (
            <Card>
              <Card.Content className="p-0 sm:p-2">
                <Table variant="secondary">
                  <Table.ScrollContainer>
                    <Table.Content aria-label="Tournament disputes table">
                      <Table.Header>
                        <Table.Column isRowHeader>Match Name</Table.Column>
                        <Table.Column className="text-center">Active Complaints</Table.Column>
                        <Table.Column>Group Status</Table.Column>
                        <Table.Column className="text-right">Actions</Table.Column>
                      </Table.Header>
                      <Table.Body
                        renderEmptyState={() => (
                          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                            <ShieldCheck size={32} className="text-success" />
                            <p className="text-sm">
                              No {filterStatus} disputes found. Clean records!
                            </p>
                          </div>
                        )}
                      >
                        {filteredGroups.map((g) => (
                          <Table.Row key={g.tournamentId}>
                            <Table.Cell className="font-medium text-foreground">
                              {g.tournamentName}
                            </Table.Cell>
                            <Table.Cell className="text-center">
                              <Chip color="warning" variant="soft" size="sm">
                                <Flag size={12} />
                                {g.totalReportCount} Reports
                              </Chip>
                            </Table.Cell>
                            <Table.Cell>
                              <Chip
                                color={g.status === 'resolved' ? 'success' : 'warning'}
                                variant="soft"
                                size="sm"
                              >
                                {g.status.toUpperCase()}
                              </Chip>
                            </Table.Cell>
                            <Table.Cell className="text-right">
                              <Button
                                variant="secondary"
                                size="sm"
                                onPress={() => setSelectedGroup(g)}
                              >
                                <Search size={14} />
                                Inspect Details
                              </Button>
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              </Card.Content>
            </Card>
          )}
        </div>
      )}

      <Modal
        isOpen={Boolean(lightboxUrl)}
        onOpenChange={(open) => !open && setLightboxUrl(null)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-3xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>Submitted Evidence</Modal.Heading>
              </Modal.Header>
              <Modal.Body className="flex items-center justify-center">
                {lightboxUrl && (
                  <img
                    src={lightboxUrl}
                    alt="Evidence Fullscreen"
                    className="max-h-[75vh] w-auto rounded-xl object-contain"
                  />
                )}
              </Modal.Body>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminReports;
