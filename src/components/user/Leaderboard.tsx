import React, { useEffect, useState } from 'react';
import { ref, get } from 'firebase/database';
import { db } from '../../firebase';

interface LeaderboardUser {
  uid: string;
  displayName: string;
  photoURL?: string;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
  leaderboardRank: number;
  leaderboardDisplayEarnings: number;
}

/** Convert "#RRGGBB" → "R, G, B" for CSS rgba() */
const hexToRgbStr = (hex: string): string => {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

const Leaderboard: React.FC = () => {
  const [list, setList] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const snapshot = await get(ref(db, 'users'));
        if (snapshot.exists()) {
          const users: LeaderboardUser[] = [];
          Object.entries(snapshot.val()).forEach(([uid, val]: any) => {
            if (val && val.leaderboardRank) {
              users.push({
                uid,
                displayName: val.displayName || 'Player',
                photoURL: val.photoURL,
                appliedBadgeUrl:    val.appliedBadgeUrl || '',
                appliedBadgeEffect: val.appliedBadgeEffect || 'light-sweep',
                appliedBadgeColor:  val.appliedBadgeColor || '#FFFFFF',
                leaderboardRank: val.leaderboardRank,
                leaderboardDisplayEarnings: val.leaderboardDisplayEarnings || 0
              });
            }
          });
          users.sort((a, b) => a.leaderboardRank - b.leaderboardRank);
          setList(users.slice(0, 100));
        }
      } catch (err) {
        console.error('Error fetching leaderboard:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchLeaderboard();
  }, []);

  const firstPlace = list.find(u => u.leaderboardRank === 1);
  const secondPlace = list.find(u => u.leaderboardRank === 2);
  const thirdPlace = list.find(u => u.leaderboardRank === 3);
  const listPlayers = list.filter(u => u.leaderboardRank > 3);

  const defaultAvatar = (name: string, size = 55) =>
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1E293B&color=E2E8F0&bold=true&size=${size}`;

  return (
    <section className="section py-2">
      <div className="v2-section-head">
        <h2 className="section-title m-0">
          <i className="bi bi-trophy-fill text-accent"></i> Hall of Fame
        </h2>
        <span className="badge rounded-pill px-3 py-1.5" style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)', fontSize: '0.7rem' }}>
          TOP {list.length}
        </span>
      </div>

      {loading ? (
        <div className="placeholder-glow py-5 rounded-4" style={{ height: '300px' }}></div>
      ) : (
        <>
          {/* ── 2026 Championship Glass Podium ── */}
          {list.length > 0 && (firstPlace || secondPlace || thirdPlace) && (
            <div className="v2-podium-grid">
              {/* 2nd Place */}
              {secondPlace ? (
                <div className="v2-podium-card v2-podium-2">
                  <span className="v2-rank-badge">#2</span>
                  <div style={{ position: 'relative', display: 'inline-block', marginTop: 4 }}>
                    <img
                      src={secondPlace.photoURL || defaultAvatar(secondPlace.displayName, 56)}
                      alt="2nd Place"
                      style={{ width: 52, height: 52, borderRadius: 14, objectFit: 'cover', border: '2px solid #cbd5e1' }}
                    />
                    {secondPlace.appliedBadgeUrl && (
                      <span
                        className="badge-sweep-wrap"
                        data-effect={secondPlace.appliedBadgeEffect || 'light-sweep'}
                        style={{
                          position: 'absolute',
                          bottom: -4,
                          right: -4,
                          width: 18,
                          height: 18,
                          ['--badge-color' as any]: hexToRgbStr(secondPlace.appliedBadgeColor || '#FFFFFF'),
                        }}
                      >
                        <img src={secondPlace.appliedBadgeUrl} alt="Badge" style={{ width: 18, height: 18 }} />
                      </span>
                    )}
                  </div>
                  <div className="fw-bold text-white text-truncate w-100 px-1" style={{ fontSize: '0.78rem' }}>
                    {secondPlace.displayName}
                  </div>
                  <div className="fw-bold text-info" style={{ fontSize: '0.84rem' }}>
                    ₹{secondPlace.leaderboardDisplayEarnings.toLocaleString('en-IN')}
                  </div>
                </div>
              ) : (
                <div className="v2-podium-card v2-podium-2 opacity-25">
                  <span className="v2-rank-badge">#2</span>
                  <div className="small text-secondary">—</div>
                </div>
              )}

              {/* 1st Place */}
              {firstPlace ? (
                <div className="v2-podium-card v2-podium-1">
                  <span className="v2-rank-badge">
                    <i className="bi bi-crown-fill me-1"></i>#1
                  </span>
                  <div style={{ position: 'relative', display: 'inline-block', marginTop: 4 }}>
                    <img
                      src={firstPlace.photoURL || defaultAvatar(firstPlace.displayName, 68)}
                      alt="1st Place"
                      style={{ width: 64, height: 64, borderRadius: 18, objectFit: 'cover', border: '2.5px solid #facc15', boxShadow: '0 0 18px rgba(250,204,21,0.35)' }}
                    />
                    {firstPlace.appliedBadgeUrl && (
                      <span
                        className="badge-sweep-wrap"
                        data-effect={firstPlace.appliedBadgeEffect || 'light-sweep'}
                        style={{
                          position: 'absolute',
                          bottom: -4,
                          right: -4,
                          width: 20,
                          height: 20,
                          ['--badge-color' as any]: hexToRgbStr(firstPlace.appliedBadgeColor || '#FFFFFF'),
                        }}
                      >
                        <img src={firstPlace.appliedBadgeUrl} alt="Badge" style={{ width: 20, height: 20 }} />
                      </span>
                    )}
                  </div>
                  <div className="fw-bold text-white text-truncate w-100 px-1" style={{ fontSize: '0.86rem' }}>
                    {firstPlace.displayName}
                  </div>
                  <div className="fw-bold text-warning" style={{ fontSize: '0.96rem' }}>
                    ₹{firstPlace.leaderboardDisplayEarnings.toLocaleString('en-IN')}
                  </div>
                </div>
              ) : (
                <div className="v2-podium-card v2-podium-1 opacity-25">
                  <span className="v2-rank-badge">#1</span>
                  <div className="small text-secondary">—</div>
                </div>
              )}

              {/* 3rd Place */}
              {thirdPlace ? (
                <div className="v2-podium-card v2-podium-3">
                  <span className="v2-rank-badge">#3</span>
                  <div style={{ position: 'relative', display: 'inline-block', marginTop: 4 }}>
                    <img
                      src={thirdPlace.photoURL || defaultAvatar(thirdPlace.displayName, 56)}
                      alt="3rd Place"
                      style={{ width: 50, height: 50, borderRadius: 14, objectFit: 'cover', border: '2px solid #f59e0b' }}
                    />
                    {thirdPlace.appliedBadgeUrl && (
                      <span
                        className="badge-sweep-wrap"
                        data-effect={thirdPlace.appliedBadgeEffect || 'light-sweep'}
                        style={{
                          position: 'absolute',
                          bottom: -4,
                          right: -4,
                          width: 18,
                          height: 18,
                          ['--badge-color' as any]: hexToRgbStr(thirdPlace.appliedBadgeColor || '#FFFFFF'),
                        }}
                      >
                        <img src={thirdPlace.appliedBadgeUrl} alt="Badge" style={{ width: 18, height: 18 }} />
                      </span>
                    )}
                  </div>
                  <div className="fw-bold text-white text-truncate w-100 px-1" style={{ fontSize: '0.78rem' }}>
                    {thirdPlace.displayName}
                  </div>
                  <div className="fw-bold text-warning" style={{ fontSize: '0.84rem' }}>
                    ₹{thirdPlace.leaderboardDisplayEarnings.toLocaleString('en-IN')}
                  </div>
                </div>
              ) : (
                <div className="v2-podium-card v2-podium-3 opacity-25">
                  <span className="v2-rank-badge">#3</span>
                  <div className="small text-secondary">—</div>
                </div>
              )}
            </div>
          )}

          {/* ── Remaining Players List ── */}
          <div className="d-flex flex-column gap-2 mt-2">
            {listPlayers.length > 0 ? (
              listPlayers.map(user => {
                const photoURL = user.photoURL || defaultAvatar(user.displayName);

                return (
                  <div className="v2-lb-row" key={user.uid}>
                    <div
                      className="fw-bold text-secondary text-center"
                      style={{ width: 34, fontSize: '0.82rem', fontFamily: 'var(--v2-display-font)' }}
                    >
                      #{user.leaderboardRank}
                    </div>

                    <div style={{ position: 'relative', width: 42, height: 42, flexShrink: 0 }}>
                      <img
                        src={photoURL}
                        alt={user.displayName}
                        className="w-100 h-100 object-fit-cover"
                        style={{ borderRadius: 12, border: '1px solid rgba(255,255,255,0.1)' }}
                      />
                      {user.appliedBadgeUrl && (
                        <span
                          className="badge-sweep-wrap"
                          data-effect={user.appliedBadgeEffect || 'light-sweep'}
                          style={{
                            position: 'absolute',
                            bottom: -4,
                            right: -4,
                            zIndex: 5,
                            width: 17,
                            height: 17,
                            borderRadius: '50%',
                            overflow: 'hidden',
                            ['--badge-color' as any]: hexToRgbStr(user.appliedBadgeColor || '#FFFFFF'),
                          }}
                        >
                          <img src={user.appliedBadgeUrl} alt="Badge" className="w-100 h-100 object-fit-contain" />
                        </span>
                      )}
                    </div>

                    <div className="flex-grow-1 min-w-0 text-start">
                      <div className="fw-bold text-white text-truncate" style={{ fontSize: '0.86rem' }}>
                        {user.displayName}
                      </div>
                      <small className="text-secondary" style={{ fontSize: '0.68rem' }}>
                        Verified Competitor
                      </small>
                    </div>

                    <div
                      className="fw-bold text-warning"
                      style={{ fontSize: '0.9rem', fontFamily: 'var(--v2-display-font)', flexShrink: 0 }}
                    >
                      ₹{user.leaderboardDisplayEarnings.toLocaleString('en-IN')}
                    </div>
                  </div>
                );
              })
            ) : list.length <= 3 ? (
              <p className="text-secondary text-center py-4 custom-card">Top champions displayed on the podium.</p>
            ) : (
              <p className="text-secondary text-center py-4 custom-card">Leaderboard is empty.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
};

export default Leaderboard;
