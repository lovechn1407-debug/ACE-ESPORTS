import React, { useEffect, useState } from 'react';
import { ref, get } from 'firebase/database';
import { db } from '../../firebase';
import { Alert, Button, Card, Chip, Skeleton, Spinner, Table } from '@heroui/react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { Activity, Clock, RefreshCw, Wallet } from 'lucide-react';

interface SpenderItem {
  uid: string;
  name: string;
  email: string;
  totalDeposit: number;
}

interface ActiveItem {
  uid: string;
  name: string;
  email: string;
  matchCount: number;
}

interface InactiveItem {
  uid: string;
  name: string;
  email: string;
  lastLogin?: number;
}

const AdminAnalytics: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canRefresh = canControl('analytics', 'refresh');
  const canViewSpenders = canControl('analytics', 'viewSpenders');
  const canViewActivePlayers = canControl('analytics', 'viewActivePlayers');
  const canViewInactive = canControl('analytics', 'viewInactive');

  const [spenders, setSpenders] = useState<SpenderItem[]>([]);
  const [activePlayers, setActivePlayers] = useState<ActiveItem[]>([]);
  const [inactiveUsers, setInactiveUsers] = useState<InactiveItem[]>([]);

  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const usersSnap = await get(ref(db, 'users'));
      const usersData = usersSnap.exists() ? usersSnap.val() : {};

      const getUserMeta = (uid: string) => {
        const u = usersData[uid];
        return {
          name: u?.displayName || 'Player',
          email: u?.email || 'N/A',
        };
      };

      const depositsSnap = await get(ref(db, 'deposits'));
      const spendersMap: Record<string, number> = {};
      if (depositsSnap.exists()) {
        Object.values(depositsSnap.val()).forEach((d: any) => {
          if (d && d.status === 'completed' && d.userId && d.amount) {
            spendersMap[d.userId] = (spendersMap[d.userId] || 0) + d.amount;
          }
        });
      }
      const sortedSpenders = Object.entries(spendersMap)
        .map(([uid, totalDeposit]) => {
          const meta = getUserMeta(uid);
          return { uid, ...meta, totalDeposit };
        })
        .sort((a, b) => b.totalDeposit - a.totalDeposit)
        .slice(0, 10);
      setSpenders(sortedSpenders);

      const tournamentsSnap = await get(ref(db, 'tournaments'));
      const activeMap: Record<string, number> = {};
      if (tournamentsSnap.exists()) {
        tournamentsSnap.forEach((child) => {
          const t = child.val();
          const regs = t.registeredPlayers;
          if (regs) {
            Object.keys(regs).forEach((uid) => {
              activeMap[uid] = (activeMap[uid] || 0) + 1;
            });
          }
        });
      }
      const sortedActive = Object.entries(activeMap)
        .map(([uid, matchCount]) => {
          const meta = getUserMeta(uid);
          return { uid, ...meta, matchCount };
        })
        .sort((a, b) => b.matchCount - a.matchCount)
        .slice(0, 10);
      setActivePlayers(sortedActive);

      const fifteenDaysAgo = Date.now() - 15 * 24 * 60 * 60 * 1000;
      const inactiveList: InactiveItem[] = [];
      Object.entries(usersData).forEach(([uid, u]: any) => {
        if (!u.lastLogin || u.lastLogin < fifteenDaysAgo) {
          inactiveList.push({
            uid,
            name: u.displayName || 'Player',
            email: u.email || 'N/A',
            lastLogin: u.lastLogin,
          });
        }
      });
      inactiveList.sort((a, b) => (a.lastLogin || 0) - (b.lastLogin || 0));
      setInactiveUsers(inactiveList.slice(0, 15));
    } catch (err) {
      console.error('Error computing analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Performance &amp; User Analytics
          </h1>
          <p className="text-sm text-muted">
            Top spenders, most active tournament players, and 15+ day inactive accounts.
          </p>
        </div>
        {canRefresh && (
          <Button
            variant="secondary"
            size="sm"
            onPress={fetchAnalytics}
            isDisabled={loading}
          >
            {loading ? <Spinner size="sm" /> : <RefreshCw size={15} />}
            Refresh Data
          </Button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-96 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Top Spenders Card */}
          {canViewSpenders && (
          <Card className="h-full">
            <Card.Header className="flex flex-row items-center justify-between gap-3">
              <div>
                <Card.Title>Top Deposit Spenders</Card.Title>
                <Card.Description>Completed deposits leaderboard</Card.Description>
              </div>
              <Chip color="success" variant="soft" size="sm">
                <Wallet size={14} />
              </Chip>
            </Card.Header>
            <Card.Content>
              {spenders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  No deposit logs found.
                </p>
              ) : (
                <Table variant="secondary">
                  <Table.ScrollContainer>
                    <Table.Content aria-label="Top deposit spenders">
                      <Table.Header>
                        <Table.Column isRowHeader>Player</Table.Column>
                        <Table.Column className="text-right">Deposits</Table.Column>
                      </Table.Header>
                      <Table.Body>
                        {spenders.map((s) => (
                          <Table.Row key={s.uid}>
                            <Table.Cell>
                              <div className="max-w-[160px] truncate font-medium text-foreground" title={s.name}>
                                {s.name}
                              </div>
                              <div className="max-w-[160px] truncate text-xs text-muted">
                                {s.email}
                              </div>
                            </Table.Cell>
                            <Table.Cell className="text-right font-semibold text-success tabular-nums">
                              ₹{s.totalDeposit.toLocaleString('en-IN')}
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              )}
            </Card.Content>
          </Card>
          )}

          {/* Most Active Players Card */}
          {canViewActivePlayers && (
          <Card className="h-full">
            <Card.Header className="flex flex-row items-center justify-between gap-3">
              <div>
                <Card.Title>Most Active Players</Card.Title>
                <Card.Description>Highest tournament participation</Card.Description>
              </div>
              <Chip color="warning" variant="soft" size="sm">
                <Activity size={14} />
              </Chip>
            </Card.Header>
            <Card.Content>
              {activePlayers.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  No tournament activities recorded.
                </p>
              ) : (
                <Table variant="secondary">
                  <Table.ScrollContainer>
                    <Table.Content aria-label="Most active players">
                      <Table.Header>
                        <Table.Column isRowHeader>Player</Table.Column>
                        <Table.Column className="text-right">Matches</Table.Column>
                      </Table.Header>
                      <Table.Body>
                        {activePlayers.map((p) => (
                          <Table.Row key={p.uid}>
                            <Table.Cell>
                              <div className="max-w-[160px] truncate font-medium text-foreground" title={p.name}>
                                {p.name}
                              </div>
                              <div className="max-w-[160px] truncate text-xs text-muted">
                                {p.email}
                              </div>
                            </Table.Cell>
                            <Table.Cell className="text-right">
                              <Chip color="warning" variant="soft" size="sm">
                                {p.matchCount} Matches
                              </Chip>
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              )}
            </Card.Content>
          </Card>
          )}

          {/* Inactive Players Card */}
          {canViewInactive && (
          <Card className="h-full">
            <Card.Header className="flex flex-row items-center justify-between gap-3">
              <div>
                <Card.Title>Inactive Players (15d+)</Card.Title>
                <Card.Description>Accounts requiring re-engagement</Card.Description>
              </div>
              <Chip color="danger" variant="soft" size="sm">
                <Clock size={14} />
              </Chip>
            </Card.Header>
            <Card.Content>
              {inactiveUsers.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  All users are active.
                </p>
              ) : (
                <Table variant="secondary">
                  <Table.ScrollContainer className="max-h-96">
                    <Table.Content aria-label="Inactive players">
                      <Table.Header>
                        <Table.Column isRowHeader>Player</Table.Column>
                        <Table.Column className="text-right">Last Online</Table.Column>
                      </Table.Header>
                      <Table.Body>
                        {inactiveUsers.map((u) => (
                          <Table.Row key={u.uid}>
                            <Table.Cell>
                              <div className="max-w-[160px] truncate font-medium text-foreground" title={u.name}>
                                {u.name}
                              </div>
                              <div className="max-w-[160px] truncate text-xs text-muted">
                                {u.email}
                              </div>
                            </Table.Cell>
                            <Table.Cell className="text-right text-xs text-muted">
                              {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString() : 'Never'}
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              )}
            </Card.Content>
          </Card>
          )}
          {!canViewSpenders && !canViewActivePlayers && !canViewInactive && (
            <div className="lg:col-span-3">
              <Alert status="warning">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>No analytics cards are enabled for your role.</Alert.Description>
                </Alert.Content>
              </Alert>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminAnalytics;
