export interface NavBackEntry {
  id: number;
  onBack: () => void;
  isAlive?: () => boolean;
  popPending?: boolean;
}

const backStack: NavBackEntry[] = [];
let nextNavId = 0;
let listenerAttached = false;

function ensurePopStateListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  listenerAttached = true;

  window.addEventListener('popstate', (event) => {
    const state = event.state as { __esportsNavId?: number } | null;
    const targetId = typeof state?.__esportsNavId === 'number' ? state.__esportsNavId : 0;

    let handledLiveStep = false;
    while (backStack.length > 0 && backStack[backStack.length - 1].id > targetId) {
      const entry = backStack.pop()!;
      if (!entry.isAlive || entry.isAlive()) {
        entry.onBack();
        handledLiveStep = true;
      }
    }

    // If only stale/unmounted entries were popped and live steps remain beneath,
    // step back automatically so the user lands directly on a live previous screen.
    if (!handledLiveStep && backStack.length > 0) {
      window.history.back();
    }
  });
}

/**
 * Pushes an in-app navigation step onto both the internal back stack and `window.history`,
 * keeping the current URL unchanged so System Back returns to the exact previous screen/modal.
 */
export function pushBackStep(onBack: () => void, isAlive?: () => boolean): number {
  if (typeof window === 'undefined') return 0;
  ensurePopStateListener();

  const id = ++nextNavId;
  backStack.push({ id, onBack, isAlive });

  const prevState =
    window.history.state && typeof window.history.state === 'object' ? window.history.state : {};
  window.history.pushState({ ...prevState, __esportsNavId: id }, '', window.location.href);
  return id;
}

/**
 * Executes an in-app Back/Close action synchronized with `window.history`.
 * Calls `window.history.back()` if `stepId` is at the top of the stack (which triggers `onBack`);
 * otherwise invalidates `stepId` and invokes `fallbackClose` immediately.
 */
export function popBackStep(
  stepId: number | null | undefined,
  fallbackClose: () => void
): void {
  if (typeof window === 'undefined') {
    fallbackClose();
    return;
  }

  const top = backStack[backStack.length - 1];
  if (stepId && top && top.id === stepId) {
    if (top.popPending) return;
    top.popPending = true;
    window.history.back();
    return;
  }

  if (stepId) {
    const idx = backStack.findIndex((e) => e.id === stepId);
    if (idx !== -1) {
      backStack[idx].isAlive = () => false;
    }
  }
  fallbackClose();
}

/**
 * Marks a pushed navigation step stale if the view or modal closed without a history pop.
 */
export function invalidateBackStep(stepId: number | null | undefined): void {
  if (!stepId) return;
  const entry = backStack.find((e) => e.id === stepId);
  if (entry) {
    entry.isAlive = () => false;
  }
}
