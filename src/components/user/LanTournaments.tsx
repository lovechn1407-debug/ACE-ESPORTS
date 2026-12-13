import React, { useEffect, useRef, useState } from 'react';
import { ref, get, set, update, push, remove, onValue, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { isBanActive } from '../../utils/banStatus';
import { useBackSubView } from '../../hooks/useBackNav';
import { invalidateBackStep, popBackStep, pushBackStep } from '../../utils/navigationHistory';
import { uploadImageOptimized } from '../../utils/uploadImage';
import { showUserConfirm } from '../../utils/userPopup';
import DiamondIcon from '../common/DiamondIcon';

interface LanTournamentsProps {
  onBack: () => void;
}

interface LanMatch {
  id: string;
  name: string;
  time: number;
  map: string;
  details?: string;
  participants: string[];
}

interface LanTournament {
  id: string;
  name: string;
  game: 'FREE FIRE' | 'BGMI' | 'COD';
  teamType: 'Solo' | 'Duo' | 'Squad' | 'Other';
  imageUrl?: string;
  description?: string;
  timeSlots?: string;
  fee: number;
  showFee: boolean;
  isLocked: boolean;
  isCompleted: boolean;
  createdAt?: number;
  matches?: Record<string, Omit<LanMatch, 'id'>>;
}

interface UserLanAppState {
  status?: 'pending-r1' | 'accepted-r1' | 'accepted-final' | 'rejected';
  rejectReason?: string;
  teamId?: string;
  playerImage?: string;
}

interface LanTeam {
  teamId: string;
  name: string;
  logoUrl?: string;
  ownerId: string;
  ownerName: string;
  members?: Record<string, { name: string; ign: string; joinedAt?: number }>;
  joinRequests?: Record<string, { name: string; ign: string; requestedAt?: number }>;
}

const GAME_RANKS: Record<string, string[]> = {
  'FREE FIRE': ['DIAMOND', 'HEROIC', 'ELITE HEROIC', 'MASTER', 'ELITE MASTER', 'GRAND MASTER'],
  'BGMI': ['PLATINUM', 'DIAMOND', 'CROWN', 'ACE', 'CONQUEROR'],
  'COD': ['PRO', 'MASTER', 'GRANDMASTER', 'LEGENDARY']
};

const TEAM_MAX_MEMBERS: Record<string, number> = {
  Duo: 2,
  Squad: 4
};

const uploadToImgbb = (file: File): Promise<string> =>
  uploadImageOptimized(file, { maxDimension: 1280 });

const LanTournaments: React.FC<LanTournamentsProps> = ({ onBack }) => {
  const { currentUser, userProfile, isAdmin } = useAuth();
  const isBlocked = Boolean(isBanActive(userProfile) && !isAdmin);

  const [tournaments, setTournaments] = useState<LanTournament[]>([]);
  const [userApps, setUserApps] = useState<Record<string, UserLanAppState>>({});
  const [loading, setLoading] = useState(true);

  // Navigation within LAN view: list | details | lobby
  const {
    value: subView,
    pushView: pushLanView,
    popView: popLanView,
  } = useBackSubView<'list' | 'details' | 'lobby'>('list');
  const [activeTournamentId, setActiveTournamentId] = useState<string | null>(null);
  const [detailsTab, setDetailsTab] = useState<'desc' | 'matches' | 'schedule' | 'status'>('desc');
  const [detailsAppDetail, setDetailsAppDetail] = useState<any>(null);

  // Application Modal State
  const [applyTarget, setApplyTarget] = useState<LanTournament | null>(null);
  const applyStepIdRef = useRef<number | null>(null);
  const lanMountedRef = useRef(true);
  const applyOpenRef = useRef(false);
  applyOpenRef.current = Boolean(applyTarget);
  useEffect(() => {
    lanMountedRef.current = true;
    return () => { lanMountedRef.current = false; };
  }, []);
  const [appRealName, setAppRealName] = useState('');
  const [appCollege, setAppCollege] = useState('I.T.S Engineering');
  const [appBranch, setAppBranch] = useState('B.Tech');
  const [appRollNo, setAppRollNo] = useState('');
  const [appWhatsapp, setAppWhatsapp] = useState('');
  const [appEmail, setAppEmail] = useState('');
  const [appIgn, setAppIgn] = useState('');
  const [appUid, setAppUid] = useState('');
  const [appLevel, setAppLevel] = useState('');
  const [appRank, setAppRank] = useState('');
  const [appPlayerType, setAppPlayerType] = useState('Phone Player');
  const [appConsent, setAppConsent] = useState(false);
  const [submittingApp, setSubmittingApp] = useState(false);

  // Lobby State: Team, Verification Photo, Live Point Table
  const [lobbyTeam, setLobbyTeam] = useState<LanTeam | null>(null);
  const [uploadingPlayerImg, setUploadingPlayerImg] = useState(false);
  const playerImgInputRef = useRef<HTMLInputElement>(null);

  // Create Team Modal
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamLogoFile, setNewTeamLogoFile] = useState<File | null>(null);
  const [creatingTeam, setCreatingTeam] = useState(false);

  // Join Team Modal
  const [showJoinTeam, setShowJoinTeam] = useState(false);
  const [availableTeams, setAvailableTeams] = useState<LanTeam[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const [sendingJoinId, setSendingJoinId] = useState<string | null>(null);

  // Manage Join Requests Modal
  const [showJoinRequests, setShowJoinRequests] = useState(false);

  // Live Point Table Modal
  const [liveMatch, setLiveMatch] = useState<LanMatch | null>(null);
  const [livePoints, setLivePoints] = useState<Record<string, { kills: number; booyah: number; total: number; isDQ: boolean }>>({});
  const [liveParticipantMeta, setLiveParticipantMeta] = useState<Record<string, { name: string; logoUrl: string }>>({});

  // Subscribe to active LAN tournaments
  useEffect(() => {
    const lanRef = ref(db, 'lanTournaments');
    const unsub = onValue(lanRef, (snap) => {
      if (snap.exists()) {
        const list: LanTournament[] = [];
        Object.entries(snap.val()).forEach(([id, val]: [string, any]) => {
          if (val && !val.isCompleted) {
            list.push({ id, ...val });
          }
        });
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setTournaments(list);
      } else {
        setTournaments([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to current user's LAN applications
  useEffect(() => {
    if (!currentUser) {
      setUserApps({});
      return;
    }
    const userAppsRef = ref(db, `users/${currentUser.uid}/lanApplications`);
    const unsub = onValue(userAppsRef, (snap) => {
      setUserApps(snap.exists() ? snap.val() : {});
    });
    return () => unsub();
  }, [currentUser]);

  const activeTournament = tournaments.find(t => t.id === activeTournamentId) || null;
  const activeUserApp = activeTournamentId ? userApps[activeTournamentId] || null : null;

  // Load detailed application when viewing Details
  useEffect(() => {
    if (subView !== 'details' || !activeTournamentId || !currentUser) {
      setDetailsAppDetail(null);
      return;
    }
    get(ref(db, `lanApplications/${activeTournamentId}/${currentUser.uid}`))
      .then((snap) => setDetailsAppDetail(snap.exists() ? snap.val() : null))
      .catch(() => setDetailsAppDetail(null));
  }, [subView, activeTournamentId, currentUser]);

  // Subscribe to user's team when in Lobby
  useEffect(() => {
    if (subView !== 'lobby' || !activeTournamentId || !activeUserApp?.teamId) {
      setLobbyTeam(null);
      return;
    }
    const teamRef = ref(db, `lanTeams/${activeTournamentId}/${activeUserApp.teamId}`);
    const unsub = onValue(teamRef, (snap) => {
      setLobbyTeam(snap.exists() ? { teamId: activeUserApp.teamId!, ...snap.val() } : null);
    });
    return () => unsub();
  }, [subView, activeTournamentId, activeUserApp?.teamId]);

  // Subscribe to Live Point Table when modal is open
  useEffect(() => {
    if (!liveMatch || !activeTournament) {
      setLivePoints({});
      setLiveParticipantMeta({});
      return;
    }

    const loadMeta = async () => {
      const entries = await Promise.all(
        (liveMatch.participants || []).map(async (pId) => {
          const path =
            activeTournament.teamType === 'Solo'
              ? `lanApplications/${activeTournament.id}/${pId}`
              : `lanTeams/${activeTournament.id}/${pId}`;
          const snap = await get(ref(db, path));
          if (snap.exists()) {
            const v = snap.val();
            return [
              pId,
              {
                name: v.name || v.realName || 'Player',
                logoUrl: v.logoUrl || v.playerImage || ''
              }
            ] as [string, { name: string; logoUrl: string }];
          }
          return [pId, { name: 'Player', logoUrl: '' }] as [string, { name: string; logoUrl: string }];
        })
      );
      setLiveParticipantMeta(Object.fromEntries(entries));
    };

    loadMeta();

    const pointsRef = ref(db, `lanPoints/${liveMatch.id}`);
    const unsub = onValue(pointsRef, (snap) => {
      setLivePoints(snap.exists() ? snap.val() : {});
    });
    return () => unsub();
  }, [liveMatch, activeTournament]);

  const openApplyModal = (t: LanTournament) => {
    if (isBlocked) return;
    if (!currentUser) {
      alert('You must be logged in to apply.');
      return;
    }
    const ranks = GAME_RANKS[t.game] || GAME_RANKS['FREE FIRE'];
    applyStepIdRef.current = pushBackStep(
      () => {
        setApplyTarget(null);
        applyStepIdRef.current = null;
      },
      () => lanMountedRef.current && applyOpenRef.current
    );
    setApplyTarget(t);
    setAppRealName(userProfile?.displayName || '');
    setAppCollege('I.T.S Engineering');
    setAppBranch('B.Tech');
    setAppRollNo('');
    setAppWhatsapp('');
    setAppEmail(currentUser.email || '');
    setAppIgn('');
    setAppUid(userProfile?.gameUid || '');
    setAppLevel('');
    setAppRank(ranks[0]);
    setAppPlayerType('Phone Player');
    setAppConsent(false);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget || !currentUser || !userProfile) return;
    if (!appConsent) {
      alert('Please agree to the tournament rules and terms.');
      return;
    }

    setSubmittingApp(true);
    try {
      const payload = {
        realName: appRealName.trim(),
        college: appCollege,
        branch: appBranch,
        rollNo: appRollNo.trim(),
        whatsapp: appWhatsapp.trim(),
        email: appEmail.trim(),
        ign: appIgn.trim(),
        gameUid: appUid.trim(),
        level: appLevel,
        rank: appRank,
        playerType: appPlayerType,
        userId: currentUser.uid,
        userName: userProfile.displayName,
        status: 'pending-r1',
        submittedAt: serverTimestamp()
      };

      const updates: Record<string, any> = {};
      updates[`lanApplications/${applyTarget.id}/${currentUser.uid}`] = payload;
      updates[`users/${currentUser.uid}/lanApplications/${applyTarget.id}`] = { status: 'pending-r1' };

      await update(ref(db), updates);
      popBackStep(applyStepIdRef.current, () => {
        setApplyTarget(null);
        applyStepIdRef.current = null;
      });
      alert('Application submitted successfully! Check your status on the tournament card.');
    } catch (err: any) {
      alert('Failed to submit application: ' + err.message);
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleUploadPlayerImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser || !activeTournamentId) return;
    setUploadingPlayerImg(true);
    try {
      const url = await uploadToImgbb(file);
      const updates: Record<string, any> = {};
      updates[`users/${currentUser.uid}/lanApplications/${activeTournamentId}/playerImage`] = url;
      updates[`lanApplications/${activeTournamentId}/${currentUser.uid}/playerImage`] = url;
      await update(ref(db), updates);
      alert('Verification photo uploaded!');
    } catch (err: any) {
      alert('Upload failed: ' + err.message);
    } finally {
      setUploadingPlayerImg(false);
      if (playerImgInputRef.current) playerImgInputRef.current.value = '';
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile || !activeTournamentId || !newTeamName.trim() || !newTeamLogoFile) {
      alert('Team Name and Logo are required.');
      return;
    }

    setCreatingTeam(true);
    try {
      const logoUrl = await uploadToImgbb(newTeamLogoFile);
      const appSnap = await get(ref(db, `lanApplications/${activeTournamentId}/${currentUser.uid}`));
      const ign = appSnap.val()?.ign || 'N/A';

      const newTeamRef = push(ref(db, `lanTeams/${activeTournamentId}`));
      const teamId = newTeamRef.key as string;

      const teamData = {
        teamId,
        name: newTeamName.trim(),
        logoUrl,
        ownerId: currentUser.uid,
        ownerName: userProfile.displayName,
        members: {
          [currentUser.uid]: {
            name: userProfile.displayName,
            ign,
            joinedAt: serverTimestamp()
          }
        },
        createdAt: serverTimestamp()
      };

      const updates: Record<string, any> = {};
      updates[`lanTeams/${activeTournamentId}/${teamId}`] = teamData;
      updates[`users/${currentUser.uid}/lanApplications/${activeTournamentId}/teamId`] = teamId;
      await update(ref(db), updates);

      setShowCreateTeam(false);
      setNewTeamName('');
      setNewTeamLogoFile(null);
    } catch (err: any) {
      alert('Error creating team: ' + err.message);
    } finally {
      setCreatingTeam(false);
    }
  };

  const openJoinTeamModal = async () => {
    if (!activeTournamentId) return;
    setShowJoinTeam(true);
    setLoadingTeams(true);
    try {
      const snap = await get(ref(db, `lanTeams/${activeTournamentId}`));
      if (snap.exists()) {
        const list: LanTeam[] = Object.entries(snap.val()).map(([tid, val]: [string, any]) => ({
          teamId: tid,
          ...val
        }));
        setAvailableTeams(list);
      } else {
        setAvailableTeams([]);
      }
    } catch (err) {
      console.error('Error loading teams:', err);
      setAvailableTeams([]);
    } finally {
      setLoadingTeams(false);
    }
  };

  const handleSendJoinRequest = async (teamId: string) => {
    if (!currentUser || !userProfile || !activeTournamentId) return;
    setSendingJoinId(teamId);
    try {
      const appSnap = await get(ref(db, `lanApplications/${activeTournamentId}/${currentUser.uid}`));
      const ign = appSnap.val()?.ign || 'N/A';
      await set(ref(db, `lanTeams/${activeTournamentId}/${teamId}/joinRequests/${currentUser.uid}`), {
        name: userProfile.displayName,
        ign,
        requestedAt: serverTimestamp()
      });
      alert('Your join request has been sent to the team owner.');
    } catch (err: any) {
      alert('Failed to send request: ' + err.message);
    } finally {
      setSendingJoinId(null);
    }
  };

  const handleRespondJoinRequest = async (requesterId: string, action: 'accept' | 'reject') => {
    if (!activeTournament || !lobbyTeam) return;
    try {
      if (action === 'reject') {
        await remove(ref(db, `lanTeams/${activeTournament.id}/${lobbyTeam.teamId}/joinRequests/${requesterId}`));
        return;
      }
      const maxMembers = TEAM_MAX_MEMBERS[activeTournament.teamType] || 99;
      if (Object.keys(lobbyTeam.members || {}).length >= maxMembers) {
        alert('Your team is already full.');
        return;
      }
      const reqAppSnap = await get(ref(db, `lanApplications/${activeTournament.id}/${requesterId}`));
      const reqApp = reqAppSnap.val();
      const memberName = reqApp?.realName || lobbyTeam.joinRequests?.[requesterId]?.name || 'Player';
      const memberIgn = reqApp?.ign || lobbyTeam.joinRequests?.[requesterId]?.ign || 'N/A';

      const updates: Record<string, any> = {};
      updates[`lanTeams/${activeTournament.id}/${lobbyTeam.teamId}/members/${requesterId}`] = {
        name: memberName,
        ign: memberIgn,
        joinedAt: serverTimestamp()
      };
      updates[`lanTeams/${activeTournament.id}/${lobbyTeam.teamId}/joinRequests/${requesterId}`] = null;
      updates[`users/${requesterId}/lanApplications/${activeTournament.id}/teamId`] = lobbyTeam.teamId;
      await update(ref(db), updates);
    } catch (err: any) {
      alert('Error updating request: ' + err.message);
    }
  };

  const handleRemoveTeamMember = async (memberId: string) => {
    if (!activeTournament || !lobbyTeam) return;
    const confirmed = await showUserConfirm('Remove this member from your team?', {
      title: 'Remove Member',
      tone: 'error',
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) return;
    try {
      const updates: Record<string, any> = {};
      updates[`lanTeams/${activeTournament.id}/${lobbyTeam.teamId}/members/${memberId}`] = null;
      updates[`users/${memberId}/lanApplications/${activeTournament.id}/teamId`] = null;
      await update(ref(db), updates);
    } catch (err: any) {
      alert('Error removing member: ' + err.message);
    }
  };

  const renderHeaderBack = () => {
    if (subView === 'list') {
      return (
        <div className="d-flex align-items-center gap-2 mb-3">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={onBack}
          >
            <i className="bi bi-arrow-left"></i> Back
          </button>
          <h2 className="section-title m-0">
            <i className="bi bi-person-video3 text-warning me-2"></i>Official LAN Tournaments
          </h2>
        </div>
      );
    }
    return (
      <div className="d-flex align-items-center gap-2 mb-3">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => {
            popLanView('list', () => setActiveTournamentId(null));
          }}
        >
          <i className="bi bi-arrow-left"></i> All LAN Events
        </button>
        <h2 className="section-title m-0 text-truncate">
          {activeTournament?.name || 'LAN Tournament'}
        </h2>
      </div>
    );
  };

  const matchesForActive: LanMatch[] = activeTournament?.matches
    ? Object.entries(activeTournament.matches)
        .map(([id, val]) => ({ id, ...val }))
        .sort((a, b) => (a.time || 0) - (b.time || 0))
    : [];

  return (
    <div className="section text-start">
      {renderHeaderBack()}

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-warning" role="status"></div>
        </div>
      ) : subView === 'list' ? (
        tournaments.length === 0 ? (
          <div className="custom-card text-center py-5 text-secondary">
            <i className="bi bi-person-video3 display-4 d-block mb-3 opacity-50"></i>
            No official LAN tournaments are live right now.
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {tournaments.map((t) => {
              const appStatus = userApps[t.id]?.status;
              const feeValue = t.showFee && t.fee > 0 ? t.fee : null;

              return (
                <div key={t.id} className="tournament-card">
                  {t.imageUrl && (
                    <div className="tournament-banner-section">
                      <img src={t.imageUrl} alt={t.name} className="tournament-banner-image" />
                      <div className="tournament-banner-fade" />
                      {t.game && <span className="match-map-strip">{t.game}</span>}
                    </div>
                  )}
                  <div className="tournament-card-content">
                    <h3 className="tournament-card-title">{t.name}</h3>
                    <p className="small text-secondary mb-2">
                      {t.game} · {t.teamType}
                    </p>
                    <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                      <strong className="text-accent">{feeValue !== null ? <span className="currency-inline"><DiamondIcon />{feeValue}</span> : 'Free'}</strong>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn-custom btn-custom-secondary btn-sm"
                          onClick={() => {
                            setActiveTournamentId(t.id);
                            setDetailsTab('desc');
                            pushLanView('details', () => setActiveTournamentId(null));
                          }}
                        >
                          Details
                        </button>

                        {!appStatus && (
                          <button
                            type="button"
                            className={`btn-custom btn-sm ${isBlocked ? 'btn-custom-secondary btn-disabled' : 'btn-custom-accent'}`}
                            disabled={isBlocked}
                            onClick={() => openApplyModal(t)}
                            title={isBlocked ? 'Applying disabled: Account blocked' : undefined}
                          >
                            {isBlocked && <i className="bi bi-lock-fill me-1"></i>}
                            Apply
                          </button>
                        )}
                        {appStatus === 'pending-r1' && (
                          <button type="button" className="btn-custom btn-custom-secondary btn-sm" disabled>
                            Application Submitted
                          </button>
                        )}
                        {appStatus === 'accepted-r1' && (
                          <button type="button" className="btn-custom btn-custom-secondary btn-sm" disabled>
                            Verified · Wait for Round 2
                          </button>
                        )}
                        {appStatus === 'accepted-final' && (
                          <button
                            type="button"
                            className="btn-custom btn-custom-primary btn-sm"
                            onClick={() => {
                              setActiveTournamentId(t.id);
                              pushLanView('lobby', () => setActiveTournamentId(null));
                            }}
                          >
                            Enter Tournament
                          </button>
                        )}
                        {appStatus === 'rejected' && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled
                          >
                            Application Rejected
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : subView === 'details' && activeTournament ? (
        /* Details View */
        <div>
          <div className="tournament-tabs mb-3">
            {[
              { id: 'desc', label: 'Description' },
              { id: 'matches', label: 'Matches' },
              { id: 'schedule', label: 'Schedule' },
              { id: 'status', label: 'My Status' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`tab-item ${detailsTab === tab.id ? 'active' : ''}`}
                onClick={() => setDetailsTab(tab.id as any)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {detailsTab === 'desc' && (
            <div className="custom-card" style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>
              {activeTournament.description || 'No description provided.'}
            </div>
          )}

          {detailsTab === 'matches' && (
            <div className="custom-card">
              {matchesForActive.length === 0 ? (
                <p className="text-secondary m-0 text-center">Matches will be listed here once scheduled.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {matchesForActive.map((m) => (
                    <div
                      key={m.id}
                      className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 d-flex justify-content-between align-items-center"
                    >
                      <div>
                        <div className="fw-bold text-white small">{m.name}</div>
                        <small className="text-secondary">
                          {new Date(m.time).toLocaleString()} · Map: {m.map}
                        </small>
                      </div>
                      <button
                        type="button"
                        className="btn-custom btn-custom-accent btn-sm"
                        onClick={() => setLiveMatch(m)}
                      >
                        Point Table
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {detailsTab === 'schedule' && (
            <div className="custom-card" style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem' }}>
              {activeTournament.timeSlots || 'Schedule not announced yet.'}
            </div>
          )}

          {detailsTab === 'status' && (
            <div className="custom-card">
              {!detailsAppDetail ? (
                <p className="text-secondary m-0">You have not applied to this tournament yet.</p>
              ) : detailsAppDetail.status === 'pending-r1' ? (
                <p className="text-warning m-0">Your application is under review for Round 1.</p>
              ) : detailsAppDetail.status === 'accepted-r1' ? (
                <p className="text-info m-0">
                  Congratulations! You are selected for Round 2. Please wait for the final announcement.
                </p>
              ) : detailsAppDetail.status === 'accepted-final' ? (
                <div>
                  <p className="text-success mb-3">
                    Congratulations! You are finally selected for this LAN tournament.
                  </p>
                  <button
                    type="button"
                    className="btn-custom btn-custom-primary btn-sm"
                    onClick={() => pushLanView('lobby')}
                  >
                    Enter Tournament Lobby
                  </button>
                </div>
              ) : (
                <p className="text-danger m-0">
                  Your application was rejected. Reason:{' '}
                  <strong>{detailsAppDetail.rejectReason || 'Not specified'}</strong>
                </p>
              )}
            </div>
          )}
        </div>
      ) : subView === 'lobby' && activeTournament ? (
        /* Tournament Lobby View */
        <div className="d-flex flex-column gap-3">
          {/* Player Verification Image */}
          <div className="custom-card mb-0">
            <h4 className="section-title">Complete Your Details</h4>
            {activeUserApp?.playerImage ? (
              <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap">
                <span className="text-success small">
                  <i className="bi bi-check-circle-fill me-1"></i> Your verification image has been uploaded.
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={() => playerImgInputRef.current?.click()}
                  disabled={uploadingPlayerImg}
                >
                  Replace Image
                </button>
              </div>
            ) : (
              <div>
                <p className="text-secondary small mb-2">
                  Please upload a clear PNG/photo of yourself for the official LAN point table.
                </p>
                <button
                  type="button"
                  className="btn-custom btn-custom-secondary btn-sm"
                  onClick={() => playerImgInputRef.current?.click()}
                  disabled={uploadingPlayerImg}
                >
                  {uploadingPlayerImg ? 'Uploading...' : <><i className="bi bi-upload me-1"></i> Upload Image</>}
                </button>
              </div>
            )}
            <input
              ref={playerImgInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleUploadPlayerImage}
            />
          </div>

          {/* Team Management (Duo/Squad/Other) */}
          {activeTournament.teamType !== 'Solo' && (
            activeTournament.isLocked && !lobbyTeam ? (
              <div className="alert alert-info mb-0">
                Team creation and joining is now locked by the admin.
              </div>
            ) : lobbyTeam ? (
              <div className="custom-card mb-0">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <div className="d-flex align-items-center gap-2">
                    {lobbyTeam.logoUrl && (
                      <img
                        src={lobbyTeam.logoUrl}
                        alt={lobbyTeam.name}
                        style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'cover' }}
                      />
                    )}
                    <h4 className="section-title m-0">Your Team: {lobbyTeam.name}</h4>
                  </div>

                  {lobbyTeam.ownerId === currentUser?.uid && !activeTournament.isLocked && (
                    <button
                      type="button"
                      className="btn-custom btn-custom-secondary btn-sm"
                      onClick={() => setShowJoinRequests(true)}
                    >
                      Join Requests{' '}
                      <span className="badge bg-danger ms-1">
                        {lobbyTeam.joinRequests ? Object.keys(lobbyTeam.joinRequests).length : 0}
                      </span>
                    </button>
                  )}
                </div>

                <div className="d-flex flex-column gap-2">
                  {Object.entries(lobbyTeam.members || {}).map(([mId, member]) => (
                    <div
                      key={mId}
                      className="d-flex justify-content-between align-items-center p-2 rounded bg-dark bg-opacity-40"
                    >
                      <span className="small text-light">
                        {member.name} ({member.ign})
                        {mId === lobbyTeam.ownerId && (
                          <span className="badge bg-warning text-dark ms-2" style={{ fontSize: '0.62rem' }}>
                            Leader
                          </span>
                        )}
                      </span>
                      {lobbyTeam.ownerId === currentUser?.uid &&
                        mId !== currentUser?.uid &&
                        !activeTournament.isLocked && (
                          <button
                            type="button"
                            className="btn btn-xs btn-outline-danger py-0 px-2"
                            onClick={() => handleRemoveTeamMember(mId)}
                          >
                            Remove
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="custom-card mb-0">
                <h4 className="section-title">Team Up</h4>
                <p className="text-secondary small">
                  You are not in a team yet. Create one or join an existing team.
                </p>
                <div className="d-grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    className="btn-custom btn-custom-primary btn-sm"
                    onClick={() => setShowCreateTeam(true)}
                  >
                    Create Team
                  </button>
                  <button
                    type="button"
                    className="btn-custom btn-custom-secondary btn-sm"
                    onClick={openJoinTeamModal}
                  >
                    Join Team
                  </button>
                </div>
              </div>
            )
          )}

          {/* Scheduled LAN Matches */}
          <div className="custom-card mb-0">
            <h4 className="section-title">Tournament Matches</h4>
            {matchesForActive.length === 0 ? (
              <p className="text-secondary text-center small m-0">
                Matches will be listed here once the schedule is announced.
              </p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {matchesForActive.map((m) => (
                  <div
                    key={m.id}
                    className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 d-flex justify-content-between align-items-center gap-2"
                  >
                    <div>
                      <div className="fw-bold text-white small">{m.name}</div>
                      <small className="text-secondary">
                        {new Date(m.time).toLocaleString()} · Map: {m.map}
                      </small>
                      {m.details && <div className="small text-info">{m.details}</div>}
                    </div>
                    <button
                      type="button"
                      className="btn-custom btn-custom-accent btn-sm"
                      onClick={() => setLiveMatch(m)}
                    >
                      View Point Table
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Application Form Modal */}
      {applyTarget && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="custom-card p-4 mx-3"
            style={{ width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white fw-bold">Application — {applyTarget.name}</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => {
                  invalidateBackStep(applyStepIdRef.current);
                  popBackStep(applyStepIdRef.current, () => setApplyTarget(null));
                  applyStepIdRef.current = null;
                }}
              ></button>
            </div>

            <form onSubmit={handleSubmitApplication}>
              <h6 className="text-accent small fw-bold mb-2">Personal Details</h6>
              <div className="row g-2 mb-3">
                <div className="col-md-6">
                  <label className="form-label small">Your Real Name</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={appRealName}
                    onChange={(e) => setAppRealName(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">College Name</label>
                  <select
                    className="form-select form-select-sm"
                    value={appCollege}
                    onChange={(e) => setAppCollege(e.target.value)}
                    required
                  >
                    <option value="I.T.S Engineering">I.T.S Engineering</option>
                    <option value="Medical">Medical</option>
                    <option value="other college- Greater noida">Other College - Greater Noida</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Branch</label>
                  <select
                    className="form-select form-select-sm"
                    value={appBranch}
                    onChange={(e) => setAppBranch(e.target.value)}
                    required
                  >
                    <option>B.Tech</option>
                    <option>B.Sc</option>
                    <option>BBA</option>
                    <option>BA</option>
                    <option>Other</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Roll No.</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={appRollNo}
                    onChange={(e) => setAppRollNo(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">WhatsApp No.</label>
                  <input
                    type="tel"
                    className="form-control form-control-sm"
                    value={appWhatsapp}
                    onChange={(e) => setAppWhatsapp(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">E-Mail ID</label>
                  <input
                    type="email"
                    className="form-control form-control-sm"
                    value={appEmail}
                    onChange={(e) => setAppEmail(e.target.value)}
                    required
                  />
                </div>
              </div>

              <h6 className="text-accent small fw-bold mb-2">Game Details</h6>
              <div className="row g-2 mb-3">
                <div className="col-md-6">
                  <label className="form-label small">In-Game Name (IGN)</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={appIgn}
                    onChange={(e) => setAppIgn(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Game UID</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={appUid}
                    onChange={(e) => setAppUid(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Level</label>
                  <input
                    type="number"
                    min={1}
                    className="form-control form-control-sm"
                    value={appLevel}
                    onChange={(e) => setAppLevel(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small">Rank</label>
                  <select
                    className="form-select form-select-sm"
                    value={appRank}
                    onChange={(e) => setAppRank(e.target.value)}
                    required
                  >
                    {(GAME_RANKS[applyTarget.game] || GAME_RANKS['FREE FIRE']).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div className="col-12 mt-2">
                  <label className="form-label small d-block">Player Type</label>
                  <div className="form-check form-check-inline">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="lanPlayerType"
                      id="lanPhonePlayer"
                      checked={appPlayerType === 'Phone Player'}
                      onChange={() => setAppPlayerType('Phone Player')}
                    />
                    <label className="form-check-label small" htmlFor="lanPhonePlayer">
                      Phone Player
                    </label>
                  </div>
                  <div className="form-check form-check-inline">
                    <input
                      className="form-check-input"
                      type="radio"
                      name="lanPlayerType"
                      id="lanPcPlayer"
                      checked={appPlayerType === 'PC (Emulator) Player'}
                      onChange={() => setAppPlayerType('PC (Emulator) Player')}
                    />
                    <label className="form-check-label small" htmlFor="lanPcPlayer">
                      PC (Emulator) Player
                    </label>
                  </div>
                </div>
              </div>

              <div className="form-check mb-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="lanConsentCheck"
                  checked={appConsent}
                  onChange={(e) => setAppConsent(e.target.checked)}
                  required
                />
                <label className="form-check-label small" htmlFor="lanConsentCheck">
                  I agree to the terms and consent to the rules of the tournament.
                </label>
              </div>

              <div className="d-flex gap-2 justify-content-end">
                <button
                  type="button"
                  className="btn-custom btn-custom-secondary btn-sm"
                  onClick={() => {
                    popBackStep(applyStepIdRef.current, () => {
                      setApplyTarget(null);
                      applyStepIdRef.current = null;
                    });
                  }}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="btn-custom btn-custom-primary btn-sm"
                  disabled={submittingApp}
                >
                  {submittingApp ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Team Modal */}
      {showCreateTeam && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div className="custom-card p-4 mx-3" style={{ width: '100%', maxWidth: 420 }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white fw-bold">Create Your Team</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setShowCreateTeam(false)}
              ></button>
            </div>
            <form onSubmit={handleCreateTeam}>
              <div className="mb-3">
                <label className="form-label small">Team Name</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  required
                />
              </div>
              <div className="mb-3">
                <label className="form-label small">Team Logo</label>
                <input
                  type="file"
                  accept="image/*"
                  className="form-control form-control-sm"
                  onChange={(e) => setNewTeamLogoFile(e.target.files?.[0] || null)}
                  required
                />
              </div>
              <div className="d-flex gap-2 justify-content-end">
                <button
                  type="button"
                  className="btn-custom btn-custom-secondary btn-sm"
                  onClick={() => setShowCreateTeam(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-custom btn-custom-primary btn-sm"
                  disabled={creatingTeam}
                >
                  {creatingTeam ? 'Creating...' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Team Modal */}
      {showJoinTeam && activeTournament && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="custom-card p-4 mx-3"
            style={{ width: '100%', maxWidth: 460, maxHeight: '80vh', overflowY: 'auto' }}
          >
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white fw-bold">Join a Team</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setShowJoinTeam(false)}
              ></button>
            </div>

            {loadingTeams ? (
              <div className="text-center py-4">
                <div className="spinner-border spinner-border-sm text-warning"></div>
              </div>
            ) : availableTeams.length === 0 ? (
              <p className="text-secondary text-center small m-0">No teams have been created yet.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {availableTeams.map((tm) => {
                  const maxM = TEAM_MAX_MEMBERS[activeTournament.teamType] || 99;
                  const count = Object.keys(tm.members || {}).length;
                  const isFull = count >= maxM;
                  const alreadyRequested = Boolean(currentUser && tm.joinRequests?.[currentUser.uid]);
                  return (
                    <div
                      key={tm.teamId}
                      className="p-2 rounded bg-dark bg-opacity-50 border border-secondary border-opacity-25 d-flex justify-content-between align-items-center gap-2"
                    >
                      <div className="d-flex align-items-center gap-2">
                        {tm.logoUrl && (
                          <img
                            src={tm.logoUrl}
                            alt={tm.name}
                            style={{ width: 34, height: 34, borderRadius: 4, objectFit: 'cover' }}
                          />
                        )}
                        <div>
                          <div className="fw-bold text-white small">{tm.name}</div>
                          <small className="text-secondary">
                            Owner: {tm.ownerName} · {count}/{maxM}
                          </small>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-custom btn-custom-accent btn-sm"
                        disabled={isFull || alreadyRequested || sendingJoinId === tm.teamId}
                        onClick={() => handleSendJoinRequest(tm.teamId)}
                      >
                        {alreadyRequested ? 'Requested' : isFull ? 'Full' : 'Request'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manage Team Join Requests Modal */}
      {showJoinRequests && lobbyTeam && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div className="custom-card p-4 mx-3" style={{ width: '100%', maxWidth: 440 }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white fw-bold">Join Requests</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setShowJoinRequests(false)}
              ></button>
            </div>

            {!lobbyTeam.joinRequests || Object.keys(lobbyTeam.joinRequests).length === 0 ? (
              <p className="text-secondary text-center small m-0">No pending join requests.</p>
            ) : (
              <div className="d-flex flex-column gap-2">
                {Object.entries(lobbyTeam.joinRequests).map(([reqUid, req]) => (
                  <div
                    key={reqUid}
                    className="p-2 rounded bg-dark bg-opacity-50 d-flex justify-content-between align-items-center"
                  >
                    <div>
                      <div className="fw-bold text-white small">{req.name}</div>
                      <small className="text-secondary">IGN: {req.ign}</small>
                    </div>
                    <div className="btn-group btn-group-sm">
                      <button
                        type="button"
                        className="btn btn-success"
                        onClick={() => handleRespondJoinRequest(reqUid, 'accept')}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => handleRespondJoinRequest(reqUid, 'reject')}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Point Table Modal */}
      {liveMatch && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1065, background: 'rgba(0,0,0,0.82)', backdropFilter: 'blur(5px)' }}
        >
          <div
            className="custom-card p-4 mx-3"
            style={{ width: '100%', maxWidth: 680, maxHeight: '88vh', overflowY: 'auto' }}
          >
            <div className="d-flex justify-content-between align-items-center mb-3">
              <div>
                <h5 className="m-0 text-white fw-bold">Live Standings: {liveMatch.name}</h5>
                <small className="text-secondary">Map: {liveMatch.map}</small>
              </div>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setLiveMatch(null)}
              ></button>
            </div>

            <div className="table-responsive">
              <table className="table table-dark table-sm align-middle mb-0">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Team / Player</th>
                    <th className="text-center">Kills</th>
                    <th className="text-center">Booyah</th>
                    <th className="text-center">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(liveMatch.participants || [])
                    .map((id) => ({
                      id,
                      meta: liveParticipantMeta[id] || { name: 'Player', logoUrl: '' },
                      pts: livePoints[id] || { kills: 0, booyah: 0, total: 0, isDQ: false }
                    }))
                    .sort((a, b) => (b.pts.total || 0) - (a.pts.total || 0))
                    .map((row, idx) => (
                      <tr key={row.id} style={{ opacity: row.pts.isDQ ? 0.4 : 1 }}>
                        <td className="fw-bold">#{idx + 1}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            {row.meta.logoUrl && (
                              <img
                                src={row.meta.logoUrl}
                                alt={row.meta.name}
                                style={{ width: 28, height: 28, borderRadius: 4, objectFit: 'cover' }}
                              />
                            )}
                            <span>{row.meta.name}</span>
                            {row.pts.isDQ && <span className="badge bg-danger ms-1">DQ</span>}
                          </div>
                        </td>
                        <td className="text-center">{row.pts.kills || 0}</td>
                        <td className="text-center">{row.pts.booyah || 0}</td>
                        <td className="text-center fw-bold text-accent">{row.pts.total || 0}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LanTournaments;
