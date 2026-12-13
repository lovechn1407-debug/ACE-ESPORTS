import React, { useEffect, useRef, useState } from 'react';
import { onValue, push, ref, runTransaction, set, update } from 'firebase/database';
import { db } from '../../firebase';
import { resetDemoDatabase } from '../../firebase-database-wrapper';
import { DEMO_UID } from '../../demo/demoSeedData';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import {
  THEME_PRESET_LIST,
  themePresets,
  useTheme,
  type FooterStyleMode,
  type HeaderStyleMode,
} from '../../contexts/ThemeContext';
import { MAINTENANCE_TEMPLATES, getMaintenanceTemplate } from '../../utils/maintenancePresets';

type DebugTab = 'site' | 'money' | 'match' | 'locks';

const QUICK_PRESETS = THEME_PRESET_LIST.filter((p) =>
  ['default', 'cyberpunk', 'diwali', 'emerald', 'cricket', 'holi', 'navratri', 'newYear'].includes(
    p.id
  )
);

const DemoDebugPanel: React.FC = () => {
  const { userProfile } = useAuth();
  const { settings } = useSettings();
  const { currentTheme } = useTheme();

  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<DebugTab>('site');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [deposits, setDeposits] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [tournaments, setTournaments] = useState<any[]>([]);

  const [appNameInput, setAppNameInput] = useState(settings.appName || 'ACE DEMO ARENA');
  const [marqueeInput, setMarqueeInput] = useState(settings.announcementText || '');

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 14, y: 420 };
    return { x: 14, y: Math.max(90, window.innerHeight - 160) };
  });
  const dragState = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    setAppNameInput(settings.appName || 'ACE DEMO ARENA');
    setMarqueeInput(settings.announcementText || '');
  }, [settings.appName, settings.announcementText]);

  useEffect(() => {
    const u1 = onValue(ref(db, 'deposits'), (snap) => {
      if (!snap.exists()) return setDeposits([]);
      setDeposits(
        Object.entries(snap.val())
          .map(([id, v]: any) => ({ id, ...v }))
          .filter((d) => d.status === 'pending')
      );
    });
    const u2 = onValue(ref(db, 'withdrawals'), (snap) => {
      if (!snap.exists()) return setWithdrawals([]);
      setWithdrawals(
        Object.entries(snap.val())
          .map(([id, v]: any) => ({ id, ...v }))
          .filter((w) => w.status === 'pending')
      );
    });
    const u3 = onValue(ref(db, 'earningZoneClaims'), (snap) => {
      if (!snap.exists()) return setClaims([]);
      setClaims(
        Object.entries(snap.val())
          .map(([id, v]: any) => ({ id, ...v }))
          .filter((c) => c.status === 'pending')
      );
    });
    const u4 = onValue(ref(db, 'tournaments'), (snap) => {
      if (!snap.exists()) return setTournaments([]);
      setTournaments(Object.entries(snap.val()).map(([id, v]: any) => ({ id, ...v })));
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragState.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = dragState.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) st.moved = true;
    const maxX = Math.max(12, window.innerWidth - 68);
    const maxY = Math.max(70, window.innerHeight - 68);
    setPos({
      x: Math.min(maxX, Math.max(8, st.origX + dx)),
      y: Math.min(maxY, Math.max(66, st.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    const wasMoved = dragState.current.moved;
    dragState.current.dragging = false;
    if (!wasMoved) setExpanded(true);
  };

  const handleCurrencyChange = async (currencySymbol: 'rupee' | 'diamond') => {
    await update(ref(db, 'settings'), { currencySymbol });
    flashToast(`Currency: ${currencySymbol === 'rupee' ? '₹ Rupee' : 'Diamond'}`);
  };

  const handleApplyPreset = async (presetKey: string) => {
    const presetColors = themePresets[presetKey] || themePresets.default;
    await set(ref(db, 'settings/theme'), {
      ...currentTheme,
      ...presetColors,
      activePreset: presetKey,
    });
    flashToast(`Theme: ${presetKey}`);
  };

  const handleHeaderFooterStyle = async (patch: {
    headerStyle?: HeaderStyleMode;
    footerStyle?: FooterStyleMode;
  }) => {
    await update(ref(db, 'settings/theme'), patch);
    flashToast('Chrome style updated');
  };

  const handleSaveSiteCopy = async () => {
    await update(ref(db, 'settings'), {
      appName: appNameInput.trim() || 'ACE DEMO ARENA',
      announcementText: marqueeInput.trim(),
    });
    flashToast('Site name & marquee updated');
  };

  const handleAdjustBalance = async (deltaBalance: number, deltaWinning = 0, deltaBonus = 0) => {
    let nextBal = 0;
    await runTransaction(ref(db, `users/${DEMO_UID}`), (curr: any) => {
      if (!curr) return curr;
      nextBal = Math.max(0, (curr.balance || 0) + deltaBalance);
      return {
        ...curr,
        balance: nextBal,
        winningCash: Math.max(0, (curr.winningCash || 0) + deltaWinning),
        bonusCash: Math.max(0, (curr.bonusCash || 0) + deltaBonus),
      };
    });
    const txRef = push(ref(db, `transactions/${DEMO_UID}`));
    await set(txRef, {
      type: deltaBalance >= 0 ? 'admin_credit' : 'admin_debit',
      amount: deltaBalance,
      balanceAfter: nextBal,
      description: 'Demo Admin Debug Balance Update',
      timestamp: Date.now(),
    });
    flashToast(`Balance: ₹${nextBal.toLocaleString('en-IN')}`);
  };

  const handleSetExact143380 = async () => {
    await update(ref(db, `users/${DEMO_UID}`), {
      balance: 143380,
      winningCash: 68380,
      bonusCash: 25000,
    });
    flashToast('Balance restored to ₹1,43,380');
  };

  const handleProcessDeposit = async (dep: any, approve: boolean) => {
    await update(ref(db, `deposits/${dep.id}`), {
      status: approve ? 'completed' : 'rejected',
      rejectReason: approve ? null : 'Rejected in Debug Panel',
      processedAt: Date.now(),
    });
    if (approve) {
      let nextBal = 0;
      await runTransaction(ref(db, `users/${dep.userId}`), (curr: any) => {
        if (!curr) return curr;
        nextBal = (curr.balance || 0) + Number(dep.amount || 0);
        return { ...curr, balance: nextBal };
      });
      const tRef = push(ref(db, `transactions/${dep.userId}`));
      await set(tRef, {
        type: 'deposit',
        amount: Number(dep.amount || 0),
        balanceAfter: nextBal,
        description: `Approved Deposit (UTR: ${dep.utr})`,
        timestamp: Date.now(),
      });
    }
    const nRef = push(ref(db, `users/${dep.userId}/notifications`));
    await set(nRef, {
      title: approve ? 'Deposit Approved' : 'Deposit Rejected',
      message: approve
        ? `₹${dep.amount} added to your wallet.`
        : `Deposit request of ₹${dep.amount} was rejected.`,
      timestamp: Date.now(),
    });
    flashToast(approve ? `Approved +₹${dep.amount}` : 'Deposit rejected');
  };

  const handleProcessWithdrawal = async (wd: any, approve: boolean) => {
    await update(ref(db, `withdrawals/${wd.id}`), {
      status: approve ? 'completed' : 'rejected',
      adminNote: approve ? 'Demo Paid via IMPS' : null,
      rejectReason: approve ? null : 'Rejected in Debug Panel',
      processedAt: Date.now(),
    });
    if (!approve) {
      let nextBal = 0;
      await runTransaction(ref(db, `users/${wd.userId}`), (curr: any) => {
        if (!curr) return curr;
        const amt = Number(wd.amount || 0);
        nextBal = (curr.balance || 0) + amt;
        return {
          ...curr,
          balance: nextBal,
          winningCash: (curr.winningCash || 0) + amt,
        };
      });
      const tRef = push(ref(db, `transactions/${wd.userId}`));
      await set(tRef, {
        type: 'withdraw_failed_refund',
        amount: Number(wd.amount || 0),
        balanceAfter: nextBal,
        description: 'Withdrawal Refunded by Demo Admin',
        timestamp: Date.now(),
      });
    }
    flashToast(approve ? `Paid ₹${wd.amount}` : `Refunded ₹${wd.amount}`);
  };

  const handleApproveVoucher = async (claim: any) => {
    const code = `ACE-${Math.floor(1000 + Math.random() * 9000)}-WIN`;
    await update(ref(db, `earningZoneClaims/${claim.id}`), {
      status: 'completed',
      voucherCode: code,
      pinEnabled: true,
      voucherPin: '7391',
      adminNote: 'Dispatched via Debug Panel',
      processedAt: Date.now(),
    });
    const nRef = push(ref(db, `users/${claim.userId}/notifications`));
    await set(nRef, {
      title: 'Voucher Ready!',
      message: `Your code ${code} for ${claim.itemLabel} is ready.`,
      timestamp: Date.now(),
    });
    flashToast(`Voucher code ${code} issued`);
  };

  const handleToggleIdPass = async (t: any) => {
    const next = !t.showIdPass;
    await update(ref(db, `tournaments/${t.id}`), {
      showIdPass: next,
      roomId: t.roomId || '78492015',
      roomPassword: t.roomPassword || 'ACE99',
    });
    flashToast(`${t.name}: ID/Pass ${next ? 'Visible' : 'Hidden'}`);
  };

  const handleCycleTourneyStatus = async (t: any, status: string) => {
    await update(ref(db, `tournaments/${t.id}`), {
      status,
      cancelledAt: status === 'cancelled' ? Date.now() : null,
    });
    if (status === 'cancelled' && t.registeredPlayers?.[DEMO_UID]) {
      const fee = t.registeredPlayers[DEMO_UID].amountPaid ?? t.entryFee ?? 0;
      let nextBal = 0;
      await runTransaction(ref(db, `users/${DEMO_UID}`), (curr: any) => {
        if (!curr) return curr;
        nextBal = (curr.balance || 0) + fee;
        const nextJoined = { ...(curr.joinedTournaments || {}) };
        delete nextJoined[t.id];
        return { ...curr, balance: nextBal, joinedTournaments: nextJoined };
      });
      const tRef = push(ref(db, `transactions/${DEMO_UID}`));
      await set(tRef, {
        type: 'match_cancelled_refund',
        amount: fee,
        balanceAfter: nextBal,
        description: `Cancelled match refund: ${t.name}`,
        timestamp: Date.now(),
      });
    }
    flashToast(`Match status -> ${status.toUpperCase()}`);
  };

  const handlePushSampleNotification = async () => {
    const nRef = push(ref(db, 'notifications'));
    await set(nRef, {
      title: 'Flash Bonus Match Live!',
      message: 'Double kill rewards unlocked for Bermuda Pro Scrims!',
      timestamp: Date.now(),
    });
    flashToast('Global notification sent!');
  };

  const handleResetSpinLimits = async () => {
    await update(ref(db, `users/${DEMO_UID}`), { earningZoneTracking: {} });
    await set(ref(db, 'earningZoneConfig/sectorDailyWins'), {});
    flashToast('Lucky Wheel daily spins reset');
  };

  const handleSetMaintenance = async (templateId: string | null) => {
    if (!templateId) {
      await update(ref(db, 'settings'), {
        maintenanceMode: false,
        'maintenance/isActive': false,
      });
      flashToast('Maintenance Mode OFF');
      return;
    }
    const tpl = getMaintenanceTemplate(templateId);
    await update(ref(db, 'settings'), {
      maintenanceMode: true,
      maintenance: {
        isActive: true,
        template: tpl.key,
        title: tpl.defaultTitle,
        description: tpl.defaultHtml,
        showTimer: true,
        endTime: Date.now() + 60 * 60 * 1000,
        updatedAt: Date.now(),
      },
    });
    flashToast(`Maintenance: ${tpl.label}`);
  };

  const handleSetBanState = async (mode: 'active' | 'temporary' | 'permanent') => {
    if (mode === 'active') {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'active',
        banType: null,
        blockUntil: null,
        blockReason: null,
        blockedAt: null,
      });
      flashToast('Player unbanned');
    } else if (mode === 'temporary') {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'blocked',
        banType: 'temporary',
        blockUntil: Date.now() + 2 * 3600 * 1000,
        blockReason: 'Simulated 2h Temp Ban from Debug Panel.',
        blockedAt: Date.now(),
      });
      flashToast('Temp Ban enabled');
    } else {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'blocked',
        banType: 'permanent',
        blockUntil: null,
        blockReason: 'Simulated Permanent Fair-Play Ban from Debug Panel.',
        blockedAt: Date.now(),
      });
      flashToast('Permanent Ban enabled');
    }
  };

  const handleResetAllDemo = () => {
    resetDemoDatabase();
    flashToast('All Demo Data Reset (₹1,43,380)');
  };

  const pendingTotal = deposits.length + withdrawals.length + claims.length;
  const isMaintenanceOn = Boolean(settings.maintenanceMode);
  const isUserBanned = userProfile?.status === 'blocked';

  return (
    <>
      {!expanded && (
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          title="Open Admin Debug Panel (Drag to move)"
          style={{
            position: 'fixed',
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            zIndex: 9999,
            width: '54px',
            height: '54px',
            borderRadius: '50%',
            border: '2px solid rgba(250, 204, 21, 0.78)',
            background: 'radial-gradient(circle at 30% 25%, #1E293B 0%, #090E1A 100%)',
            color: '#FACC15',
            boxShadow: '0 8px 26px rgba(0, 0, 0, 0.6), 0 0 18px rgba(250, 204, 21, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'grab',
            touchAction: 'none',
            padding: 0,
          }}
        >
          <i className="bi bi-sliders2" style={{ fontSize: '1.15rem', lineHeight: 1 }} />
          <span style={{ fontSize: '0.46rem', fontWeight: 800, letterSpacing: '0.06em', marginTop: '2px' }}>
            ADMIN
          </span>
          {(pendingTotal > 0 || isMaintenanceOn || isUserBanned) && (
            <span
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                minWidth: '18px',
                height: '18px',
                borderRadius: '999px',
                padding: '0 4px',
                background: isMaintenanceOn || isUserBanned ? '#EF4444' : '#22C55E',
                color: '#FFFFFF',
                fontSize: '0.58rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #090E1A',
              }}
            >
              {isMaintenanceOn || isUserBanned ? '!' : pendingTotal}
            </span>
          )}
        </button>
      )}

      {expanded && (
        <div
          role="dialog"
          aria-label="Admin Debug Panel"
          style={{
            position: 'fixed',
            bottom: '16px',
            right: '12px',
            left: '12px',
            maxWidth: '352px',
            marginLeft: 'auto',
            maxHeight: '76dvh',
            zIndex: 9999,
            borderRadius: '18px',
            background: 'rgba(11, 17, 32, 0.96)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid rgba(250, 204, 21, 0.28)',
            boxShadow: '0 20px 60px rgba(0, 0, 0, 0.78)',
            color: '#F1F5F9',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            fontFamily: "'Poppins', sans-serif",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '11px 13px',
              background: 'linear-gradient(90deg, rgba(250, 204, 21, 0.14), rgba(15, 23, 42, 0.6))',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <i className="bi bi-sliders2" style={{ color: '#FACC15', fontSize: '1rem' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.1 }}>
                  Admin Debug Panel
                </div>
                <div style={{ fontSize: '0.58rem', color: '#94A3B8' }}>
                  Live Sandbox · Resets on reload
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleResetAllDemo}
                title="Reset all demo changes back to initial ₹1,43,380"
                style={{
                  border: 'none',
                  borderRadius: '7px',
                  background: 'rgba(56, 189, 248, 0.16)',
                  color: '#38BDF8',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  padding: '4px 8px',
                  cursor: 'pointer',
                }}
              >
                <i className="bi bi-arrow-counterclockwise" /> Reset
              </button>
              <a
                href="/"
                title="Exit Demo to ACE Homepage"
                style={{
                  borderRadius: '7px',
                  background: 'rgba(255, 255, 255, 0.07)',
                  color: '#CBD5E1',
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  padding: '4px 7px',
                  textDecoration: 'none',
                }}
              >
                Home
              </a>
              <button
                type="button"
                aria-label="Collapse debug panel"
                onClick={() => setExpanded(false)}
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#CBD5E1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <i className="bi bi-dash-lg" style={{ fontSize: '0.8rem' }} />
              </button>
            </div>
          </div>

          {toastMsg && (
            <div
              style={{
                background: 'rgba(34, 197, 94, 0.16)',
                color: '#4ADE80',
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '5px 12px',
                textAlign: 'center',
                borderBottom: '1px solid rgba(34, 197, 94, 0.25)',
                flexShrink: 0,
              }}
            >
              {toastMsg}
            </div>
          )}

          {/* Sub Tabs */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '4px',
              padding: '7px 10px',
              background: '#080D1A',
              flexShrink: 0,
            }}
          >
            {[
              { id: 'site' as const, label: 'Site & UI' },
              { id: 'money' as const, label: `Money${pendingTotal ? ` (${pendingTotal})` : ''}` },
              { id: 'match' as const, label: 'Matches' },
              { id: 'locks' as const, label: 'Locks' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={{
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 4px',
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: activeTab === t.id ? '#FACC15' : 'rgba(255, 255, 255, 0.05)',
                  color: activeTab === t.id ? '#0F172A' : '#94A3B8',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: '11px' }}>
            {activeTab === 'site' && (
              <>
                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Currency Symbol
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleCurrencyChange('rupee')}
                      style={{
                        border: 'none',
                        borderRadius: '8px',
                        padding: '7px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: settings.currencySymbol === 'rupee' ? '#FACC15' : 'rgba(255,255,255,0.06)',
                        color: settings.currencySymbol === 'rupee' ? '#0F172A' : '#E2E8F0',
                      }}
                    >
                      ₹ Rupee Text
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCurrencyChange('diamond')}
                      style={{
                        border: 'none',
                        borderRadius: '8px',
                        padding: '7px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px',
                        background: settings.currencySymbol !== 'rupee' ? '#FACC15' : 'rgba(255,255,255,0.06)',
                        color: settings.currencySymbol !== 'rupee' ? '#0F172A' : '#E2E8F0',
                      }}
                    >
                      <img src="/images/diamond.png" alt="" style={{ width: '13px', height: 'auto' }} />
                      Diamond
                    </button>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Instant Theme Preset
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {QUICK_PRESETS.map((p) => {
                      const isCur = (currentTheme.activePreset || 'default') === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleApplyPreset(p.id)}
                          style={{
                            border: 'none',
                            borderRadius: '999px',
                            padding: '4px 9px',
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: isCur ? p.theme['accent-color'] : 'rgba(255,255,255,0.07)',
                            color: isCur ? '#0F172A' : '#E2E8F0',
                          }}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Header &amp; Footer Chrome
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {(['glass', 'gradient', 'solid'] as HeaderStyleMode[]).map((hs) => (
                      <button
                        key={hs}
                        type="button"
                        onClick={() => handleHeaderFooterStyle({ headerStyle: hs })}
                        style={{
                          border: 'none',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: currentTheme.headerStyle === hs ? '#38BDF8' : 'rgba(255,255,255,0.06)',
                          color: currentTheme.headerStyle === hs ? '#0F172A' : '#CBD5E1',
                        }}
                      >
                        Head: {hs}
                      </button>
                    ))}
                    {(['floating', 'glass', 'solid'] as FooterStyleMode[]).map((fs) => (
                      <button
                        key={fs}
                        type="button"
                        onClick={() => handleHeaderFooterStyle({ footerStyle: fs })}
                        style={{
                          border: 'none',
                          borderRadius: '6px',
                          padding: '4px 8px',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: currentTheme.footerStyle === fs ? '#C084FC' : 'rgba(255,255,255,0.06)',
                          color: currentTheme.footerStyle === fs ? '#0F172A' : '#CBD5E1',
                        }}
                      >
                        Nav: {fs}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <input
                    type="text"
                    value={appNameInput}
                    onChange={(e) => setAppNameInput(e.target.value)}
                    placeholder="Org Name"
                    style={{
                      width: '100%',
                      border: 'none',
                      borderRadius: '8px',
                      background: '#070B14',
                      color: '#F8FAFC',
                      padding: '7px 10px',
                      fontSize: '0.74rem',
                      outline: 'none',
                    }}
                  />
                  <input
                    type="text"
                    value={marqueeInput}
                    onChange={(e) => setMarqueeInput(e.target.value)}
                    placeholder="Announcement Marquee Text..."
                    style={{
                      width: '100%',
                      border: 'none',
                      borderRadius: '8px',
                      background: '#070B14',
                      color: '#F8FAFC',
                      padding: '7px 10px',
                      fontSize: '0.74rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSaveSiteCopy}
                    style={{
                      border: 'none',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #FACC15, #F59E0B)',
                      color: '#0F172A',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '7px',
                      cursor: 'pointer',
                    }}
                  >
                    Apply Name &amp; Marquee
                  </button>
                </div>
              </>
            )}

            {activeTab === 'money' && (
              <>
                <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '10px', padding: '9px 11px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '7px' }}>
                    <span style={{ fontSize: '0.68rem', color: '#94A3B8', fontWeight: 600 }}>Live Wallet Balance</span>
                    <strong style={{ fontSize: '0.96rem', color: '#4ADE80' }}>
                      ₹{(userProfile?.balance ?? 0).toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                    <button
                      type="button"
                      onClick={() => handleAdjustBalance(5000, 0, 0)}
                      style={{ border: 'none', borderRadius: '7px', padding: '6px 4px', background: 'rgba(34,197,94,0.16)', color: '#4ADE80', fontSize: '0.64rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      +₹5,000
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustBalance(2500, 2500, 0)}
                      style={{ border: 'none', borderRadius: '7px', padding: '6px 4px', background: 'rgba(56,189,248,0.16)', color: '#38BDF8', fontSize: '0.64rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      +₹2.5k Win
                    </button>
                    <button
                      type="button"
                      onClick={handleSetExact143380}
                      style={{ border: 'none', borderRadius: '7px', padding: '6px 4px', background: 'rgba(250,204,21,0.16)', color: '#FACC15', fontSize: '0.64rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      ₹1,43,380
                    </button>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Pending Deposits ({deposits.length})
                  </div>
                  {deposits.length === 0 ? (
                    <div style={{ fontSize: '0.68rem', color: '#64748B' }}>No pending deposits.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {deposits.map((d) => (
                        <div key={d.id} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '7px 9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <div style={{ fontSize: '0.68rem' }}>
                            <strong style={{ color: '#FFFFFF' }}>₹{d.amount}</strong>{' '}
                            <span style={{ color: '#94A3B8' }}>({d.utr})</span>
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button type="button" onClick={() => handleProcessDeposit(d, true)} style={{ border: 'none', borderRadius: '5px', padding: '3px 7px', background: '#22C55E', color: '#052E16', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' }}>Approve</button>
                            <button type="button" onClick={() => handleProcessDeposit(d, false)} style={{ border: 'none', borderRadius: '5px', padding: '3px 7px', background: '#EF4444', color: '#FFF', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' }}>Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Pending Withdrawals ({withdrawals.length})
                  </div>
                  {withdrawals.length === 0 ? (
                    <div style={{ fontSize: '0.68rem', color: '#64748B' }}>No pending withdrawals.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {withdrawals.map((w) => (
                        <div key={w.id} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '7px 9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <div style={{ fontSize: '0.68rem' }}>
                            <strong style={{ color: '#FFFFFF' }}>₹{w.amount}</strong>{' '}
                            <span style={{ color: '#94A3B8' }}>{w.methodDetails?.accountInfo}</span>
                          </div>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button type="button" onClick={() => handleProcessWithdrawal(w, true)} style={{ border: 'none', borderRadius: '5px', padding: '3px 7px', background: '#22C55E', color: '#052E16', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' }}>Pay</button>
                            <button type="button" onClick={() => handleProcessWithdrawal(w, false)} style={{ border: 'none', borderRadius: '5px', padding: '3px 7px', background: '#EF4444', color: '#FFF', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' }}>Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {claims.length > 0 && (
                  <div>
                    <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                      Pending Vouchers ({claims.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {claims.map((c) => (
                        <div key={c.id} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '7px 9px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{ fontSize: '0.68rem', color: '#FACC15', fontWeight: 700 }}>{c.itemLabel}</span>
                          <button type="button" onClick={() => handleApproveVoucher(c)} style={{ border: 'none', borderRadius: '5px', padding: '3px 8px', background: '#FACC15', color: '#0F172A', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer' }}>
                            Issue Code
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'match' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={handlePushSampleNotification}
                    style={{ border: 'none', borderRadius: '8px', padding: '8px', background: 'rgba(56,189,248,0.16)', color: '#38BDF8', fontSize: '0.66rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <i className="bi bi-bell-fill me-1" /> Push Alert
                  </button>
                  <button
                    type="button"
                    onClick={handleResetSpinLimits}
                    style={{ border: 'none', borderRadius: '8px', padding: '8px', background: 'rgba(168,85,247,0.18)', color: '#C084FC', fontSize: '0.66rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    <i className="bi bi-arrow-repeat me-1" /> Reset Wheel
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {tournaments.map((t) => (
                    <div key={t.id} style={{ background: 'rgba(255,255,255,0.04)', borderRadius: '9px', padding: '8px 10px' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '5px' }}>
                        {t.name}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleIdPass(t)}
                          style={{
                            border: 'none',
                            borderRadius: '5px',
                            padding: '3px 7px',
                            fontSize: '0.6rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: t.showIdPass ? '#22C55E' : 'rgba(255,255,255,0.08)',
                            color: t.showIdPass ? '#052E16' : '#CBD5E1',
                          }}
                        >
                          ID/Pass: {t.showIdPass ? 'ON' : 'OFF'}
                        </button>
                        {(['upcoming', 'ongoing', 'result', 'cancelled'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleCycleTourneyStatus(t, st)}
                            style={{
                              border: 'none',
                              borderRadius: '5px',
                              padding: '3px 6px',
                              fontSize: '0.58rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              textTransform: 'uppercase',
                              background: t.status === st ? '#FACC15' : 'rgba(255,255,255,0.06)',
                              color: t.status === st ? '#0F172A' : '#94A3B8',
                            }}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activeTab === 'locks' && (
              <>
                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Maintenance Mode Override
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    <button
                      type="button"
                      onClick={() => handleSetMaintenance(null)}
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        padding: '6px 10px',
                        fontSize: '0.66rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        background: !isMaintenanceOn ? '#22C55E' : 'rgba(255,255,255,0.07)',
                        color: !isMaintenanceOn ? '#052E16' : '#E2E8F0',
                      }}
                    >
                      OFF (Live)
                    </button>
                    {MAINTENANCE_TEMPLATES.map((tpl) => {
                      const activeTpl = isMaintenanceOn && settings.maintenance?.template === tpl.key;
                      return (
                        <button
                          key={tpl.key}
                          type="button"
                          onClick={() => handleSetMaintenance(tpl.key)}
                          style={{
                            border: 'none',
                            borderRadius: '7px',
                            padding: '6px 9px',
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: activeTpl ? '#EF4444' : 'rgba(239, 68, 68, 0.14)',
                            color: activeTpl ? '#FFFFFF' : '#FCA5A5',
                          }}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: '#94A3B8', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Player Account Ban State
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px' }}>
                    <button
                      type="button"
                      onClick={() => handleSetBanState('active')}
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        padding: '6px',
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: !isUserBanned ? '#22C55E' : 'rgba(255,255,255,0.07)',
                        color: !isUserBanned ? '#052E16' : '#E2E8F0',
                      }}
                    >
                      Active
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetBanState('temporary')}
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        padding: '6px',
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: userProfile?.banType === 'temporary' && isUserBanned ? '#F59E0B' : 'rgba(245,158,11,0.16)',
                        color: userProfile?.banType === 'temporary' && isUserBanned ? '#0F172A' : '#FCD34D',
                      }}
                    >
                      Temp Ban
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetBanState('permanent')}
                      style={{
                        border: 'none',
                        borderRadius: '7px',
                        padding: '6px',
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: userProfile?.banType === 'permanent' && isUserBanned ? '#EF4444' : 'rgba(239,68,68,0.16)',
                        color: userProfile?.banType === 'permanent' && isUserBanned ? '#FFFFFF' : '#FCA5A5',
                      }}
                    >
                      Perm Ban
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default DemoDebugPanel;
