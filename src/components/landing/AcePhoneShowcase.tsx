import React, { useEffect, useRef, useState } from 'react';
import { get } from 'firebase/database';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import { db } from '../../firebase';
import { rawRef } from '../../firebase-database-wrapper';
import walletChipBg from '../../assets/wallet_chip_bg.png';
import heroBannerImg from '../../assets/hero.png';

import 'swiper/css';
import 'swiper/css/pagination';

interface ShowcaseScreen {
  id: string;
  label: string;
}

const SCREENS: ShowcaseScreen[] = [
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'matches', label: 'Matches' },
  { id: 'history', label: 'Match History' },
  { id: 'profile', label: 'Profile' },
  { id: 'rules', label: 'Rules' },
];

const FAKE_ORG_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FACC15"/><stop offset="1" stop-color="#EA580C"/></linearGradient></defs><rect width="64" height="64" fill="#0F172A"/><path d="M32 10L50 48H41L36.5 38H27.5L23 48H14L32 10ZM32 23L29 31H35L32 23Z" fill="url(#g)"/></svg>'
  );

const BANNED_PREVIEW = [
  { name: 'Double Vector', icon: 'bi-crosshair', color: '#FACC15', hasInfo: true },
  { name: 'Frag Grenade', icon: 'bi-fire', color: '#F87171', hasInfo: true },
  { name: 'All Vehicles', icon: 'bi-car-front-fill', color: '#38BDF8', hasInfo: false },
  { name: 'Smoke Bomb', icon: 'bi-cloud-fog2-fill', color: '#94A3B8', hasInfo: true },
  { name: 'Flashbang', icon: 'bi-brightness-high-fill', color: '#FDE047', hasInfo: false },
  { name: 'Landmine', icon: 'bi-bullseye', color: '#FB923C', hasInfo: true },
];

const AcePhoneShowcase: React.FC = () => {
  const swiperRef = useRef<SwiperType | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [realBanner, setRealBanner] = useState<string>(heroBannerImg);
  const [realLogo, setRealLogo] = useState<string>(FAKE_ORG_LOGO);

  useEffect(() => {
    get(rawRef(db, 'masterLibrary'))
      .then((snap) => {
        if (!snap.exists() || !snap.val()) return;
        const val = snap.val();
        const matchPool = val.matchBanners ? Object.values(val.matchBanners) as any[] : [];
        const promoPool = val.promotions ? Object.values(val.promotions) as any[] : [];
        const firstBanner =
          matchPool.find((x) => x?.url)?.url || promoPool.find((x) => x?.url)?.url;
        if (firstBanner) setRealBanner(firstBanner);
      })
      .catch(() => {});

    get(rawRef(db, 'organisations'))
      .then(async (snap) => {
        if (!snap.exists() || !snap.val()) return;
        const entries = Object.keys(snap.val()).filter((k) => k !== 'supportSettings');
        for (const slug of entries.slice(0, 4)) {
          try {
            const sSnap = await get(rawRef(db, `orgs/${slug}/settings/logoUrl`));
            if (sSnap.exists() && typeof sSnap.val() === 'string' && sSnap.val().trim()) {
              setRealLogo(sSnap.val().trim());
              break;
            }
          } catch {
            // Skip unreadable org
          }
        }
      })
      .catch(() => {});
  }, []);

  const renderRealHeader = (playerName: string, balance: string) => (
    <div className="app-header ace-shot-header">
      <div className="header-logo-glow" aria-hidden="true">
        <img src={realLogo} alt="" />
      </div>
      <div className="header-left">
        <img src={realLogo} alt="" className="header-logo" />
        <div className="header-title">
          <span className="header-brand-name">ACE ARENA</span>
          <span className="header-user-name">{playerName}</span>
        </div>
      </div>
      <div className="header-right">
        <span className="notification-icon">
          <i className="bi bi-bell-fill" />
          <span className="notification-badge">2</span>
        </span>
        <span
          className="wallet-chip"
          style={{ backgroundImage: `url(${walletChipBg})` }}
        >
          <span className="wallet-chip-amount">₹{balance}</span>
        </span>
      </div>
    </div>
  );

  const renderRealBottomNav = (activeKey: 'home' | 'leaderboard' | 'profile') => (
    <div className="bottom-nav ace-shot-bottom-nav">
      <div className="bottom-nav-glass" />
      <span className={`nav-item ${activeKey === 'home' ? 'active' : ''}`}>
        <i className="bi bi-house-door-fill" />
        <span>Home</span>
      </span>
      <span className="nav-item">
        <i className="bi bi-wallet-fill" />
        <span>Wallet</span>
      </span>
      <span className={`nav-item nav-item-center ${activeKey === 'leaderboard' ? 'active' : ''}`}>
        <span className="nav-center-orb">
          <i className="bi bi-trophy-fill" />
        </span>
      </span>
      <span className="nav-item">
        <i className="bi bi-coin" />
        <span>Earnings</span>
      </span>
      <span className={`nav-item ${activeKey === 'profile' ? 'active' : ''}`}>
        <i className="bi bi-person-fill" />
        <span>Profile</span>
      </span>
    </div>
  );

  return (
    <div className="ace-carousel-section">
      {/* Screen indicator pills above */}
      <div className="ace-slide-pills">
        {SCREENS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            className={activeIdx === i ? 'active' : ''}
            onClick={() => swiperRef.current?.slideTo(i)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Swipeable Left/Right 9:16 Phone Carousel */}
      <div className="ace-swiper-outer">
        <Swiper
          modules={[Pagination]}
          onSwiper={(sw) => {
            swiperRef.current = sw;
          }}
          onSlideChange={(sw) => setActiveIdx(sw.activeIndex)}
          slidesPerView="auto"
          centeredSlides
          spaceBetween={18}
          grabCursor
          pagination={{ clickable: true }}
          className="ace-phone-swiper"
        >
          {/* SLIDE 1: TOURNAMENTS (Exact org UI) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-speaker-notch">
                <span />
              </div>
              <div className="ace-shot-screen" aria-hidden="true">
                {renderRealHeader('RUDRA_FF', '1,480.00')}
                <div className="ace-shot-body">
                  <div className="ace-shot-tabs-row">
                    <span className="active">Upcoming</span>
                    <span>Ongoing</span>
                    <span>Completed</span>
                  </div>

                  {/* Tournament Card 1 */}
                  <div className="tournament-card mb-2">
                    <div className="tournament-banner-section">
                      <img src={realBanner} alt="" className="tournament-banner-image" />
                      <div className="tournament-banner-fade" />
                      <div className="match-map-strip">BERMUDA</div>
                      <div className="match-mode-strip">SQUAD</div>
                    </div>
                    <div className="tournament-card-content">
                      <div className="tournament-content-reflection">
                        <img src={realBanner} alt="" />
                      </div>
                      <div className="tournament-card-header">
                        <h3 className="tournament-card-title m-0">
                          <i className="bi bi-joystick text-accent" />
                          <span>Bermuda Pro Scrims #14</span>
                        </h3>
                      </div>
                      <div className="tournament-date-row">
                        <p className="tournament-card-date">
                          <i className="bi bi-calendar-event" />
                          <span>Today, 9:00 PM</span>
                        </p>
                        <div className="tournament-card-timer">18m 40s</div>
                      </div>
                      <div className="tournament-card-tags mb-2">
                        <span>Full Map</span>
                        <span>Anti-Cheat</span>
                      </div>
                      <div className="tournament-card-info">
                        <div className="info-item">
                          <span>Prize Pool</span>
                          <strong>
                            <span className="prize-pool-sweep">₹2,500</span>
                          </strong>
                        </div>
                        <div className="info-item">
                          <span>Per Kill</span>
                          <strong>₹35</strong>
                        </div>
                        <div className="info-item">
                          <span>Entry Fee</span>
                          <strong className="text-info">₹40</strong>
                        </div>
                      </div>
                      <div className="tournament-card-spots">
                        <div className="d-flex justify-content-between mb-1">
                          <span>7 Spots Left (41/48)</span>
                        </div>
                        <div className="progress">
                          <div className="progress-bar" style={{ width: '85%' }} />
                        </div>
                      </div>
                      <div className="tournament-card-actions">
                        <span className="btn-custom btn-custom-secondary btn-sm">Rules</span>
                        <span className="btn-custom btn-custom-accent btn-sm btn-join">₹40 Join</span>
                      </div>
                    </div>
                  </div>

                  {/* Tournament Card 2 Peek */}
                  <div className="tournament-card">
                    <div className="tournament-card-content">
                      <div className="tournament-card-header">
                        <h3 className="tournament-card-title m-0">
                          <i className="bi bi-joystick text-accent" />
                          <span>Clash Squad 4v4 Rush</span>
                        </h3>
                      </div>
                      <div className="tournament-card-info mb-0">
                        <div className="info-item">
                          <span>Prize Pool</span>
                          <strong>
                            <span className="prize-pool-sweep">₹1,200</span>
                          </strong>
                        </div>
                        <div className="info-item">
                          <span>Per Kill</span>
                          <strong>₹20</strong>
                        </div>
                        <div className="info-item">
                          <span>Entry Fee</span>
                          <strong className="text-info">₹30</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {renderRealBottomNav('home')}
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 2: MATCHES (My Battles + Room ID/Pass + Fake Joined Squad) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-speaker-notch">
                <span />
              </div>
              <div className="ace-shot-screen" aria-hidden="true">
                {renderRealHeader('SHADOW_X9', '2,340.00')}
                <div className="ace-shot-body">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="section-title m-0" style={{ fontSize: '0.88rem' }}>
                      <i className="bi bi-controller text-accent me-1" /> My Battles
                    </span>
                    <span className="ace-shot-pill">1 ACTIVE</span>
                  </div>

                  <div className="ticket-match-card w-100 mb-2">
                    <div className="ticket-banner-section" style={{ height: '74px' }}>
                      <img src={realBanner} alt="" className="ticket-banner-image" />
                      <div className="ticket-banner-overlay" />
                      <div className="match-map-strip">PURGATORY</div>
                      <div className="match-mode-strip">SQUAD</div>
                      <span className="ticket-badge-live">LIVE</span>
                      <span className="ticket-joined-stamp">
                        <i className="bi bi-check-circle-fill" /> JOINED
                      </span>
                    </div>
                    <div className="ticket-info-section">
                      <h5 className="ticket-title text-white mb-1">ACE Championship #19</h5>
                      <div className="ticket-stats-grid mb-2">
                        <div>
                          <small className="label">Pool</small>
                          <strong className="value prize-pool-sweep">₹3,000</strong>
                        </div>
                        <div>
                          <small className="label">Per Kill</small>
                          <strong className="value text-light">₹50</strong>
                        </div>
                        <div>
                          <small className="label">Entry</small>
                          <strong className="value text-info">₹60</strong>
                        </div>
                      </div>
                      <div className="d-flex gap-2">
                        <span className="btn-custom btn-custom-primary btn-sm flex-grow-1">
                          <i className="bi bi-key-fill" /> View ID/Pass
                        </span>
                        <span className="btn-custom btn-custom-secondary btn-sm">
                          <i className="bi bi-chat-dots-fill" /> Chat
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Yellowish Dark Room ID / Pass Panel + Joined Squad */}
                  <div className="ace-shot-idpass">
                    <div className="ace-shot-idpass-title">
                      <i className="bi bi-key-fill" /> Room Credentials
                    </div>
                    <div className="ace-shot-creds-row">
                      <div>
                        <span>ROOM ID</span>
                        <strong>7849 2015</strong>
                      </div>
                      <div>
                        <span>PASSWORD</span>
                        <strong>ACE99</strong>
                      </div>
                    </div>
                  </div>

                  <div className="ace-shot-squad-box">
                    <div className="ace-shot-squad-head">Joined Players (44/48)</div>
                    {[
                      { name: 'APEX_ARJUN', uid: '248910421', slot: 'Slot #01' },
                      { name: 'SHADOW_X9', uid: '198472310', slot: 'Slot #02' },
                      { name: 'TOXIC_DEV', uid: '558291044', slot: 'Slot #03' },
                    ].map((p) => (
                      <div key={p.uid} className="ace-shot-player-row">
                        <span className="ign">{p.name}</span>
                        <span className="meta">
                          UID {p.uid} · <b>{p.slot}</b>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                {renderRealBottomNav('home')}
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 3: MATCH HISTORY (Exact MatchHistoryModal UI) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-speaker-notch">
                <span />
              </div>
              <div className="ace-shot-screen" aria-hidden="true">
                <div className="ace-shot-modal-head">
                  <span>
                    <i className="bi bi-clock-history text-accent me-1" /> Match History
                  </span>
                  <span className="ace-shot-pill">4 PLAYED</span>
                </div>

                {/* Real 3-column summary strip */}
                <div className="ace-shot-summary-grid">
                  <div>
                    <small>TOTAL EARNED</small>
                    <strong style={{ color: '#4ADE80' }}>₹4,820.00</strong>
                  </div>
                  <div>
                    <small>TOTAL KILLS</small>
                    <strong style={{ color: '#F87171' }}>94</strong>
                  </div>
                  <div>
                    <small>BEST RANK</small>
                    <strong style={{ color: '#FACC15' }}>#1</strong>
                  </div>
                </div>

                <div className="ace-shot-body pt-2">
                  {[
                    { name: 'Bermuda Pro Scrim #11', date: '12 Dec · 08:30 PM', rank: '#1 BOOYAH', win: true, kills: 11, earn: '750.00' },
                    { name: 'Clash Squad Rush Cup', date: '11 Dec · 06:00 PM', rank: '#2 RUNNER UP', win: false, kills: 8, earn: '320.00' },
                    { name: 'Purgatory Night Lobby', date: '10 Dec · 10:15 PM', rank: '#1 BOOYAH', win: true, kills: 14, earn: '920.00' },
                    { name: 'Solo Kill To Win #08', date: '09 Dec · 07:00 PM', rank: '#4 FINISHED', win: false, kills: 6, earn: '180.00' },
                  ].map((m) => (
                    <div
                      key={m.name}
                      className="ace-shot-history-card"
                      style={{
                        background: 'url(/images/match_history_item_bg.webp) no-repeat center center',
                        backgroundSize: 'cover',
                      }}
                    >
                      {m.win && <div className="ace-shot-win-line" />}
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <div style={{ minWidth: 0 }}>
                          <div className="ace-shot-h-name">{m.name}</div>
                          <div className="ace-shot-h-date">{m.date}</div>
                        </div>
                        <span className="ace-shot-h-rank">
                          <i className={`bi ${m.win ? 'bi-trophy-fill' : 'bi-award-fill'}`} /> {m.rank}
                        </span>
                      </div>
                      <div className="d-flex align-items-center gap-1">
                        <span className="ace-shot-h-kills">{m.kills} kills</span>
                        <span className="ace-shot-h-earn">₹{m.earn}</span>
                        <span className="btn-custom btn-custom-accent btn-sm ms-auto" style={{ padding: '2px 8px', fontSize: '0.6rem' }}>
                          Results
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                {renderRealBottomNav('leaderboard')}
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 4: PROFILE (Exact org FF Profile Banner Card + Clean List) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-speaker-notch">
                <span />
              </div>
              <div className="ace-shot-screen" aria-hidden="true">
                {renderRealHeader('KIRA_GG', '6,450.00')}
                <div className="ace-shot-body">
                  {/* Real Profile Banner Card */}
                  <div className="ace-shot-profile-card mb-2">
                    <img src="/images/profile_card_bg.webp" alt="" className="bg" />
                    <div className="avatar">
                      <img src={realLogo} alt="" />
                      <span className="badge-dot">
                        <i className="bi bi-patch-check-fill" />
                      </span>
                    </div>
                    <div className="name">KIRA_GG</div>
                    <div className="email">kira.esports@gmail.com</div>
                    <div className="won">₹6,450.00</div>
                    <div className="counters">
                      <span>PLAYED:148</span>
                      <span>WIN:42</span>
                    </div>
                  </div>

                  <div className="profile-clean-section-title" style={{ fontSize: '0.78rem', margin: '8px 2px 6px' }}>
                    Account Settings
                  </div>
                  <div className="profile-clean-card mb-2">
                    {[
                      { icon: 'bi-stars', color: '#FACC15', label: 'Earning Zone & Spin' },
                      { icon: 'bi-clock-history', color: '#38BDF8', label: 'Match History' },
                      { icon: 'bi-shield-slash-fill', color: '#F87171', label: 'Banned Players' },
                      { icon: 'bi-people-fill', color: '#34D399', label: 'My Referrals' },
                      { icon: 'bi-headset', color: '#C084FC', label: 'Support & Policies' },
                    ].map((row) => (
                      <div key={row.label} className="profile-clean-row" style={{ padding: '9px 11px' }}>
                        <span className="d-flex align-items-center gap-2" style={{ fontSize: '0.72rem', color: '#E2E8F0', fontWeight: 600 }}>
                          <i className={`bi ${row.icon}`} style={{ color: row.color }} />
                          {row.label}
                        </span>
                        <i className="bi bi-chevron-right text-secondary" style={{ fontSize: '0.68rem' }} />
                      </div>
                    ))}
                  </div>
                </div>
                {renderRealBottomNav('profile')}
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 5: RULES & BANNED ITEMS (Exact Tournaments Factsheet Rules + 3xN Grid) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-speaker-notch">
                <span />
              </div>
              <div className="ace-shot-screen" aria-hidden="true">
                <div className="ace-shot-factsheet-hero">
                  <img src={realBanner} alt="" />
                  <div className="fade-overlay" />
                  <div className="caption">
                    <small>MATCH FACTSHEET</small>
                    <strong>Bermuda Pro Scrims #14</strong>
                  </div>
                </div>

                <div className="ace-shot-body pt-2">
                  <div className="ace-shot-rule-title">
                    <i className="bi bi-file-earmark-ruled text-accent" /> Rules &amp; Regulations
                  </div>
                  <div className="ace-shot-rule-box">
                    1. Hackers / emulators are permanently banned.{'\n'}
                    2. Team-up leads to disqualification without refund.{'\n'}
                    3. Take screenshot of final match result.
                  </div>

                  <div className="ace-shot-rule-title red">
                    <i className="bi bi-slash-circle-fill" /> Banned Items (6)
                  </div>
                  <div className="ace-shot-banned-grid">
                    {BANNED_PREVIEW.map((item) => (
                      <div key={item.name} className="ace-shot-banned-item">
                        {item.hasInfo && (
                          <span className="info-dot">
                            <i className="bi bi-info-lg" />
                          </span>
                        )}
                        <div className="art" style={{ color: item.color }}>
                          <i className={`bi ${item.icon}`} />
                        </div>
                        <span className="label">{item.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </SwiperSlide>
        </Swiper>
      </div>
    </div>
  );
};

export default AcePhoneShowcase;
