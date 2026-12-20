import { auth } from '../firebase';
import { getCurrentOrg } from '../firebase-database-wrapper';

export const CASHFREE_MIN_DEPOSIT = 10;
export const CASHFREE_MAX_DEPOSIT = 1999;

export interface CashfreeInvoiceData {
  orderId: string;
  orderNumber?: number;
  orgSlug?: string;
  orgName: string;
  orgLogoUrl?: string;
  orgPhone?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  amount: number;
  coins?: number;
  currency?: string;
  feeAbsorbed?: boolean;
  paymentMethod?: string;
  paymentGroup?: string;
  paymentId?: string | null;
  status: string;
  balanceAfter?: number;
  createdAt?: number;
  paidAt?: number;
}

declare global {
  interface Window {
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<{ error?: { message?: string }; redirect?: boolean; paymentDetails?: any }>;
    };
  }
}

let sdkLoadPromise: Promise<void> | null = null;

export function loadCashfreeSdk(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser required.'));
  if (window.Cashfree) return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree SDK.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error('Failed to load Cashfree checkout SDK.'));
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export async function createCashfreeOrder(amount: number, customerName?: string): Promise<{
  orderId: string;
  paymentSessionId: string;
  env: 'sandbox' | 'production';
  amount: number;
  customerPhone: string;
}> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  const org = getCurrentOrg() || 'default';
  const resp = await fetch('/api/cashfree', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      action: 'createOrder',
      org,
      amount,
      customerName,
    }),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok || !data?.paymentSessionId) {
    throw new Error(data?.error || 'Could not initiate Cashfree payment.');
  }
  return {
    orderId: String(data.orderId),
    paymentSessionId: String(data.paymentSessionId),
    env: data.env === 'production' ? 'production' : 'sandbox',
    amount: Number(data.amount) || amount,
    customerPhone: String(data.customerPhone || ''),
  };
}

export async function verifyCashfreeOrder(orderId: string): Promise<{
  ok: boolean;
  status: string;
  credited: boolean;
  invoice: CashfreeInvoiceData | null;
}> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  const org = getCurrentOrg() || 'default';
  const resp = await fetch('/api/cashfree', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify({
      action: 'verifyOrder',
      org,
      orderId,
    }),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'Could not verify Cashfree payment.');
  }
  return {
    ok: true,
    status: String(data.status || 'PENDING').toUpperCase(),
    credited: Boolean(data.credited),
    invoice: data.invoice ? (data.invoice as CashfreeInvoiceData) : null,
  };
}
