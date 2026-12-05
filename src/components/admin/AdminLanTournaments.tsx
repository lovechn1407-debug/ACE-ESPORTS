import React, { useEffect, useRef, useState } from 'react';
import {
  ref,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  runTransaction,
  serverTimestamp,
} from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  Skeleton,
  Spinner,
  Switch,
  Table,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Lock,
  Network,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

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
  BGMI: ['Erangel', 'Miramar', 'Sanhok', 'Vikendi', 'Livik'],
  COD: ['Standoff', 'Crash', 'Nuketown', 'Firing Range', 'Isolated'],
};

const REJECT_PRESETS = [
  'Incomplete or invalid college details',
  'Minimum rank / level requirement not met',
  'Duplicate application detected',
  'Invalid In-Game UID / IGN',
  'OTHER',
];

const AdminLanTournaments: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('lanTournaments', 'create');
  const canEdit = canControl('lanTournaments', 'edit');
  const canDelete = canControl('lanTournaments', 'delete');
  const canApplications = canControl('lanTournaments', 'applications');
  const canManageMatches = canControl('lanTournaments', 'manageMatches');
  const canScorePoints = canControl('lanTournaments', 'scorePoints');

  const [mainTab, setMainTab] = useState<'tournaments' | 'applications'>('tournaments');
  const [appSubTab, setAppSubTab] = useState<'all' | 'round2' | 'selected'>('all');
  const [filterTournamentId, setFilterTournamentId] = useState<string>('all');

  const [tournaments, setTournaments] = useState<LanTournament[]>([]);
  const [applications, setApplications] = useState<LanApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<{
    text: string;
    type: 'success' | 'danger' | 'warning';
  } | null>(null);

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

  const [rejectTarget, setRejectTarget] = useState<LanApplication | null>(null);
  const [rejectReasonChoice, setRejectReasonChoice] = useState(REJECT_PRESETS[0]);
  const [rejectReasonOther, setRejectReasonOther] = useState('');
  const [processingApp, setProcessingApp] = useState(false);

  const [managingTourney, setManagingTourney] = useState<LanTournament | null>(null);
  const [matchesList, setMatchesList] = useState<LanMatch[]>([]);
  const [eligibleParticipants, setEligibleParticipants] = useState<ParticipantMeta[]>([]);
  const [mName, setMName] = useState('');
  const [mTime, setMTime] = useState('');
  const [mMap, setMMap] = useState('Bermuda');
  const [mDetails, setMDetails] = useState('');
  const [mSelectedParticipants, setMSelectedParticipants] = useState<string[]>([]);
  const [savingMatch, setSavingMatch] = useState(false);

  const [activePointMatch, setActivePointMatch] = useState<LanMatch | null>(null);
  const [pointsData, setPointsData] = useState<Record<string, MatchPointRow>>({});
  const [pointParticipantsMeta, setPointParticipantsMeta] = useState<
    Record<string, ParticipantMeta>
  >({});

  useEffect(() => {
    const lanRef = ref(db, 'lanTournaments');
    const unsub = onValue(lanRef, (snap) => {
      if (snap.exists()) {
        const list: LanTournament[] = Object.entries(snap.val()).map(([id, val]: any) => ({
          id,
          ...val,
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
        const tourneyName = tournaments.find((t) => t.id === tId)?.name || tId;
        Object.entries(userMap).forEach(([uId, appVal]: [string, any]) => {
          if (appVal && typeof appVal === 'object') {
            list.push({
              tournamentId: tId,
              tournamentName: tourneyName,
              userId: uId,
              ...appVal,
            });
          }
        });
      });
      list.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
      setApplications(list);
    });
    return () => unsub();
  }, [tournaments]);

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
          ...val,
        }));
        list.sort((a, b) => (a.time || 0) - (b.time || 0));
        setMatchesList(list);
      } else {
        setMatchesList([]);
      }
    });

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
                  logoUrl: val.playerImage || '',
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
            const list: ParticipantMeta[] = Object.entries(teamsSnap.val()).map(
              ([tid, val]: [string, any]) => ({
                id: tid,
                name: val.name || 'Unnamed Team',
                logoUrl: val.logoUrl || '',
              })
            );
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
                logoUrl: val.logoUrl || val.playerImage || '',
              },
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
    if (!canCreate) return;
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
    if (!canEdit) return;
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
        body: formData,
      });
      const data = await resp.json();
      if (!data.success) throw new Error(data.error?.message || 'Upload failed');
      setTImageUrl(data.data.url);
    } catch (err: any) {
      showBanner('Banner upload failed: ' + err.message, 'danger');
    } finally {
      setUploadingBanner(false);
      if (bannerUploadRef.current) bannerUploadRef.current.value = '';
    }
  };

  const handleSaveTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) {
      showBanner('Tournament Name is required.', 'danger');
      return;
    }

    setSavingTourney(true);
    try {
      const existing = editingId ? tournaments.find((t) => t.id === editingId) : null;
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
        updatedAt: serverTimestamp(),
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
      showBanner('Failed to save tournament: ' + err.message, 'danger');
    } finally {
      setSavingTourney(false);
    }
  };

  const handleToggleLock = async (t: LanTournament) => {
    if (!canEdit) return;
    try {
      await update(ref(db, `lanTournaments/${t.id}`), { isLocked: !t.isLocked });
      showBanner(
        !t.isLocked
          ? `Team formation locked for "${t.name}".`
          : `Team formation unlocked for "${t.name}".`,
        'success'
      );
    } catch (err: any) {
      showBanner('Error: ' + err.message, 'danger');
    }
  };

  const handleToggleComplete = async (t: LanTournament) => {
    if (!canEdit) return;
    try {
      await update(ref(db, `lanTournaments/${t.id}`), { isCompleted: !t.isCompleted });
      showBanner(
        !t.isCompleted
          ? `"${t.name}" marked as completed.`
          : `"${t.name}" re-opened as active.`,
        'success'
      );
    } catch (err: any) {
      showBanner('Error: ' + err.message, 'danger');
    }
  };

  const handleDeleteTournament = async (t: LanTournament) => {
    if (!canDelete) return;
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
    if (!canApplications) return;
    setProcessingApp(true);
    try {
      const updates: Record<string, any> = {};
      updates[`lanApplications/${app.tournamentId}/${app.userId}/status`] = newStatus;
      updates[`users/${app.userId}/lanApplications/${app.tournamentId}/status`] = newStatus;
      if (rejectReason) {
        updates[`lanApplications/${app.tournamentId}/${app.userId}/rejectReason`] = rejectReason;
        updates[`users/${app.userId}/lanApplications/${app.tournamentId}/rejectReason`] =
          rejectReason;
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
    const reason = rejectReasonChoice === 'OTHER' ? rejectReasonOther.trim() : rejectReasonChoice;
    if (!reason) {
      showBanner('Please specify a rejection reason.', 'danger');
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
    if (!canManageMatches || !managingTourney) return;
    const timestamp = mTime ? new Date(mTime).getTime() : 0;
    if (!mName.trim() || !timestamp || mSelectedParticipants.length === 0) {
      showBanner('Match Name, Date/Time, and at least one Participant are required.', 'danger');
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
        createdAt: serverTimestamp(),
      });
      setMName('');
      setMTime('');
      setMDetails('');
      setMSelectedParticipants([]);
      showBanner('LAN match created!', 'success');
    } catch (err: any) {
      showBanner('Failed to create match: ' + err.message, 'danger');
    } finally {
      setSavingMatch(false);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    if (!canManageMatches || !managingTourney || !confirm('Delete this LAN match?')) return;
    try {
      await remove(ref(db, `lanTournaments/${managingTourney.id}/matches/${matchId}`));
      if (activePointMatch?.id === matchId) setActivePointMatch(null);
    } catch (err: any) {
      showBanner('Failed to delete match: ' + err.message, 'danger');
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
    if (!canScorePoints) return;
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
        timestamp: serverTimestamp(),
      });
    } catch (err: any) {
      showBanner('Point update failed: ' + err.message, 'danger');
    }
  };

  const handleToggleDQ = async (matchId: string, participantId: string, currentDQ: boolean) => {
    if (!canScorePoints) return;
    if (
      !confirm(
        `Are you sure you want to ${currentDQ ? 're-instate' : 'disqualify'} this participant?`
      )
    ) {
      return;
    }
    try {
      await set(ref(db, `lanPoints/${matchId}/${participantId}/isDQ`), !currentDQ);
    } catch (err: any) {
      showBanner('Failed to update DQ status: ' + err.message, 'danger');
    }
  };

  const pendingR1Count = applications.filter((a) => a.status === 'pending-r1').length;

  const filteredApplications = applications.filter((a) => {
    if (filterTournamentId !== 'all' && a.tournamentId !== filterTournamentId) return false;
    if (appSubTab === 'round2') return a.status === 'accepted-r1';
    if (appSubTab === 'selected') return a.status === 'accepted-final';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-foreground">
            <Users size={20} className="text-accent" />
            Official LAN Tournaments
          </h1>
          <p className="text-sm text-muted">
            Create offline/college LAN events, review multi-round player applications, and run live
            match point tables.
          </p>
        </div>

        {canCreate && (
          <Button variant="primary" size="sm" onPress={openCreateModal}>
            <Plus size={16} />
            Create Tournament
          </Button>
        )}
      </div>

      {statusBanner && (
        <Alert status={statusBanner.type}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{statusBanner.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <Tabs
        selectedKey={mainTab}
        onSelectionChange={(k) => setMainTab(String(k) as 'tournaments' | 'applications')}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="LAN management sections">
            <Tabs.Tab id="tournaments">
              <span className="inline-flex items-center gap-1.5">
                <Trophy size={14} />
                Tournaments ({tournaments.length})
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="applications">
              <span className="inline-flex items-center gap-1.5">
                <FileText size={14} />
                Applications
                {pendingR1Count > 0 && (
                  <Chip color="warning" variant="soft" size="sm">
                    {pendingR1Count}
                  </Chip>
                )}
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        {loading ? (
          <Skeleton className="mt-6 h-80 rounded-2xl" />
        ) : (
          <>
            <Tabs.Panel id="tournaments" className="mt-6">
              <Card>
                <Card.Content className="p-0 sm:p-2">
                  <Table variant="secondary">
                    <Table.ScrollContainer>
                      <Table.Content aria-label="Official LAN tournaments table">
                        <Table.Header>
                          <Table.Column isRowHeader>Tournament</Table.Column>
                          <Table.Column>Game</Table.Column>
                          <Table.Column>Team Type</Table.Column>
                          <Table.Column>Fee</Table.Column>
                          <Table.Column>Status</Table.Column>
                          <Table.Column className="text-right">Actions</Table.Column>
                        </Table.Header>
                        <Table.Body
                          renderEmptyState={() => (
                            <div className="py-12 text-center text-sm text-muted">
                              No official LAN tournaments created yet. Click{' '}
                              <strong>Create Tournament</strong> to launch one.
                            </div>
                          )}
                        >
                          {tournaments.map((t) => (
                            <Table.Row key={t.id}>
                              <Table.Cell>
                                <div className="flex items-center gap-2.5">
                                  {t.imageUrl && (
                                    <img
                                      src={t.imageUrl}
                                      alt={t.name}
                                      className="h-7 w-11 shrink-0 rounded object-cover"
                                    />
                                  )}
                                  <div>
                                    <div className="font-medium text-foreground">{t.name}</div>
                                    <div className="text-xs text-muted">
                                      {t.matches ? Object.keys(t.matches).length : 0} matches
                                    </div>
                                  </div>
                                </div>
                              </Table.Cell>
                              <Table.Cell className="text-xs">{t.game}</Table.Cell>
                              <Table.Cell className="text-xs">{t.teamType}</Table.Cell>
                              <Table.Cell className="tabular-nums">
                                {t.showFee && t.fee > 0 ? `₹${t.fee}` : 'Free'}
                              </Table.Cell>
                              <Table.Cell>
                                {t.isCompleted ? (
                                  <Chip color="default" variant="soft" size="sm">
                                    Completed
                                  </Chip>
                                ) : t.isLocked ? (
                                  <Chip color="danger" variant="soft" size="sm">
                                    Locked
                                  </Chip>
                                ) : (
                                  <Chip color="success" variant="soft" size="sm">
                                    Active
                                  </Chip>
                                )}
                              </Table.Cell>
                              <Table.Cell>
                                <div className="flex items-center justify-end gap-1.5">
                                  {(canManageMatches || canScorePoints) && (
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      onPress={() => openManageMatches(t)}
                                    >
                                      <Network size={14} />
                                      Matches
                                    </Button>
                                  )}
                                  {canEdit && (
                                    <>
                                      <Button
                                        isIconOnly
                                        variant="secondary"
                                        size="sm"
                                        aria-label={`Edit ${t.name}`}
                                        onPress={() => openEditModal(t)}
                                      >
                                        <Pencil size={14} />
                                      </Button>
                                      <Button
                                        isIconOnly
                                        variant={t.isLocked ? 'secondary' : 'tertiary'}
                                        size="sm"
                                        aria-label={t.isLocked ? 'Unlock teams' : 'Lock teams'}
                                        onPress={() => handleToggleLock(t)}
                                      >
                                        {t.isLocked ? <Unlock size={14} /> : <Lock size={14} />}
                                      </Button>
                                      <Button
                                        isIconOnly
                                        variant="tertiary"
                                        size="sm"
                                        aria-label={t.isCompleted ? 'Re-open' : 'Mark completed'}
                                        onPress={() => handleToggleComplete(t)}
                                      >
                                        {t.isCompleted ? (
                                          <RotateCcw size={14} />
                                        ) : (
                                          <CheckCircle2 size={14} />
                                        )}
                                      </Button>
                                    </>
                                  )}
                                  {canDelete && (
                                    <Button
                                      isIconOnly
                                      variant="danger-soft"
                                      size="sm"
                                      aria-label={`Delete ${t.name}`}
                                      onPress={() => handleDeleteTournament(t)}
                                    >
                                      <Trash2 size={14} />
                                    </Button>
                                  )}
                                </div>
                              </Table.Cell>
                            </Table.Row>
                          ))}
                        </Table.Body>
                      </Table.Content>
                    </Table.ScrollContainer>
                  </Table>
                </Card.Content>
              </Card>
            </Tabs.Panel>

            <Tabs.Panel id="applications" className="mt-6 space-y-4">
              <Card>
                <Card.Content className="flex flex-row flex-wrap items-center justify-between gap-4 p-4">
                  <Tabs
                    selectedKey={appSubTab}
                    onSelectionChange={(k) =>
                      setAppSubTab(String(k) as 'all' | 'round2' | 'selected')
                    }
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="Application pipeline filter">
                        <Tabs.Tab id="all">
                          All Applications
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="round2">
                          Round 2 Candidates
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="selected">
                          Final Selected
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>

                  <div className="w-60">
                    <Select
                      variant="secondary"
                      aria-label="Filter by tournament"
                      selectedKey={filterTournamentId}
                      onSelectionChange={(k) => k && setFilterTournamentId(String(k))}
                      fullWidth
                    >
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item id="all" textValue="All LAN Tournaments">
                            All LAN Tournaments
                          </ListBox.Item>
                          {tournaments.map((t) => (
                            <ListBox.Item key={t.id} id={t.id} textValue={t.name}>
                              {t.name}
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>
                </Card.Content>
              </Card>

              <Card>
                <Card.Content className="p-0 sm:p-2">
                  <Table variant="secondary">
                    <Table.ScrollContainer>
                      <Table.Content aria-label="LAN applications table">
                        <Table.Header>
                          <Table.Column isRowHeader>Player</Table.Column>
                          <Table.Column>Tournament</Table.Column>
                          <Table.Column>College Details</Table.Column>
                          <Table.Column>Game Details</Table.Column>
                          <Table.Column>Status</Table.Column>
                          <Table.Column className="text-right">Actions</Table.Column>
                        </Table.Header>
                        <Table.Body
                          renderEmptyState={() => (
                            <div className="py-12 text-center text-sm text-muted">
                              No applications in this category.
                            </div>
                          )}
                        >
                          {filteredApplications.map((app) => (
                            <Table.Row key={`${app.tournamentId}_${app.userId}`}>
                              <Table.Cell>
                                <div className="font-medium text-foreground">{app.realName}</div>
                                <div className="text-xs text-muted">
                                  @{app.userName || app.userId}
                                </div>
                                <div className="text-xs text-accent">
                                  {app.whatsapp} · {app.email}
                                </div>
                              </Table.Cell>
                              <Table.Cell className="text-xs font-medium text-foreground">
                                {app.tournamentName}
                              </Table.Cell>
                              <Table.Cell>
                                <div className="text-xs font-medium text-foreground">
                                  {app.college}
                                </div>
                                <div className="text-xs text-muted">
                                  {app.branch} · Roll: {app.rollNo}
                                </div>
                              </Table.Cell>
                              <Table.Cell>
                                <div className="text-xs font-semibold text-warning">
                                  {app.ign} ({app.gameUid})
                                </div>
                                <div className="text-xs text-muted">
                                  Lvl {app.level} · {app.rank} · {app.playerType}
                                </div>
                              </Table.Cell>
                              <Table.Cell>
                                {app.status === 'pending-r1' && (
                                  <Chip color="warning" variant="soft" size="sm">
                                    Pending R1
                                  </Chip>
                                )}
                                {app.status === 'accepted-r1' && (
                                  <Chip color="accent" variant="soft" size="sm">
                                    Accepted R1
                                  </Chip>
                                )}
                                {app.status === 'accepted-final' && (
                                  <Chip color="success" variant="soft" size="sm">
                                    Final Selected
                                  </Chip>
                                )}
                                {app.status === 'rejected' && (
                                  <Chip color="danger" variant="soft" size="sm">
                                    Rejected
                                  </Chip>
                                )}
                              </Table.Cell>
                              <Table.Cell className="text-right">
                                {canApplications && app.status === 'pending-r1' && (
                                  <div className="flex items-center justify-end gap-2">
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      isDisabled={processingApp}
                                      onPress={() => {
                                        if (confirm(`Accept ${app.realName} for Round 2?`)) {
                                          handleUpdateApplicationStatus(app, 'accepted-r1');
                                        }
                                      }}
                                    >
                                      Accept R2
                                    </Button>
                                    <Button
                                      variant="danger-soft"
                                      size="sm"
                                      isDisabled={processingApp}
                                      onPress={() => {
                                        setRejectTarget(app);
                                        setRejectReasonChoice(REJECT_PRESETS[0]);
                                        setRejectReasonOther('');
                                      }}
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                )}
                                {canApplications && app.status === 'accepted-r1' && (
                                  <div className="flex items-center justify-end gap-2">
                                    <Button
                                      variant="primary"
                                      size="sm"
                                      isDisabled={processingApp}
                                      onPress={() => {
                                        if (confirm(`Confirm Final Selection for ${app.realName}?`)) {
                                          handleUpdateApplicationStatus(app, 'accepted-final');
                                        }
                                      }}
                                    >
                                      Select Final
                                    </Button>
                                    <Button
                                      variant="danger-soft"
                                      size="sm"
                                      isDisabled={processingApp}
                                      onPress={() => {
                                        setRejectTarget(app);
                                        setRejectReasonChoice(REJECT_PRESETS[0]);
                                        setRejectReasonOther('');
                                      }}
                                    >
                                      Reject
                                    </Button>
                                  </div>
                                )}
                                {(app.status === 'accepted-final' ||
                                  app.status === 'rejected') && (
                                  <span className="text-xs text-muted">
                                    {app.status === 'rejected' && app.rejectReason
                                      ? app.rejectReason
                                      : '—'}
                                  </span>
                                )}
                              </Table.Cell>
                            </Table.Row>
                          ))}
                        </Table.Body>
                      </Table.Content>
                    </Table.ScrollContainer>
                  </Table>
                </Card.Content>
              </Card>
            </Tabs.Panel>
          </>
        )}
      </Tabs>

      {/* Create / Edit LAN Tournament Modal */}
      <Modal
        isOpen={showTourneyModal}
        onOpenChange={(open) => !open && setShowTourneyModal(false)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-2xl">
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>
                  {editingId ? 'Edit Official Tournament' : 'Create Official Tournament'}
                </Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleSaveTournament} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <TextField isRequired fullWidth>
                        <Label>Tournament Name</Label>
                        <Input
                          variant="secondary"
                          value={tName}
                          onChange={(e) => setTName(e.target.value)}
                        />
                      </TextField>
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        variant="secondary"
                        selectedKey={tGame}
                        onSelectionChange={(k) => k && setTGame(String(k) as any)}
                        fullWidth
                      >
                        <Label>Game</Label>
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            <ListBox.Item id="FREE FIRE" textValue="FREE FIRE">
                              FREE FIRE
                            </ListBox.Item>
                            <ListBox.Item id="BGMI" textValue="BGMI">
                              BGMI
                            </ListBox.Item>
                            <ListBox.Item id="COD" textValue="COD">
                              COD
                            </ListBox.Item>
                          </ListBox>
                        </Select.Popover>
                      </Select>
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        variant="secondary"
                        selectedKey={tTeamType}
                        onSelectionChange={(k) => k && setTTeamType(String(k) as any)}
                        fullWidth
                      >
                        <Label>Team Type</Label>
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            <ListBox.Item id="Solo" textValue="Solo">
                              Solo
                            </ListBox.Item>
                            <ListBox.Item id="Duo" textValue="Duo">
                              Duo
                            </ListBox.Item>
                            <ListBox.Item id="Squad" textValue="Squad">
                              Squad
                            </ListBox.Item>
                            <ListBox.Item id="Other" textValue="Other">
                              Other
                            </ListBox.Item>
                          </ListBox>
                        </Select.Popover>
                      </Select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1">
                      <TextField fullWidth>
                        <Label>Tournament Banner Image URL (or Upload)</Label>
                        <Input
                          variant="secondary"
                          type="url"
                          value={tImageUrl}
                          onChange={(e) => setTImageUrl(e.target.value)}
                          placeholder="https://example.com/banner.jpg"
                        />
                      </TextField>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onPress={() => bannerUploadRef.current?.click()}
                      isDisabled={uploadingBanner}
                    >
                      {uploadingBanner ? (
                        <Spinner size="sm" color="current" />
                      ) : (
                        <Upload size={14} />
                      )}
                      {uploadingBanner ? 'Uploading...' : 'Upload'}
                    </Button>
                    <input
                      ref={bannerUploadRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleUploadBanner}
                    />
                  </div>

                  <TextField fullWidth>
                    <Label>Tournament Description &amp; Rules</Label>
                    <TextArea
                      variant="secondary"
                      rows={4}
                      value={tDescription}
                      onChange={(e) => setTDescription(e.target.value)}
                    />
                  </TextField>

                  <TextField fullWidth>
                    <Label>Time Slots / Schedule</Label>
                    <TextArea
                      variant="secondary"
                      rows={3}
                      placeholder="e.g., Round 1: 2:00 PM - 4:00 PM"
                      value={tTimeSlots}
                      onChange={(e) => setTTimeSlots(e.target.value)}
                    />
                  </TextField>

                  <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
                    <TextField fullWidth>
                      <Label>Tournament Fee (₹)</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(tFee)}
                        onChange={(e) => setTFee(Number(e.target.value))}
                      />
                    </TextField>

                    <Card variant="secondary">
                      <Card.Content className="flex flex-row items-center justify-between gap-3 p-3">
                        <span className="text-sm font-medium text-foreground">
                          Show Fee to Users?
                        </span>
                        <Switch
                          isSelected={tShowFee}
                          onChange={setTShowFee}
                          aria-label="Show fee to users"
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </Card.Content>
                    </Card>
                  </div>
                </Modal.Body>
                <Modal.Footer className="gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onPress={() => setShowTourneyModal(false)}
                  >
                    Close
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={savingTourney}>
                    {savingTourney && <Spinner size="sm" color="current" />}
                    {savingTourney ? 'Saving...' : 'Save Tournament'}
                  </Button>
                </Modal.Footer>
              </form>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Reject Application Modal */}
      <Modal isOpen={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {rejectTarget && (
                <>
                  <Modal.Header>
                    <Modal.Heading>Reject Application</Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleConfirmReject} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <Modal.Body className="space-y-4 pt-2">
                      <p className="text-sm text-muted">
                        Rejecting <strong className="text-foreground">{rejectTarget.realName}</strong>{' '}
                        ({rejectTarget.ign})
                      </p>

                      <Select
                        variant="secondary"
                        selectedKey={rejectReasonChoice}
                        onSelectionChange={(k) => k && setRejectReasonChoice(String(k))}
                        fullWidth
                      >
                        <Label>Rejection Reason</Label>
                        <Select.Trigger>
                          <Select.Value />
                          <Select.Indicator />
                        </Select.Trigger>
                        <Select.Popover>
                          <ListBox>
                            {REJECT_PRESETS.map((r) => (
                              <ListBox.Item
                                key={r}
                                id={r}
                                textValue={r === 'OTHER' ? 'Other (Specify below)' : r}
                              >
                                {r === 'OTHER' ? 'Other (Specify below)' : r}
                              </ListBox.Item>
                            ))}
                          </ListBox>
                        </Select.Popover>
                      </Select>

                      {rejectReasonChoice === 'OTHER' && (
                        <TextField isRequired fullWidth>
                          <Label>Specify Reason</Label>
                          <Input
                            variant="secondary"
                            value={rejectReasonOther}
                            onChange={(e) => setRejectReasonOther(e.target.value)}
                          />
                        </TextField>
                      )}
                    </Modal.Body>
                    <Modal.Footer className="gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onPress={() => setRejectTarget(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="danger" isDisabled={processingApp}>
                        Confirm Reject
                      </Button>
                    </Modal.Footer>
                  </form>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>

      {/* Match Management & Live Point Table Modal */}
      <Modal
        isOpen={Boolean(managingTourney)}
        onOpenChange={(open) => !open && setManagingTourney(null)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="lg" scroll="inside">
            <Modal.Dialog className="sm:max-w-4xl">
              <Modal.CloseTrigger />
              {managingTourney && (
                <>
                  <Modal.Header className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <div>
                      <Modal.Heading>
                        {activePointMatch
                          ? `Point Table: ${activePointMatch.name}`
                          : `Manage Matches — ${managingTourney.name}`}
                      </Modal.Heading>
                      <p className="text-xs text-muted">
                        {managingTourney.game} · {managingTourney.teamType}
                      </p>
                    </div>

                    {activePointMatch && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onPress={() => setActivePointMatch(null)}
                      >
                        <ArrowLeft size={14} />
                        Back to Matches
                      </Button>
                    )}
                  </Modal.Header>

                  <Modal.Body>
                    {activePointMatch ? (
                      <Table variant="secondary">
                        <Table.ScrollContainer>
                          <Table.Content aria-label="LAN match live point table">
                            <Table.Header>
                              <Table.Column>Rank</Table.Column>
                              <Table.Column isRowHeader>Team / Player</Table.Column>
                              <Table.Column className="text-center">Kills</Table.Column>
                              <Table.Column className="text-center">Booyah</Table.Column>
                              <Table.Column className="text-center">Total Pts</Table.Column>
                              <Table.Column className="text-right">Actions</Table.Column>
                            </Table.Header>
                            <Table.Body>
                              {(activePointMatch.participants || [])
                                .map((id) => ({
                                  id,
                                  meta: pointParticipantsMeta[id] || { id, name: id },
                                  pts: pointsData[id] || {
                                    kills: 0,
                                    booyah: 0,
                                    total: 0,
                                    isDQ: false,
                                  },
                                }))
                                .sort((a, b) => (b.pts.total || 0) - (a.pts.total || 0))
                                .map((row, idx) => (
                                  <Table.Row
                                    key={row.id}
                                    className={row.pts.isDQ ? 'opacity-50' : ''}
                                  >
                                    <Table.Cell className="font-bold tabular-nums">
                                      #{idx + 1}
                                    </Table.Cell>
                                    <Table.Cell>
                                      <div className="flex items-center gap-2">
                                        {row.meta.logoUrl && (
                                          <Avatar size="sm">
                                            <Avatar.Image
                                              src={row.meta.logoUrl}
                                              alt={row.meta.name}
                                            />
                                            <Avatar.Fallback>
                                              {row.meta.name.slice(0, 2).toUpperCase()}
                                            </Avatar.Fallback>
                                          </Avatar>
                                        )}
                                        <span className="font-medium text-foreground">
                                          {row.meta.name}
                                        </span>
                                      </div>
                                    </Table.Cell>
                                    <Table.Cell className="text-center tabular-nums">
                                      {row.pts.kills || 0}
                                    </Table.Cell>
                                    <Table.Cell className="text-center tabular-nums">
                                      {row.pts.booyah || 0}
                                    </Table.Cell>
                                    <Table.Cell className="text-center font-bold text-warning tabular-nums">
                                      {row.pts.total || 0}
                                    </Table.Cell>
                                    <Table.Cell>
                                      {canScorePoints ? (
                                        <div className="flex flex-wrap items-center justify-end gap-1">
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onPress={() =>
                                              handleUpdateMatchPoints(
                                                activePointMatch.id,
                                                row.id,
                                                1,
                                                0,
                                                0,
                                                '+1 Kill'
                                              )
                                            }
                                          >
                                            +1K
                                          </Button>
                                          <Button
                                            variant="secondary"
                                            size="sm"
                                            onPress={() =>
                                              handleUpdateMatchPoints(
                                                activePointMatch.id,
                                                row.id,
                                                -1,
                                                0,
                                                0,
                                                '-1 Kill'
                                              )
                                            }
                                          >
                                            -1K
                                          </Button>
                                          <Button
                                            variant="tertiary"
                                            size="sm"
                                            onPress={() =>
                                              handleUpdateMatchPoints(
                                                activePointMatch.id,
                                                row.id,
                                                0,
                                                1,
                                                10,
                                                'Booyah (+10)'
                                              )
                                            }
                                          >
                                            +Booyah
                                          </Button>
                                          <Button
                                            variant="tertiary"
                                            size="sm"
                                            onPress={() => {
                                              const deltaStr = prompt(
                                                `Enter points adjustment for ${row.meta.name} (e.g. 5 or -3):`
                                              );
                                              if (!deltaStr) return;
                                              const delta = Number(deltaStr);
                                              if (!Number.isNaN(delta)) {
                                                handleUpdateMatchPoints(
                                                  activePointMatch.id,
                                                  row.id,
                                                  0,
                                                  0,
                                                  delta,
                                                  'Manual adjust'
                                                );
                                              }
                                            }}
                                          >
                                            ±Pts
                                          </Button>
                                          <Button
                                            variant={row.pts.isDQ ? 'primary' : 'danger-soft'}
                                            size="sm"
                                            onPress={() =>
                                              handleToggleDQ(
                                                activePointMatch.id,
                                                row.id,
                                                Boolean(row.pts.isDQ)
                                              )
                                            }
                                          >
                                            {row.pts.isDQ ? 'Re-instate' : 'DQ'}
                                          </Button>
                                        </div>
                                      ) : (
                                        <span className="text-xs text-muted">View only</span>
                                      )}
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                            </Table.Body>
                          </Table.Content>
                        </Table.ScrollContainer>
                      </Table>
                    ) : (
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <div className="space-y-3">
                          <h3 className="text-sm font-semibold text-warning">
                            Scheduled Matches ({matchesList.length})
                          </h3>
                          {matchesList.length === 0 ? (
                            <p className="text-sm text-muted">
                              No matches created for this tournament yet.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {matchesList.map((m) => (
                                <Card key={m.id} variant="secondary">
                                  <Card.Content className="flex flex-row items-center justify-between gap-3 p-3.5">
                                    <div className="min-w-0">
                                      <div className="truncate font-semibold text-foreground">
                                        {m.name}
                                      </div>
                                      <div className="text-xs text-muted">
                                        {new Date(m.time).toLocaleString()} · Map: {m.map}
                                      </div>
                                      <div className="text-xs text-accent">
                                        {m.participants?.length || 0} participants
                                      </div>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {canScorePoints && (
                                        <Button
                                          variant="primary"
                                          size="sm"
                                          onPress={() => setActivePointMatch(m)}
                                        >
                                          Points
                                        </Button>
                                      )}
                                      {canManageMatches && (
                                        <Button
                                          isIconOnly
                                          variant="danger-soft"
                                          size="sm"
                                          aria-label={`Delete ${m.name}`}
                                          onPress={() => handleDeleteMatch(m.id)}
                                        >
                                          <Trash2 size={14} />
                                        </Button>
                                      )}
                                    </div>
                                  </Card.Content>
                                </Card>
                              ))}
                            </div>
                          )}
                        </div>

                        {canManageMatches && (
                        <div className="space-y-3">
                          <h3 className="text-sm font-semibold text-warning">Create New Match</h3>
                          <form onSubmit={handleCreateMatch} className="space-y-3">
                            <TextField isRequired fullWidth>
                              <Label>Match Name</Label>
                              <Input
                                variant="secondary"
                                placeholder="e.g., Qualifier Match 1"
                                value={mName}
                                onChange={(e) => setMName(e.target.value)}
                              />
                            </TextField>

                            <div className="grid grid-cols-12 gap-2">
                              <div className="col-span-7">
                                <TextField isRequired fullWidth>
                                  <Label>Match Time</Label>
                                  <Input
                                    variant="secondary"
                                    type="datetime-local"
                                    value={mTime}
                                    onChange={(e) => setMTime(e.target.value)}
                                  />
                                </TextField>
                              </div>
                              <div className="col-span-5">
                                <Select
                                  variant="secondary"
                                  selectedKey={mMap}
                                  onSelectionChange={(k) => k && setMMap(String(k))}
                                  fullWidth
                                >
                                  <Label>Map</Label>
                                  <Select.Trigger>
                                    <Select.Value />
                                    <Select.Indicator />
                                  </Select.Trigger>
                                  <Select.Popover>
                                    <ListBox>
                                      {(GAME_MAPS[managingTourney.game] ||
                                        GAME_MAPS['FREE FIRE']
                                      ).map((mp) => (
                                        <ListBox.Item key={mp} id={mp} textValue={mp}>
                                          {mp}
                                        </ListBox.Item>
                                      ))}
                                    </ListBox>
                                  </Select.Popover>
                                </Select>
                              </div>
                            </div>

                            <TextField fullWidth>
                              <Label>Room / Match Details (Optional)</Label>
                              <Input
                                variant="secondary"
                                placeholder="e.g., Stage A - Lobby 1"
                                value={mDetails}
                                onChange={(e) => setMDetails(e.target.value)}
                              />
                            </TextField>

                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-foreground">
                                  Participants ({mSelectedParticipants.length} selected)
                                </span>
                                {eligibleParticipants.length > 0 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onPress={() =>
                                      setMSelectedParticipants(
                                        mSelectedParticipants.length ===
                                          eligibleParticipants.length
                                          ? []
                                          : eligibleParticipants.map((p) => p.id)
                                      )
                                    }
                                  >
                                    {mSelectedParticipants.length === eligibleParticipants.length
                                      ? 'Clear All'
                                      : 'Select All'}
                                  </Button>
                                )}
                              </div>

                              <Card variant="secondary">
                                <Card.Content className="max-h-40 space-y-2 overflow-y-auto p-3">
                                  {eligibleParticipants.length === 0 ? (
                                    <p className="py-2 text-center text-xs text-muted">
                                      {managingTourney.teamType === 'Solo'
                                        ? 'No Final Selected solo players yet.'
                                        : 'No teams formed in this tournament yet.'}
                                    </p>
                                  ) : (
                                    eligibleParticipants.map((p) => (
                                      <Checkbox
                                        key={p.id}
                                        variant="secondary"
                                        isSelected={mSelectedParticipants.includes(p.id)}
                                        onChange={(chk) => {
                                          if (chk) {
                                            setMSelectedParticipants((prev) => [...prev, p.id]);
                                          } else {
                                            setMSelectedParticipants((prev) =>
                                              prev.filter((x) => x !== p.id)
                                            );
                                          }
                                        }}
                                      >
                                        <Checkbox.Content className="gap-2">
                                          <Checkbox.Control>
                                            <Checkbox.Indicator />
                                          </Checkbox.Control>
                                          <Label className="text-xs font-normal text-foreground">
                                            {p.name}
                                          </Label>
                                        </Checkbox.Content>
                                      </Checkbox>
                                    ))
                                  )}
                                </Card.Content>
                              </Card>
                            </div>

                            <Button
                              type="submit"
                              variant="primary"
                              fullWidth
                              isDisabled={savingMatch}
                            >
                              {savingMatch && <Spinner size="sm" color="current" />}
                              {savingMatch ? 'Creating...' : 'Create Match'}
                            </Button>
                          </form>
                        </div>
                        )}
                      </div>
                    )}
                  </Modal.Body>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminLanTournaments;
