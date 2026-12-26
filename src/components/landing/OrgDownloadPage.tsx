import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { db } from '../../firebase';
import { get, getCurrentOrg, isDemoMode, rawRef, ref } from '../../firebase-database-wrapper';
import { syncPortalStylesheets } from '../../utils/stylesheetManager';
import MatchTicketCard, { type MatchTicketData } from '../common/MatchTicketCard';
import { DepthCarousel, PLAYER_SLIDES } from './AceHomepage';
import './AceHomepage.css';

interface OrgGame {
  id: string;
  name: string;
  imageUrl?: string;
  order?: number;
}

interface OrgDownloadState {
  orgName: string;
  logoUrl: string;
  downloadUrl: string;
  appVersion: string;
  currencySymbol: 'rupee' | 'diamond';
  signupBonus: number;
  referralBonus: number;
  supportContact: string;
  games: OrgGame[];
  tournaments: MatchTicketData[];
}

const OrgDownloadPage: React.FC = () => {
  const { org: routeOrg } = useParams<{ org: string }>();
  const orgSlug = routeOrg || getCurrentOrg() || (isDemoMode() ? 'demo' : 'default');

  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [data, setData] = useState<OrgDownloadState>({
    orgName: orgSlug.toUpperCase(),
    logoUrl: '',
    downloadUrl: '',
    appVersion: '',
    currencySymbol: 'rupee',
    signupBonus: 0,
    referralBonus: 0,
    supportContact: '',
    games: [],
    tournaments: [],
  });

  useLayoutEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
    document.body.classList.remove('admin-body', 'dark');
    document.body.classList.add('saas-landing-body');
    syncPortalStylesheets(false);
    return () => {
      document.body.classList.remove('saas-landing-body');
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;

    const loadOrgShowcase = async () => {
      setLoading(true);
      try {
        const [orgSnap, settingsSnap, gamesSnap, tourneysSnap] = await Promise.all([
          get(rawRef(db, `organisations/${orgSlug}`)).catch(() => null),
          get(ref(db, 'settings')).catch(() => null),
          get(ref(db, 'games')).catch(() => null),
          get(ref(db, 'tournaments')).catch(() => null),
        ]);

        const orgVal = orgSnap?.exists() ? orgSnap.val() : null;
        const settingsVal = settingsSnap?.exists() ? settingsSnap.val() : null;

        let loadedGames: OrgGame[] = [];
        if (gamesSnap?.exists()) {
          loadedGames = Object.entries(gamesSnap.val())
            .filter(([, v]: [string, any]) => Boolean(v && typeof v === 'object' && !v.hidden))
            .map(([id, v]: [string, any]) => ({
              id,
              name: String(v.name || 'Arena'),
              imageUrl: typeof v.imageUrl === 'string' ? v.imageUrl : '',
              order: Number(v.order) || 0,
            }))
            .sort((a, b) => (a.order || 0) - (b.order || 0));
        }

        let loadedTourneys: MatchTicketData[] = [];
        if (tourneysSnap?.exists()) {
          loadedTourneys = Object.entries(tourneysSnap.val())
            .filter(([, v]) => Boolean(v && typeof v === 'object'))
            .map(([id, v]: [string, any]) => ({
              id,
              ...v,
            }))
            .filter((t) => t.status === 'ongoing' || t.status === 'upcoming');
        }

        // If client RTDB read on tournaments/games was restricted for unauthenticated visitors,
        // fall back to public server preview when available.
        let fallbackPreview: any = null;
        if (!isDemoMode() && orgSlug !== 'demo' && loadedTourneys.length === 0) {
          try {
            const resp = await fetch(
              `/api/push?action=orgDownloadPreview&org=${encodeURIComponent(orgSlug)}`
            );
            if (resp.ok) {
              const json = await resp.json().catch(() => null);
              if (json?.ok) fallbackPreview = json;
            }
          } catch {
            // Ignore preview fallback network failures
          }
        }

        const resolvedOrg = fallbackPreview?.org || orgVal;
        const resolvedSettings = settingsVal || fallbackPreview?.settings || {};
        if (loadedGames.length === 0 && Array.isArray(fallbackPreview?.games)) {
          loadedGames = fallbackPreview.games;
        }
        if (loadedTourneys.length === 0 && Array.isArray(fallbackPreview?.tournaments)) {
          loadedTourneys = fallbackPreview.tournaments;
        }

        loadedTourneys.sort((a, b) => {
          if (a.status === 'ongoing' && b.status !== 'ongoing') return -1;
          if (b.status === 'ongoing' && a.status !== 'ongoing') return 1;
          return (Number(a.startTime) || 0) - (Number(b.startTime) || 0);
        });

        const finalName = String(
          resolvedSettings?.appName || resolvedOrg?.name || orgSlug.toUpperCase()
        ).trim();
        const finalDownloadUrl = String(
          resolvedOrg?.appDownloadUrl || resolvedSettings?.updateConfig?.appLink || ''
        ).trim();
        const finalVersion = String(
          resolvedOrg?.appUpdateVersion || resolvedSettings?.updateConfig?.appVersion || ''
        ).trim();

        if (active) {
          setData({
            orgName: finalName,
            logoUrl: String(resolvedSettings?.logoUrl || '').trim(),
            downloadUrl: finalDownloadUrl,
            appVersion: finalVersion,
            currencySymbol: resolvedSettings?.currencySymbol === 'diamond' ? 'diamond' : 'rupee',
            signupBonus: Number(resolvedSettings?.signupBonus) || 0,
            referralBonus: Number(resolvedSettings?.referralBonus) || 0,
            supportContact: String(resolvedSettings?.supportContact || '').trim(),
            games: loadedGames,
            tournaments: loadedTourneys.slice(0, 10),
          });
          document.title = `Download ${finalName} App — Official Portal`;
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadOrgShowcase();
    return () => {
      active = false;
    };
  }, [orgSlug]);

  const orgPortalHref = `/${orgSlug}`;
  const hasDownloadLink = Boolean(data.downloadUrl);
  const currencyLabel = data.currencySymbol === 'diamond' ? 'Diamonds' : 'Rupees (₹)';

  const offerings = useMemo(
    () => [
      {
        icon: 'bi-trophy-fill',
        title: 'Daily Paid & Free Scrims',
        desc: 'Solo, Duo & Squad custom rooms with automatic spot tracking and prize pools.',
      },
      {
        icon: 'bi-key-fill',
        title: 'Instant Room ID & Password',
        desc: 'Auto-timed credentials unlock plus live push alerts with 1-tap Copy ID & Pass.',
      },
      {
        icon: 'bi-wallet2',
        title: `${currencyLabel} Three-Part Wallet`,
        desc: 'Clear Deposit, Winning, and Bonus balances with quick UPI deposit & withdrawal requests.',
      },
      {
        icon: 'bi-shield-check',
        title: 'Visual Rules & Fair Play',
        desc: 'Picture list of banned weapons & vehicles, lobby chat, and transparent match results.',
      },
      ...(data.signupBonus > 0
        ? [
            {
              icon: 'bi-gift-fill',
              title: `${data.currencySymbol === 'diamond' ? '' : '₹'}${data.signupBonus} Signup Welcome Bonus`,
              desc: 'Start playing tournaments immediately with instant account bonus rewards.',
            },
          ]
        : [
            {
              icon: 'bi-stars',
              title: 'Spin Wheel, Missions & Vouchers',
              desc: 'Daily spin rewards, milestone checkpoints, and redeemable reward vouchers.',
            },
          ]),
      ...(data.referralBonus > 0
        ? [
            {
              icon: 'bi-people-fill',
              title: `Earn ${data.currencySymbol === 'diamond' ? '' : '₹'}${data.referralBonus} Per Referral`,
              desc: 'Invite squadmates using your referral code and earn bonus cash on every join.',
            },
          ]
        : [
            {
              icon: 'bi-bar-chart-fill',
              title: 'Live Leaderboards & Profiles',
              desc: 'Track match history, total kills, earnings, verified badges, and avatar frames.',
            },
          ]),
    ],
    [currencyLabel, data.currencySymbol, data.referralBonus, data.signupBonus]
  );

  const renderDownloadButton = (fullLabel = 'Download App') =>
    hasDownloadLink ? (
      <a
        href={data.downloadUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="lp-btn-gold"
      >
        <i className="bi bi-download" />
        {fullLabel}
        {data.appVersion ? ` (v${data.appVersion})` : ''}
      </a>
    ) : (
      <a href={orgPortalHref} className="lp-btn-gold">
        <i className="bi bi-phone-fill" />
        Open Mobile Web App
      </a>
    );

  return (
    <div className="lp-root">
      {/* Sticky Org Header */}
      <header className="lp-hdr">
        <div className="lp-hdr-in">
          <a href={orgPortalHref} className="lp-brand">
            <span className="lp-brand-logo" style={{ borderRadius: 0 }}>
              {data.logoUrl ? (
                <img
                  src={data.logoUrl}
                  alt={data.orgName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span
                  style={{
                    fontFamily: "'Chakra Petch', sans-serif",
                    fontWeight: 800,
                    fontSize: '1.1rem',
                    color: '#facc15',
                  }}
                >
                  {data.orgName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>
            <span className="lp-brand-text">
              <span className="lp-brand-name">{data.orgName}</span>
              <span className="lp-brand-sub">Official App Download</span>
            </span>
          </a>

          {renderDownloadButton('Download')}
        </div>
      </header>

      <main>
        {/* Hero with Org Logo, Name & Download CTA */}
        <section
          className="lp-sec lp-ambient-spotlight"
          style={{ paddingTop: '44px', paddingBottom: '42px', textAlign: 'center' }}
        >
          <div style={{ maxWidth: '640px', margin: '0 auto' }}>
            <div
              style={{
                width: '88px',
                height: '88px',
                margin: '0 auto 18px',
                overflow: 'hidden',
                background: '#162033',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 32px rgba(250, 204, 21, 0.25), 0 14px 30px rgba(0,0,0,0.45)',
              }}
            >
              {data.logoUrl ? (
                <img
                  src={data.logoUrl}
                  alt={data.orgName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              ) : (
                <span
                  style={{
                    fontFamily: "'Chakra Petch', sans-serif",
                    fontWeight: 800,
                    fontSize: '2.2rem',
                    color: '#facc15',
                  }}
                >
                  {data.orgName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>

            <div className="lp-hero-kicker" style={{ marginBottom: '12px' }}>
              <i className="bi bi-android2" /> Official Tournament App
              {data.appVersion ? ` · v${data.appVersion}` : ''}
            </div>

            <h1 style={{ fontSize: 'clamp(1.9rem, 7vw, 3.2rem)' }}>{data.orgName}</h1>

            <p className="lp-sec-sub" style={{ marginTop: '12px', marginBottom: '26px' }}>
              Download the official mobile app for {data.orgName} to join Solo, Duo &amp; Squad
              tournaments, receive instant Room ID &amp; Password notifications, and manage wallet
              payouts.
            </p>

            <div
              className="lp-hero-btns"
              style={{ justifyContent: 'center', alignItems: 'center' }}
            >
              {renderDownloadButton('Download APK / App')}
              <a href={orgPortalHref} className="lp-btn-sec">
                <i className="bi bi-box-arrow-up-right" /> Open Web Portal
              </a>
            </div>

            {!hasDownloadLink && !loading && (
              <p style={{ marginTop: '12px', fontSize: '0.78rem', color: '#64748b' }}>
                Direct APK link is not published yet — tap Open Mobile Web App to play or install to
                home screen.
              </p>
            )}
          </div>
        </section>

        {/* Live & Upcoming Matches using Exact Player Match Card UI */}
        <section className="lp-sec" style={{ paddingTop: '24px', paddingBottom: '44px' }}>
          <div className="lp-center" style={{ marginBottom: '24px' }}>
            <div className="lp-kicker lp-kicker--gold">
              <i className="bi bi-broadcast" /> Live &amp; Upcoming Battles
            </div>
            <h2>
              Active <span className="lp-gold">Matches</span>
            </h2>
            <p className="lp-sec-sub">
              Real tournaments currently open on {data.orgName}. Tap any match to enter the portal.
            </p>
          </div>

          {loading ? (
            <div className="text-center py-4 text-secondary">Loading live matches...</div>
          ) : data.tournaments.length > 0 ? (
            <div className="my-battles-horizontal-scroller" style={{ justifyContent: 'flex-start' }}>
              {data.tournaments.map((t) => {
                const gObj = data.games.find((g) => g.id === t.gameId);
                return (
                  <MatchTicketCard
                    key={t.id}
                    tournament={t}
                    nowMs={nowMs}
                    gameName={gObj?.name || 'Tournament'}
                    mode="showcase"
                    portalHref={orgPortalHref}
                  />
                );
              })}
            </div>
          ) : (
            <div
              style={{
                borderRadius: '14px',
                background: 'rgba(22, 32, 51, 0.72)',
                padding: '28px 18px',
                textAlign: 'center',
                color: '#94a3b8',
              }}
            >
              <i
                className="bi bi-controller"
                style={{ fontSize: '1.7rem', color: '#facc15', display: 'block', marginBottom: '8px' }}
              />
              No live tournaments at this moment — open {data.orgName} to view upcoming schedules and
              events.
            </div>
          )}
        </section>

        {/* App Screenshots Showcase (Exact same 3D Carousel View as Homepage) */}
        <section className="lp-sec lp-ambient-spotlight">
          <div className="lp-center">
            <div className="lp-kicker">App Preview</div>
            <h2>
              Inside the <span className="lp-gold">player app</span>
            </h2>
            <p className="lp-sec-sub">
              Swipe through the real screens inside {data.orgName} across battles, wallet, and
              results.
            </p>
          </div>
          <DepthCarousel items={PLAYER_SLIDES} kind="player" />
        </section>

        {/* What This Organisation Provides */}
        <section className="lp-sec">
          <div className="lp-center" style={{ marginBottom: '26px' }}>
            <div className="lp-kicker">What You Get</div>
            <h2>
              What <span className="lp-gold">{data.orgName}</span> provides
            </h2>
          </div>

          {data.games.length > 0 && (
            <div style={{ marginBottom: '28px' }}>
              <div
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                  marginBottom: '12px',
                  textAlign: 'center',
                }}
              >
                Available Esports Arenas
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: '12px',
                }}
              >
                {data.games.map((g) => (
                  <a
                    key={g.id}
                    href={orgPortalHref}
                    className="lp-org-chip"
                    style={{ textDecoration: 'none' }}
                  >
                    <span className="lp-org-sq">
                      {g.imageUrl ? (
                        <img src={g.imageUrl} alt={g.name} />
                      ) : (
                        g.name.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span>{g.name}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: '14px',
            }}
          >
            {offerings.map((item) => (
              <div
                key={item.title}
                style={{
                  background: '#162033',
                  borderRadius: '14px',
                  padding: '18px 16px',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(250, 204, 21, 0.14)',
                    color: '#facc15',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.05rem',
                    marginBottom: '12px',
                  }}
                >
                  <i className={`bi ${item.icon}`} />
                </div>
                <div
                  style={{
                    fontFamily: "'Chakra Petch', sans-serif",
                    fontWeight: 700,
                    fontSize: '1rem',
                    color: '#f8fafc',
                    marginBottom: '6px',
                  }}
                >
                  {item.title}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.55 }}>
                  {item.desc}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Download Banner */}
        <section className="lp-sec" style={{ paddingTop: '24px', paddingBottom: '72px' }}>
          <div
            style={{
              borderRadius: '18px',
              background:
                'linear-gradient(135deg, rgba(250, 204, 21, 0.14) 0%, rgba(22, 32, 51, 0.95) 55%)',
              padding: '28px 22px',
              textAlign: 'center',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
            }}
          >
            <h2 style={{ marginBottom: '8px' }}>Ready to play on {data.orgName}?</h2>
            <p className="lp-sec-sub" style={{ marginBottom: '20px' }}>
              Install the app or jump straight into upcoming rooms now.
              {data.supportContact ? ` Support: ${data.supportContact}` : ''}
            </p>
            <div className="lp-hero-btns" style={{ justifyContent: 'center' }}>
              {renderDownloadButton('Download Now')}
              <a href={orgPortalHref} className="lp-btn-sec">
                Launch Web App
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-foot-links">
          <a href={orgPortalHref}>Open {data.orgName}</a>
          <a href="/">Ace Esports Platform</a>
        </div>
        <div>
          &copy; {new Date().getFullYear()} {data.orgName}
        </div>
      </footer>
    </div>
  );
};

export default OrgDownloadPage;
