import { get, ref, set } from 'firebase/database';

export type FrameEffect = 'energy-aura' | 'ember-sparks' | 'glitch-prism' | 'light-sweep';

export interface AvatarFrameItem {
  id: string;
  name: string;
  imageUrl: string;
  effect?: FrameEffect;
  effectColor?: string;
  isPreset?: boolean;
}

export const FRAME_EFFECTS: Array<{ id: FrameEffect; label: string; desc: string }> = [
  {
    id: 'energy-aura',
    label: 'Color Aura VFX',
    desc: 'Pulsing same-color outer glow & ambient energy halo',
  },
  {
    id: 'ember-sparks',
    label: 'Sparks & Pulse',
    desc: 'Same-color twinkling corner sparks with glowing frame outline',
  },
  {
    id: 'glitch-prism',
    label: 'Energy Flare',
    desc: 'High-contrast pulsing neon rim flare matching frame color',
  },
  {
    id: 'light-sweep',
    label: 'Metallic Sweep',
    desc: 'Rotating prism sheen and tinted metallic shimmer',
  },
];

export const FRAME_PRESET_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'Gold', hex: '#FACC15' },
  { label: 'Crimson', hex: '#EF4444' },
  { label: 'Ice Cyan', hex: '#38BDF8' },
  { label: 'Flame', hex: '#FB923C' },
  { label: 'Neon Pink', hex: '#F472B6' },
  { label: 'Violet', hex: '#A855F7' },
  { label: 'Emerald', hex: '#22C55E' },
  { label: 'White', hex: '#FFFFFF' },
];

export const PRESET_AVATAR_FRAMES: AvatarFrameItem[] = [
  {
    id: 'preset-gold-crown',
    name: 'Gold Ice Crown',
    imageUrl: '/images/frames/frame-gold-crown.png',
    effect: 'energy-aura',
    effectColor: '#FACC15',
    isPreset: true,
  },
  {
    id: 'preset-crimson-phoenix',
    name: 'Crimson Phoenix',
    imageUrl: '/images/frames/frame-crimson-phoenix.png',
    effect: 'energy-aura',
    effectColor: '#EF4444',
    isPreset: true,
  },
];

export function hexToRgbString(hex?: string): string {
  const clean = (hex || '#FACC15').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return '250, 204, 21';
  }
  return `${r}, ${g}, ${b}`;
}

export function resolveDefaultFrameColor(frameUrl?: string, explicitColor?: string): string {
  if (explicitColor) return explicitColor;
  if (frameUrl?.includes('crimson-phoenix')) return '#EF4444';
  if (frameUrl?.includes('gold-crown')) return '#FACC15';
  return '#FACC15';
}

/**
 * Returns overhang percentages tuned to each frame asset's transparent center cutout
 * so crowns and side wings hug the avatar box cleanly without covering the face.
 */
export function getFrameOverhangStyle(frameUrl?: string): {
  top: string;
  right: string;
  bottom: string;
  left: string;
} {
  if (frameUrl?.includes('frame-crimson-phoenix')) {
    return { top: '-36%', left: '-14%', right: '-14%', bottom: '-12%' };
  }
  if (frameUrl?.includes('frame-gold-crown')) {
    return { top: '-24%', left: '-15%', right: '-15%', bottom: '-10%' };
  }
  return { top: '-22%', left: '-14%', right: '-14%', bottom: '-10%' };
}

/**
 * Seeds the two built-in preset avatar frames cleanly under uploads/avatarFrames if not yet stored.
 */
export async function ensurePresetAvatarFrames(db: any): Promise<AvatarFrameItem[]> {
  try {
    const snap = await get(ref(db, 'uploads/avatarFrames'));
    const existing: Record<string, any> = snap.exists() && snap.val() ? snap.val() : {};

    const writes: Promise<void>[] = [];
    for (const preset of PRESET_AVATAR_FRAMES) {
      const alreadyByUrl = Object.values(existing).some(
        (v: any) => v && v.imageUrl === preset.imageUrl
      );
      if (!existing[preset.id] && !alreadyByUrl) {
        const payload = {
          name: preset.name,
          imageUrl: preset.imageUrl,
          effect: preset.effect,
          effectColor: preset.effectColor,
          isPreset: true,
        };
        existing[preset.id] = payload;
        writes.push(set(ref(db, `uploads/avatarFrames/${preset.id}`), payload));
      }
    }
    if (writes.length > 0) {
      await Promise.all(writes);
    }

    return Object.entries(existing).map(([id, val]: [string, any]) => ({
      id,
      name: val?.name || 'Avatar Frame',
      imageUrl: val?.imageUrl || '',
      effect: (val?.effect as FrameEffect) || 'energy-aura',
      effectColor: val?.effectColor || resolveDefaultFrameColor(val?.imageUrl),
      isPreset: Boolean(val?.isPreset),
    }));
  } catch (err) {
    console.error('Failed to load/seed avatar frames:', err);
    return [...PRESET_AVATAR_FRAMES];
  }
}
