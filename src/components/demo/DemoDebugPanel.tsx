import React, { useEffect, useRef, useState } from 'react';
import { push, ref, runTransaction, set, update } from 'firebase/database';
import { db } from '../../firebase';
import { resetDemoDatabase } from '../../firebase-database-wrapper';
import { DEMO_BADGE_LIBRARY, DEMO_UID } from '../../demo/demoSeedData';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';
import { MAINTENANCE_TEMPLATES, getMaintenanceTemplate } from '../../utils/maintenancePresets';

const BADGE_EFFECTS = [
  { id: 'light-sweep', label: 'Sweep' },
  { id: 'glow', label: 'Glow' },
  { id: 'glitter-shine', label: 'Glitter' },
  { id: 'sparkle', label: 'Sparkle' },
] as const;

const DemoDebugPanel: React.FC = () => {
  const { userProfile } = useAuth();
  const { settings } = useSettings();

  const [expanded, setExpanded] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [moneyInput, setMoneyInput] = useState('1000');
  const [orgNameInput, setOrgNameInput] = useState(settings.appName || 'PHEONIX ESPORTS');

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 16, y: 420 };
    return { x: 16, y: Math.max(88, window.innerHeight - 150) };
  });

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setOrgNameInput(settings.appName || 'PHEONIX ESPORTS');
  }, [settings.appName]);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2000);
  };

  // Drag handlers on collapsed floating black circle
  const handleOrbPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    const maxX = Math.max(8, window.innerWidth - 58);
    const maxY = Math.max(8, window.innerHeight - 58);
    setPos({
      x: Math.min(maxX, Math.max(8, dragRef.current.origX + dx)),
      y: Math.min(maxY, Math.max(8, dragRef.current.origY + dy)),
    });
  };

  const handleOrbPointerUp = () => {
    const wasMoved = dragRef.current?.moved;
    dragRef.current = null;
    if (!wasMoved) setExpanded(true);
  };

  // 1. Toggle Maintenance Screen with Types
  const handleSetMaintenance = async (templateKey: string | null) => {
    if (!templateKey) {
      await update(ref(db, 'settings'), {
        maintenanceMode: false,
        maintenance: {
          ...(settings.maintenance || {}),
          isActive: false,
          updatedAt: Date.now(),
        },
      });
      flashToast('Maintenance OFF');
      return;
    }
    const tpl = getMaintenanceTemplate(templateKey);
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

  // 2. Add / Reduce Money
  const handleAdjustMoney = async (delta: number) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    let nextBal = 0;
    await runTransaction(ref(db, `users/${DEMO_UID}`), (curr: any) => {
      if (!curr) return curr;
      nextBal = Math.max(0, Number(curr.balance || 0) + delta);
      const nextWin =
        delta >= 0
          ? Number(curr.winningCash || 0)
          : Math.min(Number(curr.winningCash || 0), nextBal);
      const nextBonus =
        delta >= 0
          ? Number(curr.bonusCash || 0)
          : Math.min(Number(curr.bonusCash || 0), Math.max(0, nextBal - nextWin));
      return {
        ...curr,
        balance: nextBal,
        winningCash: nextWin,
        bonusCash: nextBonus,
      };
    });
    const txRef = push(ref(db, `transactions/${DEMO_UID}`));
    await set(txRef, {
      type: delta >= 0 ? 'admin_credit' : 'admin_debit',
      amount: delta,
      balanceAfter: nextBal,
      description: delta >= 0 ? `Debug Credit (+${delta})` : `Debug Debit (${delta})`,
      timestamp: Date.now(),
    });
    flashToast(`Balance: ₹${nextBal.toLocaleString('en-IN')}`);
  };

  // 3. Ban Self with Types
  const handleSetBanState = async (mode: 'active' | 'temporary' | 'permanent') => {
    if (mode === 'active') {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'active',
        banType: null,
        blockUntil: null,
        blockReason: null,
        blockedAt: null,
      });
      flashToast('Account Active');
    } else if (mode === 'temporary') {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'blocked',
        banType: 'temporary',
        blockUntil: Date.now() + 2 * 60 * 60 * 1000,
        blockReason: 'Temporary restriction triggered via Debug Panel.',
        blockedAt: Date.now(),
      });
      flashToast('Temporary Ban Active');
    } else {
      await update(ref(db, `users/${DEMO_UID}`), {
        status: 'blocked',
        banType: 'permanent',
        blockUntil: null,
        blockReason: 'Permanent ban simulation triggered via Debug Panel.',
        blockedAt: Date.now(),
      });
      flashToast('Permanent Ban Active');
    }
  };

  // 4. Change ESP Org Name
  const handleSaveOrgName = async () => {
    const trimmed = orgNameInput.trim();
    if (!trimmed) return;
    await update(ref(db, 'settings'), { appName: trimmed });
    flashToast('Org name updated');
  };

  // 5. Change Profile Badge & Effect
  const handleSelectBadge = async (
    badge: { imageUrl: string; name: string; effect: string; effectColor: string } | null
  ) => {
    if (!badge) {
      await update(ref(db, `users/${DEMO_UID}`), {
        appliedBadgeUrl: '',
        appliedBadgeEffect: 'none',
        appliedBadgeColor: '#FFFFFF',
      });
      flashToast('Badge removed');
      return;
    }
    await update(ref(db, `users/${DEMO_UID}`), {
      appliedBadgeUrl: badge.imageUrl,
      appliedBadgeEffect: badge.effect || 'light-sweep',
      appliedBadgeColor: badge.effectColor || '#FFFFFF',
    });
    flashToast(`Badge: ${badge.name}`);
  };

  const handleSelectBadgeEffect = async (effect: string) => {
    await update(ref(db, `users/${DEMO_UID}`), { appliedBadgeEffect: effect });
    flashToast(`Effect: ${effect}`);
  };

  const isMaintenanceOn = Boolean(settings.maintenance?.isActive ?? settings.maintenanceMode);
  const currentBanMode =
    userProfile?.status === 'blocked'
      ? userProfile?.banType === 'temporary'
        ? 'temporary'
        : 'permanent'
      : 'active';
  const currentBadgeUrl = (userProfile as any)?.appliedBadgeUrl || '';
  const currentBadgeEffect = (userProfile as any)?.appliedBadgeEffect || 'light-sweep';

  // ── Collapsed State: Minimal Black Floating Circle ──────────────────────────
  if (!expanded) {
    return (
      <button
        type="button"
        onPointerDown={handleOrbPointerDown}
        onPointerMove={handleOrbPointerMove}
        onPointerUp={handleOrbPointerUp}
        aria-label="Open Debug Panel"
        title="Debug Panel"
        style={{
          position: 'fixed',
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          zIndex: 9999,
          width: '48px',
          height: '48px',
          borderRadius: '50%',
          background: '#050507',
          border: '1px solid rgba(255, 255, 255, 0.22)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.75)',
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'grab',
          touchAction: 'none',
          padding: 0,
        }}
      >
        <i className="bi bi-sliders2" style={{ fontSize: '1.1rem', color: '#FFFFFF' }} />
      </button>
    );
  }

  // ── Expanded State: Sleek Matte-Black Mini Floating Popup ─────────────────
  const customAmt = Math.max(0, Math.round(Number(moneyInput) || 0));

  const sectionTitleStyle: React.CSSProperties = {
    fontSize: '0.66rem',
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: '#A1A1AA',
    marginBottom: '6px',
  };

  const btnBase: React.CSSProperties = {
    border: '1px solid rgba(255, 255, 255, 0.14)',
    background: '#111114',
    color: '#E4E4E7',
    borderRadius: '6px',
    padding: '6px 9px',
    fontSize: '0.68rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.15s ease, border-color 0.15s ease',
  };

  const inputBase: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    background: '#050507',
    border: '1px solid rgba(255, 255, 255, 0.16)',
    borderRadius: '6px',
    color: '#FFFFFF',
    padding: '6px 9px',
    fontSize: '0.72rem',
    outline: 'none',
  };

  return (
    <div
      style={{
        position: 'fixed',
        right: '12px',
        bottom: '16px',
        zIndex: 9999,
        width: 'min(324px, calc(100vw - 24px))',
        maxHeight: '84vh',
        background: '#050507',
        border: '1px solid rgba(255, 255, 255, 0.14)',
        borderRadius: '10px',
        boxShadow: '0 24px 56px rgba(0, 0, 0, 0.88)',
        color: '#F4F4F5',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: 'inherit',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 12px',
          background: '#09090C',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <i className="bi bi-sliders2" style={{ fontSize: '0.85rem', color: '#FFFFFF' }} />
          <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.04em', color: '#FFFFFF' }}>
            DEBUG PANEL
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => {
              resetDemoDatabase();
              flashToast('Demo Reset');
            }}
            title="Reset all demo changes"
            style={{
              ...btnBase,
              padding: '4px 8px',
              fontSize: '0.64rem',
              background: '#050507',
              color: '#D4D4D8',
            }}
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Minimize Debug Panel"
            style={{
              ...btnBase,
              width: '26px',
              height: '26px',
              padding: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#111114',
              color: '#FFFFFF',
            }}
          >
            <i className="bi bi-x-lg" style={{ fontSize: '0.7rem' }} />
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toastMsg && (
        <div
          style={{
            padding: '5px 12px',
            background: '#141418',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            color: '#FFFFFF',
            fontSize: '0.68rem',
            fontWeight: 600,
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Body */}
      <div
        style={{
          padding: '12px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* 1. Maintenance Screen with Types */}
        <div>
          <div style={sectionTitleStyle}>Maintenance Mode</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
            <button
              type="button"
              onClick={() => handleSetMaintenance(null)}
              style={{
                ...btnBase,
                gridColumn: '1 / -1',
                background: !isMaintenanceOn ? '#FFFFFF' : '#111114',
                color: !isMaintenanceOn ? '#050507' : '#D4D4D8',
                borderColor: !isMaintenanceOn ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
              }}
            >
              OFF (Live Site)
            </button>
            {MAINTENANCE_TEMPLATES.map((tpl) => {
              const active = isMaintenanceOn && settings.maintenance?.template === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => handleSetMaintenance(tpl.key)}
                  style={{
                    ...btnBase,
                    textAlign: 'left',
                    background: active ? '#FFFFFF' : '#111114',
                    color: active ? '#050507' : '#E4E4E7',
                    borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                  }}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Add / Reduce Money */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ ...sectionTitleStyle, marginBottom: 0 }}>Wallet Money</span>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#FFFFFF', fontVariantNumeric: 'tabular-nums' }}>
              ₹{Number(userProfile?.balance || 0).toLocaleString('en-IN')}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '5px', marginBottom: '6px' }}>
            {[100, 1000, 10000].map((amt) => (
              <button key={`+${amt}`} type="button" onClick={() => handleAdjustMoney(amt)} style={btnBase}>
                +{amt >= 1000 ? `${amt / 1000}K` : amt}
              </button>
            ))}
            {[-100, -1000, -10000].map((amt) => (
              <button key={`${amt}`} type="button" onClick={() => handleAdjustMoney(amt)} style={btnBase}>
                {amt <= -1000 ? `${amt / 1000}K` : amt}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '5px' }}>
            <input
              type="number"
              min={1}
              value={moneyInput}
              onChange={(e) => setMoneyInput(e.target.value)}
              placeholder="Amount"
              style={inputBase}
            />
            <button
              type="button"
              onClick={() => customAmt > 0 && handleAdjustMoney(customAmt)}
              style={{ ...btnBase, background: '#FFFFFF', color: '#050507', borderColor: '#FFFFFF' }}
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => customAmt > 0 && handleAdjustMoney(-customAmt)}
              style={btnBase}
            >
              Reduce
            </button>
          </div>
        </div>

        {/* 3. Ban Self with Types */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
          <div style={sectionTitleStyle}>Account Ban Status</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '5px' }}>
            {(
              [
                { id: 'active', label: 'Active' },
                { id: 'temporary', label: 'Temp Ban' },
                { id: 'permanent', label: 'Perm Ban' },
              ] as const
            ).map((opt) => {
              const active = currentBanMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSetBanState(opt.id)}
                  style={{
                    ...btnBase,
                    background: active ? '#FFFFFF' : '#111114',
                    color: active ? '#050507' : '#D4D4D8',
                    borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Change ESP Org Name */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
          <div style={sectionTitleStyle}>Esports Org Name</div>
          <div style={{ display: 'flex', gap: '5px' }}>
            <input
              type="text"
              value={orgNameInput}
              onChange={(e) => setOrgNameInput(e.target.value)}
              placeholder="Organisation Name"
              style={inputBase}
            />
            <button
              type="button"
              onClick={handleSaveOrgName}
              style={{ ...btnBase, background: '#FFFFFF', color: '#050507', borderColor: '#FFFFFF' }}
            >
              Save
            </button>
          </div>
        </div>

        {/* 5. Badge Changer */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px' }}>
          <div style={sectionTitleStyle}>Profile Badge</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '7px' }}>
            <button
              type="button"
              onClick={() => handleSelectBadge(null)}
              title="No Badge"
              style={{
                ...btnBase,
                width: '36px',
                height: '36px',
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: !currentBadgeUrl ? '#FFFFFF' : '#111114',
                color: !currentBadgeUrl ? '#050507' : '#A1A1AA',
                borderColor: !currentBadgeUrl ? '#FFFFFF' : 'rgba(255,255,255,0.14)',
                fontSize: '0.6rem',
              }}
            >
              None
            </button>
            {DEMO_BADGE_LIBRARY.map((b) => {
              const active = currentBadgeUrl === b.imageUrl;
              return (
                <button
                  key={b.name}
                  type="button"
                  onClick={() => handleSelectBadge(b)}
                  title={b.name}
                  style={{
                    width: '36px',
                    height: '36px',
                    padding: '3px',
                    borderRadius: '6px',
                    border: active ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.16)',
                    background: '#111114',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <img
                    src={b.imageUrl}
                    alt={b.name}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                </button>
              );
            })}
          </div>
          {currentBadgeUrl && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
              {BADGE_EFFECTS.map((eff) => {
                const active = currentBadgeEffect === eff.id;
                return (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => handleSelectBadgeEffect(eff.id)}
                    style={{
                      ...btnBase,
                      padding: '4px 5px',
                      fontSize: '0.6rem',
                      background: active ? '#FFFFFF' : '#111114',
                      color: active ? '#050507' : '#A1A1AA',
                      borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                    }}
                  >
                    {eff.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DemoDebugPanel;
