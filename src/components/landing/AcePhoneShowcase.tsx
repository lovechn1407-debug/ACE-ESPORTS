import React, { useEffect, useRef, useState } from 'react';
import { get } from 'firebase/database';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import type { Swiper as SwiperType } from 'swiper';
import { db } from '../../firebase';
import { rawRef } from '../../firebase-database-wrapper';
import walletChipBg from '../../assets/wallet_chip_bg.png';

import 'swiper/css';
import 'swiper/css/pagination';

const SCREENS = [
  { id: 'tournaments', label: 'Tournaments' },
  { id: 'matches', label: 'Matches' },
  { id: 'history', label: 'Match History' },
  { id: 'profile', label: 'Profile' },
  { id: 'rules', label: 'Rules' },
];

const DEFAULT_ORG_LOGO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FACC15"/><stop offset="1" stop-color="#EA580C"/></linearGradient></defs><rect width="80" height="80" fill="#111827"/><path d="M40 14L62 62H51L45.5 49H34.5L29 62H18L40 14ZM40 29L36 40H44L40 29Z" fill="url(#g)"/></svg>'
  );

const BANNED_ITEMS = [
  { name: 'Double Vector', img: '/images/landing/ban_gun1.png', info: true },
  { name: 'All Vehicles', img: '/images/landing/ban_vehicle.jpg', info: true },
  { name: 'Frag Grenade', img: '/images/landing/ban_grenade.jpg', info: true },
  { name: 'Carnival M4A1', img: '/images/landing/ban_gun1.png', info: false },
  { name: 'Armored Car', img: '/images/landing/ban_vehicle.jpg', info: false },
  { name: 'HE Grenade', img: '/images/landing/ban_grenade.jpg', info: true },
];

const AcePhoneShowcase: React.FC = () => {
  const swiperRef = useRef<SwiperType | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.76);
  const [activeIdx, setActiveIdx] = useState(0);
  const [orgLogo, setOrgLogo] = useState<string>(DEFAULT_ORG_LOGO);
  const [bannerOne, setBannerOne] = useState<string>('/images/landing/tourney_banner_bermuda.jpg');
  const [bannerTwo, setBannerTwo] = useState<string>('/images/landing/tourney_banner_clash.jpg');

  useEffect(() => {
    const el = measureRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateScale = () => {
      const w = el.clientWidth;
      if (w > 120) setScale(w / 375);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    get(rawRef(db, 'organisations'))
      .then(async (snap) => {
        if (!snap.exists() || !snap.val()) return;
        const slugs = Object.keys(snap.val()).filter((k) => k !== 'supportSettings');
        for (const slug of slugs.slice(0, 4)) {
          try {
            const logoSnap = await get(rawRef(db, `orgs/${slug}/settings/logoUrl`));
            if (logoSnap.exists() && typeof logoSnap.val() === 'string' && logoSnap.val().trim()) {
              setOrgLogo(logoSnap.val().trim());
              break;
            }
          } catch {
            // Skip unreadable org
          }
        }
      })
      .catch(() => {});

    get(rawRef(db, 'masterLibrary/matchBanners'))
      .then((snap) => {
        if (!snap.exists() || !snap.val()) return;
        const urls = (Object.values(snap.val()) as any[])
          .map((v) => v?.url)
          .filter((u): u is string => typeof u === 'string' && u.startsWith('http'));
        if (urls[0]) setBannerOne(urls[0]);
        if (urls[1]) setBannerTwo(urls[1]);
      })
      .catch(() => {});
  }, []);

  const renderOrgHeader = (playerName: string, balance: string) => (
    <div className="mock-u-header">
      <div className="mock-u-header-glow">
        <img src={orgLogo} alt="" />
      </div>
      <div className="mock-u-header-left">
        <img src={orgLogo} alt="" className="mock-u-logo" />
        <div className="mock-u-titles">
          <strong>ACE ARENA</strong>
          <span>{playerName}</span>
        </div>
      </div>
      <div className="mock-u-header-right">
        <span className="mock-u-bell">
          <i className="bi bi-bell-fill" />
          <i className="dot" />
        </span>
        <span className="mock-u-wallet" style={{ backgroundImage: `url(${walletChipBg})` }}>
          ₹{balance}
        </span>
      </div>
    </div>
  );

  const renderOrgBottomNav = (active: 'home' | 'leaderboard' | 'profile') => (
    <div className="mock-u-bottom-nav">
      <span className={`item ${active === 'home' ? 'active' : ''}`}>
        <i className="bi bi-house-door-fill" />
        <small>Home</small>
      </span>
      <span className="item">
        <i className="bi bi-wallet-fill" />
        <small>Wallet</small>
      </span>
      <span className="item center">
        <span className="orb">
          <i className="bi bi-trophy-fill" />
        </span>
      </span>
      <span className="item">
        <i className="bi bi-coin" />
        <small>Earnings</small>
      </span>
      <span className={`item ${active === 'profile' ? 'active' : ''}`}>
        <i className="bi bi-person-fill" />
        <small>Profile</small>
      </span>
    </div>
  );

  return (
    <div className="ace-showcase-stage">
      {/* Screen Pill Selector + Swipe Hint */}
      <div className="ace-slide-pills">
        {SCREENS.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            className={activeIdx === idx ? 'active' : ''}
            onClick={() => swiperRef.current?.slideTo(idx)}
          >
            {s.label}
          </button>
        ))}
      </div>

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
          {/* SLIDE 1: TOURNAMENTS */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-status">
                <span>9:41</span>
                <div className="ace-phone-island" />
                <span className="icons">
                  <i className="bi bi-reception-4" /> <i className="bi bi-battery-full" />
                </span>
              </div>
              <div className="ace-phone-viewport" ref={measureRef}>
                <div
                  className="ace-screen-canvas"
                  style={{ transform: `scale(${scale})` }}
                  aria-hidden="true"
                >
                  {renderOrgHeader('RUDRA_FF', '1,480.00')}
                  <div className="mock-u-scroll">
                    <div className="mock-u-seg-tabs">
                      <span className="active">Upcoming</span>
                      <span>Ongoing</span>
                      <span>Results</span>
                    </div>

                    {/* Tournament Card 1 */}
                    <div className="mock-u-tcard">
                      <div className="mock-u-tbanner">
                        <img src={bannerOne} alt="" />
                        <div className="fade-bot" />
                        <span className="map-tag">BERMUDA · FULL MAP</span>
                        <span className="mode-tag">SQUAD</span>
                      </div>
                      <div className="mock-u-tbody">
                        <div className="mock-u-reflection">
                          <img src={bannerOne} alt="" />
                        </div>
                        <div className="mock-u-trow1">
                          <strong>
                            <i className="bi bi-joystick" /> Bermuda Pro Scrims #14
                          </strong>
                        </div>
                        <div className="mock-u-trow2">
                          <span>
                            <i className="bi bi-calendar-event" /> Today, 09:00 PM
                          </span>
                          <b>18m 40s</b>
                        </div>
                        <div className="mock-u-ttags">
                          <span>Full Map</span>
                          <span>Fair Play</span>
                          <span>2x Kill</span>
                        </div>
                        <div className="mock-u-infogrid">
                          <div>
                            <small>Prize Pool</small>
                            <b className="gold">₹2,500</b>
                          </div>
                          <div>
                            <small>Per Kill</small>
                            <b>₹35</b>
                          </div>
                          <div>
                            <small>Entry Fee</small>
                            <b className="cyan">₹40</b>
                          </div>
                        </div>
                        <div className="mock-u-spots">
                          <span>7 Spots Left (41/48)</span>
                          <div className="bar">
                            <i style={{ width: '85%' }} />
                          </div>
                        </div>
                        <div className="mock-u-tbtns">
                          <span className="sec">Rules</span>
                          <span className="acc">₹40 Join</span>
                        </div>
                      </div>
                    </div>

                    {/* Tournament Card 2 */}
                    <div className="mock-u-tcard">
                      <div className="mock-u-tbanner sm">
                        <img src={bannerTwo} alt="" />
                        <div className="fade-bot" />
                        <span className="map-tag">CLASH ARENA</span>
                        <span className="mode-tag">4v4</span>
                      </div>
                      <div className="mock-u-tbody">
                        <div className="mock-u-trow1">
                          <strong>
                            <i className="bi bi-joystick" /> Midnight Clash Rush
                          </strong>
                        </div>
                        <div className="mock-u-infogrid mb0">
                          <div>
                            <small>Prize Pool</small>
                            <b className="gold">₹1,200</b>
                          </div>
                          <div>
                            <small>Per Kill</small>
                            <b>₹20</b>
                          </div>
                          <div>
                            <small>Entry Fee</small>
                            <b className="cyan">₹30</b>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  {renderOrgBottomNav('home')}
                </div>
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 2: MATCHES (My Battles + View ID/Pass + Fake Players) */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-status">
                <span>9:41</span>
                <div className="ace-phone-island" />
                <span className="icons">
                  <i className="bi bi-reception-4" /> <i className="bi bi-battery-full" />
                </span>
              </div>
              <div className="ace-phone-viewport">
                <div
                  className="ace-screen-canvas"
                  style={{ transform: `scale(${scale})` }}
                  aria-hidden="true"
                >
                  {renderOrgHeader('SHADOW_X9', '2,340.00')}
                  <div className="mock-u-scroll">
                    <div className="mock-u-sechead">
                      <span>
                        <i className="bi bi-controller" /> My Battles
                      </span>
                      <small>1 ACTIVE</small>
                    </div>

                    <div className="mock-u-ticket">
                      <div className="mock-u-tbanner">
                        <img src={bannerTwo} alt="" />
                        <div className="fade-bot" />
                        <span className="live-pill">LIVE</span>
                        <span className="joined-pill">
                          <i className="bi bi-check-circle-fill" /> JOINED
                        </span>
                      </div>
                      <div className="mock-u-tbody">
                        <div className="mock-u-trow1">
                          <strong>ACE Championship · Match #19</strong>
                        </div>
                        <div className="mock-u-infogrid">
                          <div>
                            <small>Pool</small>
                            <b className="gold">₹3,000</b>
                          </div>
                          <div>
                            <small>Per Kill</small>
                            <b>₹50</b>
                          </div>
                          <div>
                            <small>Entry</small>
                            <b className="cyan">₹60</b>
                          </div>
                        </div>
                        <div className="mock-u-tbtns">
                          <span className="pri">
                            <i className="bi bi-key-fill" /> ID &amp; Pass
                          </span>
                          <span className="sec">
                            <i className="bi bi-chat-dots-fill" /> Lobby Chat
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Yellowish-Dark Room Credentials Card */}
                    <div className="mock-u-idpass">
                      <div className="head">
                        <i className="bi bi-key-fill" /> ROOM CREDENTIALS UNLOCKED
                      </div>
                      <div className="creds">
                        <div>
                          <small>ROOM ID</small>
                          <strong>7849 2015</strong>
                        </div>
                        <div>
                          <small>PASSWORD</small>
                          <strong>ACE99</strong>
                        </div>
                      </div>
                    </div>

                    {/* Joined Squad List */}
                    <div className="mock-u-squad">
                      <div className="head">Joined Roster (44/48)</div>
                      {[
                        { ign: 'RUDRA_FF', uid: '248910421', slot: 'Slot #01' },
                        { ign: 'SHADOW_X9', uid: '198472310', slot: 'Slot #02' },
                        { ign: 'APEX_ARJUN', uid: '558291044', slot: 'Slot #03' },
                        { ign: 'TOXIC_DEV', uid: '849102348', slot: 'Slot #04' },
                      ].map((p) => (
                        <div key={p.uid} className="row-p">
                          <strong>{p.ign}</strong>
                          <span>
                            UID {p.uid} · <b>{p.slot}</b>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {renderOrgBottomNav('home')}
                </div>
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 3: MATCH HISTORY */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-status">
                <span>9:41</span>
                <div className="ace-phone-island" />
                <span className="icons">
                  <i className="bi bi-reception-4" /> <i className="bi bi-battery-full" />
                </span>
              </div>
              <div className="ace-phone-viewport">
                <div
                  className="ace-screen-canvas"
                  style={{ transform: `scale(${scale})` }}
                  aria-hidden="true"
                >
                  <div className="mock-u-modalbar">
                    <span>
                      <i className="bi bi-clock-history" /> Match History
                    </span>
                    <small>4 PLAYED</small>
                  </div>
                  <div className="mock-u-sum3">
                    <div>
                      <small>TOTAL EARNED</small>
                      <strong className="green">₹4,820.00</strong>
                    </div>
                    <div>
                      <small>TOTAL KILLS</small>
                      <strong className="red">94</strong>
                    </div>
                    <div>
                      <small>BEST RANK</small>
                      <strong className="gold">#1</strong>
                    </div>
                  </div>

                  <div className="mock-u-scroll pt8">
                    {[
                      { title: 'Bermuda Pro Scrim #11', date: '12 Dec · 08:30 PM', rank: '#1 BOOYAH', win: true, kills: 11, earn: '750.00' },
                      { title: 'Clash Squad Rush Cup', date: '11 Dec · 06:00 PM', rank: '#2 RUNNER UP', win: false, kills: 8, earn: '320.00' },
                      { title: 'Purgatory Night Lobby', date: '10 Dec · 10:15 PM', rank: '#1 BOOYAH', win: true, kills: 14, earn: '920.00' },
                      { title: 'Solo Kill To Win #08', date: '09 Dec · 07:00 PM', rank: '#4 FINISHED', win: false, kills: 6, earn: '180.00' },
                    ].map((h) => (
                      <div
                        key={h.title}
                        className="mock-u-hcard"
                        style={{
                          backgroundImage: 'url(/images/match_history_item_bg.webp)',
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }}
                      >
                        {h.win && <i className="win-top" />}
                        <div className="top">
                          <div>
                            <strong>{h.title}</strong>
                            <span>{h.date}</span>
                          </div>
                          <b className="rank">
                            <i className={`bi ${h.win ? 'bi-trophy-fill' : 'bi-award-fill'}`} />{' '}
                            {h.rank}
                          </b>
                        </div>
                        <div className="bot">
                          <span className="k">{h.kills} kills</span>
                          <span className="e">₹{h.earn}</span>
                          <span className="res">Results</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {renderOrgBottomNav('leaderboard')}
                </div>
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 4: PROFILE */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-status">
                <span>9:41</span>
                <div className="ace-phone-island" />
                <span className="icons">
                  <i className="bi bi-reception-4" /> <i className="bi bi-battery-full" />
                </span>
              </div>
              <div className="ace-phone-viewport">
                <div
                  className="ace-screen-canvas"
                  style={{ transform: `scale(${scale})` }}
                  aria-hidden="true"
                >
                  {renderOrgHeader('KIRA_GG', '6,450.00')}
                  <div className="mock-u-scroll">
                    <div className="mock-u-profcard">
                      <img src="/images/profile_card_bg.webp" alt="" className="bg" />
                      <div className="av-box">
                        <img src="/images/landing/mock_avatar.png" alt="" className="av" />
                        <img src="/images/landing/trophy_badge.png" alt="" className="badge-img" />
                      </div>
                      <div className="pname">KIRA_GG</div>
                      <div className="pemail">kira.esports@gmail.com</div>
                      <div className="pwon">₹6,450.00</div>
                      <div className="pstats">
                        <span>PLAYED:148</span>
                        <span>WIN:42</span>
                      </div>
                    </div>

                    <div className="mock-u-set-title">Account Settings</div>
                    <div className="mock-u-set-card">
                      {[
                        { icon: 'bi-stars', color: '#FACC15', label: 'Earning Zone & Spin' },
                        { icon: 'bi-clock-history', color: '#38BDF8', label: 'Match History' },
                        { icon: 'bi-shield-slash-fill', color: '#F87171', label: 'Banned Players' },
                        { icon: 'bi-people-fill', color: '#34D399', label: 'My Referrals' },
                        { icon: 'bi-headset', color: '#C084FC', label: 'Support & Policies' },
                      ].map((row) => (
                        <div key={row.label} className="mock-u-set-row">
                          <span>
                            <i className={`bi ${row.icon}`} style={{ color: row.color }} />
                            {row.label}
                          </span>
                          <i className="bi bi-chevron-right chev" />
                        </div>
                      ))}
                    </div>
                  </div>
                  {renderOrgBottomNav('profile')}
                </div>
              </div>
            </div>
          </SwiperSlide>

          {/* SLIDE 5: RULES & BANNED ITEMS */}
          <SwiperSlide className="ace-phone-slide">
            <div className="ace-phone-916">
              <div className="ace-phone-status">
                <span>9:41</span>
                <div className="ace-phone-island" />
                <span className="icons">
                  <i className="bi bi-reception-4" /> <i className="bi bi-battery-full" />
                </span>
              </div>
              <div className="ace-phone-viewport">
                <div
                  className="ace-screen-canvas"
                  style={{ transform: `scale(${scale})` }}
                  aria-hidden="true"
                >
                  <div className="mock-u-factshero">
                    <img src={bannerOne} alt="" />
                    <div className="grad" />
                    <div className="cap">
                      <small>MATCH FACTSHEET</small>
                      <strong>Bermuda Pro Scrims #14</strong>
                    </div>
                  </div>

                  <div className="mock-u-scroll pt8">
                    <div className="mock-u-rhead">
                      <i className="bi bi-file-earmark-ruled" /> Rules &amp; Regulations
                    </div>
                    <div className="mock-u-rbox">
                      1. Hackers / emulators are permanently banned.{'\n'}
                      2. Team-up leads to instant disqualification.{'\n'}
                      3. Take screenshot of final match result.
                    </div>

                    <div className="mock-u-rhead ban">
                      <i className="bi bi-slash-circle-fill" /> Banned Items (6)
                    </div>
                    <div className="mock-u-bangrid">
                      {BANNED_ITEMS.map((item) => (
                        <div key={item.name} className="mock-u-banitem">
                          {item.info && (
                            <span className="i-btn">
                              <i className="bi bi-info-lg" />
                            </span>
                          )}
                          <div className="pic">
                            <img src={item.img} alt="" />
                          </div>
                          <span className="txt">{item.name}</span>
                        </div>
                      ))}
                    </div>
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
