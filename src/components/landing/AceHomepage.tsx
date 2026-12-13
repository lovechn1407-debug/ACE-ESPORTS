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
}

const FEATURES = [
  { title: 'Tournament Hosting', desc: 'Solo, Duo, Squad & LAN brackets.', icon: 'bi-trophy-fill', accent: '#FACC15', glow: 'rgba(250, 204, 21, 0.14)' },
  { title: 'Auto ID & Password', desc: 'Reveals to joined squads on time.', icon: 'bi-key-fill', accent: '#38BDF8', glow: 'rgba(56, 189, 248, 0.14)' },
  { title: 'UPI Wallet & Payouts', desc: 'UTR deposits & instant approvals.', icon: 'bi-wallet2', accent: '#34D399', glow: 'rgba(16, 185, 129, 0.14)' },
  { title: 'Fair Play & Bans', desc: 'Visual banned items & player bans.', icon: 'bi-shield-check', accent: '#F87171', glow: 'rgba(239, 68, 68, 0.14)' },
  { title: 'Spin & Milestones', desc: 'Lucky Wheel, missions & vouchers.', icon: 'bi-stars', accent: '#C084FC', glow: 'rgba(168, 85, 247, 0.14)' },
  { title: 'White-Label Brand', desc: 'Your logo, colours, ₹ or Diamond UI.', icon: 'bi-palette-fill', accent: '#FB923C', glow: 'rgba(251, 146, 60, 0.14)' },
  { title: 'Admin & Staff Panel', desc: 'Role permissions & live analytics.', icon: 'bi-speedometer2', accent: '#60A5FA', glow: 'rgba(96, 165, 250, 0.14)' },
  { title: 'Mobile PWA Ready', desc: 'Fast native feel on every phone.', icon: 'bi-phone-fill', accent: '#2DD4BF', glow: 'rgba(45, 212, 191, 0.14)' },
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
  const [support, setSupport] = useState<SupportSettings>({});

  // Enquiry Modal
  const [showEnquireModal, setShowEnquireModal] = useState(false);
  const [enqOrgName, setEnqOrgName] = useState('');
  const [enqContactName, setEnqContactName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqNotes, setEnqNotes] = useState('');
  const [enqSubmitting, setEnqSubmitting] = useState(false);
  const [enqSubmitted, setEnqSubmitted] = useState(false);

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
    document.title = 'ACE ESPORTS — Esports Tournament SaaS';
  }, []);

  useEffect(() => {
    let cancelled = false;

    get(rawRef(db, 'organisations/supportSettings'))
      .then((snap) => {
        if (!cancelled && snap.exists() && snap.val()) {
          setSupport(snap.val() as SupportSettings);
        }
      })
      .catch(() => {});

    const unsub = onValue(
      rawRef(db, 'organisations'),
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
              // Ignore permission-restricted org settings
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
        if (!cancelled) setLoadingOrgs(false);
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
    return orgs.filter((o) => o.name.toLowerCase().includes(q) || o.slug.toLowerCase().includes(q));
  }, [orgs, orgSearch]);

  const whatsappNumber = normalizePhoneDigits(support.whatsapp || support.mobile);
  const supportEmail = support.email || 'support@aceesports.app';

  const openWhatsapp = (customMsg?: string) => {
    const summary =
      customMsg ||
      `ACE ESPORTS Enquiry\nOrg: ${enqOrgName}\nName: ${enqContactName}\nPhone: ${enqPhone}\nNotes: ${enqNotes || 'Want to launch portal'}`;
    const url = whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(summary)}`
      : `https://wa.me/?text=${encodeURIComponent(summary)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleEnquireSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enqSubmitting) return;
    setEnqSubmitting(true);
    try {
      const enqRef = push(rawRef(db, 'saasEnquiries'));
      await set(enqRef, {
        orgName: enqOrgName.trim(),
        contactName: enqContactName.trim(),
        phone: enqPhone.trim(),
        notes: enqNotes.trim(),
        createdAt: Date.now(),
      });
    } catch {
      // Handled via direct WhatsApp / Email fallback
    } finally {
      setEnqSubmitting(false);
      setEnqSubmitted(true);
    }
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="ace-page">
      <div className="ace-bg-orb ace-bg-orb-gold" aria-hidden="true" />
      <div className="ace-bg-orb ace-bg-orb-cyan" aria-hidden="true" />

      {/* ── Top Bar ── */}
      <header className="ace-nav-bar">
        <div className="ace-container ace-nav-inner">
          <div className="ace-brand-link">
            <span className="ace-brand-mark">
              <i className="bi bi-lightning-charge-fill" />
            </span>
            <span className="ace-brand-copy">
              <strong>ACE ESPORTS</strong>
              <small>TOURNAMENT SAAS</small>
            </span>
          </div>

          <div className="ace-nav-cta-wrap">
            <button type="button" onClick={() => scrollTo('orgs')} className="ace-nav-text-btn">
              Organisations
            </button>
            <button
              type="button"
              onClick={() => {
                setEnqSubmitted(false);
                setShowEnquireModal(true);
              }}
              className="ace-btn-gold sm"
            >
              Enquire
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Concise Hero ── */}
        <section className="ace-hero">
          <div className="ace-container ace-hero-center">
            <div className="ace-eyebrow">
              <span className="ace-pulse-dot" />
              WHITE-LABEL ESPORTS SAAS
            </div>

            <h1>
              Your Own <span className="ace-gold-text">Esports Platform.</span>
            </h1>

            <p className="ace-hero-sub">
              We build the tournament ecosystem. You brand it, run the matches, and keep every player.
            </p>

            <div className="ace-hero-actions center">
              <button
                type="button"
                onClick={() => {
                  setEnqSubmitted(false);
                  setShowEnquireModal(true);
                }}
                className="ace-btn-gold lg"
              >
                <i className="bi bi-rocket-takeoff-fill" /> Enquire Now
              </button>
              <button
                type="button"
                onClick={() => scrollTo('orgs')}
                className="ace-btn-outline lg"
              >
                Explore Organisations
              </button>
            </div>
          </div>

          {/* ── Real 9:16 Non-Interactive Phone Carousel ── */}
          <div className="ace-showcase-band" id="preview">
            <AcePhoneShowcase />
          </div>
        </section>

        {/* ── Features (Enhanced Borderless Ambient Cards) ── */}
        <section className="ace-section" id="features">
          <div className="ace-container">
            <div className="ace-section-head center">
              <span className="ace-tag">ECOSYSTEM MODULES</span>
              <h2>Everything Built In</h2>
            </div>

            <div className="ace-features-grid">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="ace-feature-card"
                  style={{
                    background: `radial-gradient(ellipse 85% 90% at 0% 0%, ${f.glow} 0%, transparent 58%), linear-gradient(170deg, rgba(24, 34, 54, 0.88) 0%, rgba(10, 15, 28, 0.96) 100%)`,
                  }}
                >
                  <div className="ace-feature-icon" style={{ color: f.accent, background: f.glow }}>
                    <i className={`bi ${f.icon}`} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Partners & Explore Organisations ── */}
        <section className="ace-section" id="orgs">
          <div className="ace-container">
            <div className="ace-orgs-header">
              <div className="ace-section-head tight">
                <span className="ace-tag">PARTNER ORGANISATIONS</span>
                <h2>Explore Live Portals</h2>
              </div>

              {orgs.length > 3 && (
                <div className="ace-org-search-wrap">
                  <i className="bi bi-search" />
                  <input
                    type="text"
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    placeholder="Search partner org..."
                  />
                </div>
              )}
            </div>

            {loadingOrgs ? (
              <div className="ace-empty-box">Loading partner organisations...</div>
            ) : filteredOrgs.length === 0 ? (
              <div className="ace-empty-box">
                No active organisations listed yet.{' '}
                <button
                  type="button"
                  onClick={() => setShowEnquireModal(true)}
                  className="ace-inline-link"
                >
                  Launch yours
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
                          org.accentColor ? { boxShadow: `0 0 0 2px ${org.accentColor}` } : undefined
                        }
                      >
                        {org.logoUrl ? (
                          <img src={org.logoUrl} alt={org.name} />
                        ) : (
                          <span>{getOrgInitials(org.name)}</span>
                        )}
                      </div>

                      <div className="ace-org-card-info">
                        <div className="ace-org-status">
                          <span className="dot" /> Live Partner
                        </div>
                        <h3>{org.name}</h3>
                        <code>/{org.slug}</code>
                      </div>
                    </div>

                    <Link to={`/${org.slug}`} className="ace-btn-gold full">
                      <span>Visit Portal</span>
                      <i className="bi bi-arrow-up-right" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── Compact SaaS Enquire Banner ── */}
        <section className="ace-section">
          <div className="ace-container">
            <div className="ace-cta-banner">
              <div>
                <span className="ace-tag">LAUNCH YOUR BRAND</span>
                <h2>Start Your Esports Ecosystem</h2>
              </div>
              <div className="ace-cta-btns">
                <button
                  type="button"
                  onClick={() => {
                    setEnqSubmitted(false);
                    setShowEnquireModal(true);
                  }}
                  className="ace-btn-gold lg"
                >
                  <i className="bi bi-send-fill" /> Enquire Now
                </button>
                {whatsappNumber && (
                  <button
                    type="button"
                    onClick={() => openWhatsapp('Hi ACE ESPORTS, I want to enquire about your tournament platform.')}
                    className="ace-btn-outline lg"
                  >
                    <i className="bi bi-whatsapp" /> WhatsApp
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Minimal Footer ── */}
      <footer className="ace-footer">
        <div className="ace-container ace-footer-compact">
          <div>
            <strong>ACE ESPORTS</strong>
            <span> · B2B SaaS Tournament Ecosystem</span>
          </div>
          <div className="ace-footer-policy-links">
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/refund-policy">Refund Policy</Link>
            <Link to="/terms">Terms &amp; Conditions</Link>
          </div>
        </div>
      </footer>

      {/* ── Enquire Sheet / Modal ── */}
      {showEnquireModal && (
        <div
          className="ace-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowEnquireModal(false);
          }}
        >
          <div className="ace-modal-sheet">
            <div className="ace-modal-head">
              <div>
                <span className="ace-tag">SAAS ENQUIRY</span>
                <h3>Launch Your Portal</h3>
              </div>
              <button
                type="button"
                className="ace-modal-close"
                aria-label="Close"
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
                <h4>Request Submitted</h4>
                <p>Send directly for instant activation:</p>
                <div className="ace-enq-handoff">
                  <button type="button" onClick={() => openWhatsapp()} className="ace-btn-gold lg full">
                    <i className="bi bi-whatsapp" /> Send on WhatsApp
                  </button>
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(`ACE ESPORTS Enquiry - ${enqOrgName}`)}`}
                    className="ace-btn-outline full"
                  >
                    <i className="bi bi-envelope-fill" /> Send Email
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleEnquireSubmit} className="ace-enq-form">
                <label>
                  <span>Organisation Name *</span>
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
                    placeholder="Your full name"
                  />
                </label>
                <label>
                  <span>WhatsApp / Phone *</span>
                  <input
                    type="tel"
                    required
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </label>
                <label>
                  <span>Message</span>
                  <textarea
                    rows={2}
                    value={enqNotes}
                    onChange={(e) => setEnqNotes(e.target.value)}
                    placeholder="Custom domain, ₹ or Diamond UI..."
                  />
                </label>
                <button type="submit" disabled={enqSubmitting} className="ace-btn-gold lg full">
                  {enqSubmitting ? 'Sending...' : 'Submit Enquiry'}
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
