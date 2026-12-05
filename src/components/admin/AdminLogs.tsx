import React, { useEffect, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Card,
  Chip,
  SearchField,
  Table,
  Tabs,
} from '@heroui/react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ClipboardList,
  LogIn,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

const TABS = [
  { id: 'staff', label: 'Staff Activity' },
  { id: 'login', label: 'Login History' },
  { id: 'transactions', label: 'All Transactions' },
  { id: 'withdrawals', label: 'Withdrawals' },
  { id: 'deposits', label: 'Deposits' },
  { id: 'disputes', label: 'Match Disputes' },
] as const;

type LogTabId = (typeof TABS)[number]['id'];

const TYPE_CONFIG: Record<
  string,
  { color: 'default' | 'accent' | 'success' | 'warning' | 'danger'; label: string }
> = {
  approve_deposit: { color: 'success', label: 'Deposit Approved' },
  reject_deposit: { color: 'danger', label: 'Deposit Rejected' },
  approve_withdrawal: { color: 'success', label: 'Withdrawal Approved' },
  reject_withdrawal: { color: 'danger', label: 'Withdrawal Rejected' },
  credit_winnings: { color: 'warning', label: 'Winnings Credited' },
  refund_match: { color: 'warning', label: 'Match Refunded' },
  resolve_dispute: { color: 'accent', label: 'Dispute Resolved' },
  refund_dispute: { color: 'warning', label: 'Dispute Refund' },
  login: { color: 'accent', label: 'Login' },
  tournament_winnings: { color: 'warning', label: 'Tournament Win' },
  deposit: { color: 'success', label: 'Deposit' },
  refund: { color: 'warning', label: 'Refund' },
  winnings_deducted: { color: 'danger', label: 'Winnings Deducted' },
  mission_reward: { color: 'accent', label: 'Mission Reward' },
  withdraw_failed_refund: { color: 'warning', label: 'Withdrawal Refund' },
  tournament_join: { color: 'accent', label: 'Tournament Join' },
  earning_zone_milestone_win: { color: 'warning', label: 'Milestone Win' },
};

function TypeBadge({ type }: { type: string }) {
  const cfg = TYPE_CONFIG[type] || { color: 'default' as const, label: type || 'event' };
  return (
    <Chip color={cfg.color} variant="soft" size="sm">
      {cfg.label}
    </Chip>
  );
}

function fmtTime(ts: number) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function AmountCell({ amount }: { amount?: number }) {
  if (amount === undefined || amount === null) return <span className="text-muted">—</span>;
  const isPos = amount >= 0;
  return (
    <span
      className={`font-mono font-semibold tabular-nums ${isPos ? 'text-success' : 'text-danger'}`}
    >
      {isPos ? '+' : '-'}₹{Math.abs(amount).toFixed(2)}
    </span>
  );
}

const renderTabIcon = (id: LogTabId) => {
  switch (id) {
    case 'staff':
      return <UserCheck size={14} />;
    case 'login':
      return <LogIn size={14} />;
    case 'transactions':
      return <ArrowLeftRight size={14} />;
    case 'withdrawals':
      return <Wallet size={14} />;
    case 'deposits':
      return <ArrowDownCircle size={14} />;
    case 'disputes':
      return <AlertTriangle size={14} />;
  }
};

const AdminLogs: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canViewActivityLogs = canControl('logs', 'viewActivityLogs');
  const canViewFinanceLogs = canControl('logs', 'viewFinanceLogs');

  const visibleTabs = TABS.filter((tab) => {
    if (tab.id === 'staff' || tab.id === 'login') return canViewActivityLogs;
    return canViewFinanceLogs;
  });

  const [activeTab, setActiveTab] = useState<LogTabId>(visibleTabs[0]?.id || 'staff');
  const [search, setSearch] = useState('');

  const [staffLogs, setStaffLogs] = useState<any[]>([]);
  const [loginLogs, setLoginLogs] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [disputes, setDisputeLogs] = useState<any[]>([]);

  useEffect(() => {
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onValue(ref(db, 'adminLogs'), (snap) => {
        if (!snap.exists()) {
          setStaffLogs([]);
          return;
        }
        const arr = Object.entries(snap.val()).map(([id, v]: any) => ({ id, ...v }));
        arr.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setStaffLogs(arr);
      })
    );

    unsubs.push(
      onValue(ref(db, 'adminLoginLogs'), (snap) => {
        if (!snap.exists()) {
          setLoginLogs([]);
          return;
        }
        const arr = Object.entries(snap.val()).map(([id, v]: any) => ({ id, ...v }));
        arr.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setLoginLogs(arr);
      })
    );

    unsubs.push(
      onValue(ref(db, 'transactions'), (snap) => {
        if (!snap.exists()) {
          setTransactions([]);
          return;
        }
        const all: any[] = [];
        snap.forEach((userSnap) => {
          const uid = userSnap.key;
          userSnap.forEach((txSnap) => {
            all.push({ id: `${uid}_${txSnap.key}`, uid, ...txSnap.val() });
          });
        });
        all.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setTransactions(all);
      })
    );

    unsubs.push(
      onValue(ref(db, 'withdrawals'), (snap) => {
        if (!snap.exists()) {
          setWithdrawals([]);
          return;
        }
        const arr = Object.entries(snap.val()).map(([id, v]: any) => ({ id, ...v }));
        arr.sort((a, b) => (b.requestTimestamp || 0) - (a.requestTimestamp || 0));
        setWithdrawals(arr);
      })
    );

    unsubs.push(
      onValue(ref(db, 'deposits'), (snap) => {
        if (!snap.exists()) {
          setDeposits([]);
          return;
        }
        const arr = Object.entries(snap.val()).map(([id, v]: any) => ({ id, ...v }));
        arr.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setDeposits(arr);
      })
    );

    unsubs.push(
      onValue(ref(db, 'reports'), (snap) => {
        if (!snap.exists()) {
          setDisputeLogs([]);
          return;
        }
        const all: any[] = [];
        snap.forEach((tSnap) => {
          const tournamentId = tSnap.key;
          tSnap.forEach((accusedSnap) => {
            all.push({
              id: `${tournamentId}_${accusedSnap.key}`,
              tournamentId,
              accusedUid: accusedSnap.key,
              ...accusedSnap.val(),
            });
          });
        });
        all.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setDisputeLogs(all);
      })
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  const q = search.trim().toLowerCase();

  const filteredStaff = staffLogs.filter(
    (l) =>
      !q ||
      (l.actor || '').toLowerCase().includes(q) ||
      (l.description || '').toLowerCase().includes(q) ||
      (l.event || '').toLowerCase().includes(q)
  );

  const filteredLogin = loginLogs.filter(
    (l) =>
      !q ||
      (l.actor || '').toLowerCase().includes(q) ||
      (l.actorType || '').toLowerCase().includes(q)
  );

  const filteredTx = transactions.filter(
    (l) =>
      !q ||
      (l.uid || '').toLowerCase().includes(q) ||
      (l.description || '').toLowerCase().includes(q) ||
      (l.type || '').toLowerCase().includes(q)
  );

  const filteredWithdrawals = withdrawals.filter(
    (l) =>
      !q ||
      (l.userName || '').toLowerCase().includes(q) ||
      (l.userEmail || '').toLowerCase().includes(q) ||
      (l.status || '').toLowerCase().includes(q)
  );

  const filteredDeposits = deposits.filter(
    (l) =>
      !q ||
      (l.userName || '').toLowerCase().includes(q) ||
      (l.userEmail || '').toLowerCase().includes(q) ||
      (l.utr || '').toLowerCase().includes(q) ||
      (l.status || '').toLowerCase().includes(q)
  );

  const filteredDisputes = disputes.filter(
    (l) =>
      !q ||
      (l.tournamentId || '').toLowerCase().includes(q) ||
      (l.accusedUid || '').toLowerCase().includes(q) ||
      (l.status || '').toLowerCase().includes(q)
  );

  const tabCounts: Record<LogTabId, number> = {
    staff: staffLogs.length,
    login: loginLogs.length,
    transactions: transactions.length,
    withdrawals: withdrawals.length,
    deposits: deposits.length,
    disputes: disputes.length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
            <ClipboardList size={20} className="text-accent" />
            Audit Logs
          </h1>
          <p className="text-sm text-muted">
            Complete audit trail of all system events, transactions, and staff actions.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <SearchField value={search} onChange={setSearch} aria-label="Search logs" fullWidth>
            <SearchField.Group>
              <SearchField.SearchIcon />
              <SearchField.Input placeholder="Search logs..." />
              <SearchField.ClearButton />
            </SearchField.Group>
          </SearchField>
        </div>
      </div>

      {visibleTabs.length === 0 ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>No audit log streams are enabled for your staff role.</Alert.Description>
          </Alert.Content>
        </Alert>
      ) : (
      <Tabs
        selectedKey={visibleTabs.some((t) => t.id === activeTab) ? activeTab : visibleTabs[0]?.id}
        onSelectionChange={(k) => setActiveTab(String(k) as LogTabId)}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Audit log streams" className="flex-wrap">
            {visibleTabs.map((tab) => (
              <Tabs.Tab key={tab.id} id={tab.id}>
                <span className="inline-flex items-center gap-1.5">
                  {renderTabIcon(tab.id)}
                  {tab.label}
                  <Chip variant="soft" size="sm">
                    {tabCounts[tab.id]}
                  </Chip>
                </span>
                <Tabs.Indicator />
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="staff" className="mt-5 space-y-4">
          <Alert status="accent">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Description>
                Records all major admin and staff actions: approvals, rejections, refunds, winnings
                credits, and dispute resolutions.
              </Alert.Description>
            </Alert.Content>
          </Alert>

          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="Staff activity logs">
                    <Table.Header>
                      <Table.Column>Time</Table.Column>
                      <Table.Column isRowHeader>Actor</Table.Column>
                      <Table.Column>Role</Table.Column>
                      <Table.Column>Event</Table.Column>
                      <Table.Column>Description</Table.Column>
                      <Table.Column>Target</Table.Column>
                      <Table.Column>Amount</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No staff activity logs yet.
                        </div>
                      )}
                    >
                      {filteredStaff.map((log) => (
                        <Table.Row key={log.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(log.timestamp)}
                          </Table.Cell>
                          <Table.Cell className="font-medium text-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              {log.actorType === 'staff' ? (
                                <>
                                  <UserCheck size={14} className="text-accent" />@{log.actor}
                                </>
                              ) : (
                                <>
                                  <ShieldCheck size={14} className="text-warning" />
                                  {log.actor || 'Admin'}
                                </>
                              )}
                            </span>
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={log.actorType === 'staff' ? 'accent' : 'warning'}
                              variant="soft"
                              size="sm"
                            >
                              {(log.actorType || 'admin').toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell>
                            <TypeBadge type={log.event || log.type || ''} />
                          </Table.Cell>
                          <Table.Cell className="max-w-xs text-xs text-foreground">
                            {log.critical && (
                              <AlertTriangle size={13} className="mr-1 inline text-danger" />
                            )}
                            {log.description || '—'}
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted">
                            {log.targetUser || log.tournamentId || '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <AmountCell amount={log.amount} />
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="login" className="mt-5">
          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="Login history logs">
                    <Table.Header>
                      <Table.Column>Login Time</Table.Column>
                      <Table.Column isRowHeader>Actor</Table.Column>
                      <Table.Column>Role</Table.Column>
                      <Table.Column>Event</Table.Column>
                      <Table.Column>Browser / Device</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No login records found.
                        </div>
                      )}
                    >
                      {filteredLogin.map((log) => (
                        <Table.Row key={log.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(log.timestamp)}
                          </Table.Cell>
                          <Table.Cell className="font-medium text-foreground">
                            {log.actorType === 'staff'
                              ? `@${log.actor}`
                              : log.actor || 'Admin'}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={log.actorType === 'staff' ? 'accent' : 'warning'}
                              variant="soft"
                              size="sm"
                            >
                              {(log.actorType || 'admin').toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell>
                            <TypeBadge type="login" />
                          </Table.Cell>
                          <Table.Cell className="max-w-xs truncate text-xs text-muted">
                            {log.userAgent ? log.userAgent.slice(0, 80) : '—'}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="transactions" className="mt-5 space-y-3">
          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="All transactions logs">
                    <Table.Header>
                      <Table.Column>Time</Table.Column>
                      <Table.Column isRowHeader>User UID</Table.Column>
                      <Table.Column>Type</Table.Column>
                      <Table.Column>Amount</Table.Column>
                      <Table.Column>Balance After</Table.Column>
                      <Table.Column>Description</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No transactions found.
                        </div>
                      )}
                    >
                      {filteredTx.slice(0, 200).map((tx) => (
                        <Table.Row key={tx.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(tx.timestamp)}
                          </Table.Cell>
                          <Table.Cell className="max-w-[140px] truncate font-mono text-xs text-muted">
                            {tx.uid}
                          </Table.Cell>
                          <Table.Cell>
                            <TypeBadge type={tx.type || ''} />
                          </Table.Cell>
                          <Table.Cell>
                            <AmountCell amount={tx.amount} />
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted tabular-nums">
                            {tx.balanceAfter !== undefined
                              ? `₹${Number(tx.balanceAfter).toFixed(2)}`
                              : '—'}
                          </Table.Cell>
                          <Table.Cell className="max-w-xs text-xs text-foreground">
                            {tx.description || '—'}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
              {filteredTx.length > 200 && (
                <p className="py-3 text-center text-xs text-muted">
                  Showing 200 of {filteredTx.length} transactions. Use search to narrow results.
                </p>
              )}
            </Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="withdrawals" className="mt-5">
          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="Withdrawal audit logs">
                    <Table.Header>
                      <Table.Column>Requested</Table.Column>
                      <Table.Column>Processed</Table.Column>
                      <Table.Column isRowHeader>Player</Table.Column>
                      <Table.Column>Amount</Table.Column>
                      <Table.Column>Method</Table.Column>
                      <Table.Column>Status</Table.Column>
                      <Table.Column>Note / Reason</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No withdrawal records found.
                        </div>
                      )}
                    >
                      {filteredWithdrawals.map((w) => (
                        <Table.Row key={w.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(w.requestTimestamp)}
                          </Table.Cell>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {w.processedAt ? fmtTime(w.processedAt) : '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="font-medium text-foreground">{w.userName || '—'}</div>
                            <div className="text-xs text-muted">{w.userEmail}</div>
                          </Table.Cell>
                          <Table.Cell className="font-mono font-semibold text-warning tabular-nums">
                            ₹{w.amount}
                          </Table.Cell>
                          <Table.Cell className="text-xs text-muted">
                            {w.methodDetails?.methodName || w.method || '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={
                                w.status === 'completed'
                                  ? 'success'
                                  : w.status === 'rejected'
                                    ? 'danger'
                                    : 'warning'
                              }
                              variant="soft"
                              size="sm"
                            >
                              {(w.status || 'pending').toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="max-w-xs text-xs text-muted">
                            {w.adminNote || w.rejectReason || '—'}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="deposits" className="mt-5">
          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="Deposit audit logs">
                    <Table.Header>
                      <Table.Column>Submitted</Table.Column>
                      <Table.Column>Processed</Table.Column>
                      <Table.Column isRowHeader>Player</Table.Column>
                      <Table.Column>Amount</Table.Column>
                      <Table.Column>UTR / Txn ID</Table.Column>
                      <Table.Column>Status</Table.Column>
                      <Table.Column>Reason</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No deposit records found.
                        </div>
                      )}
                    >
                      {filteredDeposits.map((d) => (
                        <Table.Row key={d.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(d.timestamp)}
                          </Table.Cell>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {d.processedAt ? fmtTime(d.processedAt) : '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="font-medium text-foreground">{d.userName || '—'}</div>
                            <div className="text-xs text-muted">{d.userEmail}</div>
                          </Table.Cell>
                          <Table.Cell className="font-mono font-semibold text-success tabular-nums">
                            ₹{d.amount}
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-warning">
                            {d.utr || '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={
                                d.status === 'completed'
                                  ? 'success'
                                  : d.status === 'rejected'
                                    ? 'danger'
                                    : 'warning'
                              }
                              variant="soft"
                              size="sm"
                            >
                              {(d.status || 'pending').toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="max-w-xs text-xs text-muted">
                            {d.rejectReason || '—'}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </Card.Content>
          </Card>
        </Tabs.Panel>

        <Tabs.Panel id="disputes" className="mt-5">
          <Card>
            <Card.Content className="p-0 sm:p-2">
              <Table variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content aria-label="Dispute audit logs">
                    <Table.Header>
                      <Table.Column>Date</Table.Column>
                      <Table.Column isRowHeader>Tournament ID</Table.Column>
                      <Table.Column>Accused UID</Table.Column>
                      <Table.Column>Status</Table.Column>
                      <Table.Column>Reporters</Table.Column>
                      <Table.Column>Resolved By</Table.Column>
                    </Table.Header>
                    <Table.Body
                      renderEmptyState={() => (
                        <div className="py-12 text-center text-sm text-muted">
                          No dispute records found.
                        </div>
                      )}
                    >
                      {filteredDisputes.map((d) => (
                        <Table.Row key={d.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {fmtTime(d.timestamp)}
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted">
                            {d.tournamentId || '—'}
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted">
                            {d.accusedUid || '—'}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              color={d.status === 'resolved' ? 'success' : 'warning'}
                              variant="soft"
                              size="sm"
                            >
                              {(d.status || 'open').toUpperCase()}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="text-xs text-foreground">
                            {d.reporters ? Object.keys(d.reporters).length : '—'}
                          </Table.Cell>
                          <Table.Cell className="text-xs text-muted">
                            {d.resolvedBy || '—'}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
            </Card.Content>
          </Card>
        </Tabs.Panel>
      </Tabs>
      )}
    </div>
  );
};

export default AdminLogs;
