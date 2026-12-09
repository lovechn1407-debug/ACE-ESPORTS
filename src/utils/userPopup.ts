export type UserPopupTone = 'error' | 'success' | 'warning' | 'info';

export interface UserPopupRequest {
  id: number;
  kind: 'alert' | 'confirm';
  title: string;
  message: string;
  tone: UserPopupTone;
  confirmLabel: string;
  cancelLabel: string;
  resolve: (result: boolean) => void;
}

type PopupListener = (queue: UserPopupRequest[]) => void;

let nextId = 1;
let queue: UserPopupRequest[] = [];
const listeners = new Set<PopupListener>();

const notify = () => {
  const snapshot = [...queue];
  listeners.forEach((fn) => fn(snapshot));
};

export const subscribeUserPopups = (listener: PopupListener): (() => void) => {
  listeners.add(listener);
  listener([...queue]);
  return () => {
    listeners.delete(listener);
  };
};

export const dismissTopUserPopup = (result: boolean) => {
  const current = queue[0];
  if (!current) return;
  queue = queue.slice(1);
  notify();
  current.resolve(result);
};

const inferAlertMeta = (rawMessage: string): { title: string; tone: UserPopupTone } => {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();

  if (lower.startsWith('copied')) {
    return { title: 'Copied', tone: 'success' };
  }
  if (lower.includes('already claimed') || lower.startsWith('locked:')) {
    return { title: lower.startsWith('locked:') ? 'Locked' : 'Already Claimed', tone: 'warning' };
  }
  if (
    lower.includes('failed') ||
    lower.includes('error') ||
    lower.includes('denied') ||
    lower.includes('blocked') ||
    lower.includes('invalid')
  ) {
    return { title: lower.includes('payment') ? 'Payment Failed' : 'Action Failed', tone: 'error' };
  }
  if (
    lower.includes('success') ||
    lower.includes('congratulations') ||
    lower.includes('claimed') ||
    lower.includes('updated') ||
    lower.includes('uploaded') ||
    lower.includes('submitted') ||
    lower.includes('registered') ||
    lower.includes('copied') ||
    lower.includes('ad watched')
  ) {
    return { title: 'Success', tone: 'success' };
  }
  if (
    lower.includes('please') ||
    lower.includes('required') ||
    lower.includes('must ') ||
    lower.includes('already full') ||
    lower.includes('agree')
  ) {
    return { title: 'Notice', tone: 'warning' };
  }
  return { title: 'Notice', tone: 'info' };
};

export const showUserAlert = (
  message: string,
  opts?: {
    title?: string;
    tone?: UserPopupTone;
    confirmLabel?: string;
  }
): Promise<void> => {
  const inferred = inferAlertMeta(message);
  return new Promise((resolve) => {
    queue = [
      ...queue,
      {
        id: nextId++,
        kind: 'alert',
        title: opts?.title || inferred.title,
        message,
        tone: opts?.tone || inferred.tone,
        confirmLabel: opts?.confirmLabel || 'Okay',
        cancelLabel: 'Cancel',
        resolve: () => resolve(),
      },
    ];
    notify();
  });
};

export const showUserConfirm = (
  message: string,
  opts?: {
    title?: string;
    tone?: UserPopupTone;
    confirmLabel?: string;
    cancelLabel?: string;
  }
): Promise<boolean> => {
  return new Promise((resolve) => {
    queue = [
      ...queue,
      {
        id: nextId++,
        kind: 'confirm',
        title: opts?.title || 'Confirm Action',
        message,
        tone: opts?.tone || 'warning',
        confirmLabel: opts?.confirmLabel || 'Confirm',
        cancelLabel: opts?.cancelLabel || 'Cancel',
        resolve,
      },
    ];
    notify();
  });
};
