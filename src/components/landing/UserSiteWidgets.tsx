import React, { useState } from 'react';

const BANNED_ITEMS_DEMO = [
  {
    id: 'veh',
    name: 'All Vehicles',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/900000011.png',
    description: '',
  },
  {
    id: 'horse',
    name: 'Horse',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/900000019.png',
    description: '',
  },
  {
    id: 'vector',
    name: 'Double Vector',
    imageUrl: 'https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/907102935.png',
    description: 'All types of Double Vector',
  },
];

const AVATAR_SAMPLES = [
  'https://i.ibb.co/kVf7xdR6/Icon-face-Bloodmoonmk2-FP.png',
  'https://i.ibb.co/7xh60GmW/Icon-face-female-head-sc-Made-Man-A-B.png',
  'https://i.ibb.co/9k3YpHyN/Icon-face-Rank12.png',
  'https://i.ibb.co/wNgYQ4k2/Icon-face-fire-pass.png',
  'https://i.ibb.co/99ZYdVmn/Icon-face-VN-CW.png',
  'https://i.ibb.co/2Dw9cRt/Icon-face-16-Manual-02.png',
  'https://i.ibb.co/7tgRyKfC/Icon-face-rank-match.png',
  'https://i.ibb.co/JWXSnLhk/Icon-face-16-Manual-01.png',
  'https://i.ibb.co/zTsX1ZCK/Icon-face-male-head-sc-hayato-B.png',
  'https://i.ibb.co/kVh2KqQb/Icon-face-cny2019.png',
  'https://i.ibb.co/JWk5Rr8j/Icon-face-male-head-sc-monkeygod-B.png',
  'https://i.ibb.co/DPPr3hDg/Icon-face-male-head-sc-foodieboy-B.png',
];

export const BannedItemsUserWidget: React.FC = () => {
  const [activeInfoId, setActiveInfoId] = useState<string | null>(null);
  const activeItem = BANNED_ITEMS_DEMO.find((i) => i.id === activeInfoId);

  return (
    <div style={{ width: '100%' }}>
      <h6
        style={{
          fontSize: '0.78rem',
          fontWeight: 700,
          color: '#FCA5A5',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          margin: '0 0 10px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        <i className="bi bi-slash-circle-fill" style={{ color: '#EF4444', fontSize: '0.85rem' }} />
        Banned Items (3)
      </h6>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '8px',
        }}
      >
        {BANNED_ITEMS_DEMO.map((item) => {
          const hasDesc = Boolean(item.description);
          const isInfoActive = activeInfoId === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                if (hasDesc) {
                  setActiveInfoId((prev) => (prev === item.id ? null : item.id));
                }
              }}
              style={{
                position: 'relative',
                aspectRatio: '132 / 169',
                padding: '8px 6px 9px',
                borderRadius: '10px',
                background: isInfoActive ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.08)',
                border: 'none',
                boxShadow: isInfoActive ? '0 0 0 2px #FACC15' : 'none',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '4px',
                textAlign: 'center',
                cursor: hasDesc ? 'pointer' : 'default',
              }}
            >
              {hasDesc && (
                <button
                  type="button"
                  aria-label={`View info for ${item.name}`}
                  title={item.description}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveInfoId((prev) => (prev === item.id ? null : item.id));
                  }}
                  style={{
                    position: 'absolute',
                    top: '5px',
                    right: '5px',
                    zIndex: 2,
                    width: '19px',
                    height: '19px',
                    borderRadius: '999px',
                    background: isInfoActive ? '#FACC15' : '#FEF08A',
                    border: 'none',
                    color: '#0F172A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    cursor: 'pointer',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
                  }}
                >
                  <i className="bi bi-info-lg" />
                </button>
              )}

              <div
                style={{
                  width: '100%',
                  flex: '1 1 auto',
                  minHeight: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px 4px 2px',
                }}
              >
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  style={{
                    width: '88%',
                    height: '88%',
                    maxWidth: '94px',
                    maxHeight: '94px',
                    objectFit: 'contain',
                  }}
                />
              </div>

              <div
                style={{
                  width: '100%',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  textShadow: '0 1px 4px rgba(0, 0, 0, 0.85)',
                  lineHeight: 1.15,
                }}
              >
                {item.name}
              </div>
            </div>
          );
        })}
      </div>

      {activeItem && activeItem.description && (
        <div
          style={{
            marginTop: '10px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'rgba(239,68,68,0.12)',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <img
            src={activeItem.imageUrl}
            alt={activeItem.name}
            style={{
              width: '34px',
              height: '34px',
              objectFit: 'contain',
              borderRadius: '6px',
              background: 'rgba(15,23,42,0.6)',
              padding: '3px',
            }}
          />
          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#FCA5A5' }}>
              {activeItem.name}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#E2E8F0' }}>{activeItem.description}</div>
          </div>
        </div>
      )}
    </div>
  );
};

// Uses exact classes from src/index.css (.premium-wallet-card, .wallet-card-gloss, .balance-amount, etc.)
export const WalletCardUserWidget: React.FC = () => (
  <div className="premium-wallet-card" style={{ marginBottom: 0 }}>
    <div className="wallet-card-gloss" />

    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '18px',
        position: 'relative',
        zIndex: 2,
      }}
    >
      <span className="wallet-glow-title">
        <i className="bi bi-wallet2" style={{ marginRight: '8px' }} />
        My Balance
      </span>
    </div>

    <div
      className="total-balance-display"
      style={{ position: 'relative', zIndex: 2, marginBottom: '20px' }}
    >
      <div className="total-balance-figure">
        <span className="balance-currency">
          <img
            src="/images/diamond.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="diamond-icon balance-diamond-icon"
          />
        </span>
        <span className="balance-amount">177342.00</span>
      </div>
      <small className="total-balance-label">Combined Account Balance</small>
    </div>

    <div
      style={{
        display: 'flex',
        gap: '12px',
        position: 'relative',
        zIndex: 2,
        marginBottom: '18px',
      }}
    >
      <button type="button" className="wallet-action-btn add-money-btn" style={{ flex: 1 }}>
        <i className="bi bi-plus-circle-fill" /> Add Cash
      </button>
      <button type="button" className="wallet-action-btn withdraw-btn" style={{ flex: 1 }}>
        <i className="bi bi-cash-stack" /> Withdraw
      </button>
    </div>

    <div className="balance-breakdown-row" style={{ position: 'relative', zIndex: 2 }}>
      <div className="breakdown-col">
        <span className="breakdown-label">Deposit Cash</span>
        <span className="breakdown-value breakdown-value-diamond">
          <img
            src="/images/diamond.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="diamond-icon breakdown-diamond-icon"
          />
          127883.00
        </span>
      </div>
      <div className="breakdown-col">
        <span className="breakdown-label" style={{ color: '#10B981' }}>
          Winning Cash
        </span>
        <span className="breakdown-value breakdown-value-diamond" style={{ color: '#10B981' }}>
          <img
            src="/images/diamond.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="diamond-icon breakdown-diamond-icon"
          />
          45635.00
        </span>
      </div>
      <div className="breakdown-col">
        <span className="breakdown-label" style={{ color: '#FACC15' }}>
          Bonus Cash
        </span>
        <span className="breakdown-value breakdown-value-diamond" style={{ color: '#FACC15' }}>
          <img
            src="/images/diamond.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="diamond-icon breakdown-diamond-icon"
          />
          3824.00
        </span>
      </div>
    </div>
  </div>
);

// Uses exact classes from src/index.css (.avatar-picker-modal, .avatar-upload-btn, .avatar-preset-grid, etc.)
export const AvatarLibraryUserWidget: React.FC = () => {
  const [selected, setSelected] = useState(AVATAR_SAMPLES[0]);

  return (
    <div
      className="avatar-picker-modal"
      style={{
        maxWidth: '100%',
        maxHeight: 'none',
        border: 'none',
        borderRadius: '16px',
        animation: 'none',
        boxShadow: '0 14px 34px rgba(0, 0, 0, 0.44)',
      }}
    >
      <div className="avatar-picker-header">
        <div>
          <h5 style={{ margin: 0, fontWeight: 700, color: '#F8FAFC' }}>Choose Avatar</h5>
          <p style={{ margin: 0, color: '#94A3B8', fontSize: '0.8rem' }}>
            Pick from library or upload your own
          </p>
        </div>
        <div className="avatar-picker-close" aria-hidden="true">
          <i className="bi bi-x-lg" />
        </div>
      </div>

      <button type="button" className="avatar-upload-btn">
        <i className="bi bi-cloud-upload-fill" style={{ marginRight: '8px' }} />
        Upload Your Own Photo
      </button>

      <div className="avatar-picker-divider">
        <span>or choose from library</span>
      </div>

      <div className="avatar-preset-grid" style={{ marginBottom: 0 }}>
        {AVATAR_SAMPLES.map((url) => {
          const isSel = selected === url;
          return (
            <button
              key={url}
              type="button"
              className={`avatar-preset-item ${isSel ? 'selected' : ''}`}
              onClick={() => setSelected(url)}
            >
              <img src={url} alt="Avatar" />
              {isSel && (
                <div className="avatar-preset-check">
                  <i className="bi bi-check2" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
