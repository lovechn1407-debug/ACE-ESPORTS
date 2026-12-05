import React, { useEffect, useRef, useState } from 'react';
import { ref, get, set, update, push, remove, onValue, runTransaction, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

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

interface LanApplication {
  tournamentId: string;
  tournamentName: string;
  userId: string;
  userName?: string;
  realName: string;
  college: string;
  branch: string;
  rollNo: string;
  whatsapp: string;
  email: string;
  ign: string;
  gameUid: string;
  level: string | number;
  rank: string;
  playerType: string;
  status: 'pending-r1' | 'accepted-r1' | 'accepted-final' | 'rejected';
  rejectReason?: string;
  submittedAt?: number;
}

interface ParticipantMeta {
  id: string;
  name: string;
  logoUrl?: string;
}

interface MatchPointRow {
  kills: number;
  booyah: number;
  total: number;
  isDQ: boolean;
}

const GAME_MAPS: Record<string, string[]> = {
  'FREE FIRE': ['Bermuda', 'Purgatory', 'Kalahari', 'Alpine', 'Nexterra'],
  'BGMI': ['Erangel', 'Miramar', 'Sanhok', 'Vikendi', 'Livik'],
  'COD': ['Standoff', 'Crash', 'Nuketown', 'Firing Range', 'Isolated']
};

const REJECT_PRESETS = [
  'Incomplete or invalid college details',
  'Minimum rank / level requirement not met',
  'Duplicate application detected',
  'Invalid In-Game UID / IGN',
  'OTHER'
];

const AdminLanTournaments: React.FC = () => {
  const [mainTab, setMainTab] = useState<'tournaments' | 'applications'>('tournaments');
  const [appSubTab, setAppSubTab] = useState<'all' | 'round2' | 'selected'>('all');
  const [filterTournamentId, setFilterTournamentId] = useState<string>('all');

  const [tournaments, setTournaments] = useState<LanTournament[]>([]);
  const [applications, setApplications] = useState<LanApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);

  // Create / Edit Tournament Modal
  const [showTourneyModal, setShowTourneyModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tName, setTName] = useState('');
  const [tGame, setTGame] = useState<'FREE FIRE' | 'BGMI' | 'COD'>('FREE FIRE');
  const [tTeamType, setTTeamType] = useState<'Solo' | 'Duo' | 'Squad' | 'Other'>('Solo');
  const [tImageUrl, setTImageUrl] = useState('');
  const [tDescription, setTDescription] = useState('');
  const [tTimeSlots, setTTimeSlots] = useState('');
  const [tFee, setTFee] = useState(0);
  const [tShowFee, setTShowFee] = useState(false);
  const [savingTourney, setSavingTourney] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const bannerUploadRef = useRef<HTMLInputElement>(null);

  // Reject Application Modal
  const [rejectTarget, setRejectTarget] = useState<LanApplication | null>(null);
  const [rejectReasonChoice, setRejectReasonChoice] = useState(REJECT_PRESETS[0]);
  const [rejectReasonOther, setRejectReasonOther] = useState('');
  const [processingApp, setProcessingApp] = useState(false);

  // Match Management Modal
  const [managingTourney, setManagingTourney] = useState<LanTournament | null>(null);
  const [matchesList, setMatchesList] = useState<LanMatch[]>([]);
  const [eligibleParticipants, setEligibleParticipants] = useState<ParticipantMeta[]>([]);
  const [mName, setMName] = useState('');
  const [mTime, setMTime] = useState('');
  const [mMap, setMMap] = useState('Bermuda');
  const [mDetails, setMDetails] = useState('');
  const [mSelectedParticipants, setMSelectedParticipants] = useState<string[]>([]);
  const [savingMatch, setSavingMatch] = useState(false);

  // Point Table Management inside Match Modal
  const [activePointMatch, setActivePointMatch] = useState<LanMatch | null>(null);
  const [pointsData, setPointsData] = useState<Record<string, MatchPointRow>>({});
  const [pointParticipantsMeta, setPointParticipantsMeta] = useState<Record<string, ParticipantMeta>>({});

  // Subscribe to LAN Tournaments
  useEffect(() => {
    const lanRef = ref(db, 'lanTournaments');
    const unsub = onValue(lanRef, (snap) => {
      if (snap.exists()) {
        const list: LanTournament[] = Object.entries(snap.val()).map(([id, val]: any) => ({
          id,
          ...val
        }));
        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setTournaments(list);
      } else {
        setTournaments([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to LAN Applications
  useEffect(() => {
    const appsRef = ref(db, 'lanApplications');
    const unsub = onValue(appsRef, (snap) => {
      if (!snap.exists()) {
        setApplications([]);
        return;
      }
      const data = snap.val();
      const list: LanApplication[] = [];
      Object.entries(data).forEach(([tId, userMap]: [string, any]) => {
        if (!userMap || typeof userMap !== 'object') return;
        const tourneyName = tournaments.find(t => t.id === tId)?.name || tId;
        Object.entries(userMap).forEach(([uId, appVal]: [string, any]) => {
          if (appVal && typeof appVal === 'object') {
            list.push({
              tournamentId: tId,
              tournamentName: tourneyName,
              userId: uId,
              ...appVal
            });
          }
        });
      });
      list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      setApplications(list);
    });
    return () => unsub();
  }, [tournaments]);

  // Subscribe to matches when managing a tournament
  useEffect(() => {
    if (!managingTourney) {
      setMatchesList([]);
      setEligibleParticipants([]);
      return;
    }

    const matchesRef = ref(db, `lanTournaments/${managingTourney.id}/matches`);
    const unsubMatches = onValue(matchesRef, (snap) => {
      if (snap.exists()) {
        const list: LanMatch[] = Object.entries(snap.val()).map(([id, val]: any) => ({
          id,
          ...val
        }));
        list.sort((a, b) => (a.time || 0) - (b.time || 0));
        setMatchesList(list);
      } else {
        setMatchesList([]);
      }
    });

    // Load eligible participants (accepted-final solo players or teams)
    const loadEligible = async () => {
      try {
        if (managingTourney.teamType === 'Solo') {
          const appsSnap = await get(ref(db, `lanApplications/${managingTourney.id}`));
          if (appsSnap.exists()) {
            const list: ParticipantMeta[] = [];
            Object.entries(appsSnap.val()).forEach(([uid, val]: [string, any]) => {
              if (val?.status === 'accepted-final') {
                list.push({
                  id: uid,
                  name: `${val.realName || val.userName || 'Player'} (${val.ign || 'N/A'})`,
                  logoUrl: val.playerImage || ''
                });
              }
            });
            setEligibleParticipants(list);
          } else {
            setEligibleParticipants([]);
          }
        } else {
          const teamsSnap = await get(ref(db, `lanTeams/${managingTourney.id}`));
          if (teamsSnap.exists()) {
            const list: ParticipantMeta[] = Object.entries(teamsSnap.val()).map(([tid, val]: [string, any]) => ({
              id: tid,
              name: val.name || 'Unnamed Team',
              logoUrl: val.logoUrl || ''
            }));
            setEligibleParticipants(list);
          } else {
            setEligibleParticipants([]);
          }
        }
      } catch (err) {
        console.error('Failed to load LAN participants:', err);
      }
    };

    loadEligible();

    return () => {
      unsubMatches();
    };
  }, [managingTourney]);

  // Subscribe to points table for activePointMatch
  useEffect(() => {
    if (!activePointMatch || !managingTourney) {
      setPointsData({});
      setPointParticipantsMeta({});
      return;
    }

    const loadParticipantDetails = async () => {
      const pIds = activePointMatch.participants || [];
      const entries = await Promise.all(
        pIds.map(async (pId) => {
          const path =
            managingTourney.teamType === 'Solo'
              ? `lanApplications/${managingTourney.id}/${pId}`
              : `lanTeams/${managingTourney.id}/${pId}`;
          const snap = await get(ref(db, path));
          if (snap.exists()) {
            const val = snap.val();
            return [
              pId,
              {
                id: pId,
                name: val.name || val.realName || 'Unknown',
                logoUrl: val.logoUrl || val.playerImage || ''
              }
            ] as [string, ParticipantMeta];
          }
          return [pId, { id: pId, name: 'Unknown', logoUrl: '' }] as [string, ParticipantMeta];
        })
      );
      setPointParticipantsMeta(Object.fromEntries(entries));
    };

    loadParticipantDetails();

    const pointsRef = ref(db, `lanPoints/${activePointMatch.id}`);
    const unsubPoints = onValue(pointsRef, (snap) => {
      setPointsData(snap.exists() ? snap.val() : {});
    });

    return () => unsubPoints();
  }, [activePointMatch, managingTourney]);

  const showBanner = (text: string, type: 'success' | 'danger' | 'warning') => {
    setStatusBanner({ text, type });
    setTimeout(() => setStatusBanner((prev) => (prev?.text === text ? null : prev)), 4000);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setTName('');
    setTGame('FREE FIRE');
    setTTeamType('Solo');
    setTImageUrl('');
    setTDescription('');
    setTTimeSlots('');
    setTFee(0);
    setTShowFee(false);
    setShowTourneyModal(true);
  };

  const openEditModal = (t: LanTournament) => {
    setEditingId(t.id);
    setTName(t.name || '');
    setTGame(t.game || 'FREE FIRE');
    setTTeamType(t.teamType || 'Solo');
    setTImageUrl(t.imageUrl || '');
    setTDescription(t.description || '');
    setTTimeSlots(t.timeSlots || '');
    setTFee(t.fee ?? 0);
    setTShowFee(Boolean(t.showFee));
    setShowTourneyModal(true);
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
        method: 'POST',
        body: formData
      });
      const data = await resp.json();
      if (!data.success) throw new Error(data.error?.message || 'Upload failed');
      setTImageUrl(data.data.url);
    } catch (err: any) {
      alert('Banner upload failed: ' + err.message);
    } finally {
      setUploadingBanner(false);
      if (bannerUploadRef.current) bannerUploadRef.current.value = '';
    }
  };

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) {
      alert('Tournament Name is required.');
      return;
    }

    setSavingTourney(true);
    try {
      const existing = editingId ? tournaments.find(t => t.id === editingId) : null;
      const payload: Record<string, any> = {
        name: tName.trim(),
        game: tGame,
        teamType: tTeamType,
        imageUrl: tImageUrl.trim(),
        description: tDescription.trim(),
        timeSlots: tTimeSlots.trim(),
        fee: Number(tFee) || 0,
        showFee: tShowFee,
        isLocked: existing ? Boolean(existing.isLocked) : false,
        isCompleted: existing ? Boolean(existing.isCompleted) : false,
        updatedAt: serverTimestamp()
      };

      if (editingId) {
        await update(ref(db, `lanTournaments/${editingId}`), payload);
      } else {
        payload.createdAt = serverTimestamp();
        await push(ref(db, 'lanTournaments'), payload);
      }

      setShowTourneyModal(false);
      showBanner('LAN tournament saved successfully!', 'success');
    } catch (err: any) {
      alert('Failed to save tournament: ' + err.message);
    } finally {
      setSavingTourney(false);
    }
  };

  const handleToggleLock = async (t: LanTournament) => {
    try {
      await update(ref(db, `lanTournaments/${t.id}`), { isLocked: !t.isLocked });
      showBanner(
        !t.isLocked ? `Team formation locked for "${t.name}".` : `Team formation unlocked for "${t.name}".`,
        'success'
      );
    } catch (err: any) {
      showBanner('Error: ' + err.message, 'danger');
    }
  };

  const handleToggleComplete = async (t: LanTournament) => {
    try {
      await update(ref(db, `lanTournaments/${t.id}`), { isCompleted: !t.isCompleted });
      showBanner(
        !t.isCompleted ? `"${t.name}" marked as completed.` : `"${t.name}" re-opened as active.`,
        'success'
      );
    } catch (err: any) {
      showBanner('Error: ' + err.message, 'danger');
    }
  };

  const handleDeleteTournament = async (t: LanTournament) => {
    if (!confirm(`Delete LAN tournament "${t.name}"? This cannot be undone.`)) return;
    try {
      await remove(ref(db, `lanTournaments/${t.id}`));
      showBanner('Tournament deleted.', 'success');
    } catch (err: any) {
      showBanner('Delete failed: ' + err.message, 'danger');
    }
  };

  const handleUpdateApplicationStatus = async (
    app: LanApplication,
    newStatus: LanApplication['status'],
    rejectReason?: string
  ) => {
    setProcessingApp(true);
    try {
      const updates: Record<string, any> = {};
      updates[`lanApplications/${app.tournamentId}/${app.userId}/status`] = newStatus;
      updates[`users/${app.userId}/lanApplications/${app.tournamentId}/status`] = newStatus;
      if (rejectReason) {
        updates[`lanApplications/${app.tournamentId}/${app.userId}/rejectReason`] = rejectReason;
        updates[`users/${app.userId}/lanApplications/${app.tournamentId}/rejectReason`] = rejectReason;
      }
      await update(ref(db), updates);
      showBanner('Application status updated!', 'success');
    } catch (err: any) {
      showBanner('Failed to update status: ' + err.message, 'danger');
    } finally {
      setProcessingApp(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason =
      rejectReasonChoice === 'OTHER' ? rejectReasonOther.trim() : rejectReasonChoice;
    if (!reason) {
      alert('Please specify a rejection reason.');
      return;
    }
    await handleUpdateApplicationStatus(rejectTarget, 'rejected', reason);
    setRejectTarget(null);
    setRejectReasonOther('');
  };

  const openManageMatches = (t: LanTournament) => {
    setManagingTourney(t);
    setActivePointMatch(null);
    setMName('');
    setMTime('');
    setMMap((GAME_MAPS[t.game] || GAME_MAPS['FREE FIRE'])[0]);
    setMDetails('');
    setMSelectedParticipants([]);
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingTourney) return;
    const timestamp = mTime ? new Date(mTime).getTime() : 0;
    if (!mName.trim() || !timestamp || mSelectedParticipants.length === 0) {
      alert('Match Name, Date/Time, and at least one Participant are required.');
      return;
    }

    setSavingMatch(true);
    try {
      await push(ref(db, `lanTournaments/${managingTourney.id}/matches`), {
        name: mName.trim(),
        time: timestamp,
        map: mMap,
        details: mDetails.trim(),
        participants: mSelectedParticipants,
        createdAt: serverTimestamp()
      });
      setMName('');
      setMTime('');
      setMDetails('');
      setMSelectedParticipants([]);
    } catch (err: any) {
      alert('Failed to create match: ' + err.message);
    } finally {
      setSavingMatch(false);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    if (!managingTourney || !confirm('Delete this LAN match?')) return;
    try {
      await remove(ref(db, `lanTournaments/${managingTourney.id}/matches/${matchId}`));
      if (activePointMatch?.id === matchId) setActivePointMatch(null);
    } catch (err: any) {
      alert('Failed to delete match: ' + err.message);
    }
  };

  const handleUpdateMatchPoints = async (
    matchId: string,
    participantId: string,
    killDelta: number,
    booyahDelta: number,
    customPointDelta: number,
    reason: string
  ) => {
    const pointsRef = ref(db, `lanPoints/${matchId}/${participantId}`);
    try {
      await runTransaction(pointsRef, (curr: any) => {
        const next: MatchPointRow = curr || { kills: 0, booyah: 0, total: 0, isDQ: false };
        next.kills = Math.max(0, (next.kills || 0) + killDelta);
        next.booyah = Math.max(0, (next.booyah || 0) + booyahDelta);
        next.total = (next.total || 0) + killDelta + customPointDelta;
        return next;
      });
      await push(ref(db, `lanLogs/${matchId}`), {
        participantId,
        reason,
        change: `Kills: ${killDelta}, Booyah: ${booyahDelta}, Pts: ${customPointDelta}`,
        timestamp: serverTimestamp()
      });
    } catch (err: any) {
      alert('Point update failed: ' + err.message);
    }
  };

  const handleToggleDQ = async (matchId: string, participantId: string, currentDQ: boolean) => {
    if (!confirm(`Are you sure you want to ${currentDQ ? 're-instate' : 'disqualify'} this participant?`)) return;
    try {
      await set(ref(db, `lanPoints/${matchId}/${participantId}/isDQ`), !currentDQ);
    } catch (err: any) {
      alert('Failed to update DQ status: ' + err.message);
    }
  };

  const pendingR1Count = applications.filter(a => a.status === 'pending-r1').length;

  const filteredApplications = applications.filter(a => {
    if (filterTournamentId !== 'all' && a.tournamentId !== filterTournamentId) return false;
    if (appSubTab === 'round2') return a.status === 'accepted-r1';
    if (appSubTab === 'selected') return a.status === 'accepted-final';
    return true;
  });

  return (
    <div className="admin-lan-tournaments text-start">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h2 className="m-0 text-white fw-bold d-flex align-items-center gap-2">
            <i className="bi bi-person-video3 text-warning"></i> Official LAN Tournaments
          </h2>
          <p className="text-secondary small m-0 mt-1">
            Create offline/college LAN events, review multi-round player applications, and run live match point tables.
          </p>
        </div>
        <button type="button" className="btn btn-success btn-sm fw-bold px-3" onClick={openCreateModal}>
          <i className="bi bi-plus-circle me-1"></i> Create Tournament
        </button>
      </div>

      {statusBanner && (
        <div className={`alert alert-${statusBanner.type} py-2 small`} role="alert">
          {statusBanner.text}
        </div>
      )}

      {/* Main Tabs: Tournaments vs Applications */}
      <ul className="nav nav-tabs border-secondary border-opacity-25 mb-3">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${mainTab === 'tournaments' ? 'active bg-dark text-warning border-secondary border-bottom-0 fw-bold' : 'text-secondary'}`}
            onClick={() => setMainTab('tournaments')}
          >
            <i className="bi bi-trophy-fill me-1"></i> Tournaments ({tournaments.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link d-flex align-items-center gap-2 ${mainTab === 'applications' ? 'active bg-dark text-warning border-secondary border-bottom-0 fw-bold' : 'text-secondary'}`}
            onClick={() => setMainTab('applications')}
          >
            <span><i className="bi bi-file-earmark-person-fill me-1"></i> Applications</span>
            {pendingR1Count > 0 && (
              <span className="badge bg-warning text-dark rounded-pill">{pendingR1Count}</span>
            )}
          </button>
        </li>
      </ul>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-warning" role="status"></div>
        </div>
      ) : mainTab === 'tournaments' ? (
        <div className="card custom-card p-0 overflow-hidden">
          {tournaments.length === 0 ? (
            <div className="p-5 text-center text-secondary">
              <i className="bi bi-person-video3 display-5 d-block mb-2 opacity-50"></i>
              No official LAN tournaments created yet. Click <strong>Create Tournament</strong> to launch one.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-dark table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Tournament</th>
                    <th>Game</th>
                    <th>Team Type</th>
                    <th>Fee</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tournaments.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          {t.imageUrl && (
                            <img
                              src={t.imageUrl}
                              alt={t.name}
                              style={{ width: 44, height: 28, objectFit: 'cover', borderRadius: 4 }}
                            />
                          )}
                          <div>
                            <div className="fw-bold text-white">{t.name}</div>
                            <small className="text-secondary">
                              {t.matches ? Object.keys(t.matches).length : 0} matches
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>{t.game}</td>
                      <td>{t.teamType}</td>
                      <td>{t.showFee && t.fee > 0 ? `₹${t.fee}` : 'Free'}</td>
                      <td>
                        {t.isCompleted ? (
                          <span className="badge bg-secondary">Completed</span>
                        ) : t.isLocked ? (
                          <span className="badge bg-danger">Locked</span>
                        ) : (
                          <span className="badge bg-success">Active</span>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button
                            type="button"
                            className="btn btn-info"
                            onClick={() => openManageMatches(t)}
                            title="Manage Matches & Points"
                          >
                            <i className="bi bi-diagram-3-fill me-1"></i>Matches
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => openEditModal(t)}
                            title="Edit Tournament"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            type="button"
                            className={`btn ${t.isLocked ? 'btn-success' : 'btn-warning'}`}
                            onClick={() => handleToggleLock(t)}
                            title={t.isLocked ? 'Unlock Teams' : 'Lock Teams'}
                          >
                            <i className={`bi ${t.isLocked ? 'bi-unlock-fill' : 'bi-lock-fill'}`}></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-light"
                            onClick={() => handleToggleComplete(t)}
                            title={t.isCompleted ? 'Re-open' : 'Mark Completed'}
                          >
                            <i className={`bi ${t.isCompleted ? 'bi-arrow-counterclockwise' : 'bi-check2-circle'}`}></i>
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger"
                            onClick={() => handleDeleteTournament(t)}
                            title="Delete Tournament"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Applications Tab */
        <div className="card custom-card p-0 overflow-hidden">
          <div className="p-3 border-bottom border-secondary border-opacity-25 d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="btn-group btn-group-sm">
              <button
                type="button"
                className={`btn ${appSubTab === 'all' ? 'btn-warning text-dark fw-bold' : 'btn-outline-secondary text-light'}`}
                onClick={() => setAppSubTab('all')}
              >
                All Applications
              </button>
              <button
                type="button"
                className={`btn ${appSubTab === 'round2' ? 'btn-info text-dark fw-bold' : 'btn-outline-secondary text-light'}`}
                onClick={() => setAppSubTab('round2')}
              >
                Round 2 Candidates
              </button>
              <button
                type="button"
                className={`btn ${appSubTab === 'selected' ? 'btn-success fw-bold' : 'btn-outline-secondary text-light'}`}
                onClick={() => setAppSubTab('selected')}
              >
                Final Selected
              </button>
            </div>

            <select
              className="form-select form-select-sm bg-dark text-white border-secondary"
              style={{ maxWidth: 240 }}
              value={filterTournamentId}
              onChange={(e) => setFilterTournamentId(e.target.value)}
            >
              <option value="all">All LAN Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="table-responsive">
            <table className="table table-dark table-hover align-middle mb-0 small">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Tournament</th>
                  <th>College Details</th>
                  <th>Game Details</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredApplications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center text-secondary py-4">
                      No applications in this category.
                    </td>
                  </tr>
                ) : (
                  filteredApplications.map((app) => (
                    <tr key={`${app.tournamentId}_${app.userId}`}>
                      <td>
                        <div className="fw-bold text-white">{app.realName}</div>
                        <small className="text-secondary d-block">@{app.userName || app.userId}</small>
                        <small className="text-info d-block">{app.whatsapp} · {app.email}</small>
                      </td>
                      <td>{app.tournamentName}</td>
                      <td>
                        <div className="text-white">{app.college}</div>
                        <small className="text-secondary">{app.branch} · Roll: {app.rollNo}</small>
                      </td>
                      <td>
                        <div className="text-warning fw-semibold">{app.ign} ({app.gameUid})</div>
                        <small className="text-secondary">
                          Lvl {app.level} · {app.rank} · {app.playerType}
                        </small>
                      </td>
                      <td>
                        {app.status === 'pending-r1' && <span className="badge bg-warning text-dark">Pending R1</span>}
                        {app.status === 'accepted-r1' && <span className="badge bg-info text-dark">Accepted R1</span>}
                        {app.status === 'accepted-final' && <span className="badge bg-success">Final Selected</span>}
                        {app.status === 'rejected' && (
                          <span className="badge bg-danger" title={app.rejectReason || ''}>
                            Rejected
                          </span>
                        )}
                      </td>
                      <td className="text-end">
                        {app.status === 'pending-r1' && (
                          <div className="btn-group btn-group-sm">
                            <button
                              type="button"
                              className="btn btn-success"
                              disabled={processingApp}
                              onClick={() => {
                                if (confirm(`Accept ${app.realName} for Round 2?`)) {
                                  handleUpdateApplicationStatus(app, 'accepted-r1');
                                }
                              }}
                            >
                              Accept R2
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={processingApp}
                              onClick={() => {
                                setRejectTarget(app);
                                setRejectReasonChoice(REJECT_PRESETS[0]);
                                setRejectReasonOther('');
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                        {app.status === 'accepted-r1' && (
                          <div className="btn-group btn-group-sm">
                            <button
                              type="button"
                              className="btn btn-success"
                              disabled={processingApp}
                              onClick={() => {
                                if (confirm(`Confirm Final Selection for ${app.realName}?`)) {
                                  handleUpdateApplicationStatus(app, 'accepted-final');
                                }
                              }}
                            >
                              Select Final
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={processingApp}
                              onClick={() => {
                                setRejectTarget(app);
                                setRejectReasonChoice(REJECT_PRESETS[0]);
                                setRejectReasonOther('');
                              }}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                        {(app.status === 'accepted-final' || app.status === 'rejected') && (
                          <span className="text-secondary small">
                            {app.status === 'rejected' && app.rejectReason ? app.rejectReason : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit LAN Tournament Modal */}
      {showTourneyModal && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1055, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="custom-card p-4 mx-3"
            style={{ width: '100%', maxWidth: 680, maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white fw-bold">
                {editingId ? 'Edit Official Tournament' : 'Create Official Tournament'}
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setShowTourneyModal(false)}
              ></button>
            </div>

            <form onSubmit={handleSaveTournament}>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">Tournament Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={tName}
                    onChange={(e) => setTName(e.target.value)}
                    required
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label">Game</label>
                  <select
                    className="form-select"
                    value={tGame}
                    onChange={(e) => setTGame(e.target.value as any)}
                  >
                    <option value="FREE FIRE">FREE FIRE</option>
                    <option value="BGMI">BGMI</option>
                    <option value="COD">COD</option>
                  </select>
                </div>
                <div className="col-md-3">
                  <label className="form-label">Team Type</label>
                  <select
                    className="form-select"
                    value={tTeamType}
                    onChange={(e) => setTTeamType(e.target.value as any)}
                  >
                    <option value="Solo">Solo</option>
                    <option value="Duo">Duo</option>
                    <option value="Squad">Squad</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="col-12">
                  <label className="form-label">Tournament Banner Image URL (or Upload)</label>
                  <div className="d-flex gap-2">
                    <input
                      type="url"
                      className="form-control"
                      value={tImageUrl}
                      onChange={(e) => setTImageUrl(e.target.value)}
                      placeholder="https://example.com/banner.jpg"
                    />
                    <button
                      type="button"
                      className="btn btn-outline-warning btn-sm text-nowrap"
                      onClick={() => bannerUploadRef.current?.click()}
                      disabled={uploadingBanner}
                    >
                      {uploadingBanner ? 'Uploading...' : 'Upload'}
                    </button>
                    <input
                      ref={bannerUploadRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleUploadBanner}
                    />
                  </div>
                </div>

                <div className="col-12">
                  <label className="form-label">Tournament Description &amp; Rules</label>
                  <textarea
                    className="form-control"
                    rows={4}
                    value={tDescription}
                    onChange={(e) => setTDescription(e.target.value)}
                  />
                </div>

                <div className="col-12">
                  <label className="form-label">Time Slots / Schedule</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="e.g., Round 1: 2:00 PM - 4:00 PM"
                    value={tTimeSlots}
                    onChange={(e) => setTTimeSlots(e.target.value)}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Tournament Fee (₹)</label>
                  <input
                    type="number"
                    className="form-control"
                    min={0}
                    value={tFee}
                    onChange={(e) => setTFee(Number(e.target.value))}
                  />
                </div>

                <div className="col-md-6 d-flex align-items-end pb-2">
                  <div className="form-check form-switch">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      role="switch"
                      id="lanFeeToggle"
                      checked={tShowFee}
                      onChange={(e) => setTShowFee(e.target.checked)}
                    />
                    <label className="form-check-label text-light" htmlFor="lanFeeToggle">
                      Show Fee to Users?
                    </label>
                  </div>
                </div>
              </div>

              <div className="d-flex justify-content-end gap-2 mt-4">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowTourneyModal(false)}
                >
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingTourney}>
                  {savingTourney ? 'Saving...' : 'Save Tournament'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Application Modal */}
      {rejectTarget && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1060, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(4px)' }}
        >
          <div className="custom-card p-4 mx-3" style={{ width: '100%', maxWidth: 440 }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="m-0 text-white">Reject Application</h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                onClick={() => setRejectTarget(null)}
              ></button>
            </div>
            <p className="small text-secondary mb-3">
              Rejecting <strong className="text-white">{rejectTarget.realName}</strong> ({rejectTarget.ign})
            </p>
            <form onSubmit={handleConfirmReject}>
              <div className="mb-3">
                <label className="form-label">Rejection Reason</label>
                <select
                  className="form-select"
                  value={rejectReasonChoice}
                  onChange={(e) => setRejectReasonChoice(e.target.value)}
                >
                  {REJECT_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r === 'OTHER' ? 'Other (Specify below)' : r}
                    </option>
                  ))}
                </select>
              </div>
              {rejectReasonChoice === 'OTHER' && (
                <div className="mb-3">
                  <label className="form-label">Specify Reason</label>
                  <input
                    type="text"
                    className="form-control"
                    value={rejectReasonOther}
                    onChange={(e) => setRejectReasonOther(e.target.value)}
                    required
                  />
                </div>
              )}
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger btn-sm" disabled={processingApp}>
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Match Management & Live Point Table Modal */}
      {managingTourney && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ zIndex: 1055, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="custom-card p-4 mx-3"
            style={{ width: '100%', maxWidth: 920, maxHeight: '92vh', overflowY: 'auto' }}
          >
            <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom border-secondary border-opacity-25">
              <div>
                <h5 className="m-0 text-white fw-bold">
                  {activePointMatch
                    ? `Point Table: ${activePointMatch.name}`
                    : `Manage Matches — ${managingTourney.name}`}
                </h5>
                <small className="text-secondary">
                  {managingTourney.game} · {managingTourney.teamType}
                </small>
              </div>
              <div className="d-flex gap-2">
                {activePointMatch && (
                  <button
                    type="button"
                    className="btn btn-outline-light btn-sm"
                    onClick={() => setActivePointMatch(null)}
                  >
                    <i className="bi bi-arrow-left me-1"></i>Back to Matches
                  </button>
                )}
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setManagingTourney(null)}
                ></button>
              </div>
            </div>

            {activePointMatch ? (
              /* Live Point Table Editor */
              <div className="table-responsive">
                <table className="table table-dark table-sm table-hover align-middle">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Team / Player</th>
                      <th className="text-center">Kills</th>
                      <th className="text-center">Booyah</th>
                      <th className="text-center">Total Pts</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activePointMatch.participants || [])
                      .map((id) => ({
                        id,
                        meta: pointParticipantsMeta[id] || { id, name: id },
                        pts: pointsData[id] || { kills: 0, booyah: 0, total: 0, isDQ: false }
                      }))
                      .sort((a, b) => (b.pts.total || 0) - (a.pts.total || 0))
                      .map((row, idx) => (
                        <tr key={row.id} className={row.pts.isDQ ? 'table-danger opacity-50' : ''}>
                          <td className="fw-bold fs-6">#{idx + 1}</td>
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
                            </div>
                          </td>
                          <td className="text-center">{row.pts.kills || 0}</td>
                          <td className="text-center">{row.pts.booyah || 0}</td>
                          <td className="text-center fw-bold text-warning fs-6">{row.pts.total || 0}</td>
                          <td className="text-end">
                            <div className="btn-group btn-group-sm">
                              <button
                                type="button"
                                className="btn btn-outline-success"
                                onClick={() =>
                                  handleUpdateMatchPoints(activePointMatch.id, row.id, 1, 0, 0, '+1 Kill')
                                }
                                title="+1 Kill"
                              >
                                +1K
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-warning"
                                onClick={() =>
                                  handleUpdateMatchPoints(activePointMatch.id, row.id, -1, 0, 0, '-1 Kill')
                                }
                                title="-1 Kill"
                              >
                                -1K
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-info"
                                onClick={() =>
                                  handleUpdateMatchPoints(activePointMatch.id, row.id, 0, 1, 10, 'Booyah (+10)')
                                }
                                title="+1 Booyah (+10 pts)"
                              >
                                +Booyah
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-secondary"
                                onClick={() => {
                                  const deltaStr = prompt(`Enter points adjustment for ${row.meta.name} (e.g. 5 or -3):`);
                                  if (!deltaStr) return;
                                  const delta = Number(deltaStr);
                                  if (!Number.isNaN(delta)) {
                                    handleUpdateMatchPoints(activePointMatch.id, row.id, 0, 0, delta, 'Manual adjust');
                                  }
                                }}
                                title="Adjust Points"
                              >
                                ±Pts
                              </button>
                              <button
                                type="button"
                                className={`btn ${row.pts.isDQ ? 'btn-success' : 'btn-outline-danger'}`}
                                onClick={() => handleToggleDQ(activePointMatch.id, row.id, Boolean(row.pts.isDQ))}
                              >
                                {row.pts.isDQ ? 'Re-instate' : 'DQ'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Matches List + Create Match Form */
              <div className="row g-4">
                <div className="col-lg-6">
                  <h6 className="text-warning fw-bold mb-3">Scheduled Matches ({matchesList.length})</h6>
                  {matchesList.length === 0 ? (
                    <p className="text-secondary small">No matches created for this tournament yet.</p>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      {matchesList.map((m) => (
                        <div
                          key={m.id}
                          className="p-3 rounded-3 bg-dark border border-secondary border-opacity-25 d-flex justify-content-between align-items-center gap-2"
                        >
                          <div>
                            <div className="fw-bold text-white">{m.name}</div>
                            <small className="text-secondary d-block">
                              {new Date(m.time).toLocaleString()} · Map: {m.map}
                            </small>
                            <small className="text-info">
                              {m.participants?.length || 0} participants
                            </small>
                          </div>
                          <div className="d-flex gap-1">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setActivePointMatch(m)}
                            >
                              <i className="bi bi-table me-1"></i>Points
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => handleDeleteMatch(m.id)}
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="col-lg-6">
                  <h6 className="text-warning fw-bold mb-3">Create New Match</h6>
                  <form onSubmit={handleCreateMatch} className="d-flex flex-column gap-2">
                    <div>
                      <label className="form-label small">Match Name</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., Qualifier Match 1"
                        value={mName}
                        onChange={(e) => setMName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="row g-2">
                      <div className="col-7">
                        <label className="form-label small">Match Time</label>
                        <input
                          type="datetime-local"
                          className="form-control form-control-sm"
                          value={mTime}
                          onChange={(e) => setMTime(e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-5">
                        <label className="form-label small">Map</label>
                        <select
                          className="form-select form-select-sm"
                          value={mMap}
                          onChange={(e) => setMMap(e.target.value)}
                        >
                          {(GAME_MAPS[managingTourney.game] || GAME_MAPS['FREE FIRE']).map((mp) => (
                            <option key={mp} value={mp}>{mp}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="form-label small">Room / Match Details (Optional)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="e.g., Stage A - Lobby 1"
                        value={mDetails}
                        onChange={(e) => setMDetails(e.target.value)}
                      />
                    </div>
                    <div>
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <label className="form-label small m-0">
                          Participants ({mSelectedParticipants.length} selected)
                        </label>
                        {eligibleParticipants.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-warning text-decoration-none"
                            onClick={() =>
                              setMSelectedParticipants(
                                mSelectedParticipants.length === eligibleParticipants.length
                                  ? []
                                  : eligibleParticipants.map((p) => p.id)
                              )
                            }
                          >
                            {mSelectedParticipants.length === eligibleParticipants.length ? 'Clear All' : 'Select All'}
                          </button>
                        )}
                      </div>
                      <div
                        className="p-2 rounded bg-dark border border-secondary border-opacity-25"
                        style={{ maxHeight: 150, overflowY: 'auto' }}
                      >
                        {eligibleParticipants.length === 0 ? (
                          <small className="text-secondary d-block text-center py-2">
                            {managingTourney.teamType === 'Solo'
                              ? 'No Final Selected solo players yet.'
                              : 'No teams formed in this tournament yet.'}
                          </small>
                        ) : (
                          eligibleParticipants.map((p) => (
                            <label key={p.id} className="d-flex align-items-center gap-2 py-1 px-1 small text-light" style={{ cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                className="form-check-input m-0"
                                checked={mSelectedParticipants.includes(p.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setMSelectedParticipants((prev) => [...prev, p.id]);
                                  } else {
                                    setMSelectedParticipants((prev) => prev.filter((x) => x !== p.id));
                                  }
                                }}
                              />
                              <span>{p.name}</span>
                            </label>
                          ))
                        )}
                      </div>
                    </div>

                    <button type="submit" className="btn btn-success btn-sm mt-2 fw-bold" disabled={savingMatch}>
                      {savingMatch ? 'Creating...' : 'Create Match'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminLanTournaments;
