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
                  logoUrl:
                    typeof s.logoUrl === 'string' && s.logoUrl.trim()
                      ? s.logoUrl.trim()
                      : orgItem.logoUrl,
                  accentColor: accent,
                };
              }
            } catch {
              // Keep base metadata if tenant settings are restricted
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
      // Fallback via direct WhatsApp / Email buttons
    } finally {
      setEnqSubmitting(false);
      setEnqSubmitted(true);
    }
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openEnquiry = () => {
    setEnqSubmitted(false);
    setShowEnquireModal(true);
  };

  return (
    <div className="ace-page">
      {/* Sticky Header */}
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
            <button type="button" onClick={() => scrollTo('preview')} className="ace-nav-text-btn">
              UI Preview
            </button>
            <button type="button" onClick={() => scrollTo('orgs')} className="ace-nav-text-btn">
              Orgs
            </button>
            <a
              href="/demo"
              className="ace-nav-text-btn"
              style={{ textDecoration: 'none', color: '#FACC15', fontWeight: 700 }}
            >
              Demo
            </a>
            <button type="button" onClick={openEnquiry} className="ace-btn-gold sm">
              Enquire
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Atmospheric Hero + 9:16 Showcase ── */}
        <section className="ace-hero">
          <div className="ace-hero-backdrop" aria-hidden="true">
            <img src="/images/landing/tourney_banner_bermuda.jpg" alt="" />
            <div className="ace-hero-backdrop-fade" />
          </div>

          <div className="ace-container ace-hero-content">
            <div className="ace-eyebrow">
              <span className="ace-pulse-dot" />
              WHITE-LABEL ESPORTS SAAS
            </div>

            <h1>
              Launch Your Own <span className="ace-gold-text">Esports Arena.</span>
            </h1>

            <p className="ace-hero-sub">
              Complete tournament app, UPI wallet &amp; admin console built for organisations.
            </p>

            <div className="ace-hero-actions">
              <button type="button" onClick={openEnquiry} className="ace-btn-gold lg">
                <i className="bi bi-rocket-takeoff-fill" /> Launch Portal
              </button>
              <a
                href="/demo"
                className="ace-btn-glass lg"
                style={{ textDecoration: 'none' }}
              >
                <i className="bi bi-play-circle-fill" /> Try Live Demo
              </a>
              <button type="button" onClick={() => scrollTo('orgs')} className="ace-btn-glass lg">
                Explore Orgs <i className="bi bi-arrow-down" />
              </button>
            </div>
          </div>

          <div className="ace-showcase-band" id="preview">
            <AcePhoneShowcase />
          </div>
        </section>

        {/* ── Visual Bento Ecosystem Features ── */}
        <section className="ace-section" id="features">
          <div className="ace-container">
            <div className="ace-section-head center">
              <span className="ace-tag">PLATFORM STACK</span>
              <h2>Built to Scale Organisations</h2>
            </div>

            <div className="ace-bento-grid">
              {/* Bento 1: Tournaments & Auto ID/Pass */}
              <div className="ace-bento-card span-2 gold-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge gold">
                    <i className="bi bi-key-fill" /> Match Ops
                  </span>
                  <h3>Automated Lobbies &amp; Room Pass</h3>
                </div>
                <div className="ace-micro-ui room">
                  <div className="micro-row">
                    <span>ROOM ID</span>
                    <strong>7849 2015</strong>
                  </div>
                  <div className="micro-row">
                    <span>PASSWORD</span>
                    <strong>ACE99</strong>
                  </div>
                  <div className="micro-bar-wrap">
                    <small>44 / 48 Squads</small>
                    <div>
                      <i style={{ width: '91%' }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bento 2: UPI Wallet */}
              <div className="ace-bento-card emerald-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge emerald">
                    <i className="bi bi-wallet2" /> Ledger
                  </span>
                  <h3>UPI &amp; 3-Wallet Payouts</h3>
                </div>
                <div className="ace-micro-ui wallet">
                  <div className="bal">₹24,850</div>
                  <div className="pills">
                    <span>Deposit</span>
                    <span>Winning</span>
                    <span>Bonus</span>
                  </div>
                </div>
              </div>

              {/* Bento 3: White Label & Dual Currency */}
              <div className="ace-bento-card cyan-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge cyan">
                    <i className="bi bi-palette-fill" /> Brand
                  </span>
                  <h3>Dual Currency &amp; Themes</h3>
                </div>
                <div className="ace-micro-ui theme">
                  <span className="curr">₹ INR</span>
                  <span className="curr">
                    <img src="/images/diamond.png" alt="" /> Diamond
                  </span>
                  <div className="swatches">
                    <i style={{ background: '#FACC15' }} />
                    <i style={{ background: '#38BDF8' }} />
                    <i style={{ background: '#A855F7' }} />
                    <i style={{ background: '#22C55E' }} />
                  </div>
                </div>
              </div>

              {/* Bento 4: Fair Play & Banned Items */}
              <div className="ace-bento-card red-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge red">
                    <i className="bi bi-shield-exclamation" /> Anti-Cheat
                  </span>
                  <h3>Visual Item Bans &amp; Rules</h3>
                </div>
                <div className="ace-micro-ui bans">
                  <img src="/images/landing/ban_gun1.png" alt="" />
                  <img src="/images/landing/ban_vehicle.jpg" alt="" />
                  <img src="/images/landing/ban_grenade.jpg" alt="" />
                </div>
              </div>

              {/* Bento 5: Earning Zone & Vouchers */}
              <div className="ace-bento-card purple-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge purple">
                    <i className="bi bi-stars" /> Retention
                  </span>
                  <h3>Spin, Missions &amp; Vouchers</h3>
                </div>
                <div className="ace-micro-ui vouchers">
                  <img src="/voucher_img/Amazon_icon.png" alt="Amazon" />
                  <img src="/voucher_img/google-play.png" alt="Google Play" />
                  <img src="/voucher_img/myntra-logo.webp" alt="Myntra" />
                </div>
              </div>

              {/* Bento 6: Admin + Staff Ops */}
              <div className="ace-bento-card span-2 blue-glow">
                <div className="ace-bento-top">
                  <span className="ace-bento-badge blue">
                    <i className="bi bi-speedometer2" /> Control
                  </span>
                  <h3>Admin Console &amp; Staff Permissions</h3>
                </div>
                <div className="ace-micro-ui chart">
                  <svg viewBox="0 0 220 46" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="aceSpark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0,38 L35,30 L70,33 L105,19 L140,22 L180,9 L220,4 L220,46 L0,46 Z"
                      fill="url(#aceSpark)"
                    />
                    <polyline
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2.5"
                      points="0,38 35,30 70,33 105,19 140,22 180,9 220,4"
                    />
                  </svg>
                  <div className="tags">
                    <span>UTR Queue</span>
                    <span>Analytics</span>
                    <span>Maintenance Mode</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Live Partner Organisations ── */}
        <section className="ace-section" id="orgs">
          <div className="ace-container">
            <div className="ace-orgs-header">
              <div className="ace-section-head tight">
                <span className="ace-tag">PARTNER ORGANISATIONS</span>
                <h2>Explore Live Arenas</h2>
              </div>

              {orgs.length > 3 && (
                <div className="ace-org-search-wrap">
                  <i className="bi bi-search" />
                  <input
                    type="text"
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    placeholder="Find organisation..."
                  />
                </div>
              )}
            </div>

            {loadingOrgs ? (
              <div className="ace-empty-box">Loading organisations...</div>
            ) : filteredOrgs.length === 0 ? (
              <div className="ace-empty-box">
                No active organisations yet.{' '}
                <button type="button" onClick={openEnquiry} className="ace-inline-link">
                  Become a partner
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

        {/* ── Enquire Banner ── */}
        <section className="ace-section">
          <div className="ace-container">
            <div className="ace-cta-banner">
              <div className="ace-cta-bg" aria-hidden="true">
                <img src="/images/landing/tourney_banner_clash.jpg" alt="" />
              </div>
              <div className="ace-cta-inner">
                <div>
                  <span className="ace-tag">GO LIVE TODAY</span>
                  <h2>Ready to Launch Your Organisation?</h2>
                </div>
                <div className="ace-cta-btns">
                  <button type="button" onClick={openEnquiry} className="ace-btn-gold lg">
                    <i className="bi bi-send-fill" /> Enquire Now
                  </button>
                  <a
                    href="/demo"
                    className="ace-btn-glass lg"
                    style={{ textDecoration: 'none' }}
                  >
                    <i className="bi bi-play-circle-fill" /> Try Live Demo
                  </a>
                  {whatsappNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsapp('Hi ACE ESPORTS, I want to enquire about your SaaS portal.')
                      }
                      className="ace-btn-glass lg"
                    >
                      <i className="bi bi-whatsapp" /> WhatsApp
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="ace-footer">
        <div className="ace-container ace-footer-compact">
          <div>
            <strong>ACE ESPORTS</strong>
            <span> · B2B Tournament SaaS</span>
          </div>
          <div className="ace-footer-policy-links">
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/refund-policy">Refund Policy</Link>
            <Link to="/terms">Terms &amp; Conditions</Link>
          </div>
        </div>
      </footer>

      {/* ── Enquire Modal ── */}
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
                <p>Connect directly for instant setup:</p>
                <div className="ace-enq-handoff">
                  <button type="button" onClick={() => openWhatsapp()} className="ace-btn-gold lg full">
                    <i className="bi bi-whatsapp" /> Send on WhatsApp
                  </button>
                  <a
                    href={`mailto:${supportEmail}?subject=${encodeURIComponent(`ACE ESPORTS Enquiry - ${enqOrgName}`)}`}
                    className="ace-btn-glass full"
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
                    placeholder="Full name"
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
                  <span>Notes</span>
                  <textarea
                    rows={2}
                    value={enqNotes}
                    onChange={(e) => setEnqNotes(e.target.value)}
                    placeholder="Games, custom domain, ₹ or Diamond UI..."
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
