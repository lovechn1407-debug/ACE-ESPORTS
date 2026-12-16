import React from 'react';
import { makeSvgPlaceholder } from '../../utils/imageCache';
import StripMarqueeText from './StripMarqueeText';
import DiamondIcon from './DiamondIcon';

const KNOWN_MAPS = [
  'Bermuda Remastered',
  'Bermuda',
  'Iron Cage',
  'Purgatory',
  'Nexterra',
  'Kalahari',
  'Lavik',
  'Livik',
  'Sanhok',
  'Craftland',
  'Erangel',
  'Miramar',
  'Vikendi',
];

export interface MatchTicketData {
  id: string;
  name: string;
  gameId: string;
  mode: string;
  map?: string;
  tags?: string[];
  entryFee: number;
  perKillPrize: number;
  prizePool: number;
  startTime: number;
  status: 'upcoming' | 'ongoing' | 'completed' | 'result' | 'cancelled';
  bannerUrl?: string;
  maxPlayers?: number;
  registeredPlayers?: Record<string, any>;
  registeredCount?: number;
  showIdPass?: boolean;
  roomScheduleEnabled?: boolean;
  roomScheduleTime?: number | null;
}

export function resolveMatchMapLabel(t: { map?: string; tags?: string[]; name?: string }): string {
  const explicit = (t.map || '').trim();
  if (explicit) return explicit;
  const pool = [...(t.tags || []), t.name || ''].join(' ').toLowerCase();
  return KNOWN_MAPS.find((m) => pool.includes(m.toLowerCase())) || '';
}

export function getMatchTimeRemaining(startTime: number, nowMs = Date.now()): string {
  const diff = startTime - nowMs;
  if (diff <= 0) return 'LIVE NOW';
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  let out = '';
  if (days > 0) out += `${days}d `;
  if (hours > 0 || days > 0) out += `${hours}h `;
  out += `${minutes}m`;
  return out.trim();
}

interface MatchTicketCardProps {
  tournament: MatchTicketData;
  nowMs?: number;
  gameName?: string;
  mode?: 'joined' | 'showcase';
  portalHref?: string;
  onRules?: () => void;
  onPlayers?: () => void;
  onChat?: () => void;
  onIdPass?: () => void;
}

const MatchTicketCard: React.FC<MatchTicketCardProps> = ({
  tournament: t,
  nowMs = Date.now(),
  mode = 'joined',
  portalHref,
  onRules,
  onPlayers,
  onChat,
  onIdPass,
}) => {
  const regCount =
    typeof t.registeredCount === 'number'
      ? t.registeredCount
      : t.registeredPlayers
      ? Object.keys(t.registeredPlayers).length
      : 0;
  const maxP = t.maxPlayers || 0;
  const spotsL = maxP > 0 ? Math.max(0, maxP - regCount) : Infinity;

  const isScheduledCredsUnlocked = Boolean(
    t.roomScheduleEnabled &&
      typeof t.roomScheduleTime === 'number' &&
      t.roomScheduleTime > 0 &&
      nowMs >= t.roomScheduleTime
  );
  const showIdBtn =
    mode === 'joined' &&
    (t.status === 'ongoing' ||
      (t.status === 'upcoming' && Boolean(t.showIdPass || isScheduledCredsUnlocked)));

  let timerTxt = t.status?.toUpperCase() || 'N/A';
  let isLive = false;
  if (t.status === 'upcoming') timerTxt = getMatchTimeRemaining(t.startTime, nowMs);
  else if (t.status === 'ongoing') {
    timerTxt = 'LIVE';
    isLive = true;
  } else if (t.status === 'completed' || t.status === 'result') timerTxt = 'ENDED';

  const bannerUrl = t.bannerUrl || makeSvgPlaceholder(t.name || 'Match');
  const mapLabel = resolveMatchMapLabel(t);

  return (
    <div className="ticket-match-card">
      <div className="ticket-banner-section">
        <img src={bannerUrl} alt={t.name || 'Match'} className="ticket-banner-image" />
        <div className="ticket-banner-overlay"></div>
        {mapLabel && (
          <div className="match-map-strip">
            <StripMarqueeText text={mapLabel} />
          </div>
        )}
        {t.mode && (
          <div className="match-mode-strip">
            <StripMarqueeText text={t.mode} />
          </div>
        )}
        {isLive ? (
          <span className="ticket-badge-live">LIVE</span>
        ) : (
          <span className="ticket-badge-time">
            <i className="bi bi-clock-fill me-1"></i> {timerTxt}
          </span>
        )}
        {mode === 'joined' && (
          <span className="ticket-joined-stamp">
            <i className="bi bi-check-circle-fill"></i> JOINED
          </span>
        )}
      </div>

      <div className="ticket-info-section">
        <div className="tournament-content-reflection" aria-hidden="true">
          <img src={bannerUrl} alt="" />
        </div>
        <h5 className="ticket-title text-truncate text-white mb-1" title={t.name}>
          {t.name}
        </h5>
        <div className="small text-secondary mb-2" style={{ fontSize: '0.7rem' }}>
          <i className="bi bi-calendar-event me-1"></i>
          {new Date(t.startTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
        </div>
        {Array.isArray(t.tags) && t.tags.length > 0 && (
          <div className="ticket-tags mb-2">
            {t.tags.map((tag, idx) => (
              <span key={`${tag}-${idx}`} className="ticket-mode-tag">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="ticket-stats-grid mb-2">
          <div>
            <small className="label">Pool</small>
            <strong className="value prize-pool-sweep">
              <DiamondIcon />
              {t.prizePool}
            </strong>
          </div>
          <div>
            <small className="label">Per Kill</small>
            <strong className="value text-light">
              <DiamondIcon />
              {t.perKillPrize}
            </strong>
          </div>
          <div>
            <small className="label">Entry</small>
            <strong className="value text-info">
              {t.entryFee > 0 ? (
                <>
                  <DiamondIcon />
                  {t.entryFee}
                </>
              ) : (
                'Free'
              )}
            </strong>
          </div>
        </div>

        {maxP > 0 && (
          <div className="ticket-spots mb-3">
            <div className="progress ticket-progress-bar">
              <div
                className="progress-bar"
                style={{ width: `${Math.min(100, (regCount / maxP) * 100)}%` }}
              ></div>
            </div>
            <span className="spots-left">{spotsL} spots left</span>
          </div>
        )}

        {mode === 'joined' ? (
          <>
            <div className="d-flex gap-2">
              <button
                className="btn btn-xs btn-outline-secondary py-1 px-2 text-xs flex-grow-1"
                onClick={onRules}
              >
                Rules
              </button>
              <button
                className="btn btn-xs btn-primary py-1 px-2 text-xs flex-grow-1"
                onClick={onPlayers}
              >
                Players
              </button>
              <button
                className="btn btn-xs btn-outline-warning py-1 px-1.5 text-xs"
                onClick={onChat}
                title="Chat"
              >
                <i className="bi bi-chat-dots-fill"></i>
              </button>
            </div>

            {showIdBtn && (
              <button
                className="btn btn-xs btn-warning w-100 mt-2 py-1 text-xs fw-bold"
                onClick={onIdPass}
              >
                <i className="bi bi-key-fill me-1"></i> ID &amp; Password
              </button>
            )}
          </>
        ) : (
          <a
            href={portalHref || '/'}
            className="btn btn-xs btn-warning w-100 mt-1 py-1.5 text-xs fw-bold text-decoration-none"
          >
            <i className="bi bi-controller me-1"></i> Open Portal &amp; Join
          </a>
        )}
      </div>
    </div>
  );
};

export default MatchTicketCard;
