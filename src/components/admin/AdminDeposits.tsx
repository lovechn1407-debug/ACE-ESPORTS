import React, { useEffect, useState } from 'react';
import { ref, get, update, runTransaction, push, serverTimestamp } from 'firebase/database';
import { db, auth } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Chip,
  Label,
  Modal,
  Skeleton,
  Spinner,
  Table,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import { ArrowDownCircle, CheckCircle2, XCircle } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface Deposit {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  paymentMethod: string;
  upiId: string;
  utr: string;
  status: 'pending' | 'completed' | 'rejected';
  timestamp: number;
  processedAt?: number;
  rejectReason?: string;
}

const AdminDeposits: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canApprove = canControl('deposits', 'approve');
  const canReject = canControl('deposits', 'reject');
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'rejected'>('pending');
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedReq, setSelectedReq] = useState<Deposit | null>(null);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const fetchDeposits = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'deposits'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val())
          .map(([id, val]: any) => ({
            id,
            ...val,
          }))
          .filter((d: any) => d.status === activeTab);
        list.sort((a, b) => b.timestamp - a.timestamp);
        setDeposits(list);
      } else {
        setDeposits([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeposits();
  }, [activeTab]);

  const handleApprove = async (dep: Deposit) => {
    if (!canApprove) return;
    if (
      !confirm(
        `Are you sure you want to approve this recharge of ₹${dep.amount} for ${dep.userName}? This will credit the balance to their wallet.`
      )
    ) {
      return;
    }

    setActionLoading(true);
    setFeedback(null);
    const processedTime = serverTimestamp();

    try {
      let alreadyProcessed = false;
      await runTransaction(ref(db, `deposits/${dep.id}`), (currDep) => {
        if (!currDep) return currDep;
        if (currDep.status !== 'pending') {
          alreadyProcessed = true;
          return;
        }
        currDep.status = 'completed';
        currDep.processedAt = processedTime;
        return currDep;
      });

      if (alreadyProcessed) {
        setFeedback({ status: 'danger', text: 'This deposit request has already been processed.' });
        fetchDeposits();
        return;
      }

      const userRef = ref(db, `users/${dep.userId}`);
      await runTransaction(userRef, (prof) => {
        if (prof) {
          prof.balance = (prof.balance || 0) + dep.amount;
          return prof;
        }
        return prof;
      });

      const updates: any = {};

      const txKey = push(ref(db, `transactions/${dep.userId}`)).key;
      updates[`transactions/${dep.userId}/${txKey}`] = {
        type: 'deposit',
        amount: dep.amount,
        description: `Deposit Approved (UTR: ${dep.utr})`,
        timestamp: serverTimestamp(),
        balanceAfter: (await get(ref(db, `users/${dep.userId}/balance`))).val(),
      };

      const notifKey = push(ref(db, `users/${dep.userId}/notifications`)).key;
      updates[`users/${dep.userId}/notifications/${notifKey}`] = {
        title: 'Deposit Approved',
        message: `Your deposit request of ₹${dep.amount.toFixed(2)} (UTR: ${dep.utr}) has been approved and credited to your wallet.`,
        timestamp: serverTimestamp(),
      };

      await update(ref(db), updates);

      const logRef = push(ref(db, 'adminLogs'));
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      await update(ref(db), {
        [`adminLogs/${logRef.key!}`]: {
          actor: loggedInStaff?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaff ? 'staff' : 'admin',
          event: 'approve_deposit',
          description: `Approved deposit of ₹${dep.amount} for ${dep.userName} (UTR: ${dep.utr})`,
          targetUser: dep.userId,
          amount: dep.amount,
          timestamp: Date.now(),
        },
      }).catch(() => {});

      setFeedback({ status: 'success', text: 'Recharge approved and credited successfully.' });
      fetchDeposits();
    } catch (err: any) {
      console.error(err);
      setFeedback({ status: 'danger', text: 'Approval failed: ' + err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenReject = (dep: Deposit) => {
    if (!canReject) return;
    setSelectedReq(dep);
    setRejectReasonText('');
    setShowRejectModal(true);
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canReject || !selectedReq || !rejectReasonText.trim()) return;

    setActionLoading(true);
    setFeedback(null);
    const processedTime = serverTimestamp();

    try {
      let alreadyProcessed = false;
      await runTransaction(ref(db, `deposits/${selectedReq.id}`), (currDep) => {
        if (!currDep) return currDep;
        if (currDep.status !== 'pending') {
          alreadyProcessed = true;
          return;
        }
        currDep.status = 'rejected';
        currDep.rejectReason = rejectReasonText.trim();
        currDep.processedAt = processedTime;
        return currDep;
      });

      if (alreadyProcessed) {
        setFeedback({ status: 'danger', text: 'This deposit request has already been processed.' });
        setShowRejectModal(false);
        fetchDeposits();
        return;
      }

      const updates: any = {};

      const notifKey = push(ref(db, `users/${selectedReq.userId}/notifications`)).key;
      updates[`users/${selectedReq.userId}/notifications/${notifKey}`] = {
        title: 'Deposit Request Rejected',
        message: `Your deposit request of ₹${selectedReq.amount.toFixed(2)} (UTR: ${selectedReq.utr}) was rejected. Reason: ${rejectReasonText.trim()}`,
        timestamp: serverTimestamp(),
      };

      await update(ref(db), updates);

      const logRefRej = push(ref(db, 'adminLogs'));
      const loggedInStaffStrR = sessionStorage.getItem('loggedInStaff');
      const loggedInStaffR = loggedInStaffStrR ? JSON.parse(loggedInStaffStrR) : null;
      await update(ref(db), {
        [`adminLogs/${logRefRej.key!}`]: {
          actor: loggedInStaffR?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaffR ? 'staff' : 'admin',
          event: 'reject_deposit',
          description: `Rejected deposit of ₹${selectedReq.amount} for ${selectedReq.userName} (UTR: ${selectedReq.utr}). Reason: ${rejectReasonText.trim()}`,
          targetUser: selectedReq.userId,
          amount: selectedReq.amount,
          timestamp: Date.now(),
        },
      }).catch(() => {});

      setFeedback({ status: 'success', text: 'Deposit request rejected successfully.' });
      setShowRejectModal(false);
      fetchDeposits();
    } catch (err: any) {
      console.error(err);
      setFeedback({ status: 'danger', text: 'Rejection failed: ' + err.message });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Deposit Requests (Audits)
        </h1>
        <p className="text-sm text-muted">
          Inspect UTR transaction references and approve or decline wallet recharges.
        </p>
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <Tabs
        selectedKey={activeTab}
        onSelectionChange={(k) => setActiveTab(String(k) as 'pending' | 'completed' | 'rejected')}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Deposit status filter">
            <Tabs.Tab id="pending">
              Pending
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="completed">
              Completed
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="rejected">
              Rejected
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      {loading ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <Card>
          <Card.Content className="p-0 sm:p-2">
            <Table key={activeTab} variant="secondary">
              <Table.ScrollContainer>
                <Table.Content aria-label={`${activeTab} deposits table`}>
                  <Table.Header>
                    <Table.Column>Submitted At</Table.Column>
                    {activeTab !== 'pending' ? (
                      <Table.Column>Processed At</Table.Column>
                    ) : (
                      <Table.Column className="hidden">_</Table.Column>
                    )}
                    <Table.Column isRowHeader>Player Account</Table.Column>
                    <Table.Column>Amount</Table.Column>
                    <Table.Column>Method</Table.Column>
                    <Table.Column>UTR / Txn ID</Table.Column>
                    {activeTab !== 'completed' ? (
                      <Table.Column>
                        {activeTab === 'pending' ? 'Actions' : 'Rejection Reason'}
                      </Table.Column>
                    ) : (
                      <Table.Column className="hidden">_</Table.Column>
                    )}
                  </Table.Header>
                  <Table.Body
                    renderEmptyState={() => (
                      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                        <ArrowDownCircle size={28} />
                        <p className="text-sm">No {activeTab} deposits found.</p>
                      </div>
                    )}
                  >
                    {deposits.map((d) => {
                      const subTime = new Date(d.timestamp).toLocaleString([], {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      });
                      const procTime = d.processedAt
                        ? new Date(d.processedAt).toLocaleString([], {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })
                        : '';

                      return (
                        <Table.Row key={d.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {subTime}
                          </Table.Cell>
                          {activeTab !== 'pending' ? (
                            <Table.Cell className="whitespace-nowrap text-xs text-muted">
                              {procTime}
                            </Table.Cell>
                          ) : (
                            <Table.Cell className="hidden">{''}</Table.Cell>
                          )}
                          <Table.Cell>
                            <div className="font-medium text-foreground">{d.userName}</div>
                            <div className="text-xs text-muted">{d.userEmail}</div>
                          </Table.Cell>
                          <Table.Cell className="font-semibold text-success tabular-nums">
                            ₹{d.amount}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="space-y-1">
                              <Chip variant="soft" size="sm">
                                {d.paymentMethod}
                              </Chip>
                              <div className="font-mono text-xs text-muted">{d.upiId}</div>
                            </div>
                          </Table.Cell>
                          <Table.Cell className="font-mono font-semibold text-warning">
                            {d.utr}
                          </Table.Cell>
                          {activeTab !== 'completed' ? (
                            <Table.Cell>
                              {activeTab === 'pending' ? (
                                <div className="flex items-center gap-2">
                                  {canApprove && (
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      onPress={() => handleApprove(d)}
                                      isDisabled={actionLoading}
                                    >
                                      <CheckCircle2 size={14} />
                                      Approve
                                    </Button>
                                  )}
                                  {canReject && (
                                    <Button
                                      variant="danger-soft"
                                      size="sm"
                                      onPress={() => handleOpenReject(d)}
                                      isDisabled={actionLoading}
                                    >
                                      <XCircle size={14} />
                                      Reject
                                    </Button>
                                  )}
                                  {!canApprove && !canReject && (
                                    <span className="text-xs text-muted">View only</span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs text-danger">{d.rejectReason || '—'}</span>
                              )}
                            </Table.Cell>
                          ) : (
                            <Table.Cell className="hidden">{''}</Table.Cell>
                          )}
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
        isOpen={showRejectModal && Boolean(selectedReq)}
        onOpenChange={(open) => !open && setShowRejectModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {selectedReq && (
                <>
                  <Modal.Header>
                    <Modal.Heading className="text-danger">Reject Recharge</Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleRejectSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <Modal.Body className="space-y-4 pt-2">
                      <p className="text-sm text-muted">
                        Amount:{' '}
                        <strong className="text-foreground">₹{selectedReq.amount}</strong> (UTR:{' '}
                        {selectedReq.utr}) for {selectedReq.userName}
                      </p>

                      <TextField isRequired fullWidth>
                        <Label>Reason for Rejection</Label>
                        <TextArea
                          variant="secondary"
                          rows={3}
                          value={rejectReasonText}
                          onChange={(e) => setRejectReasonText(e.target.value)}
                          placeholder="e.g. UTR is invalid / payment not received in bank account / screenshot is fake"
                        />
                      </TextField>
                    </Modal.Body>
                    <Modal.Footer className="gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onPress={() => setShowRejectModal(false)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="danger" isDisabled={actionLoading}>
                        {actionLoading && <Spinner size="sm" color="current" />}
                        {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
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

export default AdminDeposits;
