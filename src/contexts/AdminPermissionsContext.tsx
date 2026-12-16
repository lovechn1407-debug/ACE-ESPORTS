import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { auth, db } from '../firebase';

export interface AdminControlDef {
  id: string;
  label: string;
}

export interface AdminMenuDef {
  id: string;
  label: string;
  group: 'Overview' | 'Tournaments' | 'Players' | 'Finance' | 'Platform';
  controls: AdminControlDef[];
}

export type ControlPermissionsMap = Record<string, Record<string, boolean>>;

export const ADMIN_MENU_DEFINITIONS: AdminMenuDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    group: 'Overview',
    controls: [
      { id: 'viewKpis', label: 'View KPI Summary Cards' },
      { id: 'viewSignupChart', label: 'View 7-Day Signup Chart' },
    ],
  },
  {
    id: 'analytics',
    label: 'Player Analytics',
    group: 'Overview',
    controls: [
      { id: 'refresh', label: 'Refresh Analytics Data' },
      { id: 'viewSpenders', label: 'Top Deposit Spenders Card' },
      { id: 'viewActivePlayers', label: 'Most Active Players Card' },
      { id: 'viewInactive', label: 'Inactive Accounts Card' },
    ],
  },
  {
    id: 'games',
    label: 'Manage Games',
    group: 'Tournaments',
    controls: [
      { id: 'create', label: 'Add Game' },
      { id: 'edit', label: 'Edit Game' },
      { id: 'delete', label: 'Delete Game' },
    ],
  },
  {
    id: 'tournaments',
    label: 'Manage Matches',
    group: 'Tournaments',
    controls: [
      { id: 'create', label: 'Create Match' },
      { id: 'edit', label: 'Edit Match & Room Details' },
      { id: 'delete', label: 'Delete Match' },
      { id: 'viewPlayers', label: 'View Registered Players' },
      { id: 'removePlayer', label: 'Kick / Refund Player' },
    ],
  },
  {
    id: 'lanTournaments',
    label: 'LAN Tournaments',
    group: 'Tournaments',
    controls: [
      { id: 'create', label: 'Create LAN Event' },
      { id: 'edit', label: 'Edit Event, Lock & Complete' },
      { id: 'delete', label: 'Delete LAN Event' },
      { id: 'applications', label: 'Review / Advance / Reject Applications' },
      { id: 'manageMatches', label: 'Create & Delete LAN Matches' },
      { id: 'scorePoints', label: 'Edit Match Points & DQ' },
    ],
  },
  {
    id: 'score',
    label: 'Match Scores',
    group: 'Tournaments',
    controls: [
      { id: 'editScores', label: 'Edit Kills, Rank, Bonus & Sort' },
      { id: 'blacklist', label: 'Blacklist & Re-enable Teams' },
      { id: 'distributeBlacklist', label: 'Distribute Blacklisted Prize' },
      { id: 'creditWinnings', label: 'Credit All Winnings' },
      { id: 'refundMatch', label: 'Cancel & Refund Match' },
    ],
  },
  {
    id: 'leaderboard',
    label: 'Rank Leaderboard',
    group: 'Tournaments',
    controls: [
      { id: 'editWeights', label: 'Edit Rank & Earnings Inputs' },
      { id: 'save', label: 'Save Leaderboard Rankings' },
    ],
  },
  {
    id: 'users',
    label: 'Player Accounts',
    group: 'Players',
    controls: [
      { id: 'viewDetails', label: 'Inspect Player Profile Modal' },
      { id: 'adjustBalance', label: 'Credit / Deduct Wallet Balance' },
      { id: 'block', label: 'Suspend / Unblock Player' },
      { id: 'delete', label: 'Delete Player Profile' },
    ],
  },
  {
    id: 'badges',
    label: 'Player Badges',
    group: 'Players',
    controls: [
      { id: 'create', label: 'Create Badge' },
      { id: 'delete', label: 'Delete Badge' },
      { id: 'style', label: 'Configure & Save Badge Effects' },
      { id: 'assign', label: 'Assign Badges to Players' },
    ],
  },
  {
    id: 'earningZone',
    label: 'Earning Zone',
    group: 'Players',
    controls: [
      { id: 'spinConfig', label: 'Save Spin Cost & Limits' },
      { id: 'manageSectors', label: 'Add & Delete Wheel Sectors' },
      { id: 'manageMissions', label: 'Add & Delete Daily Missions' },
      { id: 'saveMilestones', label: 'Edit & Save Milestones' },
      { id: 'processClaims', label: 'Approve / Reject Voucher Claims' },
    ],
  },
  {
    id: 'reports',
    label: 'Match Disputes',
    group: 'Players',
    controls: [
      { id: 'reply', label: 'Send Dispute Chat Reply' },
      { id: 'resolve', label: 'Mark Dispute Resolved' },
      { id: 'refund', label: 'Issue Match Refund & Resolve' },
    ],
  },
  {
    id: 'referrals',
    label: 'Referral Audits',
    group: 'Players',
    controls: [
      { id: 'approve', label: 'Approve Referral Bonus' },
      { id: 'reject', label: 'Reject Referral Request' },
    ],
  },
  {
    id: 'withdrawals',
    label: 'Withdraw Requests',
    group: 'Finance',
    controls: [
      { id: 'approve', label: 'Approve & Mark Paid' },
      { id: 'reject', label: 'Reject & Refund Request' },
    ],
  },
  {
    id: 'deposits',
    label: 'Deposit Requests',
    group: 'Finance',
    controls: [
      { id: 'approve', label: 'Approve & Credit Deposit' },
      { id: 'reject', label: 'Reject Deposit Request' },
    ],
  },
  {
    id: 'promotions',
    label: 'Promotions Slider',
    group: 'Platform',
    controls: [
      { id: 'create', label: 'Add Promo Banner' },
      { id: 'edit', label: 'Edit Promo Banner' },
      { id: 'delete', label: 'Delete Promo Banner' },
    ],
  },
  {
    id: 'imageLibrary',
    label: 'Image Library',
    group: 'Platform',
    controls: [
      { id: 'upload', label: 'Upload Image Asset' },
      { id: 'copy', label: 'Copy Asset URL' },
      { id: 'delete', label: 'Delete Image Asset' },
    ],
  },
  {
    id: 'notifications',
    label: 'Broadcast Alerts',
    group: 'Platform',
    controls: [
      { id: 'sendGlobal', label: 'Send Global Broadcast' },
      { id: 'sendIndividual', label: 'Send Individual Alert' },
    ],
  },
  {
    id: 'theme',
    label: 'Live Theme Editor',
    group: 'Platform',
    controls: [
      { id: 'preview', label: 'Select Presets & Customize Preview' },
      { id: 'publish', label: 'Publish / Apply Live Theme' },
      { id: 'reset', label: 'Reset Theme to Default' },
    ],
  },
  {
    id: 'settings',
    label: 'Global Configs',
    group: 'Platform',
    controls: [
      { id: 'saveGeneral', label: 'Edit & Save App / Payment / Policies' },
      { id: 'maintenance', label: 'Toggle Maintenance Mode' },
      { id: 'hardRefresh', label: 'Broadcast Force Hard Refresh' },
      { id: 'manageCoupons', label: 'Create & Delete Promo Coupons' },
    ],
  },
  {
    id: 'staffs',
    label: 'Manage Staffs',
    group: 'Platform',
    controls: [
      { id: 'create', label: 'Create Staff Account' },
      { id: 'edit', label: 'Edit Staff Credentials & Rules' },
      { id: 'toggleStatus', label: 'Suspend / Activate Staff' },
    ],
  },
  {
    id: 'logs',
    label: 'Audit Logs',
    group: 'Platform',
    controls: [
      { id: 'viewActivityLogs', label: 'View Admin & Login Logs' },
      { id: 'viewFinanceLogs', label: 'View Transactions, Payouts & Disputes' },
    ],
  },
];

export const MENU_LABELS: Record<string, string> = Object.fromEntries(
  ADMIN_MENU_DEFINITIONS.map((m) => [m.id, m.label])
);

export function buildAllControlsForMenu(menuId: string, enabled: boolean): Record<string, boolean> {
  const def = ADMIN_MENU_DEFINITIONS.find((m) => m.id === menuId);
  if (!def) return {};
  return Object.fromEntries(def.controls.map((c) => [c.id, enabled]));
}

export function normalizeStaffControlPermissions(
  accessibleMenus: string[] = [],
  rawControls?: ControlPermissionsMap
): ControlPermissionsMap {
  const result: ControlPermissionsMap = {};
  ADMIN_MENU_DEFINITIONS.forEach((menu) => {
    const hasMenu = accessibleMenus.includes(menu.id);
    const existing = rawControls?.[menu.id];
    const map: Record<string, boolean> = {};
    menu.controls.forEach((ctrl) => {
      if (!hasMenu) {
        map[ctrl.id] = false;
      } else if (existing && typeof existing[ctrl.id] === 'boolean') {
        map[ctrl.id] = existing[ctrl.id];
      } else {
        // Backward compatibility: if menu was enabled before granular controls existed, default to allowed
        map[ctrl.id] = true;
      }
    });
    result[menu.id] = map;
  });
  return result;
}

interface AdminPermissionsContextValue {
  isStaff: boolean;
  staffId: string | null;
  accessibleMenus: string[];
  controlPermissions: ControlPermissionsMap;
  canAccessMenu: (menuId: string) => boolean;
  canControl: (menuId: string, controlId: string) => boolean;
}

const AdminPermissionsContext = createContext<AdminPermissionsContextValue>({
  isStaff: false,
  staffId: null,
  accessibleMenus: [],
  controlPermissions: {},
  canAccessMenu: () => true,
  canControl: () => true,
});

export const AdminPermissionsProvider: React.FC<{
  org?: string;
  children: React.ReactNode;
}> = ({ org, children }) => {
  const [staffSession, setStaffSession] = useState<any>(() => {
    try {
      const raw = sessionStorage.getItem('loggedInStaff');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const uid = staffSession?.uid;
    if (!uid || !org) return;
    if (staffSession?.org && staffSession.org !== org) {
      sessionStorage.removeItem('loggedInStaff');
      setStaffSession(null);
      return;
    }
    const staffRef = ref(db, `organisations/${org}/staffs/${uid}`);
    const unsub = onValue(staffRef, (snap) => {
      if (!snap.exists()) {
        sessionStorage.removeItem('loggedInStaff');
        setStaffSession(null);
        return;
      }
      const val = snap.val();
      if (!val.active) {
        sessionStorage.removeItem('loggedInStaff');
        auth.signOut().finally(() => window.location.reload());
        return;
      }
      setStaffSession((prev: any) => {
        const nextSession = {
          id: val.id || prev?.id,
          uid,
          org,
          accessibleMenus: val.accessibleMenus || [],
          controlPermissions: val.controlPermissions || {},
        };
        sessionStorage.setItem('loggedInStaff', JSON.stringify(nextSession));
        return nextSession;
      });
    });
    return () => unsub();
  }, [org, staffSession?.uid, staffSession?.org]);

  const value = useMemo<AdminPermissionsContextValue>(() => {
    const isStaff = Boolean(staffSession);
    const accessibleMenus: string[] = staffSession?.accessibleMenus || [];
    const controlPermissions: ControlPermissionsMap = staffSession?.controlPermissions || {};

    const canAccessMenu = (menuId: string) => {
      if (!isStaff) return true;
      return accessibleMenus.includes(menuId);
    };

    const canControl = (menuId: string, controlId: string) => {
      if (!isStaff) return true;
      if (!accessibleMenus.includes(menuId)) return false;
      const menuMap = controlPermissions[menuId];
      if (menuMap && typeof menuMap[controlId] === 'boolean') {
        return menuMap[controlId];
      }
      // Legacy staff records created before per-control rules retain full control of permitted menus
      return true;
    };

    return {
      isStaff,
      staffId: staffSession?.id || null,
      accessibleMenus,
      controlPermissions,
      canAccessMenu,
      canControl,
    };
  }, [staffSession]);

  return (
    <AdminPermissionsContext.Provider value={value}>
      {children}
    </AdminPermissionsContext.Provider>
  );
};

export const useAdminPermissions = () => useContext(AdminPermissionsContext);
