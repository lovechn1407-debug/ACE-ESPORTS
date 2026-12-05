import React, { useEffect, useState, useRef } from 'react';
import { ref, get } from 'firebase/database';
import { db } from '../../firebase';
import { Chart, registerables } from 'chart.js';
import { Alert, Card, Chip, Skeleton } from '@heroui/react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import {
  CheckCircle2,
  Clock,
  Flag,
  Gamepad2,
  Images,
  Trophy,
  Users,
  XOctagon
} from 'lucide-react';

Chart.register(...registerables);

const AdminDashboard: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canViewKpis = canControl('dashboard', 'viewKpis');
  const canViewSignupChart = canControl('dashboard', 'viewSignupChart');
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeTournaments: 0,
    finishedTournaments: 0,
    pendingWithdrawals: 0,
    completedWithdrawals: 0,
    rejectedWithdrawals: 0,
    totalGames: 0,
    totalPromotions: 0
  });
  const [loading, setLoading] = useState(true);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstanceRef = useRef<Chart | null>(null);
  const [chartReadyData, setChartReadyData] = useState<{ labels: string[]; data: number[] } | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [usersSnap, gamesSnap, promosSnap, tourneysSnap, withdrawalsSnap] = await Promise.all([
          get(ref(db, 'users')),
          get(ref(db, 'games')),
          get(ref(db, 'promotions')),
          get(ref(db, 'tournaments')),
          get(ref(db, 'withdrawals'))
        ]);

        let pendingSize = 0;
        let completedSize = 0;
        let rejectedSize = 0;
        if (withdrawalsSnap.exists()) {
          Object.values(withdrawalsSnap.val()).forEach((w: any) => {
            if (w?.status === 'pending') pendingSize++;
            else if (w?.status === 'completed') completedSize++;
            else if (w?.status === 'rejected') rejectedSize++;
          });
        }

        let activeCount = 0;
        let finishedCount = 0;
        if (tourneysSnap.exists()) {
          tourneysSnap.forEach((child) => {
            const status = child.val().status;
            if (status === 'ongoing' || status === 'upcoming') activeCount++;
            else finishedCount++;
          });
        }

        setStats({
          totalUsers: usersSnap.exists() ? usersSnap.size : 0,
          activeTournaments: activeCount,
          finishedTournaments: finishedCount,
          pendingWithdrawals: pendingSize,
          completedWithdrawals: completedSize,
          rejectedWithdrawals: rejectedSize,
          totalGames: gamesSnap.exists() ? gamesSnap.size : 0,
          totalPromotions: promosSnap.exists() ? promosSnap.size : 0
        });

        if (usersSnap.exists()) {
          const usersList: any[] = [];
          usersSnap.forEach((child) => {
            usersList.push(child.val());
          });

          const days = Array(7)
            .fill(0)
            .map((_, i) => {
              const d = new Date();
              d.setDate(d.getDate() - i);
              return d;
            })
            .reverse();

          const labels = days.map((d) =>
            d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          );
          const data = Array(7).fill(0);

          usersList.forEach((user) => {
            if (user.createdAt) {
              const signupDate = new Date(user.createdAt);
              for (let i = 0; i < 7; i++) {
                const dayStart = new Date(days[i]).setHours(0, 0, 0, 0);
                const dayEnd = new Date(days[i]).setHours(23, 59, 59, 999);
                if (signupDate.getTime() >= dayStart && signupDate.getTime() <= dayEnd) {
                  data[i]++;
                  break;
                }
              }
            }
          });

          setChartReadyData({ labels, data });
        }
      } catch (err) {
        console.error('Error loading dashboard stats:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  useEffect(() => {
    if (loading || !chartReadyData || !chartRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    chartInstanceRef.current = new Chart(chartRef.current, {
      type: 'bar',
      data: {
        labels: chartReadyData.labels,
        datasets: [
          {
            label: 'New Users',
            data: chartReadyData.data,
            backgroundColor: 'rgba(59, 130, 246, 0.72)',
            borderColor: 'rgb(96, 165, 250)',
            borderRadius: 6,
            borderWidth: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: { color: '#94A3B8', stepSize: 1 }
          },
          x: {
            grid: { display: false },
            ticks: { color: '#94A3B8' }
          }
        }
      }
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
      }
    };
  }, [loading, chartReadyData]);

  const kpis = [
    {
      label: 'Total Players',
      value: stats.totalUsers,
      icon: Users,
      chip: 'Registered',
      color: 'accent' as const
    },
    {
      label: 'Active Matches',
      value: stats.activeTournaments,
      icon: Trophy,
      chip: 'Upcoming / Live',
      color: 'success' as const
    },
    {
      label: 'Pending Payouts',
      value: stats.pendingWithdrawals,
      icon: Clock,
      chip: 'Needs review',
      color: 'warning' as const
    },
    {
      label: 'Completed Payouts',
      value: stats.completedWithdrawals,
      icon: CheckCircle2,
      chip: 'Settled',
      color: 'success' as const
    },
    {
      label: 'Rejected Payouts',
      value: stats.rejectedWithdrawals,
      icon: XOctagon,
      chip: 'Refunded',
      color: 'danger' as const
    },
    {
      label: 'Esport Games',
      value: stats.totalGames,
      icon: Gamepad2,
      chip: 'Catalog',
      color: 'default' as const
    },
    {
      label: 'Promotions',
      value: stats.totalPromotions,
      icon: Images,
      chip: 'Banners',
      color: 'default' as const
    },
    {
      label: 'Finished Matches',
      value: stats.finishedTournaments,
      icon: Flag,
      chip: 'Completed',
      color: 'default' as const
    }
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Dashboard Overview
          </h1>
          <p className="text-sm text-muted">
            Live tournament activity, player growth, and payout health across your platform.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          {canViewKpis && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.label} variant="default" className="gap-3">
                    <Card.Header className="flex-row items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted">{item.label}</span>
                      <Chip size="sm" variant="soft" color={item.color}>
                        {item.chip}
                      </Chip>
                    </Card.Header>
                    <Card.Content className="flex-row items-end justify-between">
                      <span className="text-3xl font-semibold tracking-tight text-foreground">
                        {item.value.toLocaleString('en-IN')}
                      </span>
                      <Icon className="size-5 text-muted" />
                    </Card.Content>
                  </Card>
                );
              })}
            </div>
          )}

          {canViewSignupChart && (
            <Card variant="default" className="gap-4">
              <Card.Header className="flex-row items-center justify-between">
                <div>
                  <Card.Title>New Player Signups</Card.Title>
                  <Card.Description>Daily registrations over the last 7 days</Card.Description>
                </div>
                <Chip size="sm" variant="soft" color="accent">
                  7 Days
                </Chip>
              </Card.Header>
              <Card.Content>
                <div className="relative h-72 w-full">
                  <canvas ref={chartRef}></canvas>
                </div>
              </Card.Content>
            </Card>
          )}

          {!canViewKpis && !canViewSignupChart && (
            <Alert status="warning">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>
                  No dashboard widgets are enabled for your staff role.
                </Alert.Description>
              </Alert.Content>
            </Alert>
          )}
        </>
      )}
    </div>
  );
};

export default AdminDashboard;
