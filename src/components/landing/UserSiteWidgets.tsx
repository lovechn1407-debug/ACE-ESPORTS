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
    description: 'All types of Double Vector are prohibited in this lobby.',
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
  'https://i.ibb.co/zTsX1ZCK/Icon-face-male-head-sc-hayato-B.png',
];

export const BannedItemsUserWidget: React.FC = () => {
  const [activeInfo, setActiveInfo] = useState<string | null>(null);

  return (
    <div
      style={{
        background: '#111827',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '14px',
        padding: '16px',
      }}
    >
      <div
        style={{
          fontSize: '0.82rem',
          fontWeight: 700,
          color: '#FCA5A5',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          margin: '0 0 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
        }}
      >
        <i className="bi bi-slash-circle-fill" style={{ color: '#EF4444', fontSize: '0.92rem' }} />
        <span>Banned Items (3)</span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '10px',
        }}
      >
        {BANNED_ITEMS_DEMO.map((item) => {
          const isActive = activeInfo === item.id;
          return (
            <div
              key={item.id}
              onClick={() => {
                if (item.description) setActiveInfo((p) => (p === item.id ? null : item.id));
              }}
              style={{
                position: 'relative',
                aspectRatio: '132 / 169',
                padding: '8px 6px 10px',
                borderRadius: '10px',
                background: isActive ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.08)',
                boxShadow: isActive ? '0 0 0 2px #FACC15' : 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'center',
                cursor: item.description ? 'pointer' : 'default',
              }}
            >
              {item.description && (
                <button
                  type="button"
                  aria-label={`View info for ${item.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveInfo((p) => (p === item.id ? null : item.id));
                  }}
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    width: '20px',
                    height: '20px',
                    borderRadius: '999px',
                    background: isActive ? '#FACC15' : '#FEF08A',
                    border: 'none',
                    color: '#0F172A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    cursor: 'pointer',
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
                  padding: '6px',
                }}
              >
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  style={{
                    width: '88%',
                    height: '88%',
                    maxWidth: '88px',
                    maxHeight: '88px',
                    objectFit: 'contain',
                  }}
                />
              </div>

              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  lineHeight: 1.2,
                }}
              >
                {item.name}
              </span>
            </div>
          );
        })}
      </div>

      {activeInfo && (
        <div
          style={{
            marginTop: '10px',
            padding: '8px 10px',
            borderRadius: '8px',
            background: 'rgba(250, 204, 21, 0.1)',
            color: '#FDE68A',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          {BANNED_ITEMS_DEMO.find((i) => i.id === activeInfo)?.description}
        </div>
      )}
    </div>
  );
};

export const WalletCardUserWidget: React.FC = () => (
  <div
    style={{
      position: 'relative',
      borderRadius: '16px',
      padding: '20px 18px 16px',
      background: 'linear-gradient(145deg, #1E293B 0%, #0F172A 100%)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      color: '#F8FAFC',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', marginBottom: '16px' }}>
      <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#F8FAFC' }}>
        <i className="bi bi-wallet2" style={{ marginRight: '8px', color: '#FACC15' }} />
        My Balance
      </span>
    </div>

    <div style={{ textAlign: 'center', marginBottom: '18px' }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        <img
          src="/images/diamond.png"
          alt=""
          style={{ width: '28px', height: '28px', objectFit: 'contain' }}
        />
        <span
          style={{
            fontFamily: "'Chakra Petch', sans-serif",
            fontSize: '2.1rem',
            fontWeight: 700,
            color: '#FFFFFF',
            letterSpacing: '-0.02em',
            lineHeight: 1,
          }}
        >
          177342.00
        </span>
      </div>
      <div style={{ fontSize: '0.76rem', color: '#94A3B8', marginTop: '4px' }}>
        Combined Account Balance
      </div>
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '16px' }}>
      <div
        style={{
          background: '#FACC15',
          color: '#0F172A',
          borderRadius: '10px',
          padding: '10px 12px',
          fontWeight: 800,
          fontSize: '0.86rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <i className="bi bi-plus-circle-fill" /> Add Cash
      </div>
      <div
        style={{
          background: 'rgba(255, 255, 255, 0.08)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          color: '#F1F5F9',
          borderRadius: '10px',
          padding: '10px 12px',
          fontWeight: 700,
          fontSize: '0.86rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
        }}
      >
        <i className="bi bi-cash-stack" /> Withdraw
      </div>
    </div>

    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '8px',
        background: 'rgba(15, 23, 42, 0.65)',
        border: '1px solid rgba(255, 255, 255, 0.07)',
        borderRadius: '12px',
        padding: '10px 8px',
        textAlign: 'center',
      }}
    >
      <div>
        <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase' }}>
          Deposit Cash
        </div>
        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#F1F5F9', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <img src="/images/diamond.png" alt="" style={{ width: '12px', height: '12px' }} />
          127883.00
        </div>
      </div>
      <div>
        <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#10B981', textTransform: 'uppercase' }}>
          Winning Cash
        </div>
        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#10B981', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <img src="/images/diamond.png" alt="" style={{ width: '12px', height: '12px' }} />
          45635.00
        </div>
      </div>
      <div>
        <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#FACC15', textTransform: 'uppercase' }}>
          Bonus Cash
        </div>
        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FACC15', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <img src="/images/diamond.png" alt="" style={{ width: '12px', height: '12px' }} />
          3824.00
        </div>
      </div>
    </div>
  </div>
);

export const AvatarLibraryUserWidget: React.FC = () => {
  const [selected, setSelected] = useState(0);

  return (
    <div
      style={{
        background: '#111827',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '14px',
        padding: '16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '12px',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#F8FAFC' }}>Choose Avatar</div>
          <div style={{ fontSize: '0.74rem', color: '#94A3B8' }}>
            Pick from library or upload your own
          </div>
        </div>
        <div
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.06)',
            color: '#94A3B8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.78rem',
          }}
        >
          <i className="bi bi-x-lg" />
        </div>
      </div>

      <div
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: '10px',
          border: '1px dashed rgba(250, 204, 21, 0.6)',
          background: 'rgba(250, 204, 21, 0.05)',
          color: '#FACC15',
          fontWeight: 700,
          fontSize: '0.82rem',
          textAlign: 'center',
          marginBottom: '10px',
        }}
      >
        <i className="bi bi-cloud-upload-fill" style={{ marginRight: '8px' }} />
        Upload Your Own Photo
      </div>

      <div
        style={{
          textAlign: 'center',
          fontSize: '0.66rem',
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: '#64748B',
          textTransform: 'uppercase',
          marginBottom: '10px',
        }}
      >
        or choose from library
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
        {AVATAR_SAMPLES.map((url, idx) => {
          const isSel = selected === idx;
          return (
            <button
              key={url}
              type="button"
              onClick={() => setSelected(idx)}
              style={{
                position: 'relative',
                aspectRatio: '1 / 1',
                padding: 0,
                borderRadius: '8px',
                overflow: 'hidden',
                border: isSel ? '2px solid #FACC15' : '1px solid rgba(255,255,255,0.1)',
                background: '#0F172A',
                cursor: 'pointer',
              }}
            >
              <img
                src={url}
                alt={`Avatar option ${idx + 1}`}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              {isSel && (
                <span
                  style={{
                    position: 'absolute',
                    top: '4px',
                    right: '4px',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#FACC15',
                    color: '#0F172A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                  }}
                >
                  <i className="bi bi-check2" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
