import React, { useEffect, useState } from 'react';
import { ref, get, set, update, push, serverTimestamp } from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Button,
  Card,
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
  Award,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Gift,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

const IMGBB_API_KEY = '17524c13e2cca244c03f6ad0db42e5e0';

interface Sector {
  id: string;
  label: string;
  value: number;
  type: 'coin' | 'diamond' | 'google_play' | 'amazon' | 'myntra' | 'custom';
  winRate: number;
  dailyLimit?: number;
  isShowpiece: boolean;
  imageUrl?: string;
}

interface Mission {
  id: string;
  title: string;
  type:
    | 'play_matches'
    | 'booyah_matches'
    | 'spin_wheel'
    | 'deposit_cash'
    | 'withdraw_cash'
    | 'leaderboard_rank'
    | 'leaderboard_top50'
    | 'profile_pic';
  targetValue: number;
  rewardAmount: number;
  rewardType: 'coin' | 'bonus';
  resetLimit: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'none';
}

interface Claim {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  itemLabel: string;
  itemType: string;
  timestamp: number;
  status: 'pending' | 'completed';
  voucherCode?: string;
  voucherPin?: string;
  pinEnabled?: boolean;
  adminNote?: string;
  processedAt?: number;
}

interface SpinWinRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  itemLabel: string;
  itemType: string;
  value: number;
  timestamp: number;
}

const AdminEarningZone: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canSpinConfig = canControl('earningZone', 'spinConfig');
  const canManageSectors = canControl('earningZone', 'manageSectors');
  const canManageMissions = canControl('earningZone', 'manageMissions');
  const canSaveMilestones = canControl('earningZone', 'saveMilestones');
  const canProcessClaims = canControl('earningZone', 'processClaims');

  const [activeTab, setActiveTab] = useState<'wheel' | 'missions' | 'claims' | 'audit' | 'milestones'>('wheel');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const milestoneTargets = {
    withdraw: [200, 500, 1000, 5000, 8000, 10000, 15000, 18000, 20000],
    matches: [1, 5, 10, 20, 50, 65, 70, 85, 100],
    wins: [1, 5, 10, 20, 30, 50, 65, 75, 80, 90, 100],
  };
  const [milestonesConfig, setMilestonesConfig] = useState<
    Record<string, Record<string, { label: string; type: string; value: number }>>
  >({
    withdraw: {},
    matches: {},
    wins: {},
  });
  const [activeMilestoneSubTab, setActiveMilestoneSubTab] = useState<
    'withdraw' | 'matches' | 'wins'
  >('withdraw');
  const [savingMilestones, setSavingMilestones] = useState(false);

  const [wheelEnabled, setWheelEnabled] = useState(true);
  const [adCountRequired, setAdCountRequired] = useState(3);
  const [spinCoinCost, setSpinCoinCost] = useState(10);
  const [dailySpinLimit, setDailySpinLimit] = useState(5);
  const [sectors, setSectors] = useState<Sector[]>([]);

  const [sliceLabel, setSliceLabel] = useState('');
  const [sliceValue, setSliceValue] = useState(0);
  const [sliceType, setSliceType] = useState<Sector['type']>('coin');
  const [sliceWinRate, setSliceWinRate] = useState(10);
  const [sliceDailyLimit, setSliceDailyLimit] = useState(100);
  const [sliceShowpiece, setSliceShowpiece] = useState(false);
  const [sliceFile, setSliceFile] = useState<File | null>(null);
  const [editorLoading, setEditorLoading] = useState(false);

  const [missions, setMissions] = useState<Mission[]>([]);
  const [missionTitle, setMissionTitle] = useState('');
  const [missionType, setMissionType] = useState<Mission['type']>('play_matches');
  const [missionTarget, setMissionTarget] = useState(3);
  const [missionRewardAmt, setMissionRewardAmt] = useState(5);
  const [missionRewardType, setMissionRewardType] = useState<Mission['rewardType']>('coin');
  const [missionReset, setMissionReset] = useState<Mission['resetLimit']>('daily');

  const [claims, setClaims] = useState<Claim[]>([]);
  const [selectedClaim, setSelectedClaim] = useState<Claim | null>(null);
  const [claimVoucherCode, setClaimVoucherCode] = useState('');
  const [pinEnabled, setPinEnabled] = useState(false);
  const [claimVoucherPin, setClaimVoucherPin] = useState('');
  const [claimAdminNote, setClaimAdminNote] = useState('');
  const [claimLoading, setClaimLoading] = useState(false);

  const [spinHistory, setSpinHistory] = useState<SpinWinRecord[]>([]);

  const fetchEarningZoneData = async () => {
    setLoading(true);
    try {
      const configSnap = await get(ref(db, 'earningZoneConfig'));
      if (configSnap.exists()) {
        const cVal = configSnap.val();
        setWheelEnabled(cVal.wheelEnabled ?? true);
        setAdCountRequired(cVal.adCountRequired ?? 3);
        setSpinCoinCost(cVal.spinCoinCost ?? 10);
        setDailySpinLimit(cVal.dailySpinLimit ?? 5);

        if (cVal.wheelSectors) {
          const list = Object.entries(cVal.wheelSectors).map(([id, val]: any) => ({
            id,
            ...val,
          }));
          setSectors(list);
        } else {
          setSectors([]);
        }

        if (cVal.milestones) {
          setMilestonesConfig({
            withdraw: cVal.milestones.withdraw || {},
            matches: cVal.milestones.matches || {},
            wins: cVal.milestones.wins || {},
          });
        } else {
          const initialMap: any = { withdraw: {}, matches: {}, wins: {} };
          milestoneTargets.withdraw.forEach((amt) => {
            initialMap.withdraw[amt] = { label: `₹50 Coins`, type: 'coin', value: 50 };
          });
          milestoneTargets.matches.forEach((amt) => {
            initialMap.matches[amt] = { label: `₹50 Coins`, type: 'coin', value: 50 };
          });
          milestoneTargets.wins.forEach((amt) => {
            initialMap.wins[amt] = { label: `₹50 Coins`, type: 'coin', value: 50 };
          });
          setMilestonesConfig(initialMap);
        }
      } else {
        const defaults = {
          wheelEnabled: true,
          adCountRequired: 3,
          spinCoinCost: 10,
          dailySpinLimit: 5,
        };
        await set(ref(db, 'earningZoneConfig'), defaults);
      }

      const missionsSnap = await get(ref(db, 'missionConfig'));
      if (missionsSnap.exists()) {
        const list = Object.entries(missionsSnap.val()).map(([id, val]: any) => ({
          id,
          ...val,
        }));
        setMissions(list);
      } else {
        setMissions([]);
      }

      const claimsSnap = await get(ref(db, 'earningZoneClaims'));
      if (claimsSnap.exists()) {
        const list = Object.entries(claimsSnap.val()).map(([id, val]: any) => ({
          id,
          ...val,
        }));
        list.sort((a, b) => b.timestamp - a.timestamp);
        setClaims(list);
      } else {
        setClaims([]);
      }

      const historySnap = await get(ref(db, 'earningZoneHistory'));
      if (historySnap.exists()) {
        const list = Object.entries(historySnap.val()).map(([id, val]: any) => ({
          id,
          ...val,
        }));
        list.sort((a, b) => b.timestamp - a.timestamp);
        setSpinHistory(list.slice(0, 100));
      } else {
        setSpinHistory([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEarningZoneData();
  }, []);

  const handleUpdateConfig = async () => {
    if (!canSpinConfig) return;
    setFeedback(null);
    try {
      await update(ref(db, 'earningZoneConfig'), {
        wheelEnabled,
        adCountRequired: Number(adCountRequired),
        spinCoinCost: Number(spinCoinCost),
        dailySpinLimit: Number(dailySpinLimit),
      });
      setFeedback({ status: 'success', text: 'Global wheel configuration updated successfully.' });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Update failed: ' + err.message });
    }
  };

  const handleAddSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSectors || !sliceLabel.trim()) return;

    setEditorLoading(true);
    setFeedback(null);
    let imageUrl = '';

    try {
      if (sliceType === 'custom' && sliceFile) {
        const formData = new FormData();
        formData.append('image', sliceFile);
        const resp = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
          method: 'POST',
          body: formData,
        });
        const respData = await resp.json();
        if (respData.data && respData.data.url) {
          imageUrl = respData.data.url;
        } else {
          throw new Error('Image upload failed to Imgbb.');
        }
      }

      const secRef = push(ref(db, 'earningZoneConfig/wheelSectors'));
      await set(secRef, {
        label: sliceLabel.trim(),
        value: Number(sliceValue),
        type: sliceType,
        winRate: Number(sliceWinRate),
        dailyLimit: Number(sliceDailyLimit),
        isShowpiece: sliceShowpiece,
        imageUrl: imageUrl || null,
      });

      setSliceLabel('');
      setSliceValue(0);
      setSliceWinRate(10);
      setSliceDailyLimit(100);
      setSliceShowpiece(false);
      setSliceFile(null);

      setFeedback({ status: 'success', text: 'Wheel slice added successfully.' });
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed: ' + err.message });
    } finally {
      setEditorLoading(false);
    }
  };

  const handleDeleteSector = async (id: string) => {
    if (!canManageSectors) return;
    if (!confirm('Are you sure you want to delete this wheel slice?')) return;
    try {
      await set(ref(db, `earningZoneConfig/wheelSectors/${id}`), null);
      setFeedback({ status: 'success', text: 'Wheel slice deleted.' });
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed: ' + err.message });
    }
  };

  const handleAddMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMissions || !missionTitle.trim()) return;
    setFeedback(null);
    try {
      const missionRef = push(ref(db, 'missionConfig'));
      await set(missionRef, {
        title: missionTitle.trim(),
        type: missionType,
        targetValue: Number(missionTarget),
        rewardAmount: Number(missionRewardAmt),
        rewardType: missionRewardType,
        resetLimit: missionReset,
      });

      setMissionTitle('');
      setMissionTarget(3);
      setMissionRewardAmt(5);
      setFeedback({ status: 'success', text: 'Achievement mission added successfully.' });
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed: ' + err.message });
    }
  };

  const handleDeleteMission = async (id: string) => {
    if (!canManageMissions) return;
    if (!confirm('Are you sure you want to delete this mission config?')) return;
    try {
      await set(ref(db, `missionConfig/${id}`), null);
      setFeedback({ status: 'success', text: 'Mission deleted.' });
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed: ' + err.message });
    }
  };

  const handleProcessClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProcessClaims || !selectedClaim) return;
    if (!claimVoucherCode.trim()) {
      setFeedback({
        status: 'danger',
        text: 'Please fill out the voucher code / reward details.',
      });
      return;
    }
    if (pinEnabled && !claimVoucherPin.trim()) {
      setFeedback({ status: 'danger', text: 'Please fill out the voucher PIN.' });
      return;
    }

    setClaimLoading(true);
    setFeedback(null);
    try {
      const updates: any = {};
      updates[`earningZoneClaims/${selectedClaim.id}/status`] = 'completed';
      updates[`earningZoneClaims/${selectedClaim.id}/voucherCode`] = claimVoucherCode.trim();
      updates[`earningZoneClaims/${selectedClaim.id}/pinEnabled`] = pinEnabled;
      updates[`earningZoneClaims/${selectedClaim.id}/voucherPin`] = pinEnabled
        ? claimVoucherPin.trim()
        : null;
      updates[`earningZoneClaims/${selectedClaim.id}/adminNote`] = claimAdminNote.trim();
      updates[`earningZoneClaims/${selectedClaim.id}/processedAt`] = serverTimestamp();

      await update(ref(db), updates);

      const notifKey = push(ref(db, `users/${selectedClaim.userId}/notifications`)).key;
      const pinMsg = pinEnabled ? ` (PIN: ${claimVoucherPin.trim()})` : '';
      await set(ref(db, `users/${selectedClaim.userId}/notifications/${notifKey}`), {
        title: 'Earning Zone Reward Claimed!',
        message: `Your reward request for "${selectedClaim.itemLabel}" was approved. Code: ${claimVoucherCode.trim()}${pinMsg}. Notes: ${claimAdminNote.trim()}`,
        timestamp: serverTimestamp(),
      });

      setFeedback({ status: 'success', text: 'Claim request processed and dispatched!' });
      setSelectedClaim(null);
      setClaimVoucherCode('');
      setPinEnabled(false);
      setClaimVoucherPin('');
      setClaimAdminNote('');
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Approval failed: ' + err.message });
    } finally {
      setClaimLoading(false);
    }
  };

  const handleSaveMilestones = async () => {
    if (!canSaveMilestones) return;
    setSavingMilestones(true);
    setFeedback(null);
    try {
      await update(ref(db, 'earningZoneConfig'), {
        milestones: milestonesConfig,
      });
      setFeedback({ status: 'success', text: 'Milestone configuration updated successfully.' });
      fetchEarningZoneData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Update failed: ' + err.message });
    } finally {
      setSavingMilestones(false);
    }
  };

  const pendingClaimsCount = claims.filter((c) => c.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Earning Zone Manager
        </h1>
        <p className="text-sm text-muted">
          Configure Lucky Wheel slices, player achievement missions, milestone checkpoints, and
          voucher claims.
        </p>
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      <Tabs
        selectedKey={activeTab}
        onSelectionChange={(k) =>
          setActiveTab(String(k) as 'wheel' | 'missions' | 'claims' | 'audit' | 'milestones')
        }
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Earning zone sections" className="flex-wrap">
            <Tabs.Tab id="wheel">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles size={14} />
                Lucky Wheel
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="missions">
              <span className="inline-flex items-center gap-1.5">
                <Trophy size={14} />
                Daily Achievements
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="milestones">
              <span className="inline-flex items-center gap-1.5">
                <Award size={14} />
                Withdrawal Milestones
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="claims">
              <span className="inline-flex items-center gap-1.5">
                <Gift size={14} />
                Reward Claims
                <Chip color={pendingClaimsCount > 0 ? 'warning' : 'default'} variant="soft" size="sm">
                  {pendingClaimsCount}
                </Chip>
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="audit">
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck size={14} />
                Spin Logs Audit
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>

        {loading ? (
          <Skeleton className="mt-6 h-96 rounded-2xl" />
        ) : (
          <>
            <Tabs.Panel id="wheel" className="mt-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-5">
                  <Card>
                    <Card.Header>
                      <Card.Title>Wheel Config Settings</Card.Title>
                    </Card.Header>
                    <Card.Content className="space-y-4">
                      <Card variant="secondary">
                        <Card.Content className="flex flex-row items-center justify-between gap-3 p-3.5">
                          <span className="text-sm font-medium text-foreground">
                            Enable Spin Wheel Game
                          </span>
                          <Switch
                            isSelected={wheelEnabled}
                            isDisabled={!canSpinConfig}
                            onChange={setWheelEnabled}
                            aria-label="Enable spin wheel game"
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </Card.Content>
                      </Card>

                      <TextField fullWidth>
                        <Label>No. of Ads Required (Free Spin)</Label>
                        <Input
                          variant="secondary"
                          type="number"
                          value={String(adCountRequired)}
                          onChange={(e) => setAdCountRequired(Number(e.target.value))}
                        />
                      </TextField>

                      <TextField fullWidth>
                        <Label>Spin Cost (Rupees / Coins)</Label>
                        <Input
                          variant="secondary"
                          type="number"
                          value={String(spinCoinCost)}
                          onChange={(e) => setSpinCoinCost(Number(e.target.value))}
                        />
                      </TextField>

                      <TextField fullWidth>
                        <Label>Max Spins Allowed per User Daily</Label>
                        <Input
                          variant="secondary"
                          type="number"
                          value={String(dailySpinLimit)}
                          onChange={(e) => setDailySpinLimit(Number(e.target.value))}
                        />
                      </TextField>

                      {canSpinConfig && (
                        <Button variant="primary" fullWidth onPress={handleUpdateConfig}>
                          <Save size={15} />
                          Save Settings
                        </Button>
                      )}
                    </Card.Content>
                  </Card>

                  {canManageSectors && (
                  <Card>
                    <Card.Header>
                      <Card.Title>Add Wheel Slice Item</Card.Title>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleAddSector} className="space-y-4">
                        <TextField isRequired fullWidth>
                          <Label>Display Label</Label>
                          <Input
                            variant="secondary"
                            placeholder="e.g. ₹50 Amazon Code"
                            value={sliceLabel}
                            onChange={(e) => setSliceLabel(e.target.value)}
                          />
                        </TextField>

                        <Select
                          variant="secondary"
                          selectedKey={sliceType}
                          onSelectionChange={(k) => k && setSliceType(String(k) as Sector['type'])}
                          fullWidth
                        >
                          <Label>Item Type</Label>
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="coin" textValue="Coin Payout">
                                Coin Payout
                              </ListBox.Item>
                              <ListBox.Item id="diamond" textValue="Free Fire Diamonds">
                                Free Fire Diamonds
                              </ListBox.Item>
                              <ListBox.Item id="google_play" textValue="Google Play Voucher">
                                Google Play Voucher
                              </ListBox.Item>
                              <ListBox.Item id="amazon" textValue="Amazon Gift Voucher">
                                Amazon Gift Voucher
                              </ListBox.Item>
                              <ListBox.Item id="myntra" textValue="Myntra Voucher">
                                Myntra Voucher
                              </ListBox.Item>
                              <ListBox.Item id="custom" textValue="Custom Upload reward">
                                Custom Upload reward
                              </ListBox.Item>
                            </ListBox>
                          </Select.Popover>
                        </Select>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <TextField fullWidth>
                            <Label>Payout Value</Label>
                            <Input
                              variant="secondary"
                              type="number"
                              value={String(sliceValue)}
                              onChange={(e) => setSliceValue(Number(e.target.value))}
                            />
                          </TextField>
                          <TextField fullWidth>
                            <Label>Win Weight</Label>
                            <Input
                              variant="secondary"
                              type="number"
                              value={String(sliceWinRate)}
                              onChange={(e) => setSliceWinRate(Number(e.target.value))}
                            />
                          </TextField>
                          <TextField fullWidth>
                            <Label>Daily Limit</Label>
                            <Input
                              variant="secondary"
                              type="number"
                              value={String(sliceDailyLimit)}
                              onChange={(e) => setSliceDailyLimit(Number(e.target.value))}
                            />
                          </TextField>
                        </div>

                        <Card variant="secondary">
                          <Card.Content className="flex flex-row items-center justify-between gap-3 p-3">
                            <span className="text-xs font-medium text-foreground">
                              Showpiece Only (Cannot be won)
                            </span>
                            <Switch
                              isSelected={sliceShowpiece}
                              onChange={setSliceShowpiece}
                              aria-label="Showpiece only"
                            >
                              <Switch.Content>
                                <Switch.Control>
                                  <Switch.Thumb />
                                </Switch.Control>
                              </Switch.Content>
                            </Switch>
                          </Card.Content>
                        </Card>

                        {sliceType === 'custom' && (
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <Upload size={14} className="text-muted" />
                              Upload Custom Item Icon
                            </label>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => setSliceFile(e.target.files?.[0] || null)}
                              required
                              className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
                            />
                          </div>
                        )}

                        <Button
                          type="submit"
                          variant="primary"
                          fullWidth
                          isDisabled={editorLoading}
                        >
                          {editorLoading ? <Spinner size="sm" color="current" /> : <Plus size={15} />}
                          {editorLoading ? 'Adding...' : 'Add Sector Slice'}
                        </Button>
                      </form>
                    </Card.Content>
                  </Card>
                  )}
                </div>

                <div className="lg:col-span-7">
                  <Card>
                    <Card.Header>
                      <Card.Title>Current Wheel Slices ({sectors.length})</Card.Title>
                      <Card.Description>Weights normalize automatically across slices.</Card.Description>
                    </Card.Header>
                    <Card.Content className="p-0 sm:p-2">
                      <Table variant="secondary">
                        <Table.ScrollContainer>
                          <Table.Content aria-label="Wheel slices table">
                            <Table.Header>
                              <Table.Column isRowHeader>Label</Table.Column>
                              <Table.Column>Type</Table.Column>
                              <Table.Column>Value</Table.Column>
                              <Table.Column>Weight</Table.Column>
                              <Table.Column>Showpiece</Table.Column>
                              <Table.Column>Icon</Table.Column>
                              <Table.Column className="text-right">Action</Table.Column>
                            </Table.Header>
                            <Table.Body
                              renderEmptyState={() => (
                                <div className="py-10 text-center text-sm text-muted">
                                  No wheel slices configured yet.
                                </div>
                              )}
                            >
                              {sectors.map((s) => (
                                <Table.Row key={s.id}>
                                  <Table.Cell className="font-medium text-foreground">
                                    {s.label}
                                  </Table.Cell>
                                  <Table.Cell>
                                    <Chip variant="soft" color="accent" size="sm">
                                      {s.type.toUpperCase()}
                                    </Chip>
                                  </Table.Cell>
                                  <Table.Cell className="tabular-nums">{s.value}</Table.Cell>
                                  <Table.Cell className="tabular-nums">{s.winRate}</Table.Cell>
                                  <Table.Cell>
                                    <Chip
                                      color={s.isShowpiece ? 'warning' : 'default'}
                                      variant="soft"
                                      size="sm"
                                    >
                                      {s.isShowpiece ? 'Yes' : 'No'}
                                    </Chip>
                                  </Table.Cell>
                                  <Table.Cell>
                                    {s.imageUrl ? (
                                      <img
                                        src={s.imageUrl}
                                        alt="Icon"
                                        className="h-7 w-7 rounded object-cover"
                                      />
                                    ) : (
                                      <span className="text-xs text-muted">N/A</span>
                                    )}
                                  </Table.Cell>
                                  <Table.Cell className="text-right">
                                    {canManageSectors && (
                                      <Button
                                        isIconOnly
                                        variant="danger-soft"
                                        size="sm"
                                        aria-label={`Delete ${s.label}`}
                                        onPress={() => handleDeleteSector(s.id)}
                                      >
                                        <Trash2 size={14} />
                                      </Button>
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
                </div>
              </div>
            </Tabs.Panel>

            <Tabs.Panel id="missions" className="mt-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {canManageMissions && (
                <div className="lg:col-span-5">
                  <Card>
                    <Card.Header>
                      <Card.Title>Create Achievement Mission</Card.Title>
                    </Card.Header>
                    <Card.Content>
                      <form onSubmit={handleAddMission} className="space-y-4">
                        <TextField isRequired fullWidth>
                          <Label>Mission Title / Objective</Label>
                          <Input
                            variant="secondary"
                            placeholder="e.g. Play 5 squad battles"
                            value={missionTitle}
                            onChange={(e) => setMissionTitle(e.target.value)}
                          />
                        </TextField>

                        <Select
                          variant="secondary"
                          selectedKey={missionType}
                          onSelectionChange={(k) =>
                            k && setMissionType(String(k) as Mission['type'])
                          }
                          fullWidth
                        >
                          <Label>Objective Action Type</Label>
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="play_matches" textValue="Play Match entries">
                                Play Match entries
                              </ListBox.Item>
                              <ListBox.Item
                                id="booyah_matches"
                                textValue="Booyah (Rank 1 Placements)"
                              >
                                Booyah (Rank 1 Placements)
                              </ListBox.Item>
                              <ListBox.Item id="spin_wheel" textValue="Lucky Spins Made">
                                Lucky Spins Made
                              </ListBox.Item>
                              <ListBox.Item id="deposit_cash" textValue="Add Cash Deposits">
                                Add Cash Deposits
                              </ListBox.Item>
                              <ListBox.Item id="withdraw_cash" textValue="Requested Withdrawals">
                                Requested Withdrawals
                              </ListBox.Item>
                              <ListBox.Item
                                id="leaderboard_rank"
                                textValue="Reach Leaderboard Top 3"
                              >
                                Reach Leaderboard Top 3
                              </ListBox.Item>
                              <ListBox.Item
                                id="leaderboard_top50"
                                textValue="Reach Leaderboard Top 50"
                              >
                                Reach Leaderboard Top 50
                              </ListBox.Item>
                              <ListBox.Item id="profile_pic" textValue="Upload Custom Avatar">
                                Upload Custom Avatar
                              </ListBox.Item>
                            </ListBox>
                          </Select.Popover>
                        </Select>

                        <div className="grid grid-cols-2 gap-3">
                          <TextField isRequired fullWidth>
                            <Label>Target Count</Label>
                            <Input
                              variant="secondary"
                              type="number"
                              value={String(missionTarget)}
                              onChange={(e) => setMissionTarget(Number(e.target.value))}
                            />
                          </TextField>

                          <TextField isRequired fullWidth>
                            <Label>Reward Amount</Label>
                            <Input
                              variant="secondary"
                              type="number"
                              value={String(missionRewardAmt)}
                              onChange={(e) => setMissionRewardAmt(Number(e.target.value))}
                            />
                          </TextField>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <Select
                            variant="secondary"
                            selectedKey={missionRewardType}
                            onSelectionChange={(k) =>
                              k && setMissionRewardType(String(k) as Mission['rewardType'])
                            }
                            fullWidth
                          >
                            <Label>Reward Type</Label>
                            <Select.Trigger>
                              <Select.Value />
                              <Select.Indicator />
                            </Select.Trigger>
                            <Select.Popover>
                              <ListBox>
                                <ListBox.Item id="coin" textValue="Deposit Cash">
                                  Deposit Cash
                                </ListBox.Item>
                                <ListBox.Item id="bonus" textValue="Bonus Cash">
                                  Bonus Cash
                                </ListBox.Item>
                              </ListBox>
                            </Select.Popover>
                          </Select>

                          <Select
                            variant="secondary"
                            selectedKey={missionReset}
                            onSelectionChange={(k) =>
                              k && setMissionReset(String(k) as Mission['resetLimit'])
                            }
                            fullWidth
                          >
                            <Label>Auto-Reset Interval</Label>
                            <Select.Trigger>
                              <Select.Value />
                              <Select.Indicator />
                            </Select.Trigger>
                            <Select.Popover>
                              <ListBox>
                                <ListBox.Item id="daily" textValue="Daily Reset">
                                  Daily Reset
                                </ListBox.Item>
                                <ListBox.Item id="weekly" textValue="Weekly Reset">
                                  Weekly Reset
                                </ListBox.Item>
                                <ListBox.Item id="monthly" textValue="Monthly Reset">
                                  Monthly Reset
                                </ListBox.Item>
                                <ListBox.Item id="yearly" textValue="Yearly Reset">
                                  Yearly Reset
                                </ListBox.Item>
                                <ListBox.Item id="none" textValue="Lifetime (No Reset)">
                                  Lifetime (No Reset)
                                </ListBox.Item>
                              </ListBox>
                            </Select.Popover>
                          </Select>
                        </div>

                        <Button type="submit" variant="primary" fullWidth>
                          <Plus size={15} />
                          Add Mission
                        </Button>
                      </form>
                    </Card.Content>
                  </Card>
                </div>
                )}

                <div className={canManageMissions ? 'lg:col-span-7' : 'lg:col-span-12'}>
                  <Card>
                    <Card.Header>
                      <Card.Title>Active Achievements ({missions.length})</Card.Title>
                    </Card.Header>
                    <Card.Content className="p-0 sm:p-2">
                      <Table variant="secondary">
                        <Table.ScrollContainer>
                          <Table.Content aria-label="Achievement missions table">
                            <Table.Header>
                              <Table.Column isRowHeader>Title</Table.Column>
                              <Table.Column>Type</Table.Column>
                              <Table.Column>Target</Table.Column>
                              <Table.Column>Reward</Table.Column>
                              <Table.Column>Reset</Table.Column>
                              <Table.Column className="text-right">Del</Table.Column>
                            </Table.Header>
                            <Table.Body
                              renderEmptyState={() => (
                                <div className="py-10 text-center text-sm text-muted">
                                  No missions configured.
                                </div>
                              )}
                            >
                              {missions.map((m) => (
                                <Table.Row key={m.id}>
                                  <Table.Cell className="font-medium text-foreground">
                                    {m.title}
                                  </Table.Cell>
                                  <Table.Cell className="font-mono text-xs text-accent">
                                    {m.type.toUpperCase()}
                                  </Table.Cell>
                                  <Table.Cell className="tabular-nums">{m.targetValue}</Table.Cell>
                                  <Table.Cell className="font-semibold text-success tabular-nums">
                                    ₹{m.rewardAmount} ({m.rewardType.toUpperCase()})
                                  </Table.Cell>
                                  <Table.Cell className="text-xs text-muted">
                                    {m.resetLimit.toUpperCase()}
                                  </Table.Cell>
                                  <Table.Cell className="text-right">
                                    {canManageMissions && (
                                      <Button
                                        isIconOnly
                                        variant="danger-soft"
                                        size="sm"
                                        aria-label={`Delete ${m.title}`}
                                        onPress={() => handleDeleteMission(m.id)}
                                      >
                                        <Trash2 size={14} />
                                      </Button>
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
                </div>
              </div>
            </Tabs.Panel>

            <Tabs.Panel id="milestones" className="mt-6">
              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <Award size={17} className="text-accent" />
                    Configure Milestone Checkpoint Rewards
                  </Card.Title>
                  <Card.Description>
                    {activeMilestoneSubTab === 'withdraw' &&
                      'Configure rewards for cumulative completed withdrawal thresholds.'}
                    {activeMilestoneSubTab === 'matches' &&
                      'Configure rewards for total matches completed checkpoints.'}
                    {activeMilestoneSubTab === 'wins' &&
                      'Configure rewards for total Rank 1 match wins checkpoints.'}
                  </Card.Description>
                </Card.Header>
                <Card.Content className="space-y-5">
                  <Tabs
                    selectedKey={activeMilestoneSubTab}
                    onSelectionChange={(k) =>
                      setActiveMilestoneSubTab(String(k) as 'withdraw' | 'matches' | 'wins')
                    }
                  >
                    <Tabs.ListContainer>
                      <Tabs.List aria-label="Milestone category">
                        <Tabs.Tab id="withdraw">
                          Withdrawal Milestones
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="matches">
                          Matches Completed
                          <Tabs.Indicator />
                        </Tabs.Tab>
                        <Tabs.Tab id="wins">
                          Match Wins Checkpoints
                          <Tabs.Indicator />
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </Tabs>

                  <Table key={activeMilestoneSubTab} variant="secondary">
                    <Table.ScrollContainer>
                      <Table.Content aria-label="Milestone rewards table">
                        <Table.Header>
                          <Table.Column isRowHeader>Checkpoint Target</Table.Column>
                          <Table.Column>Reward Label / Name</Table.Column>
                          <Table.Column>Reward Type</Table.Column>
                          <Table.Column>Reward Value</Table.Column>
                        </Table.Header>
                        <Table.Body>
                          {milestoneTargets[activeMilestoneSubTab].map((amt) => {
                            const trackConfig = milestonesConfig[activeMilestoneSubTab] || {};
                            const cfg = trackConfig[amt] || { label: '', type: 'coin', value: 0 };
                            return (
                              <Table.Row key={amt}>
                                <Table.Cell className="font-semibold text-accent whitespace-nowrap">
                                  {activeMilestoneSubTab === 'withdraw' && `Withdraw ₹${amt}`}
                                  {activeMilestoneSubTab === 'matches' && `Complete ${amt} Matches`}
                                  {activeMilestoneSubTab === 'wins' && `Win Rank 1: ${amt} times`}
                                </Table.Cell>
                                <Table.Cell>
                                  <Input
                                    variant="secondary"
                                    placeholder="e.g. ₹50 Amazon Voucher"
                                    value={cfg.label}
                                    onChange={(e) => {
                                      setMilestonesConfig({
                                        ...milestonesConfig,
                                        [activeMilestoneSubTab]: {
                                          ...trackConfig,
                                          [amt]: { ...cfg, label: e.target.value },
                                        },
                                      });
                                    }}
                                  />
                                </Table.Cell>
                                <Table.Cell>
                                  <div className="min-w-[180px]">
                                    <Select
                                      variant="secondary"
                                      aria-label="Reward Type"
                                      selectedKey={cfg.type}
                                      onSelectionChange={(k) => {
                                        if (!k) return;
                                        setMilestonesConfig({
                                          ...milestonesConfig,
                                          [activeMilestoneSubTab]: {
                                            ...trackConfig,
                                            [amt]: { ...cfg, type: String(k) },
                                          },
                                        });
                                      }}
                                    >
                                      <Select.Trigger>
                                        <Select.Value />
                                        <Select.Indicator />
                                      </Select.Trigger>
                                      <Select.Popover>
                                        <ListBox>
                                          <ListBox.Item id="coin" textValue="Coin Direct Credit">
                                            Coin Direct Credit
                                          </ListBox.Item>
                                          <ListBox.Item
                                            id="google_play"
                                            textValue="Google Play Redeem Code"
                                          >
                                            Google Play Redeem Code
                                          </ListBox.Item>
                                          <ListBox.Item id="amazon" textValue="Amazon Gift Code">
                                            Amazon Gift Code
                                          </ListBox.Item>
                                          <ListBox.Item id="myntra" textValue="Myntra Voucher Code">
                                            Myntra Voucher Code
                                          </ListBox.Item>
                                          <ListBox.Item
                                            id="diamond"
                                            textValue="Free Fire Diamonds"
                                          >
                                            Free Fire Diamonds
                                          </ListBox.Item>
                                          <ListBox.Item id="custom" textValue="Custom Reward Item">
                                            Custom Reward Item
                                          </ListBox.Item>
                                        </ListBox>
                                      </Select.Popover>
                                    </Select>
                                  </div>
                                </Table.Cell>
                                <Table.Cell>
                                  <Input
                                    variant="secondary"
                                    type="number"
                                    className="w-28"
                                    value={String(cfg.value)}
                                    onChange={(e) => {
                                      setMilestonesConfig({
                                        ...milestonesConfig,
                                        [activeMilestoneSubTab]: {
                                          ...trackConfig,
                                          [amt]: { ...cfg, value: Number(e.target.value) },
                                        },
                                      });
                                    }}
                                  />
                                </Table.Cell>
                              </Table.Row>
                            );
                          })}
                        </Table.Body>
                      </Table.Content>
                    </Table.ScrollContainer>
                  </Table>

                  {canSaveMilestones && (
                    <div className="flex justify-end">
                      <Button
                        variant="primary"
                        onPress={handleSaveMilestones}
                        isDisabled={savingMilestones}
                      >
                        {savingMilestones ? (
                          <Spinner size="sm" color="current" />
                        ) : (
                          <Save size={15} />
                        )}
                        {savingMilestones ? 'Saving Configuration...' : 'Save Milestone Rewards'}
                      </Button>
                    </div>
                  )}
                </Card.Content>
              </Card>
            </Tabs.Panel>

            <Tabs.Panel id="claims" className="mt-6">
              <Card>
                <Card.Content className="p-0 sm:p-2">
                  <Table variant="secondary">
                    <Table.ScrollContainer>
                      <Table.Content aria-label="Reward claims table">
                        <Table.Header>
                          <Table.Column>Win Time</Table.Column>
                          <Table.Column isRowHeader>Player Details</Table.Column>
                          <Table.Column>Item Label</Table.Column>
                          <Table.Column>Type</Table.Column>
                          <Table.Column>Status</Table.Column>
                          <Table.Column>Voucher Code</Table.Column>
                          <Table.Column className="text-right">Actions</Table.Column>
                        </Table.Header>
                        <Table.Body
                          renderEmptyState={() => (
                            <div className="py-12 text-center text-sm text-muted">
                              No claims requested yet.
                            </div>
                          )}
                        >
                          {claims.map((c) => {
                            const winTime = new Date(c.timestamp).toLocaleString([], {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            });
                            return (
                              <Table.Row key={c.id}>
                                <Table.Cell className="whitespace-nowrap text-xs text-muted">
                                  {winTime}
                                </Table.Cell>
                                <Table.Cell>
                                  <div className="font-medium text-foreground">{c.userName}</div>
                                  <div className="text-xs text-muted">{c.userEmail}</div>
                                </Table.Cell>
                                <Table.Cell className="font-semibold text-accent">
                                  {c.itemLabel}
                                </Table.Cell>
                                <Table.Cell className="text-xs text-muted">
                                  {c.itemType.toUpperCase()}
                                </Table.Cell>
                                <Table.Cell>
                                  <Chip
                                    color={c.status === 'completed' ? 'success' : 'warning'}
                                    variant="soft"
                                    size="sm"
                                  >
                                    {c.status.toUpperCase()}
                                  </Chip>
                                </Table.Cell>
                                <Table.Cell className="font-mono text-xs">
                                  {c.voucherCode || <span className="text-muted">N/A</span>}
                                </Table.Cell>
                                <Table.Cell className="text-right">
                                  {c.status === 'pending' ? (
                                    canProcessClaims ? (
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        onPress={() => {
                                          setSelectedClaim(c);
                                          setClaimVoucherCode('');
                                          setPinEnabled(false);
                                          setClaimVoucherPin('');
                                          setClaimAdminNote('');
                                        }}
                                      >
                                        Process Claim
                                      </Button>
                                    ) : (
                                      <Chip variant="soft" size="sm">View only</Chip>
                                    )
                                  ) : (
                                    <Chip color="success" variant="soft" size="sm">
                                      <CheckCircle2 size={12} />
                                      Dispatched
                                    </Chip>
                                  )}
                                </Table.Cell>
                              </Table.Row>
                            );
                          })}
                        </Table.Body>
                      </Table.Content>
                    </Table.ScrollContainer>
                  </Table>
                </Card.Content>
              </Card>
            </Tabs.Panel>

            <Tabs.Panel id="audit" className="mt-6">
              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <Coins size={17} className="text-accent" />
                    Real-time Spin Logs History
                  </Card.Title>
                  <Card.Description>Latest 100 Lucky Wheel wins recorded across players.</Card.Description>
                </Card.Header>
                <Card.Content className="p-0 sm:p-2">
                  <Table variant="secondary">
                    <Table.ScrollContainer>
                      <Table.Content aria-label="Spin winnings audit table">
                        <Table.Header>
                          <Table.Column>Time</Table.Column>
                          <Table.Column isRowHeader>Player</Table.Column>
                          <Table.Column>Item Won</Table.Column>
                          <Table.Column>Type</Table.Column>
                          <Table.Column>Value</Table.Column>
                        </Table.Header>
                        <Table.Body
                          renderEmptyState={() => (
                            <div className="py-12 text-center text-sm text-muted">
                              No spin logs recorded yet.
                            </div>
                          )}
                        >
                          {spinHistory.map((h) => {
                            const winTime = new Date(h.timestamp).toLocaleString([], {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            });
                            return (
                              <Table.Row key={h.id}>
                                <Table.Cell className="whitespace-nowrap text-xs text-muted">
                                  {winTime}
                                </Table.Cell>
                                <Table.Cell>
                                  <div className="font-medium text-foreground">{h.userName}</div>
                                  <div className="text-xs text-muted">{h.userEmail}</div>
                                </Table.Cell>
                                <Table.Cell className="font-semibold text-accent">
                                  {h.itemLabel}
                                </Table.Cell>
                                <Table.Cell>
                                  <Chip variant="soft" size="sm">
                                    {h.itemType.toUpperCase()}
                                  </Chip>
                                </Table.Cell>
                                <Table.Cell className="tabular-nums">{h.value}</Table.Cell>
                              </Table.Row>
                            );
                          })}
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

      <Modal
        isOpen={Boolean(selectedClaim)}
        onOpenChange={(open) => !open && setSelectedClaim(null)}
      >
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              {selectedClaim && (
                <>
                  <Modal.Header>
                    <Modal.Heading>Process Reward Voucher</Modal.Heading>
                  </Modal.Header>
                  <form onSubmit={handleProcessClaim} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <Modal.Body className="space-y-4 pt-2">
                      <p className="text-sm text-muted">
                        Item:{' '}
                        <strong className="text-foreground">{selectedClaim.itemLabel}</strong> to{' '}
                        {selectedClaim.userName} ({selectedClaim.userEmail})
                      </p>

                      <TextField isRequired fullWidth>
                        <Label>Voucher / Redeem Code Details</Label>
                        <Input
                          variant="secondary"
                          value={claimVoucherCode}
                          onChange={(e) => setClaimVoucherCode(e.target.value)}
                          placeholder="e.g. Play Store code / Amazon voucher code"
                        />
                      </TextField>

                      <Card variant="secondary">
                        <Card.Content className="flex flex-row items-center justify-between gap-3 p-3">
                          <span className="text-sm font-medium text-foreground">
                            Enable Voucher PIN
                          </span>
                          <Switch
                            isSelected={pinEnabled}
                            onChange={setPinEnabled}
                            aria-label="Enable voucher PIN"
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </Card.Content>
                      </Card>

                      {pinEnabled && (
                        <TextField isRequired fullWidth>
                          <Label>Voucher PIN</Label>
                          <Input
                            variant="secondary"
                            value={claimVoucherPin}
                            onChange={(e) => setClaimVoucherPin(e.target.value)}
                            placeholder="e.g. 1234 / PIN code"
                          />
                        </TextField>
                      )}

                      <TextField fullWidth>
                        <Label>Admin Notes (Optional)</Label>
                        <TextArea
                          variant="secondary"
                          rows={2}
                          value={claimAdminNote}
                          onChange={(e) => setClaimAdminNote(e.target.value)}
                          placeholder="e.g. Sent directly to registered email"
                        />
                      </TextField>
                    </Modal.Body>
                    <Modal.Footer className="gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        onPress={() => setSelectedClaim(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" isDisabled={claimLoading}>
                        {claimLoading && <Spinner size="sm" color="current" />}
                        {claimLoading ? 'Processing...' : 'Approve & Dispatch'}
                      </Button>
                    </Modal.Footer>
                  </form>
                </>
              )}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminEarningZone;
