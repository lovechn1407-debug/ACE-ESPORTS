import React, { useState } from 'react';

type PreviewTab = 'tournaments' | 'matches' | 'history' | 'profile' | 'rules';

const TAB_ITEMS: { id: PreviewTab; label: string; icon: string }[] = [
  { id: 'tournaments', label: 'Tournaments', icon: 'bi-trophy-fill' },
  { id: 'matches', label: 'Matches', icon: 'bi-controller' },
  { id: 'history', label: 'Match History', icon: 'bi-clock-history' },
  { id: 'profile', label: 'Profile', icon: 'bi-person-badge-fill' },
  { id: 'rules', label: 'Rules', icon: 'bi-shield-exclamation' },
];

const BANNED_PREVIEW_ITEMS = [
  {
    id: 'vector',
    name: 'Double Vector',
    info: 'Dual-wield SMGs disabled in all Solo/Squad clash brackets.',
    accent: '#FACC15',
    badgeIcon: 'bi-crosshair',
  },
  {
    id: 'grenade',
    name: 'Frag Grenade',
    info: 'Explosives restricted until Zone 3 in custom room matches.',
    accent: '#F87171',
    badgeIcon: 'bi-lightning-charge-fill',
  },
  {
    id: 'vehicle',
    name: 'All Vehicles',
    info: 'Vehicles locked to enforce pure gunfight rotations.',
    accent: '#38BDF8',
    badgeIcon: 'bi-car-front-fill',
  },
];

const HISTORY_PREVIEW = [
  {
    id: 'h1',
    title: 'Bermuda Pro Scrim #48',
    date: '12 Dec · 08:30 PM',
    rank: '#1 BOOYAH',
    isWin: true,
    kills: 11,
    earnings: '620.00',
  },
  {
    id: 'h2',
    title: 'Clash Squad Rush Cup',
    date: '11 Dec · 06:00 PM',
    rank: '#2 RUNNER UP',
    isWin: false,
    kills: 8,
    earnings: '240.00',
  },
  {
    id: 'h3',
    title: 'Midnight Kill To Win',
    date: '10 Dec · 10:15 PM',
    rank: '#4 FINISHED',
    isWin: false,
    kills: 6,
    earnings: '120.00',
  },
];

const AcePhoneShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('tournaments');
  const [currencyMode, setCurrencyMode] = useState<'rupee' | 'diamond'>('rupee');
  const [selectedBannedId, setSelectedBannedId] = useState<string | null>('vector');
  const [showIdPass, setShowIdPass] = useState<boolean>(true);

  const renderCurrency = (value: string | number) => {
    if (currencyMode === 'rupee') return <>₹{value}</>;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', lineHeight: 1 }}>
        <img
          src="/images/diamond.png"
          alt=""
          aria-hidden="true"
          style={{ width: '0.92em', height: 'auto', display: 'inline-block', flexShrink: 0 }}
        />
        {value}
      </span>
    );
  };

  const activeBanned = BANNED_PREVIEW_ITEMS.find((b) => b.id === selectedBannedId) || null;

  return (
    <div className="ace-showcase-wrap">
      {/* Controls Bar: 5 Interactive Component Tabs + Live Currency Toggle */}
      <div className="ace-showcase-controls">
        <div className="ace-preview-tabs" role="tablist" aria-label="App Screen Preview Tabs">
          {TAB_ITEMS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`ace-preview-tab-btn ${isActive ? 'active' : ''}`}
              >
                <i className={`bi ${tab.icon}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="ace-currency-toggle" aria-label="Preview Currency Display">
          <button
            type="button"
            className={currencyMode === 'rupee' ? 'active' : ''}
            onClick={() => setCurrencyMode('rupee')}
          >
            ₹ Rupee UI
          </button>
          <button
            type="button"
            className={currencyMode === 'diamond' ? 'active' : ''}
            onClick={() => setCurrencyMode('diamond')}
          >
            <img src="/images/diamond.png" alt="" style={{ width: '13px', height: 'auto' }} />
            Diamond UI
          </button>
        </div>
      </div>

      {/* Realistic Mobile Phone Mockup Frame */}
      <div className="ace-phone-stage">
        <div className="ace-phone-glow" aria-hidden="true" />
        <div className="ace-phone-frame">
          {/* Top Speaker / Camera Notch */}
          <div className="ace-phone-bezel-top">
            <span className="ace-phone-time">9:41</span>
            <div className="ace-phone-notch">
              <span className="ace-phone-speaker" />
              <span className="ace-phone-cam" />
            </div>
            <div className="ace-phone-status-icons">
              <i className="bi bi-reception-4" />
              <i className="bi bi-wifi" />
              <i className="bi bi-battery-full" />
            </div>
          </div>

          {/* Live App Header Bar (Matches User Portal Header) */}
          <div className="ace-mock-header">
            <div className="ace-mock-brand">
              <div className="ace-mock-logo-sq">
                <i className="bi bi-controller" />
              </div>
              <div className="ace-mock-brand-text">
                <strong>YOUR ORG ARENA</strong>
                <span>POWERED BY ACE</span>
              </div>
            </div>
            <div className="ace-mock-header-actions">
              <span className="ace-mock-bell">
                <i className="bi bi-bell-fill" />
                <span className="ace-mock-dot" />
              </span>
              <span className="ace-mock-wallet">
                {renderCurrency('480.00')}
              </span>
            </div>
          </div>

          {/* Phone Screen Body */}
          <div className="ace-phone-screen">
            {/* 1. TOURNAMENTS SCREEN */}
            {activeTab === 'tournaments' && (
              <div className="ace-mock-pane">
                <div className="ace-mock-section-bar">
                  <span>
                    <i className="bi bi-trophy-fill" style={{ color: '#FACC15' }} /> Free Fire · Squad
                  </span>
                  <div className="ace-mock-subpills">
                    <span className="active">Upcoming</span>
                    <span>Ongoing</span>
                    <span>Results</span>
                  </div>
                </div>

                {/* Card 1: Real Tournament Card UI */}
                <div className="ace-mock-tourney-card">
                  <div className="ace-mock-tourney-banner">
                    <div className="ace-mock-banner-art">
                      <span className="ace-mock-map-strip">BERMUDA · FULL MAP</span>
                      <span className="ace-mock-mode-strip">SQUAD</span>
                      <span className="ace-mock-time-badge">
                        <i className="bi bi-clock-fill" /> 24m left
                      </span>
                    </div>
                  </div>
                  <div className="ace-mock-tourney-body">
                    <div className="ace-mock-tourney-title">ACE Grand Scrims #104</div>
                    <div className="ace-mock-tourney-date">
                      <i className="bi bi-calendar-event" /> Today · 09:00 PM IST
                    </div>
                    <div className="ace-mock-tags">
                      <span>Knockout</span>
                      <span>2x Points</span>
                      <span>Anti-Cheat</span>
                    </div>
                    <div className="ace-mock-info-grid">
                      <div>
                        <small>Prize Pool</small>
                        <strong className="gold">{renderCurrency('1,500')}</strong>
                      </div>
                      <div>
                        <small>Per Kill</small>
                        <strong>{renderCurrency('25')}</strong>
                      </div>
                      <div>
                        <small>Entry Fee</small>
                        <strong className="cyan">{renderCurrency('30')}</strong>
                      </div>
                    </div>
                    <div className="ace-mock-spots">
                      <div className="ace-mock-spots-row">
                        <span>42 / 48 Joined</span>
                        <span>6 slots left</span>
                      </div>
                      <div className="ace-mock-progress">
                        <div style={{ width: '87%' }} />
                      </div>
                    </div>
                    <div className="ace-mock-actions">
                      <button type="button" className="sec" onClick={() => setActiveTab('rules')}>
                        Rules
                      </button>
                      <button type="button" className="acc">
                        {renderCurrency('30')} Join
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card 2 Compact */}
                <div className="ace-mock-tourney-card compact">
                  <div className="ace-mock-tourney-body">
                    <div className="ace-mock-compact-top">
                      <div className="ace-mock-tourney-title">Clash Squad 4v4 Rush</div>
                      <span className="ace-mock-live-pill">LIVE</span>
                    </div>
                    <div className="ace-mock-info-grid">
                      <div>
                        <small>Prize Pool</small>
                        <strong className="gold">{renderCurrency('800')}</strong>
                      </div>
                      <div>
                        <small>Per Kill</small>
                        <strong>{renderCurrency('15')}</strong>
                      </div>
                      <div>
                        <small>Entry Fee</small>
                        <strong className="cyan">{renderCurrency('20')}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. MATCHES SCREEN (My Battles + Room ID/Pass) */}
            {activeTab === 'matches' && (
              <div className="ace-mock-pane">
                <div className="ace-mock-section-bar">
                  <span>
                    <i className="bi bi-controller" style={{ color: '#FACC15' }} /> My Battles
                  </span>
                  <span className="ace-mock-count-pill">2 ACTIVE</span>
                </div>

                <div className="ace-mock-ticket-card">
                  <div className="ace-mock-ticket-top">
                    <span className="ace-mock-live-pill">LIVE NOW</span>
                    <span className="ace-mock-joined-pill">
                      <i className="bi bi-check-circle-fill" /> JOINED
                    </span>
                  </div>
                  <div className="ace-mock-tourney-title">ACE Championship · Match #19</div>
                  <div className="ace-mock-tourney-date">
                    <i className="bi bi-geo-alt-fill" /> Purgatory · Squad · Slot #07
                  </div>

                  <div className="ace-mock-info-grid ticket">
                    <div>
                      <small>Pool</small>
                      <strong className="gold">{renderCurrency('2,500')}</strong>
                    </div>
                    <div>
                      <small>Per Kill</small>
                      <strong>{renderCurrency('40')}</strong>
                    </div>
                    <div>
                      <small>Entry</small>
                      <strong className="cyan">{renderCurrency('50')}</strong>
                    </div>
                  </div>

                  {/* Enhanced Yellowish-Dark Room ID & Pass Card */}
                  <div className="ace-mock-idpass-box">
                    <div className="ace-mock-idpass-head">
                      <span>
                        <i className="bi bi-key-fill" /> Room ID &amp; Password
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowIdPass((s) => !s)}
                        className="ace-mock-toggle-eye"
                      >
                        {showIdPass ? 'Hide' : 'Reveal'}
                      </button>
                    </div>
                    {showIdPass ? (
                      <div className="ace-mock-idpass-creds">
                        <div>
                          <small>ROOM ID</small>
                          <strong>7849 2015</strong>
                        </div>
                        <div>
                          <small>PASSWORD</small>
                          <strong>ACE99</strong>
                        </div>
                      </div>
                    ) : (
                      <div className="ace-mock-idpass-hidden">
                        Credentials unlocked for joined players 15 min before start
                      </div>
                    )}
                  </div>

                  <div className="ace-mock-actions">
                    <button type="button" className="pri">
                      <i className="bi bi-eye-fill" /> View Players
                    </button>
                    <button type="button" className="sec">
                      <i className="bi bi-chat-dots-fill" /> Match Chat
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 3. MATCH HISTORY SCREEN */}
            {activeTab === 'history' && (
              <div className="ace-mock-pane">
                <div className="ace-mock-section-bar">
                  <span>
                    <i className="bi bi-clock-history" style={{ color: '#FACC15' }} /> Match History
                  </span>
                  <span className="ace-mock-count-pill">3 MATCHES</span>
                </div>

                {/* Summary Strip (Matches MatchHistoryModal.tsx) */}
                <div className="ace-mock-history-summary">
                  <div>
                    <small>TOTAL EARNED</small>
                    <strong style={{ color: '#4ADE80' }}>{renderCurrency('980.00')}</strong>
                  </div>
                  <div>
                    <small>TOTAL KILLS</small>
                    <strong style={{ color: '#F87171' }}>25</strong>
                  </div>
                  <div>
                    <small>BEST RANK</small>
                    <strong style={{ color: '#FACC15' }}>#1</strong>
                  </div>
                </div>

                <div className="ace-mock-history-list">
                  {HISTORY_PREVIEW.map((item) => (
                    <div
                      key={item.id}
                      className="ace-mock-history-item"
                      style={{
                        backgroundImage: 'url(/images/match_history_item_bg.webp)',
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }}
                    >
                      {item.isWin && <div className="ace-mock-win-line" />}
                      <div className="ace-mock-history-top">
                        <div>
                          <div className="ace-mock-h-title">{item.title}</div>
                          <div className="ace-mock-h-date">
                            <i className="bi bi-calendar3" /> {item.date}
                          </div>
                        </div>
                        <span className="ace-mock-rank-tag">
                          <i className={`bi ${item.isWin ? 'bi-trophy-fill' : 'bi-award-fill'}`} />{' '}
                          {item.rank}
                        </span>
                      </div>
                      <div className="ace-mock-history-bottom">
                        <span className="kills">
                          <i className="bi bi-crosshair2" /> {item.kills} kills
                        </span>
                        <span className="earned">
                          <i className="bi bi-coin" /> {renderCurrency(item.earnings)}
                        </span>
                        <span className="res-btn">
                          <i className="bi bi-graph-up" /> Results
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. PROFILE SCREEN */}
            {activeTab === 'profile' && (
              <div className="ace-mock-pane">
                {/* FF Style Profile Banner Card */}
                <div className="ace-mock-profile-card">
                  <img
                    src="/images/profile_card_bg.webp"
                    alt="Profile Banner"
                    className="ace-mock-profile-bg"
                  />
                  <div className="ace-mock-profile-avatar">
                    <i className="bi bi-person-fill" />
                    <span className="ace-mock-badge-dot">
                      <i className="bi bi-patch-check-fill" />
                    </span>
                  </div>
                  <div className="ace-mock-profile-name">SHADOW_X9</div>
                  <div className="ace-mock-profile-email">player@aceesports.gg</div>
                  <div className="ace-mock-profile-won">{renderCurrency('4,250.00')}</div>
                  <div className="ace-mock-profile-counters">
                    <span>PLAYED: 124</span>
                    <span>WIN: 38</span>
                  </div>
                </div>

                {/* Account Settings Group (Matches Profile.tsx) */}
                <div className="ace-mock-settings-label">Account Settings</div>
                <div className="ace-mock-settings-card">
                  <div className="ace-mock-setting-row">
                    <span>
                      <i className="bi bi-stars" style={{ color: '#FACC15' }} /> Earning Zone &amp; Spin
                    </span>
                    <i className="bi bi-chevron-right" />
                  </div>
                  <div className="ace-mock-setting-row">
                    <span>
                      <i className="bi bi-clock-history" style={{ color: '#38BDF8' }} /> Match History
                    </span>
                    <i className="bi bi-chevron-right" />
                  </div>
                  <div className="ace-mock-setting-row">
                    <span>
                      <i className="bi bi-shield-slash-fill" style={{ color: '#F87171' }} /> Banned Players
                    </span>
                    <i className="bi bi-chevron-right" />
                  </div>
                  <div className="ace-mock-setting-row">
                    <span>
                      <i className="bi bi-headset" style={{ color: '#34D399' }} /> Support &amp; Policies
                    </span>
                    <i className="bi bi-chevron-right" />
                  </div>
                </div>
              </div>
            )}

            {/* 5. RULES & BANNED ITEMS SCREEN */}
            {activeTab === 'rules' && (
              <div className="ace-mock-pane">
                <div className="ace-mock-rules-heading">
                  <i className="bi bi-file-earmark-ruled" style={{ color: '#FACC15' }} /> Rules &amp;
                  Regulations
                </div>
                <div className="ace-mock-rules-box">
                  1. Hackers / emulators are permanently banned.
                  {'\n'}2. Teaming up in solo/duo matches forfeits prizes.
                  {'\n'}3. Upload match result screenshot if disputed.
                </div>

                <div className="ace-mock-rules-heading banned">
                  <i className="bi bi-slash-circle-fill" style={{ color: '#EF4444' }} /> Banned Items
                  (3)
                </div>
                <div className="ace-mock-banned-grid">
                  {BANNED_PREVIEW_ITEMS.map((item) => {
                    const isInfo = selectedBannedId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedBannedId(isInfo ? null : item.id)}
                        className={`ace-mock-banned-card ${isInfo ? 'selected' : ''}`}
                      >
                        <span className="ace-mock-info-btn">
                          <i className="bi bi-info-lg" />
                        </span>
                        <div className="ace-mock-banned-art" style={{ color: item.accent }}>
                          <i className={`bi ${item.badgeIcon}`} />
                        </div>
                        <span className="ace-mock-banned-name">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
                {activeBanned && (
                  <div className="ace-mock-banned-tooltip">
                    <strong>{activeBanned.name}:</strong> {activeBanned.info}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Floating Bottom Nav Bar (Matches BottomNav.tsx) */}
          <div className="ace-mock-bottom-nav">
            <button
              type="button"
              className={activeTab === 'matches' ? 'active' : ''}
              onClick={() => setActiveTab('matches')}
            >
              <i className="bi bi-house-door-fill" />
              <span>Matches</span>
            </button>
            <button
              type="button"
              className={activeTab === 'history' ? 'active' : ''}
              onClick={() => setActiveTab('history')}
            >
              <i className="bi bi-clock-history" />
              <span>History</span>
            </button>
            <button
              type="button"
              className={`center ${activeTab === 'tournaments' ? 'active' : ''}`}
              onClick={() => setActiveTab('tournaments')}
            >
              <i className="bi bi-trophy-fill" />
            </button>
            <button
              type="button"
              className={activeTab === 'rules' ? 'active' : ''}
              onClick={() => setActiveTab('rules')}
            >
              <i className="bi bi-shield-fill-exclamation" />
              <span>Rules</span>
            </button>
            <button
              type="button"
              className={activeTab === 'profile' ? 'active' : ''}
              onClick={() => setActiveTab('profile')}
            >
              <i className="bi bi-person-fill" />
              <span>Profile</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AcePhoneShowcase;
