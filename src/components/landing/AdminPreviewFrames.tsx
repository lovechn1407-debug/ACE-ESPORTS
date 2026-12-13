import React, { useEffect, useRef, useState } from 'react';

type AdminFrameKind = 'dashboard' | 'scoring' | 'scoring-crop' | 'editor';

interface ScaledCanvasProps {
  children: React.ReactNode;
  aspectRatio?: number;
  baseWidth?: number;
  baseHeight?: number;
}

const ScaledCanvas: React.FC<ScaledCanvasProps> = ({
  children,
  baseWidth = 1024,
  baseHeight = 498,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.58);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / baseWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [baseWidth]);

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: `${baseWidth} / ${baseHeight}`,
        overflow: 'hidden',
        background: '#0b0e14',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${baseWidth}px`,
          height: `${baseHeight}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
        }}
      >
        {children}
      </div>
    </div>
  );
};

const SIDEBAR_ITEMS: { label: string; group?: string; badge?: string }[] = [
  { group: 'OVERVIEW', label: 'Dashboard' },
  { label: 'Player Analytics' },
  { group: 'TOURNAMENTS', label: 'Manage Games' },
  { label: 'Manage Matches' },
  { label: 'LAN Tournaments' },
  { label: 'Match Scores' },
  { label: 'Rank Leaderboard' },
  { group: 'PLAYERS', label: 'Player Accounts' },
  { label: 'Player Badges' },
  { label: 'Earning Zone', badge: '18' },
  { label: 'Match Disputes' },
];

const AdminShell: React.FC<{ activeLabel: string; children: React.ReactNode }> = ({
  activeLabel,
  children,
}) => (
  <div
    style={{
      width: '1024px',
      height: '498px',
      display: 'flex',
      background: '#090c12',
      color: '#e4e7ef',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
    }}
  >
    {/* Left Sidebar */}
    <aside
      style={{
        width: '176px',
        flexShrink: 0,
        background: '#0d1017',
        borderRight: '1px solid #1e2536',
        display: 'flex',
        flexDirection: 'column',
        padding: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid #1e2536' }}>
        <div
          style={{
            width: '26px',
            height: '26px',
            borderRadius: '6px',
            overflow: 'hidden',
            border: '1px solid #2b354b',
            flexShrink: 0,
          }}
        >
          <img
            src="/images/landing/org-budh-vihar.webp"
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: '11px', color: '#eef2ff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            BUDH VIHAR ESP
          </div>
          <div style={{ fontSize: '10px', color: '#7a86a2' }}>/default</div>
        </div>
      </div>

      <div
        style={{
          marginTop: '10px',
          padding: '8px',
          borderRadius: '8px',
          background: '#131823',
          border: '1px solid #1e2536',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <div
          style={{
            width: '26px',
            height: '26px',
            borderRadius: '6px',
            background: '#1e2738',
            color: '#9ca9c8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: '10px',
          }}
        >
          AD
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '11px', color: '#eef2ff' }}>ADMIN</div>
          <div style={{ fontSize: '10px', color: '#22c55e' }}>Administrator</div>
        </div>
      </div>

      <div style={{ marginTop: '10px', flex: 1, overflow: 'hidden' }}>
        {SIDEBAR_ITEMS.map((item) => {
          const isActive = item.label === activeLabel;
          return (
            <div key={item.label}>
              {item.group && (
                <div
                  style={{
                    fontSize: '9px',
                    fontWeight: 700,
                    color: '#64708a',
                    letterSpacing: '0.06em',
                    padding: '8px 8px 3px',
                  }}
                >
                  {item.group}
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '5px 8px',
                  borderRadius: '7px',
                  fontSize: '11px',
                  fontWeight: isActive ? 600 : 500,
                  background: isActive ? '#1b2232' : 'transparent',
                  color: isActive ? '#ffffff' : '#94a0ba',
                }}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    style={{
                      fontSize: '9px',
                      fontWeight: 700,
                      padding: '1px 5px',
                      borderRadius: '999px',
                      background: '#3d1922',
                      color: '#f87171',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: '6px',
          padding: '7px 10px',
          borderRadius: '7px',
          background: '#2a1219',
          color: '#f87171',
          fontWeight: 600,
          fontSize: '11px',
        }}
      >
        Sign Out
      </div>
    </aside>

    {/* Right Content */}
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <div
        style={{
          height: '46px',
          padding: '0 18px',
          borderBottom: '1px solid #1e2536',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#0d1017',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: '14px', color: '#eef2ff' }}>{activeLabel}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
          <span style={{ padding: '4px 9px', borderRadius: '7px', background: '#161d2b', border: '1px solid #263044', color: '#d4a72c', fontWeight: 600 }}>
            740d left
          </span>
          <span style={{ padding: '4px 9px', borderRadius: '7px', background: '#161d2b', border: '1px solid #263044', color: '#cbd5e1' }}>
            Support
          </span>
          <span style={{ padding: '4px 10px', borderRadius: '7px', background: '#006fee', color: '#ffffff', fontWeight: 600 }}>
            Player Site
          </span>
        </div>
      </div>

      <div style={{ flex: 1, padding: '16px 18px', overflow: 'hidden', background: '#090c12' }}>
        {children}
      </div>
    </div>
  </div>
);

const ScoringPanelCard: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', color: '#e4e7ef' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div>
        <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>
          Bermuda Test 2 — Registered Players &amp; Score Inputs
        </div>
        <div style={{ fontSize: '11px', color: '#8f9bb8' }}>
          Solo Mode · Per Kill: 2 · Rank Prizes: #1 50 · #2 30 · #3 20
        </div>
      </div>
      <div style={{ display: 'flex', gap: '6px' }}>
        <span style={{ padding: '5px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #283349', fontSize: '11px', fontWeight: 600 }}>
          Sort by Kills
        </span>
        <span style={{ padding: '5px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #283349', fontSize: '11px', fontWeight: 600 }}>
          Auto Rank 1 to N
        </span>
      </div>
    </div>

    <div
      style={{
        background: '#111622',
        border: '1px solid #1e2536',
        borderRadius: '10px',
        overflow: 'hidden',
      }}
    >
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'left' }}>
        <thead>
          <tr style={{ background: '#151b2a', borderBottom: '1px solid #1e2536', color: '#8f9bb8' }}>
            <th style={{ padding: '8px 10px' }}>Player</th>
            <th style={{ padding: '8px 8px' }}>Per Kill</th>
            <th style={{ padding: '8px 8px', textAlign: 'center' }}>Kills</th>
            <th style={{ padding: '8px 8px', textAlign: 'center' }}>Bonus</th>
            <th style={{ padding: '8px 8px', textAlign: 'center' }}>Rank</th>
            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Calculated Prize</th>
          </tr>
        </thead>
        <tbody>
          {[
            { name: 'PRIME | LUFFY', uid: '6678867', kills: 9, bonus: 0, rank: 1, total: 68 },
            { name: 'RUDRA_FF', uid: '198472310', kills: 6, bonus: 0, rank: 2, total: 42 },
            { name: 'SHADOW_X9', uid: '558291044', kills: 5, bonus: 10, rank: 3, total: 40 },
            { name: 'APEX_ARJUN', uid: '849102348', kills: 3, bonus: 0, rank: 4, total: 6 },
            { name: 'ACE | THAKUR', uid: '7878686', kills: 0, bonus: 0, rank: 0, total: 0, dq: true },
          ].map((row) => (
            <tr key={row.uid} style={{ borderBottom: '1px solid #1a2132', opacity: row.dq ? 0.52 : 1 }}>
              <td style={{ padding: '8px 10px' }}>
                <div style={{ fontWeight: 600, color: '#eef2ff' }}>{row.name}</div>
                <div style={{ fontSize: '10px', color: '#7a86a2' }}>UID: {row.uid}</div>
              </td>
              <td style={{ padding: '8px', color: '#9ca9c8' }}>2</td>
              <td style={{ padding: '8px', textAlign: 'center' }}>
                <span style={{ display: 'inline-block', minWidth: '34px', padding: '3px 8px', borderRadius: '6px', background: '#192133', border: '1px solid #2b3853', fontWeight: 700 }}>
                  {row.kills}
                </span>
              </td>
              <td style={{ padding: '8px', textAlign: 'center' }}>
                <span style={{ display: 'inline-block', minWidth: '34px', padding: '3px 8px', borderRadius: '6px', background: '#192133', border: '1px solid #2b3853' }}>
                  {row.bonus}
                </span>
              </td>
              <td style={{ padding: '8px', textAlign: 'center' }}>
                <span style={{ display: 'inline-block', minWidth: '34px', padding: '3px 8px', borderRadius: '6px', background: '#192133', border: '1px solid #2b3853', fontWeight: 700, color: row.rank === 1 ? '#ffc21a' : '#eef2ff' }}>
                  {row.rank || '-'}
                </span>
              </td>
              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: row.total > 0 ? '#22c55e' : '#f87171' }}>
                {row.dq ? 'Disqualified' : row.total}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '2px' }}>
      <span style={{ padding: '7px 12px', borderRadius: '8px', background: '#2b1318', border: '1px solid #59232d', color: '#f87171', fontWeight: 600, fontSize: '11px' }}>
        Refund All Players
      </span>
      <div style={{ display: 'flex', gap: '8px' }}>
        <span style={{ padding: '7px 12px', borderRadius: '8px', background: '#171d2c', border: '1px solid #283349', color: '#eef2ff', fontWeight: 600, fontSize: '11px' }}>
          Save Draft
        </span>
        <span style={{ padding: '7px 14px', borderRadius: '8px', background: '#006fee', color: '#ffffff', fontWeight: 700, fontSize: '11px' }}>
          Credit Winnings &amp; Publish
        </span>
      </div>
    </div>
  </div>
);

export const AdminPreviewFrame: React.FC<{ kind: AdminFrameKind }> = ({ kind }) => {
  if (kind === 'scoring-crop') {
    return (
      <ScaledCanvas baseWidth={640} baseHeight={350}>
        <div style={{ width: '640px', height: '350px', background: '#0b0e14', padding: '16px', boxSizing: 'border-box' }}>
          <ScoringPanelCard />
        </div>
      </ScaledCanvas>
    );
  }

  if (kind === 'dashboard') {
    const kpis = [
      { label: 'Total Players', value: '27', chip: 'Active', color: '#38c8ff' },
      { label: 'Live & Upcoming', value: '8', chip: 'Matches', color: '#ffc21a' },
      { label: 'Pending Deposits', value: '2', chip: 'Queue', color: '#22c55e' },
      { label: 'Pending Withdraws', value: '1', chip: 'Queue', color: '#f59e0b' },
      { label: 'Earning Claims', value: '18', chip: 'Review', color: '#f87171' },
      { label: 'Open Disputes', value: '3', chip: 'Reports', color: '#a78bfa' },
      { label: 'Esport Games', value: '7', chip: 'Arenas', color: '#38c8ff' },
      { label: 'Staff Members', value: '2', chip: 'Active', color: '#22c55e' },
    ];
    return (
      <ScaledCanvas>
        <AdminShell activeLabel="Dashboard">
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>Dashboard Overview</div>
            <div style={{ fontSize: '11px', color: '#8f9bb8' }}>
              Live tournament activity, player growth, and payout health across your platform.
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginBottom: '12px' }}>
            {kpis.map((k) => (
              <div
                key={k.label}
                style={{
                  background: '#111622',
                  border: '1px solid #1e2536',
                  borderRadius: '10px',
                  padding: '10px 12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '10px', color: '#8f9bb8', fontWeight: 600 }}>{k.label}</span>
                  <span style={{ fontSize: '9px', padding: '1px 6px', borderRadius: '999px', background: '#182032', color: k.color, fontWeight: 700 }}>
                    {k.chip}
                  </span>
                </div>
                <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff' }}>{k.value}</div>
              </div>
            ))}
          </div>
          <div style={{ background: '#111622', border: '1px solid #1e2536', borderRadius: '10px', padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#eef2ff' }}>New Player Signups</div>
                <div style={{ fontSize: '10px', color: '#8f9bb8' }}>Daily registrations over the last 7 days</div>
              </div>
              <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '999px', background: '#17253d', color: '#38c8ff', fontWeight: 600 }}>
                7 Days
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '14px', height: '108px', padding: '8px 6px 0', borderBottom: '1px solid #1e2536' }}>
              {[38, 54, 46, 72, 61, 88, 79].map((h, i) => (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                  <div style={{ width: '100%', maxWidth: '48px', height: `${h}%`, background: '#006fee', borderRadius: '6px 6px 0 0' }} />
                  <span style={{ fontSize: '9px', color: '#7a86a2' }}>Day {i + 1}</span>
                </div>
              ))}
            </div>
          </div>
        </AdminShell>
      </ScaledCanvas>
    );
  }

  if (kind === 'scoring') {
    return (
      <ScaledCanvas>
        <AdminShell activeLabel="Match Scores">
          <ScoringPanelCard />
        </AdminShell>
      </ScaledCanvas>
    );
  }

  // Tournament Editor
  return (
    <ScaledCanvas>
      <AdminShell activeLabel="Manage Matches">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: '#ffffff' }}>Edit Tournament</div>
            <div style={{ fontSize: '11px', color: '#8f9bb8' }}>
              Create matches, publish Room ID &amp; password, configure prizes, and audit rosters.
            </div>
          </div>
          <span style={{ padding: '6px 12px', borderRadius: '8px', background: '#006fee', color: '#ffffff', fontWeight: 600, fontSize: '11px' }}>
            Save Tournament
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px' }}>
          <div style={{ background: '#111622', border: '1px solid #1e2536', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
            <div>
              <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Match Title *</div>
              <div style={{ padding: '7px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147', color: '#eef2ff' }}>
                Bermuda Test 2
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Game Category</div>
                <div style={{ padding: '7px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147' }}>
                  FF | KILL TO WIN
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Team Mode</div>
                <div style={{ padding: '7px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147' }}>
                  Squad Mode (4 Players)
                </div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              {[
                { label: 'Entry Fee', val: '10' },
                { label: 'Prize Pool', val: '100' },
                { label: 'Per Kill', val: '2' },
                { label: 'Max Spots', val: '50' },
              ].map((f) => (
                <div key={f.label}>
                  <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>{f.label}</div>
                  <div style={{ padding: '6px 8px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147', fontWeight: 600 }}>
                    {f.val}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Room ID</div>
                <div style={{ padding: '6px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147', fontWeight: 600 }}>
                  88492014
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Room Password</div>
                <div style={{ padding: '6px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147', fontWeight: 600 }}>
                  BV4420
                </div>
              </div>
            </div>
          </div>

          <div style={{ background: '#111622', border: '1px solid #1e2536', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
            <div>
              <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Prize Payout Mapping (&quot;Rank: Prize&quot;)</div>
              <div style={{ padding: '8px 10px', borderRadius: '7px', background: '#171d2c', border: '1px solid #263147', fontFamily: 'monospace', fontSize: '11px', lineHeight: 1.5 }}>
                1: 50{'\n'}
                <br />
                2: 30
                <br />
                3: 20
              </div>
            </div>
            <div>
              <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '4px' }}>Banned Items (3)</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {['All Vehicles', 'Horse', 'Double Vector'].map((b) => (
                  <span key={b} style={{ padding: '4px 8px', borderRadius: '6px', background: '#26141a', border: '1px solid #4e222a', color: '#fca5a5', fontSize: '10px', fontWeight: 600 }}>
                    {b}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '10px', color: '#8f9bb8', marginBottom: '3px' }}>Match Banner Preview</div>
              <div style={{ height: '72px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #263147' }}>
                <img
                  src="/images/landing/hero-kalahari.webp"
                  alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>
            </div>
          </div>
        </div>
      </AdminShell>
    </ScaledCanvas>
  );
};
