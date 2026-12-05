import React, { useEffect, useState } from 'react';
import { ref, get } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';

interface EarningsProps {
  onBack?: () => void;
}

const Earnings: React.FC<EarningsProps> = ({ onBack }) => {
  const { currentUser, userProfile } = useAuth();
  const [matchEarnings, setMatchEarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEarningsHistory = async () => {
      if (!currentUser) return;
      try {
        const transRef = ref(db, `transactions/${currentUser.uid}`);
        const snapshot = await get(transRef);
        if (snapshot.exists()) {
          const data = snapshot.val();
          const list = Object.entries(data)
            .map(([id, val]: any) => ({
              id,
              ...val
            }))
            .filter((tx: any) => tx.type === 'tournament_winnings');
          
          list.sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
          setMatchEarnings(list);
        } else {
          setMatchEarnings([]);
        }
      } catch (err) {
        console.error('Error fetching earnings history:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchEarningsHistory();
  }, [currentUser]);

  const parseMatchWinning = (desc: string) => {
    let matchName = 'Tournament Match';
    let performance = '';

    const matchParts = desc.match(/Winnings:\s*(.*?)\s*in\s*(.*)$/i);
    if (matchParts) {
      performance = matchParts[1].trim();
      matchName = matchParts[2].trim();
    } else {
      matchName = desc.replace('Winnings:', '').trim();
    }
    return { matchName, performance };
  };

  return (
    <section className="section py-3 text-start">
      {onBack && (
        <div className="d-flex align-items-center gap-3 mb-3">
          <button className="btn btn-sm btn-link text-white p-0" onClick={onBack}>
            <i className="bi bi-arrow-left fs-4"></i>
          </button>
          <h2 className="section-title m-0">Earnings Summary</h2>
        </div>
      )}
      {!onBack && <h2 className="section-title"><i className="bi bi-award-fill text-accent me-2"></i>Earnings Summary</h2>}

      <div className="v2-wallet-hero mb-4">
        <div className="row text-center g-2">
          <div className="col-6 border-end border-secondary border-opacity-25">
            <span className="text-secondary small d-block mb-1">Total Winnings</span>
            <h3 className="fw-bold m-0 v2-display" style={{ color: 'var(--accent-color)' }}>
              ₹{userProfile?.totalEarnings != null ? userProfile.totalEarnings.toFixed(2) : '0.00'}
            </h3>
          </div>
          <div className="col-6">
            <span className="text-secondary small d-block mb-1">Referral Rewards</span>
            <h3 className="text-success fw-bold m-0 v2-display">
              ₹{userProfile?.referralEarnings != null ? userProfile.referralEarnings.toFixed(2) : '0.00'}
            </h3>
          </div>
        </div>
      </div>

      <h3 className="section-title mb-3" style={{ fontSize: '0.9rem' }}>
        <i className="bi bi-controller text-info"></i> Match Winnings History
      </h3>

      {loading ? (
        <div className="placeholder-glow py-4 rounded-4" style={{ height: '140px' }}></div>
      ) : matchEarnings.length > 0 ? (
        <div className="d-flex flex-column gap-2">
          {matchEarnings.map((tx) => {
            const { matchName, performance } = parseMatchWinning(tx.description || '');
            const dateStr = tx.timestamp 
              ? new Date(tx.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) 
              : 'N/A';

            return (
              <div key={tx.id} className="v2-lb-row justify-content-between">
                <div style={{ minWidth: 0 }}>
                  <div className="fw-bold text-white text-truncate" style={{ fontSize: '0.84rem' }}>
                    {matchName}
                  </div>
                  {performance && (
                    <div className="d-inline-flex align-items-center gap-1 rounded-pill px-2 py-0.5 mt-1" style={{ background: 'rgba(59, 130, 246, 0.14)', border: '1px solid rgba(59, 130, 246, 0.25)', fontSize: '0.68rem', color: '#93c5fd' }}>
                      <i className="bi bi-lightning-fill" style={{ fontSize: '0.6rem' }}></i> {performance}
                    </div>
                  )}
                  <div style={{ fontSize: '0.66rem', color: '#64748B', marginTop: '4px' }}>
                    {dateStr}
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <strong className="v2-display" style={{ fontSize: '0.98rem', color: '#4ADE80' }}>
                    +₹{Math.abs(tx.amount).toFixed(0)}
                  </strong>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-5 text-secondary custom-card">
          <i className="bi bi-trophy fs-2 d-block mb-2" style={{ color: 'var(--accent-color)' }}></i>
          No match earnings or prizes won yet. Join matches to start earning!
        </div>
      )}
    </section>
  );
};

export default Earnings;
