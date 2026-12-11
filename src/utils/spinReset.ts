export const DEFAULT_SPIN_RESET_TIME = '00:00';
export const DEFAULT_COIN_IMAGE_URL = '/images/lucky_wheel/coin.png';

export const SPIN_WHEEL_ASSETS = {
  mainBg: '/images/lucky_wheel/mainbg.png',
  bottomBg: '/images/lucky_wheel/spinbgbottom.png',
  title: '/images/lucky_wheel/luckywheeltitle.png',
  structure: '/images/lucky_wheel/luckywheelstructure.png',
  highlight: '/images/lucky_wheel/spinhighlight.png',
  result: '/images/lucky_wheel/spinresult.png',
  activeBtn: '/images/lucky_wheel/coinspinbtn.png',
  disabledBtn: '/images/lucky_wheel/spindisabledbtn.png',
  defaultCoin: DEFAULT_COIN_IMAGE_URL,
  winPopupBg: '/images/lucky_wheel/winpopupbg.png',
  winImageBg: '/images/lucky_wheel/winimagebg.png',
} as const;

export function parseResetTime(resetTime?: string): { hours: number; minutes: number; normalized: string } {
  const match = (resetTime || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  let hours = 0;
  let minutes = 0;
  if (match) {
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hours = h;
      minutes = m;
    }
  }
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return { hours, minutes, normalized: `${hh}:${mm}` };
}

/**
 * Returns the active daily period key (e.g. "2026-12-11_0400") based on the configured HH:mm reset time.
 * Resets automatically every day when local wall-clock time crosses `resetTime`.
 */
export function getSpinResetPeriodKey(resetTime?: string, nowMs = Date.now()): string {
  const { hours, minutes } = parseResetTime(resetTime);
  const now = new Date(nowMs);
  const cycleStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
  if (now.getTime() < cycleStart.getTime()) {
    cycleStart.setDate(cycleStart.getDate() - 1);
  }
  const yyyy = cycleStart.getFullYear();
  const mm = String(cycleStart.getMonth() + 1).padStart(2, '0');
  const dd = String(cycleStart.getDate()).padStart(2, '0');
  const hhStr = String(hours).padStart(2, '0');
  const minStr = String(minutes).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}_${hhStr}${minStr}`;
}
