import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, get } from 'firebase/database';
import { db } from '../../firebase';
import { syncPortalStylesheets } from '../../utils/stylesheetManager';

export type LegalDocKind = 'privacy' | 'refund' | 'terms';

interface SupportSettings {
  whatsapp?: string;
  mobile?: string;
  email?: string;
  instagram?: string;
}

interface AceLegalPageProps {
  doc: LegalDocKind;
}

const DOC_META: Record<
  LegalDocKind,
  {
    title: string;
    subtitle: string;
    updated: string;
    icon: string;
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How ACE ESPORTS SaaS collects, processes, and safeguards platform & organisation data.',
    updated: 'Effective December 2026',
    icon: 'bi-shield-lock-fill',
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    subtitle: 'Clear SaaS subscription billing terms for organisations and independent portal policies.',
    updated: 'Effective December 2026',
    icon: 'bi-arrow-counterclockwise',
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Platform licensing agreement governing organisations deploying the ACE ESPORTS ecosystem.',
    updated: 'Effective December 2026',
    icon: 'bi-file-earmark-text-fill',
  },
};

const AceLegalPage: React.FC<AceLegalPageProps> = ({ doc }) => {
  const [support, setSupport] = useState<SupportSettings>({});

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
    document.title = `${DOC_META[doc].title} — ACE ESPORTS SaaS`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [doc]);

  useEffect(() => {
    get(ref(db, 'organisations/supportSettings'))
      .then((snap) => {
        if (snap.exists() && snap.val()) {
          setSupport(snap.val() as SupportSettings);
        }
      })
      .catch(() => {
        // Fallback when support settings are unavailable
      });
  }, []);

  const meta = DOC_META[doc];
  const contactEmail = support.email || 'support@aceesports.app';

  return (
    <div className="ace-legal-shell">
      <header className="ace-nav-bar">
        <div className="ace-container ace-nav-inner">
          <Link to="/" className="ace-brand-link">
            <span className="ace-brand-mark">
              <i className="bi bi-lightning-charge-fill" />
            </span>
            <span className="ace-brand-copy">
              <strong>ACE ESPORTS</strong>
              <small>TOURNAMENT ECOSYSTEM SAAS</small>
            </span>
          </Link>

          <Link to="/" className="ace-btn-outline">
            <i className="bi bi-arrow-left" /> Back to Home
          </Link>
        </div>
      </header>

      <main className="ace-container ace-legal-main">
        <div className="ace-legal-switcher" role="navigation" aria-label="Legal Documents">
          <Link to="/privacy" className={`ace-legal-tab ${doc === 'privacy' ? 'active' : ''}`}>
            <i className="bi bi-shield-lock-fill" /> Privacy Policy
          </Link>
          <Link to="/refund-policy" className={`ace-legal-tab ${doc === 'refund' ? 'active' : ''}`}>
            <i className="bi bi-arrow-counterclockwise" /> Refund Policy
          </Link>
          <Link to="/terms" className={`ace-legal-tab ${doc === 'terms' ? 'active' : ''}`}>
            <i className="bi bi-file-earmark-text-fill" /> Terms &amp; Conditions
          </Link>
        </div>

        <article className="ace-legal-card">
          <div className="ace-legal-header">
            <div className="ace-legal-badge">
              <i className={`bi ${meta.icon}`} /> {meta.updated}
            </div>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>

          {doc === 'privacy' && (
            <div className="ace-legal-body">
              <section>
                <h2>1. Our Role as a B2B SaaS Technology Provider</h2>
                <p>
                  <strong>ACE ESPORTS</strong> provides turnkey white-label esports tournament
                  software infrastructure (Player Portal, Admin Dashboard, and Ecosystem Controls) to
                  independent gaming organisations, communities, and tournament hosts (&ldquo;Partner
                  Organisations&rdquo;). ACE ESPORTS does <strong>not</strong> directly organise or
                  operate consumer cash tournaments; each Partner Organisation acts as the independent
                  operator of its own branded portal.
                </p>
              </section>

              <section>
                <h2>2. Information We Collect</h2>
                <ul>
                  <li>
                    <strong>SaaS Enquiry &amp; Partner Onboarding Data:</strong> Organisation name,
                    contact person name, business email, phone/WhatsApp number, and deployment
                    requirements submitted when enquiring about licensing ACE ESPORTS.
                  </li>
                  <li>
                    <strong>Multi-Tenant Operational Data:</strong> Authentication identifiers, display
                    names, match metadata, wallet transaction logs, and configuration settings stored
                    within logically isolated organisation workspaces (`orgs/&#123;slug&#125;/...`).
                  </li>
                  <li>
                    <strong>Device &amp; Technical Telemetry:</strong> Browser type, session routing,
                    and optional verification metadata (such as anti-spam verification tokens when
                    explicitly enabled by an organisation administrator).
                  </li>
                </ul>
              </section>

              <section>
                <h2>3. How Data Is Used &amp; Isolated</h2>
                <p>
                  Data inside each Partner Organisation&apos;s portal is used solely to deliver
                  tournament hosting, room credential sharing, leaderboard ranking, fair-play
                  moderation, and internal wallet accounting for that organisation. We never sell
                  organisation or player data to third-party data brokers.
                </p>
              </section>

              <section>
                <h2>4. Third-Party Services &amp; Security</h2>
                <p>
                  Our platform utilizes Google Firebase (Authentication and Realtime Database) and
                  Vercel edge delivery over encrypted HTTPS connections. Optional identity or
                  messaging integrations (such as Google Sign-In or Truecaller verification when
                  enabled) adhere strictly to their respective OAuth consent scopes.
                </p>
              </section>

              <section>
                <h2>5. Contact &amp; Data Requests</h2>
                <p>
                  For SaaS data governance questions or removal requests, contact our team at{' '}
                  <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
                  {support.whatsapp ? ` or WhatsApp ${support.whatsapp}` : ''}.
                </p>
              </section>
            </div>
          )}

          {doc === 'refund' && (
            <div className="ace-legal-body">
              <section>
                <h2>1. SaaS Platform Subscription &amp; Setup Billing</h2>
                <p>
                  ACE ESPORTS licenses software access on a subscription or agreed onboarding plan to
                  Partner Organisations. Because white-label portal provisioning, cloud database
                  namespaces, custom branding setup, and master console access are delivered
                  immediately upon activation, <strong>setup fees and active subscription billing
                  cycles are generally non-refundable once provisioned</strong>.
                </p>
              </section>

              <section>
                <h2>2. Billing Errors &amp; Duplicate Charges</h2>
                <p>
                  If an organisation is accidentally billed twice for the same subscription period or
                  charged due to a verified technical billing error, a full refund of the duplicate
                  charge will be processed within <strong>5–7 business days</strong> back to the
                  original payment method once reported with transaction proof.
                </p>
              </section>

              <section>
                <h2>3. Subscription Cancellation</h2>
                <p>
                  Partner Organisations may request non-renewal or cancellation prior to their next
                  billing cycle date via the Master Support helpline. Access continues until the end
                  of the paid subscription period unless suspended earlier for policy violations.
                </p>
              </section>

              <section>
                <h2>4. Player Entry Fees &amp; Organiser Wallet Refunds</h2>
                <p>
                  ACE ESPORTS is strictly the software provider. Entry fees, UPI deposits, match
                  cancellations, and prize payouts inside any Partner Organisation portal are
                  governed, collected, and refunded solely by that specific Partner Organisation
                  under its own portal rules. Players seeking tournament refunds should contact the
                  admin support of the respective Partner Organisation.
                </p>
              </section>
            </div>
          )}

          {doc === 'terms' && (
            <div className="ace-legal-body">
              <section>
                <h2>1. Acceptance &amp; SaaS License Scope</h2>
                <p>
                  By accessing ACE ESPORTS or licensing a white-label tournament portal, you agree to
                  these Terms &amp; Conditions. ACE ESPORTS grants authorised Partner Organisations a
                  non-exclusive, revocable license to operate the tournament web application under
                  their designated tenant slug or custom domain.
                </p>
              </section>

              <section>
                <h2>2. Independent Operator Responsibility</h2>
                <p>
                  Each Partner Organisation is solely responsible for:
                </p>
                <ul>
                  <li>
                    Ensuring all hosted tournaments, skill competitions, entry fees, and prize
                    distributions comply with applicable local, state, and national laws.
                  </li>
                  <li>
                    Verifying player UPI deposits, processing legitimate withdrawal requests, and
                    honoring published prize pools and voucher rewards.
                  </li>
                  <li>
                    Managing fair-play moderation, match disputes, and anti-cheat enforcement within
                    its community.
                  </li>
                </ul>
              </section>

              <section>
                <h2>3. Acceptable Use &amp; Platform Integrity</h2>
                <p>
                  Organisations and visitors must not attempt to reverse-engineer, exploit API or
                  database endpoints, host illegal gambling or fraudulent schemes, or impersonate
                  other brands. ACE ESPORTS reserves the right to enable maintenance locks or
                  suspend non-compliant tenant portals immediately to protect ecosystem stability.
                </p>
              </section>

              <section>
                <h2>4. Service Availability &amp; Updates</h2>
                <p>
                  While we target high uptime across Vercel and Firebase infrastructure, scheduled
                  maintenance windows, version upgrades, and third-party API dependencies may
                  occasionally require temporary downtime notices.
                </p>
              </section>

              <section>
                <h2>5. Contact</h2>
                <p>
                  Questions regarding SaaS licensing or compliance may be sent to{' '}
                  <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
                </p>
              </section>
            </div>
          )}
        </article>
      </main>
    </div>
  );
};

export default AceLegalPage;
