export type MaintenanceTemplateKey =
  | 'site_closed'
  | 'maintenance'
  | 'high_traffic'
  | 'server_issue';

export interface MaintenanceTemplateDef {
  key: MaintenanceTemplateKey;
  label: string;
  eyebrow: string;
  defaultTitle: string;
  defaultHtml: string;
  accentColor: string;
  iconClass: string;
}

export const MAINTENANCE_TEMPLATES: MaintenanceTemplateDef[] = [
  {
    key: 'site_closed',
    label: 'Site Temporary Closed',
    eyebrow: 'Temporarily Closed',
    defaultTitle: 'Site Temporarily Closed',
    defaultHtml:
      '<p>Our portal is <b>temporarily closed</b> while we complete essential updates.</p><p>Your account, wallet balance, and match records are completely safe.</p>',
    accentColor: '#F59E0B',
    iconClass: 'bi-lock-fill',
  },
  {
    key: 'maintenance',
    label: 'Maintenance',
    eyebrow: 'Maintenance',
    defaultTitle: 'Scheduled Maintenance',
    defaultHtml:
      '<p>We are performing <b>scheduled system maintenance</b> to improve performance and stability.</p><p>Thank you for your patience — we will be back shortly.</p>',
    accentColor: '#FACC15',
    iconClass: 'bi-wrench-adjustable-circle-fill',
  },
  {
    key: 'high_traffic',
    label: 'High Traffic',
    eyebrow: 'High Traffic',
    defaultTitle: 'Experiencing High Traffic',
    defaultHtml:
      '<p>We are currently experiencing <b>unusually heavy traffic</b> across active lobbies.</p><p>Capacity is being scaled so matches stay smooth. Please check back in a moment.</p>',
    accentColor: '#38BDF8',
    iconClass: 'bi-activity',
  },
  {
    key: 'server_issue',
    label: 'Server Issue',
    eyebrow: 'Server Issue',
    defaultTitle: 'Resolving Server Issue',
    defaultHtml:
      '<p>We detected a <b>temporary server issue</b> and our technical team is actively working on a fix.</p><p>Normal service will resume as soon as stability is confirmed.</p>',
    accentColor: '#F87171',
    iconClass: 'bi-hdd-network-fill',
  },
];

export const getMaintenanceTemplate = (key?: string): MaintenanceTemplateDef =>
  MAINTENANCE_TEMPLATES.find((t) => t.key === key) || MAINTENANCE_TEMPLATES[1];

export const parseMaintenanceEndTime = (raw?: number | string | null): number | null => {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) return asNum;
    const parsed = Date.parse(raw.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
};

export interface CountdownParts {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export const getCountdownParts = (targetMs: number, nowMs: number): CountdownParts => {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { expired: false, days, hours, minutes, seconds };
};

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'UL',
  'OL',
  'LI',
  'SPAN',
  'DIV',
  'FONT',
]);

/**
 * Sanitizes rich-text HTML using an explicit tag allowlist before rendering.
 */
export const sanitizeMaintenanceHtml = (rawHtml: string): string => {
  const trimmed = (rawHtml || '').trim();
  if (!trimmed) return '';

  // Plain text without HTML tags gets clean paragraph/line formatting
  if (!/[<>]/.test(trimmed)) {
    return trimmed
      .split('\n')
      .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
      .join('');
  }

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return trimmed.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }

  const doc = new DOMParser().parseFromString(trimmed, 'text/html');

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap disallowed element but keep safe child text/elements
      const frag = document.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const mappedTag = tag === 'FONT' ? 'span' : tag.toLowerCase();
    const out = document.createElement(mappedTag);

    // Allow only safe inline color styling
    const safeColor =
      el.style?.color || (tag === 'FONT' ? el.getAttribute('color') || '' : '');
    if (safeColor && /^(#[0-9a-fA-F]{3,8}|rgb\([0-9,\s]+\)|rgba\([0-9.,\s]+\))$/.test(safeColor.trim())) {
      out.style.color = safeColor.trim();
    }

    el.childNodes.forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) out.appendChild(cleaned);
    });
    return out;
  };

  const container = document.createElement('div');
  doc.body.childNodes.forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });

  return container.innerHTML;
};

export const formatDateTimeLocalValue = (ms?: number | string | null): string => {
  const parsed = parseMaintenanceEndTime(ms);
  if (!parsed) return '';
  const d = new Date(parsed);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
