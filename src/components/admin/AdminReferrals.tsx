import React, { useEffect, useState } from 'react';
import { ref, get, set, update, runTransaction, push, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useSettings } from '../../contexts/SettingsContext';
import { Button, Card, Chip, Skeleton, Table, Tabs } from '@heroui/react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface Referral {
  id: string;
  referrerUid: string;
  referrerEmail: string;
  referredUid: string;
  referredEmail: string;
  status: 'pending' | 'completed' | 'rejected';
  timestamp: number;
}

const AdminReferrals: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canApprove = canControl('referrals', 'approve');
  const canReject = canControl('referrals', 'reject');
  const { settings } = useSettings();
  const [activeTab, setActiveTab] = useState<'pending' | 'completed' | 'rejected'>('pending');
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchReferrals = async () => {
    setLoading(true);
    try {
      const snapshot = await get(ref(db, 'pendingReferrals'));
      if (snapshot.exists()) {
        const list = Object.entries(snapshot.val())
          .map(([id, val]: any) => ({
            id,
            ...val
          }))
          .filter((r: any) => {
            if (activeTab === 'pending') return r.status === 'pending';
            if (activeTab === 'completed') return r.status === 'completed';
            return r.status === 'rejected';
          });

        list.sort((a, b) => b.timestamp - a.timestamp);
        setReferrals(list);
      } else {
        setReferrals([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReferrals();
  }, [activeTab]);

  const handleApproveReferral = async (refItem: Referral) => {
    if (!canApprove) return;
    const bonus = settings.referralBonus ?? 5;
    if (
      !confirm(
        `Approve this referral and credit ₹${bonus} to ${refItem.referrerEmail}?`
      )
    )
      return;

    setActionLoading(true);
    try {
      const referrerRef = ref(db, `users/${refItem.referrerUid}`);
      await runTransaction(referrerRef, (prof) => {
        if (prof) {
          prof.balance = (prof.balance || 0) + bonus;
          prof.bonusCash = (prof.bonusCash || 0) + bonus;
          prof.referralEarnings = (prof.referralEarnings || 0) + bonus;
          prof.totalEarnings = (prof.totalEarnings || 0) + bonus;
          return prof;
        }
        return prof;
      });

      const updates: any = {};
      updates[`pendingReferrals/${refItem.id}/status`] = 'completed';
      updates[`pendingReferrals/${refItem.id}/processedAt`] = serverTimestamp();
      await update(ref(db), updates);

      const txKey = push(ref(db, `transactions/${refItem.referrerUid}`)).key;
      await set(ref(db, `transactions/${refItem.referrerUid}/${txKey}`), {
        type: 'referral_bonus',
        amount: bonus,
        description: `Referral Bonus for inviting: ${refItem.referredEmail}`,
        timestamp: serverTimestamp(),
        balanceAfter: (await get(ref(db, `users/${refItem.referrerUid}/balance`))).val()
      });

      const notifKey = push(ref(db, `users/${refItem.referrerUid}/notifications`)).key;
      await set(ref(db, `users/${refItem.referrerUid}/notifications/${notifKey}`), {
        title: 'Referral Bonus Credited',
        message: `Congratulations! Your referral link registration for '${refItem.referredEmail}' has been approved. ₹${bonus.toFixed(2)} credited to bonus wallet.`,
        timestamp: serverTimestamp()
      });

      fetchReferrals();
    } catch (err: any) {
      console.error(err);
      alert('Referral approval failed: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectReferral = async (refItem: Referral) => {
    if (!canReject) return;
    if (!confirm('Reject this referral request? No bonus will be paid.')) return;
    setActionLoading(true);
    try {
      const updates: any = {};
      updates[`pendingReferrals/${refItem.id}/status`] = 'rejected';
      updates[`pendingReferrals/${refItem.id}/processedAt`] = serverTimestamp();
      await update(ref(db), updates);
      fetchReferrals();
    } catch (err: any) {
      console.error(err);
      alert('Action failed: ' + err.message);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Referral Audits</h1>
          <p className="text-sm text-muted">Review and approve invite bonuses before crediting wallets.</p>
        </div>

        <Tabs
          selectedKey={activeTab}
          onSelectionChange={(key) => setActiveTab(key as 'pending' | 'completed' | 'rejected')}
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Referral status tabs">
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
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <Card variant="default" className="p-2">
          <Table variant="secondary">
            <Table.ScrollContainer>
              <Table.Content aria-label="Referrals audit table">
                <Table.Header>
                  <Table.Column isRowHeader>Date Linked</Table.Column>
                  <Table.Column>Inviter (Referrer)</Table.Column>
                  <Table.Column>Invited Player</Table.Column>
                  <Table.Column>Bonus</Table.Column>
                  <Table.Column className="text-right">
                    {activeTab === 'pending' ? 'Actions' : 'Status'}
                  </Table.Column>
                </Table.Header>
                <Table.Body
                  renderEmptyState={() => (
                    <div className="py-10 text-center text-sm text-muted">
                      No {activeTab} referrals found.
                    </div>
                  )}
                >
                  {referrals.map((r) => (
                    <Table.Row key={r.id}>
                      <Table.Cell className="text-xs text-muted">
                        {new Date(r.timestamp).toLocaleString([], {
                          dateStyle: 'short',
                          timeStyle: 'short'
                        })}
                      </Table.Cell>
                      <Table.Cell className="font-medium text-foreground">
                        {r.referrerEmail}
                      </Table.Cell>
                      <Table.Cell className="text-muted">{r.referredEmail}</Table.Cell>
                      <Table.Cell>
                        <Chip size="sm" variant="soft" color="warning">
                          ₹{settings.referralBonus ?? 5}
                        </Chip>
                      </Table.Cell>
                      <Table.Cell>
                        {activeTab === 'pending' ? (
                          <div className="flex justify-end gap-2">
                            {canApprove && (
                              <Button
                                size="sm"
                                variant="primary"
                                isDisabled={actionLoading}
                                onPress={() => handleApproveReferral(r)}
                                className="gap-1"
                              >
                                <CheckCircle2 className="size-3.5" />
                                Approve
                              </Button>
                            )}
                            {canReject && (
                              <Button
                                size="sm"
                                variant="danger-soft"
                                isDisabled={actionLoading}
                                onPress={() => handleRejectReferral(r)}
                                className="gap-1"
                              >
                                <XCircle className="size-3.5" />
                                Reject
                              </Button>
                            )}
                            {!canApprove && !canReject && (
                              <span className="text-xs text-muted">View only</span>
                            )}
                          </div>
                        ) : (
                          <div className="flex justify-end">
                            <Chip
                              size="sm"
                              variant="soft"
                              color={activeTab === 'completed' ? 'success' : 'danger'}
                            >
                              {activeTab}
                            </Chip>
                          </div>
                        )}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Card>
      )}
    </div>
  );
};

export default AdminReferrals;
