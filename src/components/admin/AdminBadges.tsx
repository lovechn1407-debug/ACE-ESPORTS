import React, { useEffect, useRef, useState } from 'react';
import { ref, get, push, set, remove, update } from 'firebase/database';
import { db } from '../../firebase';
import { uploadImageOptimized } from '../../utils/uploadImage';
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
  SearchField,
  Select,
  Skeleton,
  Spinner,
  Table,
  Tabs,
  TextField,
} from '@heroui/react';
import {
  Award,
  BadgeCheck,
  Check,
  Circle,
  Frame,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import FramedAvatar from '../common/FramedAvatar';
import {
  ensurePresetAvatarFrames,
  FRAME_EFFECTS,
  FRAME_PRESET_COLORS,
  resolveDefaultFrameColor,
  type AvatarFrameItem,
  type FrameEffect,
} from '../../utils/avatarFrames';

type BadgeEffect = 'light-sweep' | 'glow' | 'glitter-shine' | 'sparkle';

interface BadgeItem {
  id: string;
  name: string;
  imageUrl: string;
  effect?: BadgeEffect;
  effectColor?: string;
}

interface UserItem {
  uid: string;
  displayName: string;
  email: string;
  gameUid?: string;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
  appliedFrameUrl?: string;
  appliedFrameEffect?: string;
  appliedFrameColor?: string;
  photoURL?: string;
}

const EFFECTS: { id: BadgeEffect; label: string; desc: string }[] = [
  { id: 'light-sweep', label: 'Light Sweep', desc: 'A bright beam sweeps across the badge' },
  { id: 'glow', label: 'Glow', desc: 'Pulsating outer glow aura' },
  { id: 'glitter-shine', label: 'Glitter Shine', desc: 'Rapid multi-beam shimmer effect' },
  { id: 'sparkle', label: 'Sparkle', desc: 'Animated star sparks around badge' },
];

const renderEffectIcon = (id: BadgeEffect) => {
  switch (id) {
    case 'light-sweep':
      return <Sparkles size={15} />;
    case 'glow':
      return <Circle size={15} />;
    case 'glitter-shine':
      return <Sun size={15} />;
    case 'sparkle':
      return <Star size={15} />;
  }
};

const PRESET_COLORS = [
  { label: 'Gold', hex: '#FACC15' },
  { label: 'White', hex: '#FFFFFF' },
  { label: 'Cyan', hex: '#22D3EE' },
  { label: 'Violet', hex: '#A78BFA' },
  { label: 'Pink', hex: '#F472B6' },
  { label: 'Orange', hex: '#FB923C' },
  { label: 'Green', hex: '#4ADE80' },
  { label: 'Red', hex: '#F87171' },
  { label: 'Sky', hex: '#38BDF8' },
  { label: 'Lime', hex: '#A3E635' },
];

const hexToRgbStr = (hex: string): string => {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16) || 255;
  const g = parseInt(clean.substring(2, 4), 16) || 255;
  const b = parseInt(clean.substring(4, 6), 16) || 255;
  return `${r}, ${g}, ${b}`;
};

const AdminBadges: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canCreate = canControl('badges', 'create');
  const canDelete = canControl('badges', 'delete');
  const canStyle = canControl('badges', 'style');
  const canAssign = canControl('badges', 'assign');

  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [frames, setFrames] = useState<AvatarFrameItem[]>([]);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [activeAssetTab, setActiveAssetTab] = useState<'badges' | 'frames'>('badges');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [selectedBadgeUrl, setSelectedBadgeUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [badgeName, setBadgeName] = useState('');
  const [badgeFile, setBadgeFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [configuringBadgeId, setConfiguringBadgeId] = useState<string | null>(null);
  const [configEffect, setConfigEffect] = useState<BadgeEffect>('light-sweep');
  const [configColor, setConfigColor] = useState('#FACC15');
  const [savingStyle, setSavingStyle] = useState(false);

  // Avatar Frame States
  const [frameName, setFrameName] = useState('');
  const [frameFile, setFrameFile] = useState<File | null>(null);
  const [frameColorInput, setFrameColorInput] = useState('#FACC15');
  const [uploadingFrame, setUploadingFrame] = useState(false);
  const frameFileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFrameUsers, setSelectedFrameUsers] = useState<string[]>([]);
  const [selectedFrameUrl, setSelectedFrameUrl] = useState<string>('');
  const [configuringFrameId, setConfiguringFrameId] = useState<string | null>(null);
  const [configFrameEffect, setConfigFrameEffect] = useState<FrameEffect>('energy-aura');
  const [configFrameColor, setConfigFrameColor] = useState('#FACC15');
  const [savingFrameStyle, setSavingFrameStyle] = useState(false);

  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const fetchBadgesAndUsers = async () => {
    try {
      const badgesSnap = await get(ref(db, 'uploads/badges'));
      const badgesList: BadgeItem[] = [];
      if (badgesSnap.exists()) {
        Object.entries(badgesSnap.val()).forEach(([id, val]: any) => {
          badgesList.push({
            id,
            name: val.name,
            imageUrl: val.imageUrl,
            effect: val.effect || 'light-sweep',
            effectColor: val.effectColor || '#FFFFFF',
          });
        });
      }
      setBadges(badgesList);

      const loadedFrames = await ensurePresetAvatarFrames(db);
      setFrames(loadedFrames);

      const usersSnap = await get(ref(db, 'users'));
      const usersList: UserItem[] = [];
      if (usersSnap.exists()) {
        Object.entries(usersSnap.val()).forEach(([uid, val]: any) => {
          usersList.push({
            uid,
            displayName: val.displayName || 'Unnamed User',
            email: val.email || 'N/A',
            gameUid: val.gameUid || '',
            appliedBadgeUrl: val.appliedBadgeUrl || '',
            appliedBadgeEffect: val.appliedBadgeEffect || '',
            appliedBadgeColor: val.appliedBadgeColor || '',
            appliedFrameUrl: val.appliedFrameUrl || '',
            appliedFrameEffect: val.appliedFrameEffect || '',
            appliedFrameColor: val.appliedFrameColor || '',
            photoURL: val.photoURL || '',
          });
        });
      }
      setUsers(usersList);
    } catch (err) {
      console.error('Error loading badges/users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBadgesAndUsers();
  }, []);

  const handleCreateBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    setFeedback(null);
    if (!badgeName.trim() || !badgeFile) {
      setFeedback({ status: 'danger', text: 'Please fill badge name and choose an image file.' });
      return;
    }
    setUploading(true);
    try {
      const uploadedUrl = await uploadImageOptimized(badgeFile, { maxDimension: 512 });
      const newBadgeRef = push(ref(db, 'uploads/badges'));
      await set(newBadgeRef, {
        name: badgeName.trim(),
        imageUrl: uploadedUrl,
        effect: 'light-sweep',
        effectColor: '#FFFFFF',
      });
      setBadgeName('');
      setBadgeFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({ status: 'success', text: 'Badge created successfully!' });
      await fetchBadgesAndUsers();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error: ' + err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteBadge = async (id: string) => {
    if (!canDelete) return;
    if (!confirm('Delete this badge?')) return;
    await remove(ref(db, `uploads/badges/${id}`));
    setFeedback({ status: 'success', text: 'Badge removed.' });
    await fetchBadgesAndUsers();
  };

  const openConfig = (badge: BadgeItem) => {
    if (!canStyle) return;
    setConfiguringBadgeId(badge.id);
    setConfigEffect(badge.effect || 'light-sweep');
    setConfigColor(badge.effectColor || '#FFFFFF');
  };

  const handleSaveStyle = async () => {
    if (!canStyle || !configuringBadgeId) return;
    setSavingStyle(true);
    setFeedback(null);
    try {
      const badge = badges.find((b) => b.id === configuringBadgeId);
      if (!badge) throw new Error('Badge not found');

      const updates: any = {};
      updates[`uploads/badges/${configuringBadgeId}/effect`] = configEffect;
      updates[`uploads/badges/${configuringBadgeId}/effectColor`] = configColor;

      users.forEach((u) => {
        if (u.appliedBadgeUrl === badge.imageUrl) {
          updates[`users/${u.uid}/appliedBadgeEffect`] = configEffect;
          updates[`users/${u.uid}/appliedBadgeColor`] = configColor;
        }
      });

      await update(ref(db), updates);
      await fetchBadgesAndUsers();
      setConfiguringBadgeId(null);
      setFeedback({ status: 'success', text: 'Badge animation style saved & synced to players.' });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error saving style: ' + err.message });
    } finally {
      setSavingStyle(false);
    }
  };

  const handleSelectUser = (uid: string, checked: boolean) =>
    setSelectedUsers((prev) => (checked ? [...prev, uid] : prev.filter((id) => id !== uid)));

  const handleSelectAllVisible = (checked: boolean, visibleUids: string[]) =>
    setSelectedUsers(checked ? visibleUids : []);

  const handleApplyBadge = async () => {
    if (!canAssign) return;
    if (selectedUsers.length === 0) {
      setFeedback({ status: 'danger', text: 'Select at least one player first.' });
      return;
    }
    if (
      !confirm(
        selectedBadgeUrl
          ? `Apply badge to ${selectedUsers.length} user(s)?`
          : `Remove badge from ${selectedUsers.length} user(s)?`
      )
    ) {
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const updates: any = {};
      const badgeData = badges.find((b) => b.imageUrl === selectedBadgeUrl);
      selectedUsers.forEach((uid) => {
        updates[`/users/${uid}/appliedBadgeUrl`] = selectedBadgeUrl || null;
        updates[`/users/${uid}/appliedBadgeEffect`] = selectedBadgeUrl
          ? badgeData?.effect || 'light-sweep'
          : null;
        updates[`/users/${uid}/appliedBadgeColor`] = selectedBadgeUrl
          ? badgeData?.effectColor || '#FFFFFF'
          : null;
      });
      await update(ref(db), updates);
      setFeedback({
        status: 'success',
        text: `Updated badges for ${selectedUsers.length} player(s).`,
      });
      setSelectedUsers([]);
      await fetchBadgesAndUsers();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    setFeedback(null);
    if (!frameName.trim() || !frameFile) {
      setFeedback({ status: 'danger', text: 'Please enter frame name and choose a PNG image.' });
      return;
    }
    setUploadingFrame(true);
    try {
      const uploadedUrl = await uploadImageOptimized(frameFile, { maxDimension: 512 });
      const newFrameRef = push(ref(db, 'uploads/avatarFrames'));
      await set(newFrameRef, {
        name: frameName.trim(),
        imageUrl: uploadedUrl,
        effect: 'energy-aura',
        effectColor: frameColorInput || '#FACC15',
      });
      setFrameName('');
      setFrameFile(null);
      if (frameFileInputRef.current) frameFileInputRef.current.value = '';
      setFeedback({ status: 'success', text: 'Avatar frame created successfully!' });
      await fetchBadgesAndUsers();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error: ' + err.message });
    } finally {
      setUploadingFrame(false);
    }
  };

  const handleDeleteFrame = async (frame: AvatarFrameItem) => {
    if (!canDelete || frame.isPreset) return;
    if (!confirm(`Delete avatar frame "${frame.name}"?`)) return;
    await remove(ref(db, `uploads/avatarFrames/${frame.id}`));
    setFeedback({ status: 'success', text: 'Avatar frame removed.' });
    await fetchBadgesAndUsers();
  };

  const openFrameConfig = (frame: AvatarFrameItem) => {
    if (!canStyle) return;
    setConfiguringFrameId(frame.id);
    setConfigFrameEffect(frame.effect || 'energy-aura');
    setConfigFrameColor(resolveDefaultFrameColor(frame.imageUrl, frame.effectColor));
  };

  const handleSaveFrameStyle = async () => {
    if (!canStyle || !configuringFrameId) return;
    setSavingFrameStyle(true);
    setFeedback(null);
    try {
      const frame = frames.find((f) => f.id === configuringFrameId);
      if (!frame) throw new Error('Frame not found');

      const updates: any = {};
      updates[`uploads/avatarFrames/${configuringFrameId}/effect`] = configFrameEffect;
      updates[`uploads/avatarFrames/${configuringFrameId}/effectColor`] = configFrameColor;

      users.forEach((u) => {
        if (u.appliedFrameUrl === frame.imageUrl) {
          updates[`users/${u.uid}/appliedFrameEffect`] = configFrameEffect;
          updates[`users/${u.uid}/appliedFrameColor`] = configFrameColor;
        }
      });

      await update(ref(db), updates);
      await fetchBadgesAndUsers();
      setConfiguringFrameId(null);
      setFeedback({
        status: 'success',
        text: 'Avatar frame VFX & color saved and synced to players.',
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error saving frame VFX: ' + err.message });
    } finally {
      setSavingFrameStyle(false);
    }
  };

  const handleSelectFrameUser = (uid: string, checked: boolean) =>
    setSelectedFrameUsers((prev) => (checked ? [...prev, uid] : prev.filter((id) => id !== uid)));

  const handleSelectAllFrameUsers = (checked: boolean, visibleUids: string[]) =>
    setSelectedFrameUsers(checked ? visibleUids : []);

  const handleApplyFrame = async () => {
    if (!canAssign) return;
    if (selectedFrameUsers.length === 0) {
      setFeedback({ status: 'danger', text: 'Select at least one player first.' });
      return;
    }
    if (
      !confirm(
        selectedFrameUrl
          ? `Apply avatar frame to ${selectedFrameUsers.length} player(s)?`
          : `Remove avatar frame from ${selectedFrameUsers.length} player(s)?`
      )
    ) {
      return;
    }
    setLoading(true);
    setFeedback(null);
    try {
      const updates: any = {};
      const frameData = frames.find((f) => f.imageUrl === selectedFrameUrl);
      selectedFrameUsers.forEach((uid) => {
        updates[`/users/${uid}/appliedFrameUrl`] = selectedFrameUrl || null;
        updates[`/users/${uid}/appliedFrameEffect`] = selectedFrameUrl
          ? frameData?.effect || 'energy-aura'
          : null;
        updates[`/users/${uid}/appliedFrameColor`] = selectedFrameUrl
          ? resolveDefaultFrameColor(selectedFrameUrl, frameData?.effectColor)
          : null;
      });
      await update(ref(db), updates);
      setFeedback({
        status: 'success',
        text: `Updated avatar frames for ${selectedFrameUsers.length} player(s).`,
      });
      setSelectedFrameUsers([]);
      await fetchBadgesAndUsers();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.uid.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.gameUid && u.gameUid.toLowerCase().includes(searchQuery.toLowerCase()))
  );
  const visibleUids = filteredUsers.map((u) => u.uid);

  const configuringBadge = badges.find((b) => b.id === configuringBadgeId) || null;
  const configuringFrame = frames.find((f) => f.id === configuringFrameId) || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Badges &amp; Avatar Frames
        </h1>
        <p className="text-sm text-muted">
          Manage player V-Badges and animated Avatar Frames with color-matched VFX effects.
        </p>
      </div>

      <Tabs
        selectedKey={activeAssetTab}
        onSelectionChange={(k) => {
          setActiveAssetTab(String(k) as 'badges' | 'frames');
          setFeedback(null);
        }}
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Badge and Frame management sections">
            <Tabs.Tab id="badges">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <BadgeCheck size={15} />
                V-Badges ({badges.length})
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="frames">
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <Frame size={15} />
                Avatar Frames ({frames.length})
              </span>
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {activeAssetTab === 'frames' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Upload Frame + Frames Gallery */}
          <div className="space-y-6 lg:col-span-4">
            {canCreate && (
              <Card>
                <Card.Header>
                  <Card.Title className="flex items-center gap-2">
                    <Frame size={17} className="text-warning" />
                    Add Custom Avatar Frame
                  </Card.Title>
                  <Card.Description>
                    PNG frame with transparent center square cutout works best.
                  </Card.Description>
                </Card.Header>
                <Card.Content>
                  <form onSubmit={handleCreateFrame} className="space-y-4">
                    <TextField isRequired fullWidth>
                      <Label>Frame Name</Label>
                      <Input
                        variant="secondary"
                        placeholder="e.g. Royal Gold Frame"
                        value={frameName}
                        onChange={(e) => setFrameName(e.target.value)}
                      />
                    </TextField>

                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-foreground">VFX Aura Color</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={frameColorInput}
                          onChange={(e) => setFrameColorInput(e.target.value)}
                          className="h-9 w-11 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                        />
                        <Input
                          variant="secondary"
                          value={frameColorInput}
                          onChange={(e) => setFrameColorInput(e.target.value)}
                          maxLength={7}
                          className="font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Upload size={14} className="text-muted" />
                        Frame PNG Image
                      </label>
                      <input
                        type="file"
                        ref={frameFileInputRef}
                        accept="image/*"
                        onChange={(e) => setFrameFile(e.target.files?.[0] || null)}
                        required
                        className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                      />
                    </div>

                    <Button type="submit" variant="primary" fullWidth isDisabled={uploadingFrame}>
                      {uploadingFrame && <Spinner size="sm" color="current" />}
                      {uploadingFrame ? 'Uploading...' : 'Save Avatar Frame'}
                    </Button>
                  </form>
                </Card.Content>
              </Card>
            )}

            <Card>
              <Card.Header>
                <Card.Title>Available Frames ({frames.length})</Card.Title>
                <Card.Description>
                  Built-in preset frames + uploaded custom frames. Click Style for VFX tuning.
                </Card.Description>
              </Card.Header>
              <Card.Content>
                <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
                  {frames.map((fr) => (
                    <Card key={fr.id} variant="secondary">
                      <Card.Content className="flex flex-row items-center gap-3.5 p-3.5">
                        <div className="py-1 pl-1">
                          <FramedAvatar
                            src="https://ui-avatars.com/api/?name=A&background=0F172A&color=FACC15&bold=true"
                            alt={fr.name}
                            size={44}
                            frameUrl={fr.imageUrl}
                            frameEffect={fr.effect || 'energy-aura'}
                            frameColor={fr.effectColor}
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {fr.name}
                            </span>
                            {fr.isPreset && (
                              <Chip size="sm" variant="soft" color="warning">
                                Preset
                              </Chip>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Chip variant="soft" color="accent" size="sm">
                              {fr.effect || 'energy-aura'}
                            </Chip>
                            <span
                              className="inline-block h-3 w-3 rounded-full"
                              style={{ background: fr.effectColor || '#FACC15' }}
                            />
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col gap-1">
                          {canStyle && (
                            <Button
                              variant="tertiary"
                              size="sm"
                              onPress={() => openFrameConfig(fr)}
                            >
                              <Sliders size={13} />
                              Style
                            </Button>
                          )}
                          {canDelete && !fr.isPreset && (
                            <Button
                              variant="danger-soft"
                              size="sm"
                              onPress={() => handleDeleteFrame(fr)}
                            >
                              <Trash2 size={13} />
                              Del
                            </Button>
                          )}
                        </div>
                      </Card.Content>
                    </Card>
                  ))}
                </div>
              </Card.Content>
            </Card>
          </div>

          {/* Right Column: Frame VFX Config + Apply to Players */}
          <div className="space-y-6 lg:col-span-8">
            {configuringFrame && (
              <Card variant="secondary">
                <Card.Header className="flex flex-row items-center justify-between gap-3">
                  <div>
                    <Card.Title className="flex items-center gap-2">
                      <Sliders size={17} className="text-warning" />
                      Configure Frame VFX — {configuringFrame.name}
                    </Card.Title>
                    <Card.Description>
                      Same-color aura, shimmer sweep &amp; spark VFX synced to all players wearing
                      this frame.
                    </Card.Description>
                  </div>
                  <Button
                    isIconOnly
                    variant="ghost"
                    size="sm"
                    aria-label="Close frame style editor"
                    onPress={() => setConfiguringFrameId(null)}
                  >
                    <X size={16} />
                  </Button>
                </Card.Header>
                <Card.Content>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                    <div className="space-y-5 md:col-span-7">
                      <div className="space-y-2">
                        <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                          Frame VFX Style
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {FRAME_EFFECTS.map((eff) => {
                            const isSelected = configFrameEffect === eff.id;
                            return (
                              <Button
                                key={eff.id}
                                variant={isSelected ? 'primary' : 'tertiary'}
                                onPress={() => setConfigFrameEffect(eff.id)}
                                className="h-auto flex-col items-start gap-1 py-2.5 text-left"
                              >
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                  <Sparkles size={14} />
                                  {eff.label}
                                </span>
                                <span className="text-[11px] font-normal whitespace-normal opacity-80">
                                  {eff.desc}
                                </span>
                              </Button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                          Matching VFX Color
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {FRAME_PRESET_COLORS.map((c) => {
                            const selected =
                              configFrameColor.toLowerCase() === c.hex.toLowerCase();
                            return (
                              <button
                                key={c.hex}
                                type="button"
                                onClick={() => setConfigFrameColor(c.hex)}
                                title={c.label}
                                className="h-7 w-7 cursor-pointer rounded-full transition-transform hover:scale-110"
                                style={{
                                  background: c.hex,
                                  boxShadow: selected
                                    ? `0 0 0 2px var(--surface), 0 0 0 4px ${c.hex}`
                                    : undefined,
                                }}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-3">
                          <input
                            type="color"
                            value={configFrameColor}
                            onChange={(e) => setConfigFrameColor(e.target.value)}
                            className="h-9 w-11 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                          />
                          <Input
                            variant="secondary"
                            value={configFrameColor}
                            onChange={(e) => setConfigFrameColor(e.target.value)}
                            maxLength={7}
                            className="font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4 md:col-span-5">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Live Banner &amp; Badge Preview
                      </p>
                      <Card>
                        <Card.Content className="flex flex-col items-center gap-4 p-5">
                          <div
                            className="flex w-full items-center gap-3 rounded-lg px-3.5 py-3"
                            style={{
                              background:
                                "url('/images/list_item_bg.webp') no-repeat center center / cover",
                            }}
                          >
                            <span className="text-xs font-extrabold text-white">#1</span>
                            <FramedAvatar
                              src="https://ui-avatars.com/api/?name=ACE&background=7F1D1D&color=FFFFFF&bold=true"
                              alt="Preview"
                              size={42}
                              frameUrl={configuringFrame.imageUrl}
                              frameEffect={configFrameEffect}
                              frameColor={configFrameColor}
                            />
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-warning">
                                PlayerName
                              </span>
                              {badges[0]?.imageUrl && (
                                <span
                                  className="badge-sweep-wrap relative z-10 inline-block h-[18px] w-[18px] shrink-0"
                                  data-effect={badges[0].effect || 'light-sweep'}
                                  style={{
                                    ['--badge-color' as any]: hexToRgbStr(
                                      badges[0].effectColor || '#FFFFFF'
                                    ),
                                  }}
                                >
                                  <img
                                    src={badges[0].imageUrl}
                                    alt="badge"
                                    className="block h-[18px] w-[18px] object-contain"
                                  />
                                </span>
                              )}
                            </div>
                          </div>

                          <Chip variant="soft" size="sm">
                            {configFrameEffect} · {configFrameColor}
                          </Chip>
                        </Card.Content>
                      </Card>

                      <Button
                        variant="primary"
                        fullWidth
                        onPress={handleSaveFrameStyle}
                        isDisabled={savingFrameStyle}
                      >
                        {savingFrameStyle ? (
                          <Spinner size="sm" color="current" />
                        ) : (
                          <Check size={15} />
                        )}
                        {savingFrameStyle ? 'Saving...' : 'Save Frame Style'}
                      </Button>
                    </div>
                  </div>
                </Card.Content>
              </Card>
            )}

            <Card>
              <Card.Header>
                <Card.Title>Apply Avatar Frames to Players</Card.Title>
                <Card.Description>
                  Select players and assign or remove an animated avatar frame.
                </Card.Description>
              </Card.Header>
              <Card.Content className="space-y-4">
                {canAssign && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-secondary p-3">
                    <Checkbox
                      variant="secondary"
                      isSelected={
                        visibleUids.length > 0 &&
                        visibleUids.every((id) => selectedFrameUsers.includes(id))
                      }
                      onChange={(checked) => handleSelectAllFrameUsers(checked, visibleUids)}
                    >
                      <Checkbox.Content className="gap-2.5">
                        <Checkbox.Control>
                          <Checkbox.Indicator />
                        </Checkbox.Control>
                        <Label className="text-xs font-normal text-foreground">
                          Select All Visible ({visibleUids.length})
                        </Label>
                      </Checkbox.Content>
                    </Checkbox>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-[210px]">
                        <Select
                          variant="secondary"
                          aria-label="Select avatar frame to apply"
                          selectedKey={selectedFrameUrl || '__remove__'}
                          onSelectionChange={(k) => {
                            const val = String(k || '__remove__');
                            setSelectedFrameUrl(val === '__remove__' ? '' : val);
                          }}
                        >
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="__remove__" textValue="-- Remove Frame --">
                                -- Remove Frame --
                              </ListBox.Item>
                              {frames.map((fr) => (
                                <ListBox.Item key={fr.id} id={fr.imageUrl} textValue={fr.name}>
                                  {fr.name}
                                </ListBox.Item>
                              ))}
                            </ListBox>
                          </Select.Popover>
                        </Select>
                      </div>

                      <Button
                        variant="primary"
                        size="sm"
                        onPress={handleApplyFrame}
                        isDisabled={selectedFrameUsers.length === 0}
                      >
                        <Frame size={14} />
                        Apply Frame ({selectedFrameUsers.length})
                      </Button>
                    </div>
                  </div>
                )}

                <SearchField
                  value={searchQuery}
                  onChange={setSearchQuery}
                  aria-label="Search player for frame assignment"
                  fullWidth
                >
                  <SearchField.Group>
                    <SearchField.SearchIcon />
                    <SearchField.Input placeholder="Search player by Display Name, Email, UID, or In-Game UID..." />
                    <SearchField.ClearButton />
                  </SearchField.Group>
                </SearchField>

                {loading ? (
                  <Skeleton className="h-72 rounded-xl" />
                ) : (
                  <Table variant="secondary">
                    <Table.ScrollContainer className="max-h-[540px]">
                      <Table.Content aria-label="Players avatar frame table">
                        <Table.Header>
                          <Table.Column className="w-10">Pick</Table.Column>
                          <Table.Column>Avatar &amp; Frame</Table.Column>
                          <Table.Column isRowHeader>Name</Table.Column>
                          <Table.Column>In-Game ID</Table.Column>
                          <Table.Column>Active Frame</Table.Column>
                        </Table.Header>
                        <Table.Body
                          renderEmptyState={() => (
                            <div className="py-10 text-center text-sm text-muted">
                              No players found.
                            </div>
                          )}
                        >
                          {filteredUsers.map((u) => {
                            const avatarUrl =
                              u.photoURL ||
                              `https://ui-avatars.com/api/?name=${encodeURIComponent(u.displayName)}&background=1E293B&color=E2E8F0&bold=true`;
                            const matchedFrame = frames.find(
                              (f) => f.imageUrl === u.appliedFrameUrl
                            );

                            return (
                              <Table.Row key={u.uid}>
                                <Table.Cell>
                                  <Checkbox
                                    variant="secondary"
                                    aria-label={`Select ${u.displayName}`}
                                    isSelected={selectedFrameUsers.includes(u.uid)}
                                    onChange={(checked) =>
                                      handleSelectFrameUser(u.uid, checked)
                                    }
                                  >
                                    <Checkbox.Content>
                                      <Checkbox.Control>
                                        <Checkbox.Indicator />
                                      </Checkbox.Control>
                                    </Checkbox.Content>
                                  </Checkbox>
                                </Table.Cell>
                                <Table.Cell>
                                  <div className="py-1.5 pl-1">
                                    <FramedAvatar
                                      src={avatarUrl}
                                      alt={u.displayName}
                                      size={36}
                                      frameUrl={u.appliedFrameUrl}
                                      frameEffect={
                                        matchedFrame?.effect || u.appliedFrameEffect
                                      }
                                      frameColor={
                                        matchedFrame?.effectColor || u.appliedFrameColor
                                      }
                                    />
                                  </div>
                                </Table.Cell>
                                <Table.Cell className="font-medium text-foreground">
                                  {u.displayName}
                                </Table.Cell>
                                <Table.Cell className="text-xs text-muted">
                                  {u.gameUid || 'N/A'}
                                </Table.Cell>
                                <Table.Cell className="text-xs">
                                  {matchedFrame ? (
                                    <Chip size="sm" variant="soft" color="warning">
                                      {matchedFrame.name}
                                    </Chip>
                                  ) : u.appliedFrameUrl ? (
                                    <Chip size="sm" variant="soft" color="accent">
                                      Custom Frame
                                    </Chip>
                                  ) : (
                                    <span className="text-muted">None</span>
                                  )}
                                </Table.Cell>
                              </Table.Row>
                            );
                          })}
                        </Table.Body>
                      </Table.Content>
                    </Table.ScrollContainer>
                  </Table>
                )}
              </Card.Content>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Create + Gallery */}
        <div className="space-y-6 lg:col-span-4">
          {canCreate && (
          <Card>
            <Card.Header>
              <Card.Title className="flex items-center gap-2">
                <BadgeCheck size={17} className="text-accent" />
                Create New Badge
              </Card.Title>
              <Card.Description>PNG icons with transparent backgrounds work best.</Card.Description>
            </Card.Header>
            <Card.Content>
              <form onSubmit={handleCreateBadge} className="space-y-4">
                <TextField isRequired fullWidth>
                  <Label>Badge Name</Label>
                  <Input
                    variant="secondary"
                    placeholder="e.g. Champion, Pro Player"
                    value={badgeName}
                    onChange={(e) => setBadgeName(e.target.value)}
                  />
                </TextField>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Upload size={14} className="text-muted" />
                    Badge Image
                  </label>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={(e) => setBadgeFile(e.target.files?.[0] || null)}
                    required
                    className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-default file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-default/80"
                  />
                </div>

                <Button type="submit" variant="primary" fullWidth isDisabled={uploading}>
                  {uploading && <Spinner size="sm" color="current" />}
                  {uploading ? 'Uploading...' : 'Save Badge'}
                </Button>
              </form>
            </Card.Content>
          </Card>
          )}

          <Card>
            <Card.Header>
              <Card.Title>Available Badges ({badges.length})</Card.Title>
              <Card.Description>Click Style to configure glow &amp; sweep colors.</Card.Description>
            </Card.Header>
            <Card.Content>
              {badges.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No badges uploaded yet.</p>
              ) : (
                <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                  {badges.map((b) => {
                    const rgbStr = hexToRgbStr(b.effectColor || '#FFFFFF');
                    return (
                      <Card key={b.id} variant="secondary">
                        <Card.Content className="flex flex-row items-center gap-3 p-3">
                          <span
                            className="badge-sweep-wrap relative inline-block h-12 w-12 shrink-0"
                            data-effect={b.effect || 'light-sweep'}
                            style={{ ['--badge-color' as any]: rgbStr }}
                          >
                            <img
                              src={b.imageUrl}
                              alt={b.name}
                              className="block h-12 w-12 object-contain"
                            />
                          </span>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="truncate text-sm font-semibold text-foreground">
                              {b.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Chip variant="soft" color="accent" size="sm">
                                {b.effect || 'light-sweep'}
                              </Chip>
                              <span
                                className="inline-block h-3 w-3 rounded-full"
                                style={{ background: b.effectColor || '#FFFFFF' }}
                              />
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col gap-1">
                            {canStyle && (
                              <Button variant="tertiary" size="sm" onPress={() => openConfig(b)}>
                                <Sliders size={13} />
                                Style
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                variant="danger-soft"
                                size="sm"
                                onPress={() => handleDeleteBadge(b.id)}
                              >
                                <Trash2 size={13} />
                                Del
                              </Button>
                            )}
                          </div>
                        </Card.Content>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card.Content>
          </Card>
        </div>

        {/* Right Column: Style Config + Apply Badges */}
        <div className="space-y-6 lg:col-span-8">
          {configuringBadge && (
            <Card variant="secondary">
              <Card.Header className="flex flex-row items-center justify-between gap-3">
                <div>
                  <Card.Title className="flex items-center gap-2">
                    <Sliders size={17} className="text-accent" />
                    Configure Style — {configuringBadge.name}
                  </Card.Title>
                  <Card.Description>
                    Updates badge effect and syncs to all players currently wearing it.
                  </Card.Description>
                </div>
                <Button
                  isIconOnly
                  variant="ghost"
                  size="sm"
                  aria-label="Close style editor"
                  onPress={() => setConfiguringBadgeId(null)}
                >
                  <X size={16} />
                </Button>
              </Card.Header>
              <Card.Content>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                  <div className="space-y-5 md:col-span-7">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Animation Effect
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {EFFECTS.map((eff) => {
                          const isSelected = configEffect === eff.id;
                          return (
                            <Button
                              key={eff.id}
                              variant={isSelected ? 'primary' : 'tertiary'}
                              onPress={() => setConfigEffect(eff.id)}
                              className="h-auto flex-col items-start gap-1 py-2.5 text-left"
                            >
                              <span className="flex items-center gap-1.5 text-xs font-semibold">
                                {renderEffectIcon(eff.id)}
                                {eff.label}
                              </span>
                              <span className="text-[11px] font-normal opacity-80 whitespace-normal">
                                {eff.desc}
                              </span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Effect Color
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_COLORS.map((c) => {
                          const selected = configColor.toLowerCase() === c.hex.toLowerCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setConfigColor(c.hex)}
                              title={c.label}
                              className="h-7 w-7 cursor-pointer rounded-full transition-transform hover:scale-110"
                              style={{
                                background: c.hex,
                                boxShadow: selected
                                  ? `0 0 0 2px var(--surface), 0 0 0 4px ${c.hex}`
                                  : undefined,
                              }}
                            />
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={configColor}
                          onChange={(e) => setConfigColor(e.target.value)}
                          className="h-9 w-11 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                        />
                        <Input
                          variant="secondary"
                          value={configColor}
                          onChange={(e) => setConfigColor(e.target.value)}
                          maxLength={7}
                          className="font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 md:col-span-5">
                    <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                      Live Preview
                    </p>
                    <Card>
                      <Card.Content className="flex flex-col items-center gap-4 p-6">
                        <span
                          className="badge-sweep-wrap relative inline-block h-[72px] w-[72px]"
                          data-effect={configEffect}
                          style={{ ['--badge-color' as any]: hexToRgbStr(configColor) }}
                        >
                          <img
                            src={configuringBadge.imageUrl}
                            alt="preview"
                            className="block h-[72px] w-[72px] object-contain"
                          />
                        </span>

                        <div className="text-center">
                          <div className="mb-1.5 text-[11px] text-muted">As appears on name</div>
                          <div className="inline-flex items-center gap-1.5 rounded-lg bg-surface-secondary px-3 py-1.5">
                            <span className="text-sm font-bold text-warning">PlayerName</span>
                            <span
                              className="badge-sweep-wrap relative inline-block h-[18px] w-[18px] shrink-0"
                              data-effect={configEffect}
                              style={{ ['--badge-color' as any]: hexToRgbStr(configColor) }}
                            >
                              <img
                                src={configuringBadge.imageUrl}
                                alt="preview"
                                className="block h-[18px] w-[18px] object-contain"
                              />
                            </span>
                          </div>
                        </div>

                        <Chip variant="soft" size="sm">
                          {configEffect}
                        </Chip>
                      </Card.Content>
                    </Card>

                    <Button
                      variant="primary"
                      fullWidth
                      onPress={handleSaveStyle}
                      isDisabled={savingStyle}
                    >
                      {savingStyle ? <Spinner size="sm" color="current" /> : <Check size={15} />}
                      {savingStyle ? 'Saving...' : 'Save Style'}
                    </Button>
                  </div>
                </div>
              </Card.Content>
            </Card>
          )}

          <Card>
            <Card.Header>
              <Card.Title>Apply Badges to Players</Card.Title>
              <Card.Description>
                Select players below and assign or remove an active badge.
              </Card.Description>
            </Card.Header>
            <Card.Content className="space-y-4">
              {canAssign && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-secondary p-3">
                <Checkbox
                  variant="secondary"
                  isSelected={
                    visibleUids.length > 0 && visibleUids.every((id) => selectedUsers.includes(id))
                  }
                  onChange={(checked) => handleSelectAllVisible(checked, visibleUids)}
                >
                  <Checkbox.Content className="gap-2.5">
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    <Label className="text-xs font-normal text-foreground">
                      Select All Visible ({visibleUids.length})
                    </Label>
                  </Checkbox.Content>
                </Checkbox>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-[200px]">
                    <Select
                      variant="secondary"
                      aria-label="Select badge to apply"
                      selectedKey={selectedBadgeUrl || '__remove__'}
                      onSelectionChange={(k) => {
                        const val = String(k || '__remove__');
                        setSelectedBadgeUrl(val === '__remove__' ? '' : val);
                      }}
                    >
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item id="__remove__" textValue="-- Remove Badge --">
                            -- Remove Badge --
                          </ListBox.Item>
                          {badges.map((b) => (
                            <ListBox.Item key={b.id} id={b.imageUrl} textValue={b.name}>
                              {b.name}
                            </ListBox.Item>
                          ))}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onPress={handleApplyBadge}
                    isDisabled={selectedUsers.length === 0}
                  >
                    <Award size={14} />
                    Apply ({selectedUsers.length})
                  </Button>
                </div>
              </div>
              )}

              <SearchField
                value={searchQuery}
                onChange={setSearchQuery}
                aria-label="Search player for badge assignment"
                fullWidth
              >
                <SearchField.Group>
                  <SearchField.SearchIcon />
                  <SearchField.Input placeholder="Search player by Display Name, Email, UID, or In-Game UID..." />
                  <SearchField.ClearButton />
                </SearchField.Group>
              </SearchField>

              {loading ? (
                <Skeleton className="h-72 rounded-xl" />
              ) : (
                <Table variant="secondary">
                  <Table.ScrollContainer className="max-h-[540px]">
                    <Table.Content aria-label="Players badge table">
                      <Table.Header>
                        <Table.Column className="w-10">Pick</Table.Column>
                        <Table.Column>Avatar / Badge</Table.Column>
                        <Table.Column isRowHeader>Name</Table.Column>
                        <Table.Column>In-Game ID</Table.Column>
                        <Table.Column>User UID</Table.Column>
                      </Table.Header>
                      <Table.Body
                        renderEmptyState={() => (
                          <div className="py-10 text-center text-sm text-muted">
                            No players found.
                          </div>
                        )}
                      >
                        {filteredUsers.map((u) => {
                          const avatarUrl =
                            u.photoURL ||
                            `https://ui-avatars.com/api/?name=${encodeURIComponent(u.displayName)}&background=1E293B&color=E2E8F0&bold=true`;
                          const badgeData = badges.find((b) => b.imageUrl === u.appliedBadgeUrl);
                          const rgbStr = hexToRgbStr(badgeData?.effectColor || '#FFFFFF');

                          return (
                            <Table.Row key={u.uid}>
                              <Table.Cell>
                                <Checkbox
                                  variant="secondary"
                                  aria-label={`Select ${u.displayName}`}
                                  isSelected={selectedUsers.includes(u.uid)}
                                  onChange={(checked) => handleSelectUser(u.uid, checked)}
                                >
                                  <Checkbox.Content>
                                    <Checkbox.Control>
                                      <Checkbox.Indicator />
                                    </Checkbox.Control>
                                  </Checkbox.Content>
                                </Checkbox>
                              </Table.Cell>
                              <Table.Cell>
                                <div className="relative inline-block">
                                  <Avatar size="sm">
                                    <Avatar.Image src={avatarUrl} alt={u.displayName} />
                                    <Avatar.Fallback>
                                      {(u.displayName || 'P').slice(0, 2).toUpperCase()}
                                    </Avatar.Fallback>
                                  </Avatar>
                                  {u.appliedBadgeUrl && (
                                    <span
                                      className="badge-sweep-wrap absolute -right-1 -bottom-1 inline-block h-4 w-4"
                                      data-effect={badgeData?.effect || 'light-sweep'}
                                      style={{ ['--badge-color' as any]: rgbStr }}
                                    >
                                      <img
                                        src={u.appliedBadgeUrl}
                                        alt="Badge"
                                        className="h-4 w-4 object-contain"
                                      />
                                    </span>
                                  )}
                                </div>
                              </Table.Cell>
                              <Table.Cell className="font-medium text-foreground">
                                {u.displayName}
                              </Table.Cell>
                              <Table.Cell className="text-xs text-muted">
                                {u.gameUid || 'N/A'}
                              </Table.Cell>
                              <Table.Cell className="font-mono text-xs text-muted">{u.uid}</Table.Cell>
                            </Table.Row>
                          );
                        })}
                      </Table.Body>
                    </Table.Content>
                  </Table.ScrollContainer>
                </Table>
              )}
            </Card.Content>
          </Card>
        </div>
      </div>
      )}
    </div>
  );
};

export default AdminBadges;
