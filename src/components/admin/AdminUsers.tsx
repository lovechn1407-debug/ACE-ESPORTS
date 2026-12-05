import React, { useEffect, useState } from 'react';
import { ref, get, set, update, remove, runTransaction, push, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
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
  TextField,
} from '@heroui/react';
import {
  ArrowLeftRight,
  Lock,
  Settings2,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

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
  createdAt?: number;
  totalMatches?: number;
  wonMatches?: number;
  photoURL?: string;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
}

const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

const AdminUsers: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canViewDetails = canControl('users', 'viewDetails');
  const canAdjustBalance = canControl('users', 'adjustBalance');
  const canBlock = canControl('users', 'block');
  const canDelete = canControl('users', 'delete');

  const [users, setUsers] = useState<UserProfile[]>([]);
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
    const nextStatus = selectedUser.status === 'blocked' ? 'active' : 'blocked';

    if (
      !confirm(
        `Are you sure you want to ${nextStatus === 'blocked' ? 'Block' : 'Unblock'} ${selectedUser.displayName}?`
      )
    ) {
      return;
    }

    try {
      await update(ref(db, `users/${selectedUser.uid}`), { status: nextStatus });
      const updated = { ...selectedUser, status: nextStatus } as UserProfile;
      setSelectedUser(updated);
      setUsers((prev) => prev.map((u) => (u.uid === selectedUser.uid ? updated : u)));
      setAdjustMsg({ text: `User status updated to ${nextStatus}.`, type: 'success' });
    } catch (err: any) {
      setAdjustMsg({ text: 'Action failed: ' + err.message, type: 'danger' });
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
                        'https://api.dicebear.com/7.x/adventurer/svg?seed=' +
                          encodeURIComponent(u.displayName || u.uid);
                      return (
                        <Table.Row key={u.uid}>
                          <Table.Cell>
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                <Avatar size="sm">
                                  <Avatar.Image src={avatarSrc} alt={u.displayName || 'Player'} />
                                  <Avatar.Fallback>
                                    {(u.displayName || 'P').slice(0, 2).toUpperCase()}
                                  </Avatar.Fallback>
                                </Avatar>
                                {u.appliedBadgeUrl && (
                                  <div
                                    className="badge-sweep-wrap absolute -right-0.5 -bottom-0.5 h-4 w-4 overflow-hidden rounded-full"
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
                              </div>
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
                            <Chip
                              color={u.status === 'blocked' ? 'danger' : 'success'}
                              variant="soft"
                              size="sm"
                            >
                              {(u.status || 'active').toUpperCase()}
                            </Chip>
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
                            'https://api.dicebear.com/7.x/adventurer/svg?seed=' +
                              encodeURIComponent(selectedUser.displayName || selectedUser.uid)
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
                              color={selectedUser.status === 'blocked' ? 'danger' : 'success'}
                              variant="soft"
                              size="sm"
                            >
                              {selectedUser.status?.toUpperCase() || 'ACTIVE'}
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
                            variant={selectedUser.status === 'blocked' ? 'primary' : 'danger'}
                            size="sm"
                            onPress={handleToggleBlock}
                          >
                            {selectedUser.status === 'blocked' ? (
                              <Unlock size={14} />
                            ) : (
                              <Lock size={14} />
                            )}
                            {selectedUser.status === 'blocked'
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
    </div>
  );
};

export default AdminUsers;
