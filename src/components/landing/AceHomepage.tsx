import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { syncPortalStylesheets } from '../../utils/stylesheetManager';
import {
  AvatarLibraryUserWidget,
  BannedItemsUserWidget,
  WalletCardUserWidget,
} from './UserSiteWidgets';
import './AceHomepage.css';

const WHATSAPP = '918383090874';
const EMAIL = 'lovechn1407@gmail.com';
const DEMO_URL = 'https://ace-esports.vercel.app/demo';
const DEFAULT_ORG_URL = 'https://ace-esports.vercel.app/default';

type LegalHashView = 'terms' | 'refund-policy' | 'privacy';

// Unaltered lossless full-resolution mobile screenshots (460x1024)
const PLAYER_SLIDES = [
  { src: '/images/landing/player-1.webp', caption: 'Home: quick actions and My Battles' },
  { src: '/images/landing/player-2.webp', caption: 'Upcoming matches' },
  { src: '/images/landing/player-3.webp', caption: 'Match factsheet with banned items' },
  { src: '/images/landing/player-4.webp', caption: 'Join a match in seconds' },
  { src: '/images/landing/player-5.webp', caption: 'Wallet with three balances' },
  { src: '/images/landing/player-6.webp', caption: 'Match results and disqualifications' },
  { src: '/images/landing/player-7.webp', caption: 'Leaderboard' },
  { src: '/images/landing/player-8.webp', caption: 'Player profile' },
  { src: '/images/landing/player-9.webp', caption: 'Built-in avatar library' },
];

// Full uncropped Admin Console screenshots (1024x498)
const ADMIN_SLIDES = [
  { src: '/images/landing/admin-dashboard.webp', caption: 'Dashboard' },
  { src: '/images/landing/admin-scoring.webp', caption: 'Match scoring and prizes' },
  { src: '/images/landing/admin-banned-search.webp', caption: 'Banned item search' },
  { src: '/images/landing/admin-games.webp', caption: 'Game categories' },
  { src: '/images/landing/admin-badges.webp', caption: 'Player badges' },
  { src: '/images/landing/admin-disputes.webp', caption: 'Match disputes and refunds' },
  { src: '/images/landing/admin-broadcast.webp', caption: 'Broadcast alerts' },
];

const ORGS = [
  {
    name: 'Budh Vihar Esports',
    href: DEFAULT_ORG_URL,
    external: true,
    logo: '/images/landing/org-budh-vihar.webp',
  },
  {
    name: 'Demo Arena',
    href: DEMO_URL,
    external: true,
    letter: 'D',
  },
  {
    name: 'Your organisation',
    href: '#enquire',
    external: false,
    letter: 'Y',
  },
];

type CellVal = 'Y' | 'N' | 'S';

const COMPARISON_GROUPS: {
  group: string;
  rows: { feature: string; ace: CellVal; typical: CellVal; whatsapp: CellVal }[];
}[] = [
  {
    group: 'For players',
    rows: [
      { feature: 'Automatic Room ID unlock', ace: 'Y', typical: 'S', whatsapp: 'N' },
      { feature: 'Separate winning & bonus wallet', ace: 'Y', typical: 'S', whatsapp: 'N' },
      { feature: 'Picture list of banned items', ace: 'Y', typical: 'N', whatsapp: 'N' },
      { feature: 'Match lobby chat', ace: 'Y', typical: 'S', whatsapp: 'S' },
      { feature: 'Missions and rewards', ace: 'Y', typical: 'S', whatsapp: 'N' },
    ],
  },
  {
    group: 'For admins',
    rows: [
      { feature: 'Your own branded portal', ace: 'Y', typical: 'N', whatsapp: 'N' },
      { feature: 'Auto scoring and crediting', ace: 'Y', typical: 'S', whatsapp: 'N' },
      { feature: 'Staff permissions', ace: 'Y', typical: 'S', whatsapp: 'N' },
      { feature: 'Built-in image library', ace: 'Y', typical: 'N', whatsapp: 'N' },
      { feature: 'Theme editor', ace: 'Y', typical: 'N', whatsapp: 'N' },
      { feature: 'LAN tournament manager', ace: 'Y', typical: 'N', whatsapp: 'N' },
    ],
  },
];

const renderCellIcon = (v: CellVal) => {
  if (v === 'Y') {
    return <i className="bi bi-check-circle-fill lp-ico-yes" title="Included" aria-label="Included" />;
  }
  if (v === 'S') {
    return <i className="bi bi-dash-circle-fill lp-ico-some" title="Partial" aria-label="Some" />;
  }
  return <i className="bi bi-x-circle-fill lp-ico-no" title="Not included" aria-label="Not included" />;
};

const getLegalViewFromHash = (hash: string): LegalHashView | null => {
  const clean = hash.replace(/^#/, '').toLowerCase();
  if (clean === 'terms' || clean === 'refund-policy' || clean === 'privacy') {
    return clean;
  }
  return null;
};

const wrappedOffset = (index: number, active: number, total: number): number => {
  let d = index - active;
  const half = Math.floor(total / 2);
  if (d > half) d -= total;
  if (d < -half) d += total;
  return d;
};

interface CarouselProps {
  items: { src: string; caption: string }[];
  kind: 'player' | 'admin';
}

const DepthCarousel: React.FC<CarouselProps> = ({ items, kind }) => {
  const [active, setActive] = useState(0);
  const [adminSlideWidth, setAdminSlideWidth] = useState(600);
  const dragStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (kind !== 'admin') return;
    const updateWidth = () => {
      setAdminSlideWidth(Math.min(window.innerWidth * 0.82, 600));
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [kind]);

  const total = items.length;
  const prev = () => setActive((i) => (i - 1 + total) % total);
  const next = () => setActive((i) => (i + 1) % total);

  const slideWidth = kind === 'player' ? 230 : adminSlideWidth;
  const spacingFactor = kind === 'player' ? 0.52 : 0.22;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current === null) return;
    const dx = e.clientX - dragStartRef.current;
    dragStartRef.current = null;
    if (dx > 35) prev();
    else if (dx < -35) next();
  };

  return (
    <div>
      <div
        className={`lp-car-stage ${kind === 'admin' ? 'lp-car-stage--admin' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartRef.current = null;
        }}
      >
        {items.map((item, idx) => {
          const d = wrappedOffset(idx, active, total);
          const absD = Math.abs(d);
          const scale = absD === 0 ? 1 : absD === 1 ? 0.8 : 0.62;
          const opacity = absD === 0 ? 1 : absD === 1 ? 0.65 : absD === 2 ? 0.3 : 0;
          const rotateY = d > 0 ? -24 : d < 0 ? 24 : 0;
          const tx = d * slideWidth * spacingFactor;

          return (
            <button
              key={item.caption}
              type="button"
              onClick={() => {
                if (d !== 0) setActive(idx);
              }}
              aria-label={item.caption}
              aria-current={d === 0 ? 'true' : undefined}
              tabIndex={absD <= 1 ? 0 : -1}
              className={`lp-car-item ${d === 0 ? 'lp-car-item--active' : ''}`}
              style={{
                transform: `translateX(${tx}px) rotateY(${rotateY}deg) scale(${scale})`,
                opacity,
                zIndex: 10 - absD,
                pointerEvents: opacity === 0 ? 'none' : 'auto',
              }}
            >
              {kind === 'player' ? (
                <div className="lp-phone-frame">
                  <img className="lp-phone-img" src={item.src} alt={item.caption} />
                </div>
              ) : (
                <div className="lp-laptop-frame">
                  <img className="lp-laptop-img" src={item.src} alt={item.caption} />
                </div>
              )}
            </button>
          );
        })}
      </div>

      <p className="lp-car-caption">{items[active].caption}</p>

      <div className="lp-car-nav">
        <button type="button" className="lp-car-btn" onClick={prev} aria-label="Previous slide">
          &#8249;
        </button>
        <button type="button" className="lp-car-btn" onClick={next} aria-label="Next slide">
          &#8250;
        </button>
      </div>
    </div>
  );
};

const AceHomepage: React.FC = () => {
  const [legalView, setLegalView] = useState<LegalHashView | null>(() =>
    typeof window !== 'undefined' ? getLegalViewFromHash(window.location.hash) : null
  );

  const [orgName, setOrgName] = useState('');
  const [yourName, setYourName] = useState('');
  const [whatsappNum, setWhatsappNum] = useState('');
  const [notes, setNotes] = useState('');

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
    document.title = 'ACE ESPORTS — Esports Tournament Platform';
  }, []);

  useEffect(() => {
    const syncHash = () => {
      const nextView = getLegalViewFromHash(window.location.hash);
      setLegalView(nextView);
      if (nextView) window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const enquiryMessage = [
    'Ace Esports Portal Enquiry',
    `Organisation name: ${orgName.trim() || '-'}`,
    `Your name: ${yourName.trim() || '-'}`,
    `WhatsApp number: ${whatsappNum.trim() || '-'}`,
    `What do you need?: ${notes.trim() || '-'}`,
  ].join('\n');

  const whatsappHref = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(enquiryMessage)}`;
  const emailHref = `mailto:${EMAIL}?subject=${encodeURIComponent(
    `Ace Esports Portal Enquiry - ${orgName.trim() || 'New Organisation'}`
  )}&body=${encodeURIComponent(enquiryMessage)}`;

  const openLegal = (e: React.MouseEvent, target: LegalHashView) => {
    e.preventDefault();
    window.location.hash = target;
  };

  const goHome = (e?: React.MouseEvent, scrollToEnquire = false) => {
    if (e) e.preventDefault();
    if (legalView) {
      window.history.replaceState(null, '', window.location.pathname);
      setLegalView(null);
    }
    if (scrollToEnquire) {
      setTimeout(() => {
        document.getElementById('enquire')?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className={`lp-root ${legalView ? '' : 'lp-root--home'}`}>
      {/* Flush Zero-Gap Header */}
      <header className="lp-hdr">
        <div className="lp-hdr-in">
          <a href="#" onClick={(e) => goHome(e)} className="lp-brand">
            <span className="lp-brand-logo">
              <img src="/images/landing/trophy_badge.png" alt="Ace Esports logo" />
            </span>
            <span className="lp-brand-text">
              <span className="lp-brand-name">ACE ESPORTS</span>
              <span className="lp-brand-sub">Tournament SaaS</span>
            </span>
          </a>
          <a href="#enquire" onClick={(e) => goHome(e, true)} className="lp-btn-gold">
            Enquire
          </a>
        </div>
      </header>

      {/* Hash Legal Views */}
      {legalView ? (
        <main className="lp-legal">
          <div className="lp-legal-back">
            <a href="#" onClick={(e) => goHome(e)} className="lp-btn-sec">
              &lsaquo; Home
            </a>
          </div>

          {legalView === 'terms' && (
            <section>
              <h2>Terms and conditions</h2>
              <p>
                Ace Esports provides tournament software to independent organisations. Using the site
                means you accept these terms.
              </p>
              <p>
                Each organisation is solely responsible for its tournaments, rules, entry fees,
                prizes, payouts, player disputes and compliance with the laws that apply to it.
              </p>
              <p>
                Organisations must keep their login details safe and must not use the platform for
                betting, wagering, fraud or any unlawful activity. Access may be suspended for
                misuse or an unpaid or expired plan.
              </p>
              <p>
                Game names and artwork belong to their owners. Ace Esports is not affiliated with or
                endorsed by any game publisher.
              </p>
            </section>
          )}

          {legalView === 'refund-policy' && (
            <section>
              <h2>Refund policy</h2>
              <p>
                SaaS setup and subscription fees are non-refundable once a portal has been
                provisioned.
              </p>
              <p>
                If you are billed twice for the same service, contact us with proof of payment and
                the duplicate amount will be refunded.
              </p>
              <p>
                Match entry fees, wallet balances and winnings are handled by the organisation
                running the match. Contact that organisation for refunds.
              </p>
            </section>
          )}

          {legalView === 'privacy' && (
            <section>
              <h2>Privacy policy</h2>
              <p>
                We collect account details (name, email, photo), game IDs, wallet and transaction
                records, chat messages and uploaded images, and the details you send in an enquiry.
              </p>
              <p>
                This data is used to run tournaments, process requests, prevent cheating and give
                support. Each organisation&rsquo;s data is kept in its own space, and its admins and
                staff can see it. The platform host manages the underlying system.
              </p>
              <p>
                Services such as Google Firebase (sign-in and database), Vercel (hosting) and ImgBB
                (image uploads) process data for us. We do not sell personal data.
              </p>
              <p>
                To access, correct or delete your data, contact your organisation or send us an
                enquiry.
              </p>
            </section>
          )}
        </main>
      ) : (
        <main>
          {/* Hero — Exact Lossless Kalahari Art, No Corner Notch */}
          <section className="lp-hero">
            <div className="lp-hero-media">
              <img src="/images/landing/hero-bg.webp" alt="Free Fire Kalahari match banner" />
              <div className="lp-hero-fade" aria-hidden="true" />
            </div>
            <div className="lp-hero-inner">
              <div className="lp-kicker lp-kicker--gold">
                <i className="bi bi-trophy-fill" /> Multi-Org Tournament Platform
              </div>
              <h1>
                Host matches <span className="lp-gold">under your own name</span>
              </h1>
              <p className="lp-hero-sub">
                Ace Esports gives your organisation a player app for joining, paying and results,
                and an admin console to run it all.
              </p>
              <div className="lp-hero-btns">
                <a
                  href={DEMO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lp-btn-gold"
                >
                  <i className="bi bi-play-circle-fill" /> Visit demo
                </a>
                <a href="#enquire" className="lp-btn-sec">
                  Enquire
                </a>
              </div>
            </div>
          </section>

          {/* Player Carousel — Fixed Unaltered Native Phone Screenshots */}
          <section className="lp-sec lp-ambient-spotlight">
            <div className="lp-center">
              <div className="lp-kicker">Player App</div>
              <h2>
                What your <span className="lp-gold">players see</span>
              </h2>
              <p className="lp-sec-sub">
                Real screens from the player portal across matches, wallet, results and rewards.
              </p>
            </div>
            <DepthCarousel items={PLAYER_SLIDES} kind="player" />
          </section>

          {/* Organisations Marquee */}
          <section className="lp-sec">
            <div className="lp-center">
              <div className="lp-kicker lp-kicker--gold">Live Portals</div>
              <h2>
                Organisations on <span className="lp-gold">Ace Esports</span>
              </h2>
            </div>
            <div className="lp-marquee">
              <div className="lp-marquee-track">
                {[0, 1].map((dupIdx) => (
                  <React.Fragment key={dupIdx}>
                    {ORGS.map((org) => (
                      <a
                        key={`${dupIdx}-${org.name}`}
                        href={org.href}
                        target={org.external ? '_blank' : undefined}
                        rel={org.external ? 'noopener noreferrer' : undefined}
                        aria-hidden={dupIdx === 1 ? true : undefined}
                        tabIndex={dupIdx === 1 ? -1 : undefined}
                        className="lp-org-chip"
                      >
                        <span className="lp-org-sq">
                          {org.logo ? <img src={org.logo} alt="" /> : org.letter}
                        </span>
                        <span>{org.name}</span>
                      </a>
                    ))}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </section>

          {/* Feature Lists */}
          <section className="lp-sec">
            <div className="lp-kicker">Core Features</div>
            <h2>
              Built for <span className="lp-gold">players</span> and{' '}
              <span className="lp-cyan">hosts</span>
            </h2>
            <div className="lp-feat-grid">
              <div>
                <div className="lp-feat-head">
                  <span className="lp-feat-head-icon">
                    <i className="bi bi-controller" />
                  </span>
                  <h3>For players</h3>
                </div>
                <ul className="lp-feat-list">
                  <li>
                    <i className="bi bi-people-fill lp-feat-bullet" />
                    <span>
                      <strong>Solo, Duo and Squad matches</strong> with live spot counts and timed
                      Room ID and password unlock
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-wallet2 lp-feat-bullet" />
                    <span>
                      <strong>Three-part wallet</strong> showing deposit, winning and bonus
                      balances, with UPI top-up and withdrawal requests
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-chat-dots-fill lp-feat-bullet" />
                    <span>
                      <strong>Lobby chat</strong> with replies, reactions and images
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-trophy-fill lp-feat-bullet" />
                    <span>
                      <strong>Results and leaderboards</strong> with team kills and clear
                      disqualification reasons
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-stars lp-feat-bullet" />
                    <span>
                      <strong>Missions, milestones, reward wheel and vouchers</strong>
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-diagram-3-fill lp-feat-bullet" />
                    <span>
                      <strong>LAN tournaments</strong> with teams, rounds and live points
                    </span>
                  </li>
                </ul>
              </div>

              <div>
                <div className="lp-feat-head lp-feat-head--admin">
                  <span className="lp-feat-head-icon">
                    <i className="bi bi-shield-lock-fill" />
                  </span>
                  <h3>For admins</h3>
                </div>
                <ul className="lp-feat-list lp-feat-list--admin">
                  <li>
                    <i className="bi bi-grid-1x2-fill lp-feat-bullet" />
                    <span>
                      <strong>21-section console</strong> from dashboard to audit logs
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-calculator-fill lp-feat-bullet" />
                    <span>
                      <strong>One-screen scoring</strong> with automatic prize calculation,
                      crediting and full-match refunds
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-person-badge-fill lp-feat-bullet" />
                    <span>
                      <strong>Staff accounts</strong> with permissions for each menu and action
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-inboxes-fill lp-feat-bullet" />
                    <span>
                      <strong>Deposit, withdrawal, referral and dispute queues</strong>
                    </span>
                  </li>
                  <li>
                    <i className="bi bi-megaphone-fill lp-feat-bullet" />
                    <span>
                      <strong>Bans, badges, coupons, promotions and notifications</strong>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* What Makes It Different — Exact User Site Components + Full Match Scoring SS */}
          <section className="lp-sec">
            <div className="lp-kicker lp-kicker--gold">Platform Edge</div>
            <h2>
              What makes it <span className="lp-gold">different</span>
            </h2>
            <div className="lp-diff-rows">
              <div className="lp-diff-row">
                <div className="lp-diff-copy">
                  <h3>Ban items with pictures</h3>
                  <p>
                    No more arguments about what was allowed. Players see each banned weapon and
                    vehicle before they join.
                  </p>
                </div>
                <div className="lp-diff-media">
                  <BannedItemsUserWidget />
                </div>
              </div>

              <div className="lp-diff-row lp-diff-row--flip">
                <div className="lp-diff-copy">
                  <h3>Three balances, kept apart</h3>
                  <p>
                    Deposits, winnings and bonus money are shown separately, so players know what
                    they can withdraw.
                  </p>
                </div>
                <div className="lp-diff-media">
                  <WalletCardUserWidget />
                </div>
              </div>

              <div className="lp-diff-row">
                <div className="lp-diff-copy">
                  <h3>Images are already there</h3>
                  <p>
                    Pick from the built-in avatar and banner library. Organisations can upload their
                    own too.
                  </p>
                </div>
                <div className="lp-diff-media">
                  <AvatarLibraryUserWidget />
                </div>
              </div>

              <div className="lp-diff-row lp-diff-row--flip">
                <div className="lp-diff-copy">
                  <h3>Score a match on one screen</h3>
                  <p>
                    Enter kills and ranks, and prizes are calculated for you. Credit everyone, or
                    refund the whole match.
                  </p>
                </div>
                <div className="lp-diff-media">
                  <img
                    className="lp-diff-ss"
                    src="/images/landing/admin-scoring.webp"
                    alt="Match Scores admin scoring panel"
                  />
                </div>
              </div>
            </div>

            <p className="lp-diff-closing">
              Also included: 12 theme presets, rupee or diamond currency, a separate space for each
              organisation, maintenance screens, forced updates, photo evidence reports, player
              analytics and host support chat.
            </p>
          </section>

          {/* Admin Console Carousel — Full Uncropped Screenshots */}
          <section className="lp-sec lp-ambient-spotlight">
            <div className="lp-center">
              <div className="lp-kicker">Admin Console</div>
              <h2>
                See the <span className="lp-cyan">admin console</span>
              </h2>
              <p className="lp-sec-sub">
                Swipe through the screens your team will use every day.
              </p>
            </div>
            <DepthCarousel items={ADMIN_SLIDES} kind="admin" />
          </section>

          {/* Comparison Table — Borderless, Fits Mobile, Icons */}
          <section className="lp-sec">
            <div className="lp-kicker lp-kicker--gold">Comparison</div>
            <h2>
              How we <span className="lp-gold">compare</span>
            </h2>
            <p className="lp-muted">
              Against common ways of running tournaments. Features vary between apps.
            </p>
            <div className="lp-cmp-legend">
              <span>
                <i className="bi bi-check-circle-fill lp-ico-yes" /> Included
              </span>
              <span>
                <i className="bi bi-dash-circle-fill lp-ico-some" /> Some
              </span>
              <span>
                <i className="bi bi-x-circle-fill lp-ico-no" /> Not included
              </span>
            </div>
            <div className="lp-cmp-wrap">
              <table className="lp-cmp-table">
                <thead>
                  <tr>
                    <th className="lp-cmp-col-feat">Feature</th>
                    <th className="lp-cmp-col-val lp-col-ace">
                      <span className="lp-cmp-th-full">Ace Esports</span>
                      <span className="lp-cmp-th-short">Ace</span>
                    </th>
                    <th className="lp-cmp-col-val">
                      <span className="lp-cmp-th-full">Typical app</span>
                      <span className="lp-cmp-th-short">Apps</span>
                    </th>
                    <th className="lp-cmp-col-val">
                      <span className="lp-cmp-th-full">WhatsApp &amp; forms</span>
                      <span className="lp-cmp-th-short">WA</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_GROUPS.map((grp) => (
                    <React.Fragment key={grp.group}>
                      <tr className="lp-cmp-group">
                        <td>{grp.group}</td>
                        <td className="lp-col-ace" />
                        <td />
                        <td />
                      </tr>
                      {grp.rows.map((r) => (
                        <tr key={r.feature}>
                          <td>{r.feature}</td>
                          <td className="lp-col-ace">{renderCellIcon(r.ace)}</td>
                          <td className="lp-cmp-col-val">{renderCellIcon(r.typical)}</td>
                          <td className="lp-cmp-col-val">{renderCellIcon(r.whatsapp)}</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Enquiry */}
          <section id="enquire" className="lp-sec">
            <div className="lp-kicker">Start Now</div>
            <h2>
              Get your <span className="lp-gold">own portal</span>
            </h2>
            <p className="lp-muted">Fill this in and send it to us on WhatsApp or email.</p>

            <div className="lp-enq-card">
              <div className="lp-enq-grid">
                <div className="lp-field">
                  <label htmlFor="enq-org">Organisation name</label>
                  <input
                    id="enq-org"
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Budh Vihar Esports"
                  />
                </div>
                <div className="lp-field">
                  <label htmlFor="enq-name">Your name</label>
                  <input
                    id="enq-name"
                    type="text"
                    value={yourName}
                    onChange={(e) => setYourName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div className="lp-field lp-enq-full">
                  <label htmlFor="enq-wa">WhatsApp number</label>
                  <input
                    id="enq-wa"
                    type="tel"
                    value={whatsappNum}
                    onChange={(e) => setWhatsappNum(e.target.value)}
                    placeholder="+91 9876543210"
                  />
                </div>
                <div className="lp-field lp-enq-full">
                  <label htmlFor="enq-need">What do you need?</label>
                  <textarea
                    id="enq-need"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Games you run, expected players, or custom requirements"
                  />
                </div>
              </div>

              <div className="lp-enq-actions">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lp-btn-gold"
                >
                  <i className="bi bi-whatsapp" /> Send on WhatsApp
                </a>
                <a href={emailHref} className="lp-btn-sec">
                  <i className="bi bi-envelope-fill" /> Send by email
                </a>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-footer-in">
          <div className="lp-footer-links">
            <a href="#terms" onClick={(e) => openLegal(e, 'terms')}>
              Terms
            </a>
            <a href="#refund-policy" onClick={(e) => openLegal(e, 'refund-policy')}>
              Refunds
            </a>
            <a href="#privacy" onClick={(e) => openLegal(e, 'privacy')}>
              Privacy
            </a>
            <a href="#" onClick={(e) => goHome(e)}>
              Home
            </a>
          </div>
          <div>&copy; 2026 Ace Esports</div>
        </div>
      </footer>

      {/* Fixed Mobile Bottom Bar (<= 700px) */}
      {!legalView && (
        <div className="lp-mobile-bar">
          <a href={DEMO_URL} target="_blank" rel="noopener noreferrer" className="lp-btn-sec">
            <i className="bi bi-play-circle-fill" /> Visit demo
          </a>
          <a href="#enquire" className="lp-btn-gold">
            Enquire
          </a>
        </div>
      )}
    </div>
  );
};

export default AceHomepage;
