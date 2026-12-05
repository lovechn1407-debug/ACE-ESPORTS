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
import { CheckCircle2, Wallet, XCircle } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface Withdrawal {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  methodDetails?: {
    methodName: string;
    accountInfo: string;
  };
  method?: string;
  status: 'pending' | 'completed' | 'rejected';
  requestTimestamp: number;
  processedAt?: number;
  adminNote?: string;
  rejectReason?: string;
}

const AdminWithdrawals: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canApprove = canControl('withdrawals', 'approve');
  const canReject = canControl('withdrawals', 'reject');
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'rejected'>('pending');
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedReq, setSelectedReq] = useState<Withdrawal | null>(null);
  const [actionType, setActionType] = useState<'approve' | 'reject'>('approve');
  const [showModal, setShowModal] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const fetchWithdrawals = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'withdrawals'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val())
          .map(([id, val]: any) => ({
            id,
            ...val,
          }))
          .filter((w: any) => w.status === activeTab);
        list.sort((a, b) => b.requestTimestamp - a.requestTimestamp);
        setWithdrawals(list);
      } else {
        setWithdrawals([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWithdrawals();
  }, [activeTab]);

  const handleOpenAction = (req: Withdrawal, type: 'approve' | 'reject') => {
    if (type === 'approve' && !canApprove) return;
    if (type === 'reject' && !canReject) return;
    setSelectedReq(req);
    setActionType(type);
    setNoteText('');
    setShowModal(true);
  };

  const handleProcessAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionType === 'approve' && !canApprove) return;
    if (actionType === 'reject' && !canReject) return;
    if (!selectedReq) return;
    if (!noteText.trim()) {
      setFeedback({ status: 'danger', text: 'Please enter a note / reference code / reason.' });
      return;
    }

    setActionLoading(true);
    setFeedback(null);
    const processedTime = serverTimestamp();

    try {
      let alreadyProcessed = false;
      await runTransaction(ref(db, `withdrawals/${selectedReq.id}`), (currReq) => {
        if (!currReq) return currReq;
        if (currReq.status !== 'pending') {
          alreadyProcessed = true;
          return;
        }
        currReq.status = actionType === 'approve' ? 'completed' : 'rejected';
        if (actionType === 'approve') {
          currReq.adminNote = noteText.trim();
        } else {
          currReq.rejectReason = noteText.trim();
        }
        currReq.processedAt = processedTime;
        return currReq;
      });

      if (alreadyProcessed) {
        setFeedback({ status: 'danger', text: 'This withdrawal request has already been processed.' });
        setShowModal(false);
        fetchWithdrawals();
        return;
      }

      const updates: any = {};

      if (actionType === 'approve') {
        const notifKey = push(ref(db, `users/${selectedReq.userId}/notifications`)).key;
        updates[`users/${selectedReq.userId}/notifications/${notifKey}`] = {
          title: 'Withdrawal Approved',
          message: `Your withdrawal request of ₹${selectedReq.amount.toFixed(2)} has been processed. Info: ${noteText.trim()}`,
          timestamp: serverTimestamp(),
        };

        await update(ref(db), updates);
      } else {
        const userRef = ref(db, `users/${selectedReq.userId}`);

        await runTransaction(userRef, (prof) => {
          if (prof) {
            prof.winningCash = (prof.winningCash || 0) + selectedReq.amount;
            prof.balance = (prof.balance || 0) + selectedReq.amount;
            return prof;
          }
          return prof;
        });

        const txKey = push(ref(db, `transactions/${selectedReq.userId}`)).key;
        updates[`transactions/${selectedReq.userId}/${txKey}`] = {
          type: 'withdraw_failed_refund',
          amount: selectedReq.amount,
          description: `Withdrawal Rejected: ${noteText.trim()}`,
          timestamp: serverTimestamp(),
          balanceAfter: (await get(ref(db, `users/${selectedReq.userId}/balance`))).val(),
        };

        const notifKey = push(ref(db, `users/${selectedReq.userId}/notifications`)).key;
        updates[`users/${selectedReq.userId}/notifications/${notifKey}`] = {
          title: 'Withdrawal Rejected',
          message: `Withdrawal request of ₹${selectedReq.amount.toFixed(2)} was rejected. Reason: ${noteText.trim()}. Funds returned to winning balance.`,
          timestamp: serverTimestamp(),
        };

        await update(ref(db), updates);
      }

      const logRef = push(ref(db, 'adminLogs'));
      const loggedInStaffStr = sessionStorage.getItem('loggedInStaff');
      const loggedInStaff = loggedInStaffStr ? JSON.parse(loggedInStaffStr) : null;
      await update(ref(db), {
        [`adminLogs/${logRef.key!}`]: {
          actor: loggedInStaff?.id || auth.currentUser?.email || 'admin',
          actorType: loggedInStaff ? 'staff' : 'admin',
          event: actionType === 'approve' ? 'approve_withdrawal' : 'reject_withdrawal',
          description:
            actionType === 'approve'
              ? `Approved withdrawal of ₹${selectedReq.amount} for ${selectedReq.userName}. Ref: ${noteText.trim()}`
              : `Rejected withdrawal of ₹${selectedReq.amount} for ${selectedReq.userName}. Reason: ${noteText.trim()}`,
          targetUser: selectedReq.userId,
          amount: selectedReq.amount,
          timestamp: Date.now(),
        },
      }).catch(() => { });

      setFeedback({
        status: 'success',
        text:
          actionType === 'approve'
            ? 'Withdrawal request approved successfully.'
            : 'Withdrawal rejected. Funds returned to player winning balance.',
      });

      setShowModal(false);
      fetchWithdrawals();
    } catch (err: any) {
      console.error(err);
      setFeedback({ status: 'danger', text: 'Action failed: ' + err.message });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Withdrawal Requests
        </h1>
        <p className="text-sm text-muted">
          Verify payout details, approve bank/UPI transfers, or reject and refund winning cash.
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
          <Tabs.List aria-label="Withdrawal status filter">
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
                <Table.Content aria-label={`${activeTab} withdrawals table`}>
                  <Table.Header>
                    <Table.Column>Requested At</Table.Column>
                    {activeTab !== 'pending' ? (
                      <Table.Column>Processed At</Table.Column>
                    ) : (
                      <Table.Column className="hidden">_</Table.Column>
                    )}
                    <Table.Column isRowHeader>Player Account</Table.Column>
                    <Table.Column>Amount</Table.Column>
                    <Table.Column>Payment Details</Table.Column>
                    <Table.Column>
                      {activeTab === 'pending'
                        ? 'Actions'
                        : activeTab === 'completed'
                          ? 'Admin Note'
                          : 'Rejection Reason'}
                    </Table.Column>
                  </Table.Header>
                  <Table.Body
                    renderEmptyState={() => (
                      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted">
                        <Wallet size={28} />
                        <p className="text-sm">No {activeTab} withdrawals found.</p>
                      </div>
                    )}
                  >
                    {withdrawals.map((w) => {
                      const reqTime = new Date(w.requestTimestamp).toLocaleString([], {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      });
                      const procTime = w.processedAt
                        ? new Date(w.processedAt).toLocaleString([], {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })
                        : '';
                      const methodStr = w.methodDetails?.methodName || w.method || 'N/A';
                      const methodVal = w.methodDetails?.accountInfo || 'N/A';

                      return (
                        <Table.Row key={w.id}>
                          <Table.Cell className="whitespace-nowrap text-xs text-muted">
                            {reqTime}
                          </Table.Cell>
                          {activeTab !== 'pending' ? (
                            <Table.Cell className="whitespace-nowrap text-xs text-muted">
                              {procTime}
                            </Table.Cell>
                          ) : (
                            <Table.Cell className="hidden">{''}</Table.Cell>
                          )}
                          <Table.Cell>
                            <div className="font-medium text-foreground">{w.userName}</div>
                            <div className="text-xs text-muted">{w.userEmail}</div>
                          </Table.Cell>
                          <Table.Cell className="font-semibold text-accent tabular-nums">
                            ₹{w.amount}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="space-y-1">
                              <Chip variant="soft" size="sm">
                                {methodStr}
                              </Chip>
                              <div className="max-w-[200px] break-all font-mono text-xs text-muted">
                                {methodVal}
                              </div>
                            </div>
                          </Table.Cell>
                          <Table.Cell>
                            {activeTab === 'pending' ? (
                              <div className="flex items-center gap-2">
                                {canApprove && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onPress={() => handleOpenAction(w, 'approve')}
                                  >
                                    <CheckCircle2 size={14} />
                                    Approve
                                  </Button>
                                )}
                                {canReject && (
                                  <Button
                                    variant="danger-soft"
                                    size="sm"
                                    onPress={() => handleOpenAction(w, 'reject')}
                                  >
                                    <XCircle size={14} />
                                    Reject
                                  </Button>
                                )}
                                {!canApprove && !canReject && (
                                  <span className="text-xs text-muted">View only</span>
                                )}
                              </div>
                            ) : activeTab === 'completed' ? (
                              <span className="text-xs text-muted">{w.adminNote || '—'}</span>
                            ) : (
                              <span className="text-xs text-danger">{w.rejectReason || '—'}</span>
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
        isOpen={showModal && Boolean(selectedReq)}
        onOpenChange={(open) => !open && setShowModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {selectedReq && (
                <>
                  <Modal.Header>
                    <Modal.Heading>
                      {actionType === 'approve' ? 'Approve Withdrawal' : 'Reject Withdrawal'}
                    </Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleProcessAction} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <Modal.Body className="space-y-4 pt-2">
                      <p className="text-sm text-muted">
                        Amount:{' '}
                        <strong className="text-foreground">₹{selectedReq.amount}</strong> to{' '}
                        {selectedReq.userName} ({selectedReq.userEmail})
                      </p>

                      <TextField isRequired fullWidth>
                        <Label>
                          {actionType === 'approve' ? 'Payment Reference Note' : 'Rejection Reason'}
                        </Label>
                        <TextArea
                          variant="secondary"
                          rows={3}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder={
                            actionType === 'approve'
                              ? 'e.g. Sent via GPay (Txn ID: 94829)'
                              : 'e.g. Invalid UPI ID / UPI ID not matching account name'
                          }
                        />
                      </TextField>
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
                        type="submit"
                        variant={actionType === 'approve' ? 'primary' : 'danger'}
                        isDisabled={actionLoading}
                      >
                        {actionLoading && <Spinner size="sm" color="current" />}
                        {actionLoading
                          ? 'Processing...'
                          : actionType === 'approve'
                            ? 'Approve'
                            : 'Reject'}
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

export default AdminWithdrawals;
