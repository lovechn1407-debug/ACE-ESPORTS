import React, { useEffect, useState } from 'react';
import {
  getCountdownParts,
  getMaintenanceTemplate,
  parseMaintenanceEndTime,
  sanitizeMaintenanceHtml,
} from '../../utils/maintenancePresets';

interface MaintenanceViewProps {
  template?: string;
  title?: string;
  description?: string;
  endTime?: number | string | null;
  preview?: boolean;
}

const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  template,
  title,
  description,
  endTime,
  preview = false,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const templateMeta = getMaintenanceTemplate(template);
  const targetMs = parseMaintenanceEndTime(endTime);

  useEffect(() => {
    if (!targetMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  const countdown = targetMs ? getCountdownParts(targetMs, nowMs) : null;
  const resolvedTitle = title?.trim() || templateMeta.defaultTitle;
  const resolvedHtml = sanitizeMaintenanceHtml(description?.trim() || templateMeta.defaultHtml);
  const accent = templateMeta.accentColor;

  const pad2 = (n: number) => String(n).padStart(2, '0');

  const timerUnits = countdown
    ? [
        ...(countdown.days > 0 ? [{ label: 'Days', value: pad2(countdown.days) }] : []),
        { label: 'Hours', value: pad2(countdown.hours) },
        { label: 'Mins', value: pad2(countdown.minutes) },
        { label: 'Secs', value: pad2(countdown.seconds) },
      ]
    : [];

  return (
    <div
      style={{
        minHeight: preview ? '360px' : '100vh',
        width: '100%',
        background: `radial-gradient(circle at 50% 40%, ${accent}14 0%, transparent 52%), #090E1A`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: preview ? '28px 18px' : '24px',
        borderRadius: preview ? '16px' : 0,
        fontFamily: 'inherit',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '400px',
          textAlign: 'center',
        }}
      >
        {/* Minimal soft icon orb */}
        <div
          style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            background: `${accent}18`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
            boxShadow: `0 0 28px ${accent}22`,
          }}
        >
          <i
            className={`bi ${templateMeta.iconClass}`}
            style={{ fontSize: '1.45rem', color: accent }}
          />
        </div>

        {/* Eyebrow */}
        <div
          style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: accent,
            opacity: 0.9,
            marginBottom: '8px',
          }}
        >
          {templateMeta.eyebrow}
        </div>

        {/* Minimal Heading */}
        <h1
          style={{
            fontSize: preview ? '1.25rem' : '1.48rem',
            fontWeight: 800,
            color: '#F8FAFC',
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
            margin: '0 0 12px',
          }}
        >
          {resolvedTitle}
        </h1>

        {/* Rich Text Description */}
        <div
          className="maintenance-rich-body"
          style={{
            color: '#94A3B8',
            fontSize: '0.88rem',
            lineHeight: 1.65,
            margin: '0 auto 24px',
            wordBreak: 'break-word',
          }}
          dangerouslySetInnerHTML={{ __html: resolvedHtml }}
        />

        {/* Estimated Comeback Countdown */}
        {countdown && targetMs && (
          <div style={{ marginBottom: '22px' }}>
            <div
              style={{
                fontSize: '0.66rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#64748B',
                marginBottom: '10px',
              }}
            >
              Estimated Comeback
            </div>

            {countdown.expired ? (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 16px',
                  borderRadius: '999px',
                  background: `${accent}18`,
                  color: accent,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <span
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '999px',
                    background: accent,
                    animation: 'maintPulseDot 1.4s ease-in-out infinite',
                  }}
                />
                <span>Wrapping up — resuming shortly</span>
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  {timerUnits.map((unit) => (
                    <div
                      key={unit.label}
                      style={{
                        minWidth: '58px',
                        padding: '10px 8px',
                        borderRadius: '12px',
                        background: 'rgba(255, 255, 255, 0.04)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '1.28rem',
                          fontWeight: 800,
                          color: '#F8FAFC',
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1.1,
                        }}
                      >
                        {unit.value}
                      </div>
                      <div
                        style={{
                          fontSize: '0.62rem',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          color: '#64748B',
                          marginTop: '4px',
                        }}
                      >
                        {unit.label}
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: '10px',
                    fontSize: '0.72rem',
                    color: '#64748B',
                  }}
                >
                  Expected around{' '}
                  {new Date(targetMs).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Quiet status line */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.73rem',
            color: 'rgba(148, 163, 184, 0.68)',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '999px',
              background: accent,
              animation: 'maintPulseDot 1.8s ease-in-out infinite',
            }}
          />
          <span>Checking connection automatically</span>
        </div>

        <style>{`
          .maintenance-rich-body p {
            margin: 0 0 8px;
          }
          .maintenance-rich-body p:last-child {
            margin-bottom: 0;
          }
          .maintenance-rich-body b,
          .maintenance-rich-body strong {
            color: #F1F5F9;
            font-weight: 700;
          }
          .maintenance-rich-body ul,
          .maintenance-rich-body ol {
            display: inline-block;
            text-align: left;
            margin: 8px auto;
            padding-left: 18px;
          }
          @keyframes maintPulseDot {
            0%, 100% { opacity: 0.4; transform: scale(0.85); }
            50% { opacity: 1; transform: scale(1.1); }
          }
        `}</style>
      </div>
    </div>
  );
};

export default MaintenanceView;
