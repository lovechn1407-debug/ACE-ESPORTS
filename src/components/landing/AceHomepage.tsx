import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, onValue, push, set } from 'firebase/database';
import { db } from '../../firebase';
import { rawRef } from '../../firebase-database-wrapper';
import { syncPortalStylesheets } from '../../utils/stylesheetManager';
import AcePhoneShowcase from './AcePhoneShowcase';

interface PublicOrg {
  slug: string;
  name: string;
  logoUrl?: string;
  subExpiry?: number;
  subClosed?: boolean;
  accentColor?: string;
}

interface SupportSettings {
  whatsapp?: string;
  mobile?: string;
  email?: string;
  instagram?: string;
}

type FeatureCategory = 'all' | 'tournaments' | 'monetization' | 'branding' | 'admin';

const ECOSYSTEM_FEATURES: {
  id: string;
  category: Exclude<FeatureCategory, 'all'>;
  title: string;
  desc: string;
  icon: string;
  accent: string;
  highlights: string[];
}[] = [
  {
    id: 'arenas',
    category: 'tournaments',
    title: 'Multi-Game Tournament Engine',
    desc: 'Host Solo, Duo, Squad & LAN brackets across Free Fire, BGMI, and custom modes with instant slot tracking.',
    icon: 'bi-trophy-fill',
    accent: '#FACC15',
    highlights: ['Live Countdown & Spots Bar', 'Custom Mode & Map Strips', 'Promo Coupons'],
  },
  {
    id: 'roomidpass',
    category: 'tournaments',
    title: 'Smart Room ID/Pass & Match Chat',
    desc: 'Credentials stay hidden until match time, then reveal cleanly with built-in lobby chat & team member view.',
    icon: 'bi-key-fill',
    accent: '#38BDF8',
    highlights: ['Automated Pre-Match Reveal', 'Real-Time Match Lobby Chat', 'Roster Viewer'],
  },
  {
    id: 'fairplay',
    category: 'tournaments',
    title: 'Visual Rules, Banned Items & Fair Play',
    desc: 'Display a 3-column Banned Items gallery with rule tooltips, public Banned Players wall, and temp/perm bans.',
    icon: 'bi-shield-check',
    accent: '#F87171',
    highlights: ['Banned Items ItemDB Sync', 'Live Unban Countdowns', 'Match Result Disputes'],
  },
  {
    id: 'wallet',
    category: 'monetization',
    title: 'UPI Wallet & 3-Bucket Ledger',
    desc: 'Separate Deposit, Winning, and Bonus cash balances with QR + 12-digit UTR deposits and withdrawal queues.',
    icon: 'bi-wallet2',
    accent: '#34D399',
    highlights: ['UPI QR & UTR Verification', 'Instant Payout Approvals', 'Full Audit Logs'],
  },
  {
    id: 'earningzone',
    category: 'monetization',
    title: 'Lucky Wheel, Missions & Vouchers',
    desc: 'Boost daily active players with an 8-box Lucky Wheel, Daily Missions, Milestones, and Amazon/Play vouchers.',
    icon: 'bi-stars',
    accent: '#C084FC',
    highlights: ['Daily Limit Spin Reset', '4 Milestone Tracks', 'Branded Voucher Delivery'],
  },
  {
    id: 'whitelabel',
    category: 'branding',
    title: '100% White-Label Brand Studio',
    desc: 'Apply your organisation logo, app title, custom color palette, currency icon (₹ or Diamond), and marquee banners.',
    icon: 'bi-palette-fill',
    accent: '#FB923C',
    highlights: ['Rupee or Diamond Mode', 'HSL Theme Presets', 'Master Banner Library'],
  },
  {
    id: 'admin',
    category: 'admin',
    title: 'Dedicated Admin + Staff Console',
    desc: 'Manage matches, credit winnings, inspect analytics, grant granular staff permissions, and toggle maintenance mode.',
    icon: 'bi-speedometer2',
    accent: '#60A5FA',
    highlights: ['Granular Staff Roles', 'Revenue Analytics', 'Maintenance Timers'],
  },
  {
    id: 'mobilepwa',
    category: 'branding',
    title: 'Phone-First PWA Architecture',
    desc: 'Engineered to feel like a native mobile esports app across Android & iOS browsers with zero app-store friction.',
    icon: 'bi-phone-fill',
    accent: '#2DD4BF',
    highlights: ['Instant Web Install', 'Zero-Overflow UI', 'Hardware Back Navigation'],
  },
];

const FEATURE_FILTERS: { id: FeatureCategory; label: string }[] = [
  { id: 'all', label: 'All Modules' },
  { id: 'tournaments', label: 'Match Ops' },
  { id: 'monetization', label: 'Wallet & Retention' },
  { id: 'branding', label: 'White-Label' },
  { id: 'admin', label: 'Admin Suite' },
];

const normalizePhoneDigits = (raw?: string) => (raw || '').replace(/[^\d]/g, '');

const getOrgInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AE';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const AceHomepage: React.FC = () => {
  const [orgs, setOrgs] = useState<PublicOrg[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [orgSearch, setOrgSearch] = useState('');
  const [featureFilter, setFeatureFilter] = useState<FeatureCategory>('all');
  const [support, setSupport] = useState<SupportSettings>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Enquiry Form / Modal State
  const [showEnquireModal, setShowEnquireModal] = useState(false);
  const [enqOrgName, setEnqOrgName] = useState('');
  const [enqContactName, setEnqContactName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqScale, setEnqScale] = useState('500 – 2,000 Players');
  const [enqNotes, setEnqNotes] = useState('');
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqSubmitted, setEnqSubmitted] = useState(false);
  const [enqCopied, setEnqCopied] = useState(false);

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
    document.title = 'ACE ESPORTS — White-Label Esports Tournament Ecosystem SaaS';
  }, []);

  useEffect(() => {
    let cancelled = false;

    get(rawRef(db, 'organisations/supportSettings'))
      .then((snap) => {
        if (!cancelled && snap.exists() && snap.val()) {
          setSupport(snap.val() as SupportSettings);
        }
      })
      .catch(() => {
        // Ignore if supportSettings node does not exist
      });

    const orgsRootRef = rawRef(db, 'organisations');
    const unsub = onValue(
      orgsRootRef,
      async (snapshot) => {
        if (!snapshot.exists()) {
          if (!cancelled) {
            setOrgs([]);
            setLoadingOrgs(false);
          }
          return;
        }

        const data = snapshot.val() as Record<string, any>;
        const now = Date.now();
        const activeBase: PublicOrg[] = Object.entries(data)
          .filter(([slug, val]) => {
            if (!val || typeof val !== 'object') return false;
            if (slug === 'supportSettings') return false;
            if (val.subClosed) return false;
            if (typeof val.subExpiry === 'number' && val.subExpiry > 0 && val.subExpiry < now) {
              return false;
            }
            return true;
          })
          .map(([slug, val]) => ({
            slug,
            name: String(val.name || slug),
            logoUrl: typeof val.logoUrl === 'string' ? val.logoUrl : undefined,
            subExpiry: val.subExpiry,
            subClosed: Boolean(val.subClosed),
          }));

        // Enrich with org-level branding (logoUrl, appName, accent) when readable
        const enriched = await Promise.all(
          activeBase.map(async (orgItem) => {
            try {
              const sSnap = await get(rawRef(db, `orgs/${orgItem.slug}/settings`));
              if (sSnap.exists() && sSnap.val()) {
                const s = sSnap.val();
                const accent =
                  s.theme && typeof s.theme.accentH === 'number'
                    ? `hsl(${s.theme.accentH}, ${s.theme.accentS ?? 95}%, ${s.theme.accentL ?? 54}%)`
                    : undefined;
                return {
                  ...orgItem,
                  name: String(s.appName || orgItem.name || orgItem.slug),
                  logoUrl: typeof s.logoUrl === 'string' && s.logoUrl.trim() ? s.logoUrl.trim() : orgItem.logoUrl,
                  accentColor: accent,
                };
              }
            } catch {
              // Tenant settings may not be publicly readable; keep base info cleanly
            }
            return orgItem;
          })
        );

        if (!cancelled) {
          setOrgs(enriched);
          setLoadingOrgs(false);
        }
      },
      () => {
        if (!cancelled) {
          setLoadingOrgs(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const filteredOrgs = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return orgs;
    return orgs.filter(
      (o) => o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q)
    );
  }, [orgs, orgSearch]);

  const visibleFeatures = useMemo(() => {
    if (featureFilter === 'all') return ECOSYSTEM_FEATURES;
    return ECOSYSTEM_FEATURES.filter((f) => f.category === featureFilter);
  }, [featureFilter]);

  const whatsappNumber = normalizePhoneDigits(support.whatsapp || support.mobile);
  const supportEmail = support.email || 'support@aceesports.app';

  const buildEnquirySummary = () => {
    return [
      'ACE ESPORTS — SaaS Platform Enquiry',
      `Organisation / Community: ${enqOrgName.trim() || 'Not specified'}`,
      `Contact Name: ${enqContactName.trim() || 'Not specified'}`,
      `Phone / WhatsApp: ${enqPhone.trim() || 'Not specified'}`,
      `Email: ${enqEmail.trim() || 'Not specified'}`,
      `Estimated Scale: ${enqScale}`,
      `Requirements: ${enqNotes.trim() || 'Looking to launch a branded tournament portal.'}`,
    ].join('\n');
  };

  const openWhatsappEnquiry = (customText?: string) => {
    const text = encodeURIComponent(customText || buildEnquirySummary());
    if (whatsappNumber) {
      window.open(`https://wa.me/${whatsappNumber}?text=${text}`, '_blank', 'noopener,noreferrer');
    } else {
      window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enqSubmitting) return;
    setEnqSubmitting(true);
    try {
      const enqRef = push(rawRef(db, 'saasEnquiries'));
      await set(enqRef, {
        orgName: enqOrgName.trim(),
        contactName: enqContactName.trim(),
        phone: enqPhone.trim(),
        email: enqEmail.trim(),
        scale: enqScale,
        notes: enqNotes.trim(),
        createdAt: Date.now(),
        source: 'homepage',
      });
    } catch {
      // If unauthenticated RTDB write is restricted, still surface WhatsApp/Email/Copy handoff cleanly
    } finally {
      setEnqSubmitting(false);
      setEnqSubmitted(true);
    }
  };

  const handleCopyEnquiry = async () => {
    try {
      await navigator.clipboard.writeText(buildEnquirySummary());
      setEnqCopied(true);
      setTimeout(() => setEnqCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const openEnquiry = () => {
    setEnqSubmitted(false);
    setShowEnquireModal(true);
    setMobileMenuOpen(false);
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="ace-page">
      {/* Ambient Background Layers */}
      <div className="ace-bg-orb ace-bg-orb-gold" aria-hidden="true" />
      <div className="ace-bg-orb ace-bg-orb-cyan" aria-hidden="true" />
      <div className="ace-bg-grid" aria-hidden="true" />

      {/* ── Sticky Navigation Bar ── */}
      <header className="ace-nav-bar">
        <div className="ace-container ace-nav-inner">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="ace-brand-link"
          >
            <span className="ace-brand-mark">
              <i className="bi bi-lightning-charge-fill" />
            </span>
            <span className="ace-brand-copy">
              <strong>ACE ESPORTS</strong>
              <small>TOURNAMENT ECOSYSTEM SAAS</small>
            </span>
          </a>

          <nav className="ace-desktop-nav" aria-label="Primary Navigation">
            <button type="button" onClick={() => scrollToSection('preview')}>
              Live UI Preview
            </button>
            <button type="button" onClick={() => scrollToSection('features')}>
              Features
            </button>
            <button type="button" onClick={() => scrollToSection('partners')}>
              Partners
            </button>
            <button type="button" onClick={() => scrollToSection('organisations')}>
              Explore Orgs
            </button>
          </nav>

          <div className="ace-nav-cta-wrap">
            <button type="button" onClick={openEnquiry} className="ace-btn-gold sm">
              <i className="bi bi-chat-square-text-fill" /> Enquire
            </button>
            <button
              type="button"
              className="ace-mobile-menu-btn"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              <i className={`bi ${mobileMenuOpen ? 'bi-x-lg' : 'bi-list'}`} />
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="ace-mobile-drawer">
            <button type="button" onClick={() => scrollToSection('preview')}>
              <i className="bi bi-phone-fill" /> App Screen Preview
            </button>
            <button type="button" onClick={() => scrollToSection('features')}>
              <i className="bi bi-grid-1x2-fill" /> Ecosystem Features
            </button>
            <button type="button" onClick={() => scrollToSection('partners')}>
              <i className="bi bi-award-fill" /> Partner Organisations
            </button>
            <button type="button" onClick={() => scrollToSection('organisations')}>
              <i className="bi bi-compass-fill" /> Explore Organisations
            </button>
            <button type="button" onClick={openEnquiry} className="ace-drawer-enquire">
              <i className="bi bi-rocket-takeoff-fill" /> Enquire for Your Organisation
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* ── Hero Section (B2B SaaS Positioning) ── */}
        <section className="ace-hero">
          <div className="ace-container ace-hero-grid">
            <div className="ace-hero-copy">
              <div className="ace-eyebrow">
                <span className="ace-pulse-dot" />
                B2B WHITE-LABEL ESPORTS SAAS PLATFORM
              </div>

              <h1>
                Launch Your Own <span className="ace-gold-text">Esports Tournament</span> Ecosystem.
              </h1>

              <p className="ace-hero-sub">
                We don&apos;t host public lobbies — <strong>we power organisations like yours.</strong>{' '}
                Get your own branded Player Portal, Admin Operations Panel, UPI Wallet Ledger, Room
                ID/Pass automation, and Fair-Play Engine ready on mobile in minutes.
              </p>

              <div className="ace-hero-actions">
                <button type="button" onClick={openEnquiry} className="ace-btn-gold lg">
                  <i className="bi bi-rocket-takeoff-fill" /> Enquire for Your Brand
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('organisations')}
                  className="ace-btn-outline lg"
                >
                  <i className="bi bi-compass-fill" /> Explore Organisations
                </button>
              </div>

              <div className="ace-hero-metrics">
                <div>
                  <strong>100%</strong>
                  <span>White-Label Control</span>
                </div>
                <div>
                  <strong>3 Portals</strong>
                  <span>Player · Admin · Master</span>
                </div>
                <div>
                  <strong>{orgs.length > 0 ? `${orgs.length}+` : 'Multi'}</strong>
                  <span>Live Partner Orgs</span>
                </div>
                <div>
                  <strong>₹ / <img src="/images/diamond.png" alt="Diamond" className="ace-mini-diamond" /></strong>
                  <span>Dual Currency UI</span>
                </div>
              </div>
            </div>

            {/* Interactive Phone Frame Right Hero / Stacked on Phone */}
            <div className="ace-hero-showcase" id="preview">
              <div className="ace-showcase-label-bar">
                <span>
                  <i className="bi bi-phone-vibrate-fill" /> Interactive Player App Preview
                </span>
                <small>Tap tabs to inspect real screens</small>
              </div>
              <AcePhoneShowcase />
            </div>
          </div>
        </section>

        {/* ── Partner Organisations Logo Strip ── */}
        <section className="ace-section ace-partners-section" id="partners">
          <div className="ace-container">
            <div className="ace-section-head center">
              <span className="ace-tag">OUR ECOSYSTEM PARTNERS</span>
              <h2>Trusted By Esports Organisations</h2>
              <p>
                Gaming communities and tournament hosts running their branded portals on ACE ESPORTS
                SaaS infrastructure.
              </p>
            </div>

            {loadingOrgs ? (
              <div className="ace-partners-loading">Loading partner organisations...</div>
            ) : orgs.length === 0 ? (
              <div className="ace-empty-box">
                Be one of the flagship partner organisations powered by ACE ESPORTS.{' '}
                <button type="button" onClick={openEnquiry} className="ace-inline-link">
                  Enquire now
                </button>
              </div>
            ) : (
              <div className="ace-partners-grid">
                {orgs.map((partner) => (
                  <Link
                    key={partner.slug}
                    to={`/${partner.slug}`}
                    className="ace-partner-tile"
                    title={`Visit ${partner.name}`}
                  >
                    <div className="ace-partner-logo-box">
                      {partner.logoUrl ? (
                        <img src={partner.logoUrl} alt={partner.name} />
                      ) : (
                        <span>{getOrgInitials(partner.name)}</span>
                      )}
                    </div>
                    <div className="ace-partner-meta">
                      <strong>{partner.name}</strong>
                      <small>Official Partner</small>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── Complete SaaS Features Showcase ── */}
        <section className="ace-section" id="features">
          <div className="ace-container">
            <div className="ace-section-head">
              <div>
                <span className="ace-tag">EVERYTHING BUILT-IN FOR ORGANISATIONS</span>
                <h2>Complete Tournament Ecosystem Stack</h2>
                <p>
                  No developers or server setup needed. Activate your organisation portal and manage
                  every tournament, payout, rulebook, and player reward from one Admin Console.
                </p>
              </div>

              <div className="ace-feature-filters" role="tablist" aria-label="Filter Features">
                {FEATURE_FILTERS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={featureFilter === cat.id}
                    onClick={() => setFeatureFilter(cat.id)}
                    className={featureFilter === cat.id ? 'active' : ''}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="ace-features-grid">
              {visibleFeatures.map((feat) => (
                <article key={feat.id} className="ace-feature-card">
                  <div
                    className="ace-feature-icon"
                    style={{
                      background: `color-mix(in srgb, ${feat.accent} 16%, transparent)`,
                      color: feat.accent,
                    }}
                  >
                    <i className={`bi ${feat.icon}`} />
                  </div>
                  <h3>{feat.title}</h3>
                  <p>{feat.desc}</p>
                  <ul className="ace-feature-bullets">
                    {feat.highlights.map((hl) => (
                      <li key={hl}>
                        <i className="bi bi-check2" style={{ color: feat.accent }} />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Explore Organisations (with Direct Visit Links) ── */}
        <section className="ace-section ace-orgs-section" id="organisations">
          <div className="ace-container">
            <div className="ace-orgs-header">
              <div className="ace-section-head tight">
                <span className="ace-tag">LIVE DEPLOYMENTS</span>
                <h2>Explore Organisations</h2>
                <p>
                  Inspect real white-label tournament portals hosted by partner organisations.
                  Players join matches directly inside their preferred community portal.
                </p>
              </div>

              <div className="ace-org-search-wrap">
                <i className="bi bi-search" />
                <input
                  type="text"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="Search organisation name or slug..."
                  aria-label="Search organisations"
                />
              </div>
            </div>

            {loadingOrgs ? (
              <div className="ace-partners-loading">Fetching live organisations...</div>
            ) : filteredOrgs.length === 0 ? (
              <div className="ace-empty-box">
                No matching organisations found. Want to launch your own portal?{' '}
                <button type="button" onClick={openEnquiry} className="ace-inline-link">
                  Enquire with ACE ESPORTS
                </button>
              </div>
            ) : (
              <div className="ace-orgs-grid">
                {filteredOrgs.map((org) => (
                  <div key={org.slug} className="ace-org-card">
                    <div className="ace-org-card-top">
                      <div
                        className="ace-org-avatar"
                        style={
                          org.accentColor
                            ? { boxShadow: `0 0 0 2px ${org.accentColor}` }
                            : undefined
                        }
                      >
                        {org.logoUrl ? (
                          <img src={org.logoUrl} alt={`${org.name} Logo`} />
                        ) : (
                          <span>{getOrgInitials(org.name)}</span>
                        )}
                      </div>

                      <div className="ace-org-card-info">
                        <div className="ace-org-status">
                          <span className="dot" /> Live Portal
                        </div>
                        <h3>{org.name}</h3>
                        <code>/{org.slug}</code>
                      </div>
                    </div>

                    <div className="ace-org-card-actions">
                      <Link to={`/${org.slug}`} className="ace-btn-gold full">
                        <span>Visit Portal</span>
                        <i className="bi bi-arrow-up-right" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── How Organisations Launch + Enquire Banner ── */}
        <section className="ace-section" id="enquire">
          <div className="ace-container">
            <div className="ace-cta-panel">
              <div className="ace-cta-copy">
                <span className="ace-tag">TURNKEY SAAS DEPLOYMENT</span>
                <h2>Ready to Launch Your Own Tournament Platform?</h2>
                <p>
                  Keep 100% ownership of your players, entry collections, prize pools, and brand
                  identity. We provision your branded ACE ESPORTS instance so your team goes live
                  the same day.
                </p>

                <div className="ace-steps-mini">
                  <div>
                    <span>01</span>
                    <strong>Submit Enquiry</strong>
                    <small>Share your org name &amp; branding</small>
                  </div>
                  <div>
                    <span>02</span>
                    <strong>Portal Provisioned</strong>
                    <small>Get your Admin &amp; Player URLs</small>
                  </div>
                  <div>
                    <span>03</span>
                    <strong>Host &amp; Scale</strong>
                    <small>Launch matches, UPI &amp; rewards</small>
                  </div>
                </div>
              </div>

              <div className="ace-cta-actions-card">
                <h3>Talk to ACE ESPORTS SaaS Team</h3>
                <p>Get pricing, custom domain options, and live admin demo access.</p>

                <button type="button" onClick={openEnquiry} className="ace-btn-gold lg full">
                  <i className="bi bi-send-fill" /> Enquire Now
                </button>

                <div className="ace-direct-channels">
                  {whatsappNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsappEnquiry(
                          'Hi ACE ESPORTS team, I want to enquire about launching a tournament portal for my organisation.'
                        )
                      }
                      className="ace-channel-pill whatsapp"
                    >
                      <i className="bi bi-whatsapp" /> WhatsApp Sales
                    </button>
                  )}
                  <a href={`mailto:${supportEmail}`} className="ace-channel-pill email">
                    <i className="bi bi-envelope-fill" /> {supportEmail}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer with SaaS Disclaimer & Mandatory Legal Links ── */}
      <footer className="ace-footer">
        <div className="ace-container ace-footer-inner">
          <div className="ace-footer-brand">
            <div className="ace-brand-link">
              <span className="ace-brand-mark">
                <i className="bi bi-lightning-charge-fill" />
              </span>
              <span className="ace-brand-copy">
                <strong>ACE ESPORTS</strong>
                <small>WHITE-LABEL SAAS INFRASTRUCTURE</small>
              </span>
            </div>
            <p>
              ACE ESPORTS is a B2B SaaS technology provider offering tournament hosting software to
              gaming organisations. Individual tournaments, prize payouts, and rules are operated
              independently by each partner organisation.
            </p>
          </div>

          <div className="ace-footer-links">
            <div>
              <h4>Platform</h4>
              <a href="#preview" onClick={(e) => { e.preventDefault(); scrollToSection('preview'); }}>
                App Preview
              </a>
              <a href="#features" onClick={(e) => { e.preventDefault(); scrollToSection('features'); }}>
                Features
              </a>
              <a href="#partners" onClick={(e) => { e.preventDefault(); scrollToSection('partners'); }}>
                Partners
              </a>
              <a href="#organisations" onClick={(e) => { e.preventDefault(); scrollToSection('organisations'); }}>
                Explore Organisations
              </a>
            </div>

            <div>
              <h4>Legal &amp; Policies</h4>
              <Link to="/privacy">Privacy Policy</Link>
              <Link to="/refund-policy">Refund Policy</Link>
              <Link to="/terms">Terms &amp; Conditions</Link>
              <button type="button" onClick={openEnquiry}>
                Enquire / Contact
              </button>
            </div>
          </div>
        </div>

        <div className="ace-container ace-footer-bottom">
          <span>© {new Date().getFullYear()} ACE ESPORTS SaaS. All rights reserved.</span>
          <span>Built for Esports Organisations</span>
        </div>
      </footer>

      {/* ── Enquire Modal (Mobile Bottom-Sheet / Desktop Centered) ── */}
      {showEnquireModal && (
        <div
          className="ace-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowEnquireModal(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ace-enquire-title"
        >
          <div className="ace-modal-sheet">
            <div className="ace-modal-head">
              <div>
                <span className="ace-tag">ORGANISATION ONBOARDING</span>
                <h3 id="ace-enquire-title">Enquire for Your Tournament Portal</h3>
              </div>
              <button
                type="button"
                className="ace-modal-close"
                aria-label="Close enquiry modal"
                onClick={() => setShowEnquireModal(false)}
              >
                <i className="bi bi-x-lg" />
              </button>
            </div>

            {enqSubmitted ? (
              <div className="ace-enq-success">
                <div className="ace-enq-check">
                  <i className="bi bi-check-lg" />
                </div>
                <h4>Enquiry Ready to Connect</h4>
                <p>
                  We have recorded your onboarding request for{' '}
                  <strong>{enqOrgName || 'your organisation'}</strong>. For the fastest activation
                  and Admin demo, send it directly to our team below:
                </p>

                <div className="ace-enq-handoff">
                  <button
                    type="button"
                    onClick={() => openWhatsappEnquiry()}
                    className="ace-btn-gold lg full"
                  >
                    <i className="bi bi-whatsapp" /> Send Enquiry on WhatsApp
                  </button>
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(
                      `ACE ESPORTS SaaS Enquiry - ${enqOrgName || 'New Organisation'}`
                    )}&body=${encodeURIComponent(buildEnquirySummary())}`}
                    className="ace-btn-outline full"
                  >
                    <i className="bi bi-envelope-fill" /> Send via Email
                  </a>
                  <button type="button" onClick={handleCopyEnquiry} className="ace-btn-ghost full">
                    <i className="bi bi-clipboard-check" />{' '}
                    {enqCopied ? 'Copied Summary!' : 'Copy Enquiry Summary'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleEnquirySubmit} className="ace-enq-form">
                <div className="ace-form-grid">
                  <label>
                    <span>Organisation / Community Name *</span>
                    <input
                      type="text"
                      required
                      value={enqOrgName}
                      onChange={(e) => setEnqOrgName(e.target.value)}
                      placeholder="e.g. Phoenix Esports"
                    />
                  </label>
                  <label>
                    <span>Your Name *</span>
                    <input
                      type="text"
                      required
                      value={enqContactName}
                      onChange={(e) => setEnqContactName(e.target.value)}
                      placeholder="e.g. Rohit Sharma"
                    />
                  </label>
                </div>

                <div className="ace-form-grid">
                  <label>
                    <span>WhatsApp / Mobile Number *</span>
                    <input
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </label>
                  <label>
                    <span>Business Email</span>
                    <input
                      type="email"
                      value={enqEmail}
                      onChange={(e) => setEnqEmail(e.target.value)}
                      placeholder="founder@yourorg.in"
                    />
                  </label>
                </div>

                <label>
                  <span>Community Size / Expected Monthly Players</span>
                  <select value={enqScale} onChange={(e) => setEnqScale(e.target.value)}>
                    <option value="Under 500 Players">Under 500 Players</option>
                    <option value="500 – 2,000 Players">500 – 2,000 Players</option>
                    <option value="2,000 – 10,000 Players">2,000 – 10,000 Players</option>
                    <option value="10,000+ Players / Enterprise">10,000+ Players / Enterprise</option>
                  </select>
                </label>

                <label>
                  <span>Games &amp; Custom Requirements</span>
                  <textarea
                    rows={3}
                    value={enqNotes}
                    onChange={(e) => setEnqNotes(e.target.value)}
                    placeholder="Free Fire / BGMI scrims, custom domain, UPI gateway or currency preference..."
                  />
                </label>

                <button type="submit" disabled={enqSubmitting} className="ace-btn-gold lg full">
                  {enqSubmitting ? 'Submitting...' : 'Submit SaaS Enquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AceHomepage;
