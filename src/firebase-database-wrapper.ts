import * as realDb from '@firebase/database';
import { createDemoSeedData } from './demo/demoSeedData';

export * from '@firebase/database';

export function getCurrentOrg(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname;
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const firstSegment = segments[0];
  if (
    firstSegment === 'master' ||
    firstSegment === 'index.html' ||
    firstSegment === 'admin' ||
    firstSegment === 'privacy' ||
    firstSegment === 'privacy-policy' ||
    firstSegment === 'refund-policy' ||
    firstSegment === 'terms' ||
    firstSegment === 'terms-and-conditions'
  ) {
    return null;
  }
  return firstSegment;
}

export function isDemoMode(): boolean {
  return getCurrentOrg() === 'demo';
}

// ---------------------------------------------------------------------------
// Ephemeral In-Memory RTDB Engine (active strictly when pathname is /demo)
// Never persists to localStorage or real Firebase; resets fresh on reload.
// ---------------------------------------------------------------------------

const DEMO_SERVER_TS = { __demoServerTimestamp: true };

interface DemoConstraint {
  kind: 'orderByChild' | 'equalTo' | 'limitToLast';
  value: any;
}

interface DemoRef {
  __isDemoRef: true;
  path: string;
  key: string | null;
  constraints?: DemoConstraint[];
}

interface DemoListener {
  id: number;
  refObj: DemoRef;
  cb: (snap: any) => void;
}

let demoRoot: Record<string, any> | null = null;
let demoPushSeq = 0;
let demoListenerSeq = 0;
const demoListeners = new Map<number, DemoListener>();

function ensureDemoRoot(): Record<string, any> {
  if (!demoRoot) {
    demoRoot = createDemoSeedData() as Record<string, any>;
  }
  return demoRoot;
}

function normalizePath(p?: string): string {
  if (!p) return '';
  return p.replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/');
}

function makeDemoRef(rawPath: string, constraints?: DemoConstraint[]): DemoRef {
  const clean = normalizePath(rawPath);
  const parts = clean ? clean.split('/') : [];
  return {
    __isDemoRef: true,
    path: clean,
    key: parts.length > 0 ? parts[parts.length - 1] : null,
    constraints,
  };
}

function cloneVal<T>(v: T): T {
  if (v === undefined || v === null || typeof v !== 'object') return v;
  return JSON.parse(JSON.stringify(v));
}

function resolveTimestamps(val: any): any {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object') {
    if ((val as any).__demoServerTimestamp || (val as any)['.sv'] === 'timestamp') {
      return Date.now();
    }
    if (Array.isArray(val)) return val.map(resolveTimestamps);
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = resolveTimestamps(v);
      }
    }
    return out;
  }
  return val;
}

function readAtPath(root: Record<string, any>, targetPath: string): any {
  const clean = normalizePath(targetPath);
  if (!clean) return root;
  const parts = clean.split('/');
  let cur: any = root;
  for (const seg of parts) {
    if (cur == null || typeof cur !== 'object' || !(seg in cur)) {
      return undefined;
    }
    cur = cur[seg];
  }
  return cur;
}

function writeAtPath(root: Record<string, any>, targetPath: string, rawValue: any): void {
  const clean = normalizePath(targetPath);
  const val = resolveTimestamps(cloneVal(rawValue));
  if (!clean) {
    if (val && typeof val === 'object') {
      demoRoot = val;
    }
    return;
  }
  const parts = clean.split('/');
  const leaf = parts[parts.length - 1];
  let cur: any = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i];
    if (val === null || val === undefined) {
      if (!cur || typeof cur !== 'object' || !(seg in cur)) return;
    } else if (!cur[seg] || typeof cur[seg] !== 'object') {
      cur[seg] = {};
    }
    cur = cur[seg];
  }
  if (val === null || val === undefined) {
    if (cur && typeof cur === 'object') {
      delete cur[leaf];
    }
  } else {
    cur[leaf] = val;
  }
}

function applyQueryConstraints(rawVal: any, constraints?: DemoConstraint[]): any {
  if (!constraints || constraints.length === 0 || !rawVal || typeof rawVal !== 'object') {
    return rawVal;
  }
  let entries = Object.entries(rawVal);
  const orderChild = constraints.find((c) => c.kind === 'orderByChild')?.value as string | undefined;
  const eqConstraint = constraints.find((c) => c.kind === 'equalTo');
  const limitLast = constraints.find((c) => c.kind === 'limitToLast')?.value as number | undefined;

  if (orderChild) {
    const getNested = (obj: any, path: string) =>
      path.split('/').reduce((acc, k) => (acc && typeof acc === 'object' ? acc[k] : undefined), obj);
    if (eqConstraint) {
      entries = entries.filter(([, item]) => getNested(item, orderChild) === eqConstraint.value);
    }
    entries.sort(([, a], [, b]) => {
      const av = getNested(a, orderChild);
      const bv = getNested(b, orderChild);
      if (av === bv) return 0;
      if (av === undefined || av === null) return -1;
      if (bv === undefined || bv === null) return 1;
      return av < bv ? -1 : 1;
    });
  }

  if (typeof limitLast === 'number' && limitLast > 0 && entries.length > limitLast) {
    entries = entries.slice(-limitLast);
  }

  if (entries.length === 0) return null;
  const out: Record<string, any> = {};
  for (const [k, v] of entries) out[k] = v;
  return out;
}

function makeSnapshot(refObj: DemoRef): any {
  const root = ensureDemoRoot();
  const raw = readAtPath(root, refObj.path);
  const filtered = applyQueryConstraints(raw, refObj.constraints);
  const exists = filtered !== undefined && filtered !== null;
  const value = exists ? cloneVal(filtered) : null;

  const size =
    exists && value && typeof value === 'object' ? Object.keys(value).length : 0;

  return {
    key: refObj.key,
    ref: refObj,
    size,
    exists: () => exists,
    val: () => value,
    forEach: (cb: (childSnap: any) => boolean | void) => {
      if (!value || typeof value !== 'object') return false;
      for (const [k, childVal] of Object.entries(value)) {
        const childRef = makeDemoRef(refObj.path ? `${refObj.path}/${k}` : k);
        const clonedChild = cloneVal(childVal);
        const childSize =
          clonedChild && typeof clonedChild === 'object' ? Object.keys(clonedChild).length : 0;
        const childSnap = {
          key: k,
          ref: childRef,
          size: childSize,
          exists: () => childVal !== undefined && childVal !== null,
          val: () => clonedChild,
          forEach: () => false,
        };
        if (cb(childSnap) === true) return true;
      }
      return false;
    },
  };
}

function pathsOverlap(a: string, b: string): boolean {
  const pa = normalizePath(a);
  const pb = normalizePath(b);
  if (!pa || !pb) return true;
  return pa === pb || pa.startsWith(`${pb}/`) || pb.startsWith(`${pa}/`);
}

function notifyDemoListeners(changedPaths: string[]): void {
  for (const listener of Array.from(demoListeners.values())) {
    if (changedPaths.some((p) => pathsOverlap(p, listener.refObj.path))) {
      try {
        listener.cb(makeSnapshot(listener.refObj));
      } catch (err) {
        console.error('Demo RTDB listener error:', err);
      }
    }
  }
}

export function resetDemoDatabase(): void {
  demoRoot = createDemoSeedData() as Record<string, any>;
  notifyDemoListeners(['']);
}

function isDemoRefObj(x: any): x is DemoRef {
  return Boolean(x && typeof x === 'object' && x.__isDemoRef);
}

// ---------------------------------------------------------------------------
// Prefixing ref & rawRef + Demo-intercepted RTDB Operations
// ---------------------------------------------------------------------------

function resolveTenantPrefixedPath(path?: string): string {
  const org = getCurrentOrg();
  if (org) {
    if (path) {
      const cleanPath = path.startsWith('/') ? path.slice(1) : path;
      if (
        cleanPath.startsWith('organisations') ||
        cleanPath.startsWith('globalUserOrgs') ||
        cleanPath.startsWith('uploads') ||
        cleanPath.startsWith('masterLibrary') ||
        cleanPath.startsWith('orgs/') ||
        cleanPath.startsWith('supportChats')
      ) {
        return cleanPath;
      }
    }
    return path ? `orgs/${org}/${normalizePath(path)}` : `orgs/${org}`;
  }
  return path ? normalizePath(path) : '';
}

export const ref: typeof realDb.ref = (db: any, path?: string) => {
  const prefixed = resolveTenantPrefixedPath(path);
  if (isDemoMode()) {
    return makeDemoRef(prefixed) as any;
  }
  return realDb.ref(db, prefixed || undefined);
};

export const rawRef: typeof realDb.ref = (db: any, path?: string) => {
  if (isDemoMode()) {
    return makeDemoRef(path || '') as any;
  }
  return realDb.ref(db, path);
};

export const serverTimestamp: typeof realDb.serverTimestamp = () => {
  if (isDemoMode()) {
    return DEMO_SERVER_TS as any;
  }
  return realDb.serverTimestamp();
};

export const orderByChild: typeof realDb.orderByChild = (path: string) => {
  if (isDemoMode()) return { kind: 'orderByChild', value: path } as any;
  return realDb.orderByChild(path);
};

export const equalTo: typeof realDb.equalTo = (value: any, key?: string) => {
  if (isDemoMode()) return { kind: 'equalTo', value } as any;
  return realDb.equalTo(value, key);
};

export const limitToLast: typeof realDb.limitToLast = (limit: number) => {
  if (isDemoMode()) return { kind: 'limitToLast', value: limit } as any;
  return realDb.limitToLast(limit);
};

export const query: typeof realDb.query = (queryRef: any, ...queryConstraints: any[]) => {
  if (isDemoMode() || isDemoRefObj(queryRef)) {
    const r = queryRef as DemoRef;
    const prev = r.constraints || [];
    return makeDemoRef(r.path, [...prev, ...queryConstraints]) as any;
  }
  return realDb.query(queryRef, ...queryConstraints);
};

export const get: typeof realDb.get = async (queryRef: any) => {
  if (isDemoMode() || isDemoRefObj(queryRef)) {
    return makeSnapshot(queryRef as DemoRef);
  }
  return realDb.get(queryRef);
};

export const set: typeof realDb.set = async (targetRef: any, value: any) => {
  if (isDemoMode() || isDemoRefObj(targetRef)) {
    const root = ensureDemoRoot();
    const r = targetRef as DemoRef;
    writeAtPath(root, r.path, value);
    notifyDemoListeners([r.path]);
    return;
  }
  return realDb.set(targetRef, value);
};

export const remove: typeof realDb.remove = async (targetRef: any) => {
  if (isDemoMode() || isDemoRefObj(targetRef)) {
    const root = ensureDemoRoot();
    const r = targetRef as DemoRef;
    writeAtPath(root, r.path, null);
    notifyDemoListeners([r.path]);
    return;
  }
  return realDb.remove(targetRef);
};

export const update: typeof realDb.update = async (targetRef: any, values: any) => {
  if (isDemoMode() || isDemoRefObj(targetRef)) {
    const root = ensureDemoRoot();
    const r = targetRef as DemoRef;
    const base = r.path ? `${r.path}/` : '';
    const changed: string[] = [];
    for (const [k, v] of Object.entries(values || {})) {
      const full = normalizePath(`${base}${k}`);
      writeAtPath(root, full, v);
      changed.push(full);
    }
    if (changed.length > 0) {
      notifyDemoListeners(changed);
    }
    return;
  }
  return realDb.update(targetRef, values);
};

export const push: typeof realDb.push = (parentRef: any, value?: any) => {
  if (isDemoMode() || isDemoRefObj(parentRef)) {
    const r = parentRef as DemoRef;
    demoPushSeq += 1;
    const key = `demo_${Date.now().toString(36)}_${demoPushSeq}`;
    const childPath = r.path ? `${r.path}/${key}` : key;
    const childRef = makeDemoRef(childPath) as any;

    if (value !== undefined) {
      const root = ensureDemoRoot();
      writeAtPath(root, childPath, value);
      notifyDemoListeners([childPath]);
    }
    // Support both `const r = push(parent)` and `await push(parent, val)`
    childRef.then = (resolve?: (v: any) => any) => Promise.resolve(childRef).then(resolve);
    return childRef;
  }
  return value !== undefined ? realDb.push(parentRef, value) : realDb.push(parentRef);
};

export const onValue: typeof realDb.onValue = (
  queryRef: any,
  callback: (snapshot: any) => unknown,
  cancelCallbackOrOptions?: any,
  options?: any
) => {
  if (isDemoMode() || isDemoRefObj(queryRef)) {
    const id = ++demoListenerSeq;
    const r = queryRef as DemoRef;
    demoListeners.set(id, { id, refObj: r, cb: callback as (snap: any) => void });
    queueMicrotask(() => {
      if (demoListeners.has(id)) {
        try {
          callback(makeSnapshot(r));
        } catch (err) {
          console.error('Demo onValue initial callback error:', err);
        }
      }
    });
    return () => {
      demoListeners.delete(id);
    };
  }
  return realDb.onValue(queryRef, callback, cancelCallbackOrOptions, options);
};

export const runTransaction: typeof realDb.runTransaction = async (
  targetRef: any,
  transactionUpdate: (currentData: any) => any,
  options?: any
) => {
  if (isDemoMode() || isDemoRefObj(targetRef)) {
    const root = ensureDemoRoot();
    const r = targetRef as DemoRef;
    const cur = cloneVal(readAtPath(root, r.path) ?? null);
    const next = transactionUpdate(cur);
    if (next === undefined) {
      return {
        committed: false,
        snapshot: makeSnapshot(r),
        toJSON: () => ({ committed: false }),
      } as any;
    }
    writeAtPath(root, r.path, next);
    notifyDemoListeners([r.path]);
    return {
      committed: true,
      snapshot: makeSnapshot(r),
      toJSON: () => ({ committed: true }),
    } as any;
  }
  return realDb.runTransaction(targetRef, transactionUpdate, options);
};
