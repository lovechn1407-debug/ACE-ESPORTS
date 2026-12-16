import React, { useEffect, useState } from 'react';
import { ref, get, set, update, remove, runTransaction, push, serverTimestamp } from 'firebase/database';
import { auth, db } from '../../firebase';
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
  SearchField,
  Select,
  Separator,
  Skeleton,
  Spinner,
  Table,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  ArrowLeftRight,
  Clock,
  Lock,
  Settings2,
  ShieldAlert,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { formatBanCountdown, isBanActive, isTemporaryBanActive } from '../../utils/banStatus';
import { syncUserBanBlacklist, removeVerifiedNumberIndex } from '../../utils/antiSpam';
import { getRandomLibraryAvatar, useImageLibraryAvatars } from '../../utils/avatarLibrary';
import FramedAvatar from '../common/FramedAvatar';

interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  balance: number;
  winningCash: number;
  bonusCash: number;
  totalEarnings?: number;
  referralCode?: string;
  referredBy?: string;
  status?: 'active' | 'blocked' | 'deleted';
  banType?: 'permanent' | 'temporary';
  blockUntil?: number | null;
  blockReason?: string;
  blockedAt?: number;
  createdAt?: number;
  totalMatches?: number;
  wonMatches?: number;
  photoURL?: string;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
  appliedFrameUrl?: string;
  appliedFrameEffect?: string;
  appliedFrameColor?: string;
  mobileNumber?: string;
  mobileVerified?: boolean;
  mobileVerifiedAt?: number;
}

const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

interface AdminUsersProps {
  initialSelectedUid?: string | null;
  onClearInitialSelectedUid?: () => void;
}

const AdminUsers: React.FC<AdminUsersProps> = ({
  initialSelectedUid,
  onClearInitialSelectedUid,
}) => {
  const { canControl } = useAdminPermissions();
  const canViewDetails = canControl('users', 'viewDetails');
  const canAdjustBalance = canControl('users', 'adjustBalance');
  const canBlock = canControl('users', 'block');
  const canDelete = canControl('users', 'delete');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const libraryAvatars = useImageLibraryAvatars();
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [adjustType, setAdjustType] = useState<'credit' | 'debit'>('credit');
  const [walletType, setWalletType] = useState<'balance' | 'winningCash' | 'bonusCash'>('balance');
  const [adjustAmt, setAdjustAmt] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustMsg, setAdjustMsg] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'danger' } | null>(null);

  const [showBlockModal, setShowBlockModal] = useState(false);
  const [banTypeInput, setBanTypeInput] = useState<'permanent' | 'temporary'>('permanent');
  const [banDaysInput, setBanDaysInput] = useState('1');
  const [banHoursInput, setBanHoursInput] = useState('0');
  const [banMinutesInput, setBanMinutesInput] = useState('0');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [blockModalErr, setBlockModalErr] = useState('');
  const [blockSubmitting, setBlockSubmitting] = useState(false);

  const getTempBanDurationMs = () => {
    const days = Math.max(0, parseInt(banDaysInput, 10) || 0);
    const hours = Math.max(0, parseInt(banHoursInput, 10) || 0);
    const minutes = Math.max(0, parseInt(banMinutesInput, 10) || 0);
    return ((days * 24 + hours) * 60 + minutes) * 60 * 1000;
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'users'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val()).map(([uid, val]: any) => ({
          uid,
          ...val,
        }));
        setUsers(list);
      } else {
        setUsers([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    if (!initialSelectedUid || loading || users.length === 0) return;
    const target = users.find((u) => u.uid === initialSelectedUid);
    if (target && canViewDetails) {
      setSelectedUser(target);
      setAdjustAmt('');
      setAdjustNote('');
      setAdjustMsg(null);
      setShowModal(true);
    }
    onClearInitialSelectedUid?.();
  }, [initialSelectedUid, loading, users, canViewDetails, onClearInitialSelectedUid]);

  const handleOpenDetails = (user: UserProfile) => {
    if (!canViewDetails) return;
    setSelectedUser(user);
    setAdjustAmt('');
    setAdjustNote('');
    setAdjustMsg(null);
    setShowModal(true);
  };

  const handleToggleBlock = async () => {
    if (!canBlock || !selectedUser) return;
    const isCurrentlyBlocked = isBanActive(selectedUser);

    if (!isCurrentlyBlocked) {
      setBanTypeInput('permanent');
      setBanDaysInput('1');
      setBanHoursInput('0');
      setBanMinutesInput('0');
      setBlockReasonInput('');
      setBlockModalErr('');
      setShowBlockModal(true);
      return;
    }

    if (!confirm(`Are you sure you want to Unblock ${selectedUser.displayName}?`)) {
      return;
    }

    try {
      await update(ref(db, `users/${selectedUser.uid}`), {
        status: 'active',
        banType: null,
        blockUntil: null,
        blockReason: null,
        blockedAt: null,
      });

      await syncUserBanBlacklist(db, selectedUser, false);

      const notifKey = push(ref(db, `users/${selectedUser.uid}/notifications`)).key;
      if (notifKey) {
        await set(ref(db, `users/${selectedUser.uid}/notifications/${notifKey}`), {
          title: 'Account Unblocked',
          message:
            'Your account suspension has been lifted by the administrator. You can now join matches and use wallet features.',
          timestamp: serverTimestamp(),
        });
      }

      const updated = {
        ...selectedUser,
        status: 'active',
        banType: undefined,
        blockUntil: null,
        blockReason: undefined,
      } as UserProfile;
      setSelectedUser(updated);
      setUsers((prev) => prev.map((u) => (u.uid === selectedUser.uid ? updated : u)));
      setAdjustMsg({ text: 'Player unblocked and notified.', type: 'success' });
    } catch (err: any) {
      setAdjustMsg({ text: 'Action failed: ' + err.message, type: 'danger' });
    }
  };

  const handleConfirmBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBlock || !selectedUser) return;
    const reason = blockReasonInput.trim();
    if (!reason) {
      setBlockModalErr('Please enter a reason for blocking this player.');
      return;
    }

    const durationMs = getTempBanDurationMs();
    if (banTypeInput === 'temporary' && durationMs <= 0) {
      setBlockModalErr('Please set a duration greater than 0 for a Time Lifting Ban.');
      return;
    }

    const blockUntil = banTypeInput === 'temporary' ? Date.now() + durationMs : null;

    setBlockSubmitting(true);
    setBlockModalErr('');
    try {
      await update(ref(db, `users/${selectedUser.uid}`), {
        status: 'blocked',
        banType: banTypeInput,
        blockUntil,
        blockReason: reason,
        blockedAt: serverTimestamp(),
      });

      await syncUserBanBlacklist(db, selectedUser, true, {
        banType: banTypeInput,
        blockReason: reason,
        blockedAt: Date.now(),
      });

      const notifKey = push(ref(db, `users/${selectedUser.uid}/notifications`)).key;
      if (notifKey) {
        const message =
          banTypeInput === 'temporary' && blockUntil
            ? `Your account has been temporarily blocked for ${formatBanCountdown(blockUntil)} (until ${new Date(blockUntil).toLocaleString()}). Reason: ${reason}`
            : `Your account has been permanently blocked by the administrator. Reason: ${reason}`;
        await set(ref(db, `users/${selectedUser.uid}/notifications/${notifKey}`), {
          title: banTypeInput === 'temporary' ? 'Temporary Account Ban' : 'Account Permanently Blocked',
          message,
          timestamp: serverTimestamp(),
        });
      }

      const logRef = push(ref(db, 'adminLogs'));
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      await set(logRef, {
        actor: loggedInStaff?.id || auth.currentUser?.email || 'admin',
        actorType: loggedInStaff ? 'staff' : 'admin',
        event: 'block_player',
        description:
          banTypeInput === 'temporary' && blockUntil
            ? `Temporarily banned player ${selectedUser.displayName} until ${new Date(blockUntil).toLocaleString()}. Reason: ${reason}`
            : `Permanently blocked player ${selectedUser.displayName}. Reason: ${reason}`,
        targetUser: selectedUser.uid,
        timestamp: Date.now(),
      }).catch(() => {});

      const updated = {
        ...selectedUser,
        status: 'blocked',
        banType: banTypeInput,
        blockUntil,
        blockReason: reason,
      } as UserProfile;
      setSelectedUser(updated);
      setUsers((prev) => prev.map((u) => (u.uid === selectedUser.uid ? updated : u)));
      setAdjustMsg({
        text:
          banTypeInput === 'temporary'
            ? 'Player temporarily banned and notified.'
            : 'Player permanently blocked and notified.',
        type: 'success',
      });
      setShowBlockModal(false);
    } catch (err: any) {
      setBlockModalErr('Block failed: ' + err.message);
    } finally {
      setBlockSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!canDelete || !selectedUser) return;
    if (
      !confirm(
        `CRITICAL WARNING: Are you sure you want to delete ${selectedUser.displayName} from the Database? This will erase their user profile documentation.`
      )
    ) {
      return;
    }

    try {
      const wasBanned = isBanActive(selectedUser);
      if (wasBanned && selectedUser.mobileNumber) {
        await syncUserBanBlacklist(db, selectedUser, true, {
          banType: selectedUser.banType || 'permanent',
          blockReason: selectedUser.blockReason || 'Banned account deleted',
          blockedAt: selectedUser.blockedAt || Date.now(),
        }).catch(() => {});
      } else {
        await removeVerifiedNumberIndex(db, selectedUser.uid, selectedUser.mobileNumber);
      }
      await remove(ref(db, `users/${selectedUser.uid}`));
      setFeedback({ text: `Deleted profile for ${selectedUser.displayName}.`, type: 'success' });
      setShowModal(false);
      fetchUsers();
    } catch (err: any) {
      setAdjustMsg({ text: 'Delete failed: ' + err.message, type: 'danger' });
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdjustBalance) return;
    const amount = parseFloat(adjustAmt);
    if (isNaN(amount) || amount <= 0 || !selectedUser) {
      setAdjustMsg({ text: 'Please enter a valid positive amount.', type: 'danger' });
      return;
    }
    if (!adjustNote.trim()) {
      setAdjustMsg({ text: 'Please enter a description note.', type: 'danger' });
      return;
    }

    setAdjustLoading(true);
    setAdjustMsg(null);

    const userRef = ref(db, `users/${selectedUser.uid}`);
    const actualAdjustment = adjustType === 'credit' ? amount : -amount;

    try {
      await runTransaction(userRef, (profData) => {
        if (profData === null) return profData;

        const currentVal = Number(profData[walletType] || 0);
        const nextVal = currentVal + actualAdjustment;

        if (nextVal < 0) {
          throw new Error(
            `Insufficient funds. Cannot debit past ₹0. Current ${walletType}: ₹${currentVal}`
          );
        }

        profData[walletType] = nextVal;

        if (walletType === 'winningCash' || walletType === 'bonusCash') {
          profData.balance = Math.max(0, (profData.balance || 0) + actualAdjustment);
        } else {
          profData.balance = nextVal;
        }

        return profData;
      });

      const snap = await get(userRef);
      if (snap.exists()) {
        const fresh = { uid: selectedUser.uid, ...snap.val() } as UserProfile;
        setSelectedUser(fresh);
        setUsers((prev) => prev.map((u) => (u.uid === selectedUser.uid ? fresh : u)));
      }

      const txKey = push(ref(db, `transactions/${selectedUser.uid}`)).key;
      await set(ref(db, `transactions/${selectedUser.uid}/${txKey}`), {
        type: adjustType === 'credit' ? 'admin_credit' : 'admin_debit',
        amount: actualAdjustment,
        description: `Admin Adjustment: ${adjustNote.trim()}`,
        timestamp: serverTimestamp(),
        balanceAfter: snap.val()?.balance ?? 0,
      });

      setAdjustMsg({ text: 'Funds adjusted successfully!', type: 'success' });
      setAdjustAmt('');
      setAdjustNote('');
    } catch (err: any) {
      console.error(err);
      setAdjustMsg({ text: err.message || 'Adjustment failed.', type: 'danger' });
    } finally {
      setAdjustLoading(false);
    }
  };

  const filtered = users.filter(
    (u) =>
      u.displayName?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.uid.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">User Directory</h1>
          <p className="text-sm text-muted">
            Monitor player records, profiles, and execute manual ledger adjustments.
          </p>
        </div>
        <Chip variant="soft" size="sm">
          {users.length} total players
        </Chip>
      </div>

      {feedback && (
        <Alert status={feedback.type}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <Card>
        <Card.Content className="p-3">
          <SearchField value={search} onChange={setSearch} aria-label="Search players" fullWidth>
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Search players by display name, email address, or unique UID..." />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
        </Card.Content>
      </Card>

      {loading ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : (
        <Card>
          <Card.Content className="p-0 sm:p-2">
            <Table variant="secondary">
              <Table.ScrollContainer>
                <Table.Content aria-label="Users directory table">
                  <Table.Header>
                    <Table.Column isRowHeader>Player Details</Table.Column>
                    <Table.Column>Unique UID</Table.Column>
                    <Table.Column>Main Balance</Table.Column>
                    <Table.Column>Status</Table.Column>
                    <Table.Column className="text-right">Management</Table.Column>
                  </Table.Header>
                  <Table.Body
                    renderEmptyState={() => (
                      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                        <Users size={28} />
                        <p className="text-sm">No players found matching your criteria.</p>
                      </div>
                    )}
                  >
                    {filtered.map((u) => {
                      const avatarSrc =
                        u.photoURL ||
                        getRandomLibraryAvatar(
                          libraryAvatars,
                          `admin-user-${u.uid}`,
                          u.displayName || u.uid
                        );
                      return (
                        <Table.Row key={u.uid}>
                          <Table.Cell>
                            <div className="flex items-center gap-3 py-1">
                              <FramedAvatar
                                src={avatarSrc}
                                alt={u.displayName || 'Player'}
                                size={36}
                                frameUrl={u.appliedFrameUrl}
                                frameEffect={u.appliedFrameEffect}
                                frameColor={u.appliedFrameColor}
                              >
                                {u.appliedBadgeUrl && (
                                  <div
                                    className="badge-sweep-wrap absolute -right-0.5 -bottom-0.5 z-10 h-4 w-4 overflow-hidden rounded-full"
                                    data-effect={u.appliedBadgeEffect || 'light-sweep'}
                                    style={{
                                      ['--badge-color' as any]: hexToRgbStr(
                                        u.appliedBadgeColor || '#FFFFFF'
                                      ),
                                    }}
                                  >
                                    <img
                                      src={u.appliedBadgeUrl}
                                      alt="badge"
                                      className="h-full w-full object-contain"
                                    />
                                  </div>
                                )}
                              </FramedAvatar>
                              <div className="min-w-0">
                                <div className="truncate font-medium text-foreground">
                                  {u.displayName || 'Guest Player'}
                                </div>
                                <div className="truncate text-xs text-muted">{u.email}</div>
                              </div>
                            </div>
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted">{u.uid}</Table.Cell>
                          <Table.Cell className="font-semibold text-foreground tabular-nums">
                            ₹{u.balance?.toFixed(2) || '0.00'}
                          </Table.Cell>
                          <Table.Cell>
                            {(() => {
                              const activeBan = isBanActive(u);
                              const tempBan = isTemporaryBanActive(u);
                              return (
                                <Chip
                                  color={tempBan ? 'warning' : activeBan ? 'danger' : 'success'}
                                  variant="soft"
                                  size="sm"
                                >
                                  {tempBan
                                    ? 'TIME BAN'
                                    : activeBan
                                      ? 'PERM BAN'
                                      : u.status === 'deleted'
                                        ? 'DELETED'
                                        : 'ACTIVE'}
                                </Chip>
                              );
                            })()}
                          </Table.Cell>
                          <Table.Cell className="text-right">
                            {canViewDetails ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onPress={() => handleOpenDetails(u)}
                              >
                                <Settings2 size={14} />
                                Manage Player
                              </Button>
                            ) : (
                              <span className="text-xs text-muted">View only</span>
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

      <Modal
        isOpen={showModal && Boolean(selectedUser)}
        onOpenChange={(open) => !open && setShowModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              {selectedUser && (
                <>
                  <Modal.Header>
                    <div className="flex items-center gap-3">
                      <Avatar size="md">
                        <Avatar.Image
                          src={
                            selectedUser.photoURL ||
                            getRandomLibraryAvatar(
                              libraryAvatars,
                              `admin-user-${selectedUser.uid}`,
                              selectedUser.displayName || selectedUser.uid
                            )
                          }
                          alt={selectedUser.displayName}
                        />
                        <Avatar.Fallback>
                          {(selectedUser.displayName || 'P').slice(0, 2).toUpperCase()}
                        </Avatar.Fallback>
                      </Avatar>
                      <div>
                        <Modal.Heading>{selectedUser.displayName}</Modal.Heading>
                        <p className="text-xs text-muted">{selectedUser.email}</p>
                      </div>
                    </div>
                  </Modal.Header>
                  <Modal.Body className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Card variant="secondary">
                        <Card.Header>
                          <Card.Title className="text-xs tracking-wider text-accent uppercase">
                            Account Parameters
                          </Card.Title>
                        </Card.Header>
                        <Card.Content className="space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">UID</span>
                            <span className="truncate font-mono text-foreground">
                              {selectedUser.uid}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Created On</span>
                            <span className="text-foreground">
                              {selectedUser.createdAt
                                ? new Date(selectedUser.createdAt).toLocaleDateString(undefined, {
                                    dateStyle: 'medium',
                                  })
                                : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted">Status</span>
                            <Chip
                              color={
                                isTemporaryBanActive(selectedUser)
                                  ? 'warning'
                                  : isBanActive(selectedUser)
                                    ? 'danger'
                                    : 'success'
                              }
                              variant="soft"
                              size="sm"
                            >
                              {isTemporaryBanActive(selectedUser)
                                ? 'TIME LIFTING BAN'
                                : isBanActive(selectedUser)
                                  ? 'PERMANENT BAN'
                                  : selectedUser.status === 'deleted'
                                    ? 'DELETED'
                                    : 'ACTIVE'}
                            </Chip>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Referral Code</span>
                            <span className="font-mono font-semibold text-accent">
                              {selectedUser.referralCode || 'N/A'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Referred By</span>
                            <span className="text-foreground">
                              {selectedUser.referredBy || 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted">Mobile Number</span>
                            <span className="flex items-center gap-1.5 font-mono text-foreground">
                              {selectedUser.mobileNumber || 'Not added'}
                              {selectedUser.mobileVerified && (
                                <Chip size="sm" color="success" variant="soft">
                                  Verified
                                </Chip>
                              )}
                            </span>
                          </div>
                          {isBanActive(selectedUser) && (
                            <div
                              className={`rounded-lg px-2.5 py-2 ${
                                isTemporaryBanActive(selectedUser)
                                  ? 'bg-warning/10 text-warning'
                                  : 'bg-danger/10 text-danger'
                              }`}
                            >
                              {isTemporaryBanActive(selectedUser) &&
                                typeof selectedUser.blockUntil === 'number' && (
                                  <div className="mb-1.5 border-b border-warning/20 pb-1.5">
                                    <span className="block text-[11px] font-semibold uppercase">
                                      Time Left ({formatBanCountdown(selectedUser.blockUntil)})
                                    </span>
                                    <span className="text-[11px] opacity-90">
                                      Lifts on{' '}
                                      {new Date(selectedUser.blockUntil).toLocaleString(undefined, {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                      })}
                                    </span>
                                  </div>
                                )}
                              {selectedUser.blockReason && (
                                <>
                                  <span className="block text-[11px] font-semibold uppercase">
                                    Block Reason
                                  </span>
                                  <span>{selectedUser.blockReason}</span>
                                </>
                              )}
                            </div>
                          )}
                        </Card.Content>
                      </Card>

                      <Card variant="secondary">
                        <Card.Header>
                          <Card.Title className="text-xs tracking-wider text-accent uppercase">
                            Wallet Balance Ledger
                          </Card.Title>
                        </Card.Header>
                        <Card.Content className="space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Main Deposit</span>
                            <span className="font-semibold text-foreground tabular-nums">
                              ₹{selectedUser.balance?.toFixed(2) || '0.00'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Winning Ledger</span>
                            <span className="font-semibold text-success tabular-nums">
                              ₹{selectedUser.winningCash?.toFixed(2) || '0.00'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Bonus Cash</span>
                            <span className="font-semibold text-accent tabular-nums">
                              ₹{selectedUser.bonusCash?.toFixed(2) || '0.00'}
                            </span>
                          </div>
                          <Separator />
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-muted">Total Earnings</span>
                            <span className="font-bold text-warning tabular-nums">
                              ₹{selectedUser.totalEarnings?.toFixed(2) || '0.00'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-muted">Matches Played / Won</span>
                            <span className="font-semibold text-foreground tabular-nums">
                              {selectedUser.totalMatches || 0} /{' '}
                              <span className="text-success">{selectedUser.wonMatches || 0}</span>
                            </span>
                          </div>
                        </Card.Content>
                      </Card>
                    </div>

                    <Card variant="secondary">
                      <Card.Header>
                        <Card.Title className="text-xs tracking-wider text-danger uppercase">
                          Player Integrity Control Zone
                        </Card.Title>
                        <Card.Description>
                          Temporary account lock blocks lobby joins. Database deletion cannot be undone.
                        </Card.Description>
                      </Card.Header>
                      <Card.Content className="flex flex-row flex-wrap gap-2">
                        {canBlock && (
                          <Button
                            variant={isBanActive(selectedUser) ? 'primary' : 'danger'}
                            size="sm"
                            onPress={handleToggleBlock}
                          >
                            {isBanActive(selectedUser) ? (
                              <Unlock size={14} />
                            ) : (
                              <Lock size={14} />
                            )}
                            {isBanActive(selectedUser)
                              ? 'Unblock Player'
                              : 'Suspend / Block Player'}
                          </Button>
                        )}
                        {canDelete && (
                          <Button variant="danger-soft" size="sm" onPress={handleDeleteUser}>
                            <Trash2 size={14} />
                            Delete Profile
                          </Button>
                        )}
                      </Card.Content>
                    </Card>

                    {canAdjustBalance && (
                    <Card variant="secondary">
                      <Card.Header>
                        <Card.Title className="flex items-center gap-2 text-xs tracking-wider text-accent uppercase">
                          <ArrowLeftRight size={14} />
                          Adjust Funds Ledger Manually
                        </Card.Title>
                      </Card.Header>
                      <Card.Content>
                        <form onSubmit={handleAdjustBalance} className="space-y-4">
                          {adjustMsg && (
                            <Alert status={adjustMsg.type}>
                              <Alert.Indicator />
                              <Alert.Content>
                                <Alert.Description>{adjustMsg.text}</Alert.Description>
                              </Alert.Content>
                            </Alert>
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Select
                              variant="secondary"
                              selectedKey={adjustType}
                              onSelectionChange={(k) =>
                                k && setAdjustType(String(k) as 'credit' | 'debit')
                              }
                              fullWidth
                            >
                              <Label>Ledger Mode</Label>
                              <Select.Trigger>
                                <Select.Value />
                                <Select.Indicator />
                              </Select.Trigger>
                              <Select.Popover>
                                <ListBox>
                                  <ListBox.Item id="credit" textValue="Credit Funds (+)">
                                    Credit Funds (+)
                                  </ListBox.Item>
                                  <ListBox.Item id="debit" textValue="Debit Funds (-)">
                                    Debit Funds (-)
                                  </ListBox.Item>
                                </ListBox>
                              </Select.Popover>
                            </Select>

                            <Select
                              variant="secondary"
                              selectedKey={walletType}
                              onSelectionChange={(k) =>
                                k &&
                                setWalletType(
                                  String(k) as 'balance' | 'winningCash' | 'bonusCash'
                                )
                              }
                              fullWidth
                            >
                              <Label>Sub-Wallet Target</Label>
                              <Select.Trigger>
                                <Select.Value />
                                <Select.Indicator />
                              </Select.Trigger>
                              <Select.Popover>
                                <ListBox>
                                  <ListBox.Item id="balance" textValue="Main Deposit">
                                    Main Deposit
                                  </ListBox.Item>
                                  <ListBox.Item id="winningCash" textValue="Winning Cash">
                                    Winning Cash
                                  </ListBox.Item>
                                  <ListBox.Item id="bonusCash" textValue="Bonus Cash">
                                    Bonus Cash
                                  </ListBox.Item>
                                </ListBox>
                              </Select.Popover>
                            </Select>

                            <TextField isRequired fullWidth>
                              <Label>Amount (₹)</Label>
                              <Input
                                type="number"
                                min={1}
                                value={adjustAmt}
                                onChange={(e) => setAdjustAmt(e.target.value)}
                                placeholder="e.g. 100"
                              />
                            </TextField>
                          </div>

                          <TextField isRequired fullWidth>
                            <Label>Audit Reason Log Note</Label>
                            <Input
                              value={adjustNote}
                              onChange={(e) => setAdjustNote(e.target.value)}
                              placeholder="e.g. Award for match win / Support refund"
                            />
                          </TextField>

                          <Button
                            type="submit"
                            variant="primary"
                            fullWidth
                            isDisabled={adjustLoading}
                          >
                            {adjustLoading && <Spinner size="sm" color="current" />}
                            {adjustLoading
                              ? 'Executing Audit Update...'
                              : 'Commit Ledger Adjustments'}
                          </Button>
                        </form>
                      </Card.Content>
                    </Card>
                    )}
                  </Modal.Body>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Block Player Reason Modal */}
      <Modal
        isOpen={showBlockModal}
        onOpenChange={(open) => !open && setShowBlockModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md">
            <Modal.Dialog className="sm:max-w-md">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading className="flex items-center gap-2 text-danger">
                  <Lock size={16} />
                  Block Player — {selectedUser?.displayName}
                </Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleConfirmBlockSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="space-y-4 pt-2">
                  {blockModalErr && (
                    <Alert status="danger">
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description>{blockModalErr}</Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}

                  <div className="space-y-2">
                    <Label>Ban Type</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBanTypeInput('permanent');
                          setBlockModalErr('');
                        }}
                        className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition ${
                          banTypeInput === 'permanent'
                            ? 'border-danger bg-danger/15 text-danger'
                            : 'border-default bg-default/20 text-foreground hover:bg-default/30'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <ShieldAlert size={14} />
                          Permanent Ban
                        </span>
                        <span className="text-[11px] opacity-75">
                          Blocked until manually unblocked
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setBanTypeInput('temporary');
                          setBlockModalErr('');
                        }}
                        className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition ${
                          banTypeInput === 'temporary'
                            ? 'border-warning bg-warning/15 text-warning'
                            : 'border-default bg-default/20 text-foreground hover:bg-default/30'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <Clock size={14} />
                          Time Lifting Ban
                        </span>
                        <span className="text-[11px] opacity-75">
                          Countdown timer auto-lifts ban
                        </span>
                      </button>
                    </div>
                  </div>

                  {banTypeInput === 'temporary' && (
                    <div className="space-y-3 rounded-xl border border-warning/35 bg-warning/10 p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '1h', d: '0', h: '1', m: '0' },
                          { label: '6h', d: '0', h: '6', m: '0' },
                          { label: '12h', d: '0', h: '12', m: '0' },
                          { label: '1d', d: '1', h: '0', m: '0' },
                          { label: '3d', d: '3', h: '0', m: '0' },
                          { label: '7d', d: '7', h: '0', m: '0' },
                          { label: '30d', d: '30', h: '0', m: '0' },
                        ].map((preset) => (
                          <Button
                            key={preset.label}
                            type="button"
                            size="sm"
                            variant="tertiary"
                            className="h-6 px-2 text-xs"
                            onPress={() => {
                              setBanDaysInput(preset.d);
                              setBanHoursInput(preset.h);
                              setBanMinutesInput(preset.m);
                              setBlockModalErr('');
                            }}
                          >
                            {preset.label}
                          </Button>
                        ))}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <TextField fullWidth>
                          <Label className="text-xs">Days</Label>
                          <Input
                            type="number"
                            min={0}
                            variant="secondary"
                            value={banDaysInput}
                            onChange={(e) => {
                              setBanDaysInput(e.target.value);
                              setBlockModalErr('');
                            }}
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label className="text-xs">Hours</Label>
                          <Input
                            type="number"
                            min={0}
                            max={23}
                            variant="secondary"
                            value={banHoursInput}
                            onChange={(e) => {
                              setBanHoursInput(e.target.value);
                              setBlockModalErr('');
                            }}
                          />
                        </TextField>
                        <TextField fullWidth>
                          <Label className="text-xs">Minutes</Label>
                          <Input
                            type="number"
                            min={0}
                            max={59}
                            variant="secondary"
                            value={banMinutesInput}
                            onChange={(e) => {
                              setBanMinutesInput(e.target.value);
                              setBlockModalErr('');
                            }}
                          />
                        </TextField>
                      </div>

                      {getTempBanDurationMs() > 0 && (
                        <div className="text-xs text-warning tabular-nums">
                          Timer: <strong>{formatBanCountdown(Date.now() + getTempBanDurationMs())}</strong>{' '}
                          (lifts{' '}
                          {new Date(Date.now() + getTempBanDurationMs()).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                          )
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-muted">
                    Enter the reason for blocking this player. They will immediately receive a
                    notification and can view it from the top banner.
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Hacking / Cheating detected',
                      'Teaming up in solo match',
                      'Fake UTR / Payment fraud',
                      'Abusive / Toxic behavior',
                      'Multiple accounts violation',
                    ].map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        size="sm"
                        variant="tertiary"
                        className="h-7 px-2.5 text-xs"
                        onPress={() => {
                          setBlockReasonInput(preset);
                          setBlockModalErr('');
                        }}
                      >
                        {preset}
                      </Button>
                    ))}
                  </div>

                  <TextField isRequired fullWidth>
                    <Label>Block Reason (sent to player)</Label>
                    <TextArea
                      variant="secondary"
                      rows={3}
                      value={blockReasonInput}
                      onChange={(e) => {
                        setBlockReasonInput(e.target.value);
                        setBlockModalErr('');
                      }}
                      placeholder="Explain why this player is being blocked..."
                    />
                  </TextField>
                </Modal.Body>
                <Modal.Footer className="gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onPress={() => setShowBlockModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="danger" isDisabled={blockSubmitting}>
                    {blockSubmitting && <Spinner size="sm" color="current" />}
                    {blockSubmitting ? 'Blocking...' : 'Confirm Block & Notify'}
                  </Button>
                </Modal.Footer>
              </form>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminUsers;
