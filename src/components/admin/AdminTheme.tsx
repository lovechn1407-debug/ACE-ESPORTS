import React, { useEffect, useState } from 'react';
import { ref, get, set } from 'firebase/database';
import { db } from '../../firebase';
import {
  defaultTheme,
  type FooterStyleMode,
  type HeaderStyleMode,
  THEME_PRESET_LIST,
  type ThemeColors,
  themePresets,
} from '../../contexts/ThemeContext';
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  Label,
  ListBox,
  Select,
  Separator,
  Skeleton,
  Slider,
  Spinner,
  Switch,
  Tabs,
} from '@heroui/react';
import {
  Bell,
  Calendar,
  Check,
  Coins,
  Gamepad2,
  Home,
  Layout,
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Trophy,
  User,
  Wallet,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';

interface ColorControlProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

const ColorPickerField: React.FC<ColorControlProps> = ({ label, value, onChange }) => {
  const safeHex = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : '#0F172A';
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-muted">{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safeHex}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
          aria-label={label}
        />
        <Input
          variant="secondary"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={9}
          className="font-mono text-xs"
        />
      </div>
    </div>
  );
};

const AdminTheme: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canPreview = canControl('theme', 'preview');
  const canPublish = canControl('theme', 'publish');
  const canReset = canControl('theme', 'reset');

  const [theme, setTheme] = useState<ThemeColors>(defaultTheme);
  const [activeTab, setActiveTab] = useState<'presets' | 'palette' | 'chrome' | 'effects'>(
    'presets'
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const snap = await get(ref(db, 'settings/theme'));
        if (snap.exists()) {
          const val = snap.val();
          if (typeof val['primary-bg'] === 'string') {
            setTheme({ ...defaultTheme, ...val });
          } else {
            const presetKey = val.activePreset && themePresets[val.activePreset] ? val.activePreset : 'default';
            setTheme(themePresets[presetKey]);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTheme();
  }, []);

  const updateField = <K extends keyof ThemeColors>(field: K, value: ThemeColors[K]) => {
    if (!canPreview) return;
    setTheme((prev) => ({
      ...prev,
      [field]: value,
      activePreset:
        field === 'activePreset'
          ? (value as string)
          : prev.activePreset === 'default'
            ? 'custom'
            : prev.activePreset,
    }));
  };

  const handleSelectPreset = async (presetId: string, publishNow = false) => {
    if (!publishNow && !canPreview) return;
    if (publishNow && !canPublish) return;
    const preset = themePresets[presetId] || defaultTheme;
    setTheme(preset);
    setFeedback(null);

    if (publishNow) {
      setSaving(true);
      try {
        await set(ref(db, 'settings/theme'), preset);
        const label = THEME_PRESET_LIST.find((p) => p.id === presetId)?.name || presetId;
        setFeedback({ status: 'success', text: `Published "${label}" theme live to all players.` });
      } catch (err: any) {
        setFeedback({ status: 'danger', text: 'Failed to publish preset: ' + err.message });
      } finally {
        setSaving(false);
      }
    }
  };

  const handleSave = async () => {
    if (!canPublish) return;
    setSaving(true);
    setFeedback(null);
    try {
      await set(ref(db, 'settings/theme'), theme);
      setFeedback({
        status: 'success',
        text: 'Theme published! Header, Footer, Cards, and Occasion colors updated live for all users.',
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to save theme: ' + err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canReset) return;
    setSaving(true);
    setFeedback(null);
    try {
      setTheme(defaultTheme);
      await set(ref(db, 'settings/theme'), defaultTheme);
      setFeedback({ status: 'success', text: 'Reset to clean Esports Slate default theme.' });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to reset theme: ' + err.message });
    } finally {
      setSaving(false);
    }
  };

  const occasionPresets = THEME_PRESET_LIST.filter((p) => p.category === 'occasion');
  const esportsPresets = THEME_PRESET_LIST.filter((p) => p.category === 'esports');

  // Preview inline background helpers
  const headerBgPreview =
    theme.headerStyle === 'gradient'
      ? `linear-gradient(135deg, ${theme['header-bg'] || theme['secondary-bg']}, ${theme['primary-bg']})`
      : theme.headerStyle === 'glass'
        ? `${theme['header-bg'] || theme['secondary-bg']}D9`
        : theme['header-bg'] || theme['secondary-bg'];

  const footerBgPreview =
    theme.footerStyle === 'gradient'
      ? `linear-gradient(180deg, ${theme['bottom-nav-bg'] || theme['secondary-bg']}, ${theme['primary-bg']})`
      : theme['bottom-nav-bg'] || theme['secondary-bg'];

  const isIndependence = theme.activePreset === 'independence';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Occasion &amp; Brand Theme Studio
          </h1>
          <p className="text-sm text-muted">
            Switch festival themes (Diwali, Holi, Eid, Independence Day, etc.) or customize Header,
            Footer, Wallet chip, and Card colors live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canReset && (
            <Button variant="secondary" size="sm" onPress={handleReset} isDisabled={saving || loading}>
              <RotateCcw size={14} />
              Reset Default
            </Button>
          )}
          {canPublish && (
            <Button variant="primary" size="sm" onPress={handleSave} isDisabled={saving || loading}>
              {saving ? <Spinner size="sm" color="current" /> : <Save size={14} />}
              {saving ? 'Publishing...' : 'Publish Live Theme'}
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert status={feedback.status}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>{feedback.text}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {loading ? (
        <Skeleton className="h-[540px] rounded-2xl" />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Controls Column */}
          <div className="xl:col-span-7">
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <Palette size={17} className="text-accent" />
                  Theme Configuration
                </Card.Title>
                <Card.Description>
                  Click any festival or esports preset to preview &amp; publish, then fine-tune any
                  token below.
                </Card.Description>
              </Card.Header>
              <Card.Content className="space-y-5">
                <Tabs
                  selectedKey={activeTab}
                  onSelectionChange={(k) =>
                    setActiveTab(String(k) as 'presets' | 'palette' | 'chrome' | 'effects')
                  }
                >
                  <Tabs.ListContainer>
                    <Tabs.List aria-label="Theme customization categories" className="flex-wrap">
                      <Tabs.Tab id="presets">
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles size={14} />
                          Occasion Presets
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                      <Tabs.Tab id="palette">
                        <span className="inline-flex items-center gap-1.5">
                          <Palette size={14} />
                          Core Colors
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                      <Tabs.Tab id="chrome">
                        <span className="inline-flex items-center gap-1.5">
                          <Layout size={14} />
                          Header &amp; Footer
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                      <Tabs.Tab id="effects">
                        <span className="inline-flex items-center gap-1.5">
                          <Sliders size={14} />
                          Cards &amp; Effects
                        </span>
                        <Tabs.Indicator />
                      </Tabs.Tab>
                    </Tabs.List>
                  </Tabs.ListContainer>

                  {/* Tab 1: Occasion & Esports Presets */}
                  <Tabs.Panel id="presets" className="mt-5 space-y-6">
                    <div className="space-y-3">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Festivals &amp; Special Occasions
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {occasionPresets.map((p) => {
                          const isSelected = theme.activePreset === p.id;
                          return (
                            <Card
                              key={p.id}
                              variant={isSelected ? 'tertiary' : 'secondary'}
                            >
                              <Card.Content className="flex flex-col justify-between gap-3 p-3.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                      {p.name}
                                      {isSelected && <Check size={14} className="text-success" />}
                                    </div>
                                    <p className="text-xs text-muted">{p.subtitle}</p>
                                  </div>
                                  <div className="flex shrink-0 -space-x-1">
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['primary-bg'] }}
                                    />
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['header-bg'] }}
                                    />
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['accent-color'] }}
                                    />
                                  </div>
                                </div>

                                <div className="flex gap-2">
                                  {canPreview && (
                                    <Button
                                      variant="tertiary"
                                      size="sm"
                                      className="flex-1"
                                      onPress={() => handleSelectPreset(p.id, false)}
                                    >
                                      Preview
                                    </Button>
                                  )}
                                  {canPublish && (
                                    <Button
                                      variant={isSelected ? 'primary' : 'secondary'}
                                      size="sm"
                                      className="flex-1"
                                      onPress={() => handleSelectPreset(p.id, true)}
                                    >
                                      Apply Live
                                    </Button>
                                  )}
                                </div>
                              </Card.Content>
                            </Card>
                          );
                        })}
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-3">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Esports &amp; Tournament Editions
                      </p>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {esportsPresets.map((p) => {
                          const isSelected = theme.activePreset === p.id;
                          return (
                            <Card
                              key={p.id}
                              variant={isSelected ? 'tertiary' : 'secondary'}
                            >
                              <Card.Content className="flex flex-col justify-between gap-3 p-3.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                      {p.name}
                                      {isSelected && <Check size={14} className="text-success" />}
                                    </div>
                                    <p className="text-xs text-muted">{p.subtitle}</p>
                                  </div>
                                  <div className="flex shrink-0 -space-x-1">
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['primary-bg'] }}
                                    />
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['card-bg'] }}
                                    />
                                    <span
                                      className="h-4 w-4 rounded-full"
                                      style={{ background: p.theme['accent-color'] }}
                                    />
                                  </div>
                                </div>

                                <div className="flex gap-2">
                                  {canPreview && (
                                    <Button
                                      variant="tertiary"
                                      size="sm"
                                      className="flex-1"
                                      onPress={() => handleSelectPreset(p.id, false)}
                                    >
                                      Preview
                                    </Button>
                                  )}
                                  {canPublish && (
                                    <Button
                                      variant={isSelected ? 'primary' : 'secondary'}
                                      size="sm"
                                      className="flex-1"
                                      onPress={() => handleSelectPreset(p.id, true)}
                                    >
                                      Apply Live
                                    </Button>
                                  )}
                                </div>
                              </Card.Content>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  </Tabs.Panel>

                  {/* Tab 2: Core Colors */}
                  <Tabs.Panel id="palette" className="mt-5 space-y-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
                      <ColorPickerField
                        label="App Background"
                        value={theme['primary-bg']}
                        onChange={(v) => updateField('primary-bg', v)}
                      />
                      <ColorPickerField
                        label="Secondary Surface"
                        value={theme['secondary-bg']}
                        onChange={(v) => updateField('secondary-bg', v)}
                      />
                      <ColorPickerField
                        label="Card Surface"
                        value={theme['card-bg']}
                        onChange={(v) => updateField('card-bg', v)}
                      />
                      <ColorPickerField
                        label="Primary Text"
                        value={theme['text-primary']}
                        onChange={(v) => updateField('text-primary', v)}
                      />
                      <ColorPickerField
                        label="Muted Text"
                        value={theme['text-secondary']}
                        onChange={(v) => updateField('text-secondary', v)}
                      />
                      <ColorPickerField
                        label="Card Border Color"
                        value={theme['border-color']}
                        onChange={(v) => updateField('border-color', v)}
                      />
                      <ColorPickerField
                        label="Accent Highlight"
                        value={theme['accent-color']}
                        onChange={(v) => updateField('accent-color', v)}
                      />
                      <ColorPickerField
                        label="Accent Gradient End"
                        value={theme['accent-secondary'] || '#F59E0B'}
                        onChange={(v) => updateField('accent-secondary', v)}
                      />
                      <ColorPickerField
                        label="Primary Button"
                        value={theme['primary-button-bg']}
                        onChange={(v) => updateField('primary-button-bg', v)}
                      />
                    </div>
                  </Tabs.Panel>

                  {/* Tab 3: Header & Footer Redesign */}
                  <Tabs.Panel id="chrome" className="mt-5 space-y-6">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                          Top App Header &amp; Wallet Chip
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <Select
                          variant="secondary"
                          selectedKey={theme.headerStyle || 'glass'}
                          onSelectionChange={(k) =>
                            k && updateField('headerStyle', String(k) as HeaderStyleMode)
                          }
                          fullWidth
                        >
                          <Label>Header Mode</Label>
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="glass" textValue="Frosted Glass">
                                Frosted Glass
                              </ListBox.Item>
                              <ListBox.Item id="gradient" textValue="Rich Gradient">
                                Rich Gradient
                              </ListBox.Item>
                              <ListBox.Item id="solid" textValue="Solid Bar">
                                Solid Bar
                              </ListBox.Item>
                            </ListBox>
                          </Select.Popover>
                        </Select>

                        <ColorPickerField
                          label="Header Background"
                          value={theme['header-bg'] || theme['secondary-bg']}
                          onChange={(v) => updateField('header-bg', v)}
                        />
                        <ColorPickerField
                          label="Header Text"
                          value={theme['header-text'] || theme['text-primary']}
                          onChange={(v) => updateField('header-text', v)}
                        />
                        <ColorPickerField
                          label="Header Border"
                          value={theme['header-border'] || theme['border-color']}
                          onChange={(v) => updateField('header-border', v)}
                        />
                        <ColorPickerField
                          label="Wallet Chip Background"
                          value={theme['wallet-bg'] || theme['accent-color']}
                          onChange={(v) => updateField('wallet-bg', v)}
                        />
                        <ColorPickerField
                          label="Wallet Chip Text"
                          value={theme['wallet-text'] || '#0F172A'}
                          onChange={(v) => updateField('wallet-text', v)}
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                        Bottom Navigation Footer
                      </p>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <Select
                          variant="secondary"
                          selectedKey={theme.footerStyle || 'solid'}
                          onSelectionChange={(k) =>
                            k && updateField('footerStyle', String(k) as FooterStyleMode)
                          }
                          fullWidth
                        >
                          <Label>Footer Dock Style</Label>
                          <Select.Trigger>
                            <Select.Value />
                            <Select.Indicator />
                          </Select.Trigger>
                          <Select.Popover>
                            <ListBox>
                              <ListBox.Item id="solid" textValue="Classic Dock">
                                Classic Dock
                              </ListBox.Item>
                              <ListBox.Item id="floating" textValue="Floating Island Bar">
                                Floating Island Bar
                              </ListBox.Item>
                              <ListBox.Item id="glass" textValue="Frosted Glass">
                                Frosted Glass
                              </ListBox.Item>
                              <ListBox.Item id="gradient" textValue="Rich Gradient">
                                Rich Gradient
                              </ListBox.Item>
                            </ListBox>
                          </Select.Popover>
                        </Select>

                        <ColorPickerField
                          label="Footer Background"
                          value={theme['bottom-nav-bg'] || theme['secondary-bg']}
                          onChange={(v) => updateField('bottom-nav-bg', v)}
                        />
                        <ColorPickerField
                          label="Footer Inactive Icons"
                          value={theme['footer-text'] || theme['text-secondary']}
                          onChange={(v) => updateField('footer-text', v)}
                        />
                        <ColorPickerField
                          label="Active Nav Highlight"
                          value={theme['footer-active'] || theme['accent-color']}
                          onChange={(v) => updateField('footer-active', v)}
                        />
                        <ColorPickerField
                          label="Footer Border"
                          value={theme['footer-border'] || theme['border-color']}
                          onChange={(v) => updateField('footer-border', v)}
                        />
                        <ColorPickerField
                          label="Center Trophy Button"
                          value={theme['footer-center-bg'] || theme['accent-color']}
                          onChange={(v) => updateField('footer-center-bg', v)}
                        />
                        <ColorPickerField
                          label="Center Trophy Icon"
                          value={theme['footer-center-text'] || '#0F172A'}
                          onChange={(v) => updateField('footer-center-text', v)}
                        />
                      </div>
                    </div>
                  </Tabs.Panel>

                  {/* Tab 4: Cards & Effects */}
                  <Tabs.Panel id="effects" className="mt-5 space-y-5">
                    <Slider
                      minValue={4}
                      maxValue={20}
                      step={1}
                      value={theme.cardRadius ?? 12}
                      onChange={(v) => updateField('cardRadius', Array.isArray(v) ? v[0] : v)}
                      aria-label="Card Corner Radius"
                    >
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="font-medium text-foreground">Card Corner Radius</span>
                        <span className="font-mono text-xs text-muted">
                          {theme.cardRadius ?? 12}px
                        </span>
                      </div>
                      <Slider.Track>
                        <Slider.Fill />
                        <Slider.Thumb />
                      </Slider.Track>
                    </Slider>

                    <Card variant="secondary">
                      <Card.Content className="flex flex-row items-center justify-between gap-4 p-4">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium text-foreground">
                            Soft Accent Card Glow
                          </div>
                          <p className="text-xs text-muted">
                            Adds a subtle accent aura beneath tournament cards &amp; containers.
                          </p>
                        </div>
                        <Switch
                          isSelected={Boolean(theme.cardGlow)}
                          isDisabled={!canPreview}
                          onChange={(val) => updateField('cardGlow', val)}
                          aria-label="Toggle card glow"
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </Card.Content>
                    </Card>
                  </Tabs.Panel>
                </Tabs>
              </Card.Content>
            </Card>
          </div>

          {/* Interactive Mobile Client Preview */}
          <div className="xl:col-span-5">
            <Card className="sticky top-20">
              <Card.Header className="flex flex-row items-center justify-between">
                <div>
                  <Card.Title>Live Mobile Client Preview</Card.Title>
                  <Card.Description>
                    Real-time preview of Header, Cards &amp; Bottom Nav
                  </Card.Description>
                </div>
                <Chip color="accent" variant="soft" size="sm">
                  {THEME_PRESET_LIST.find((p) => p.id === theme.activePreset)?.name || 'Custom'}
                </Chip>
              </Card.Header>
              <Card.Content>
                <div
                  className="relative flex min-h-[470px] flex-col justify-between overflow-hidden rounded-2xl"
                  style={{
                    backgroundColor: theme['primary-bg'],
                    color: theme['text-primary'],
                    border: `1px solid ${theme['border-color']}`,
                  }}
                >
                  {/* Simulated Header */}
                  <div
                    className="relative flex items-center justify-between px-3.5 py-2.5"
                    style={{
                      background: headerBgPreview,
                      color: theme['header-text'] || theme['text-primary'],
                      borderBottom: `1px solid ${theme['header-border'] || theme['border-color']}`,
                      backdropFilter: theme.headerStyle === 'glass' ? 'blur(12px)' : undefined,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-lg font-bold text-xs"
                        style={{
                          background: theme['card-bg'],
                          border: `1.5px solid ${theme['accent-color']}`,
                          color: theme['accent-color'],
                        }}
                      >
                        AE
                      </div>
                      <div className="leading-tight">
                        <div className="text-xs font-bold">ACE ESPORTS</div>
                        <div
                          className="text-[10px]"
                          style={{ color: theme['text-secondary'] }}
                        >
                          ProPlayer01
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-lg"
                        style={{
                          background: 'rgba(255,255,255,0.08)',
                          color: theme['header-text'] || theme['text-primary'],
                        }}
                      >
                        <Bell size={13} />
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                        style={{
                          background: theme['wallet-bg'] || theme['accent-color'],
                          color: theme['wallet-text'] || '#0F172A',
                        }}
                      >
                        <Wallet size={12} />
                        ₹250
                      </span>
                    </div>

                    {isIndependence && (
                      <div
                        className="absolute right-0 bottom-0 left-0 h-0.5"
                        style={{
                          background:
                            'linear-gradient(90deg, #FF9933 0%, #FF9933 33%, #FFFFFF 33%, #FFFFFF 66%, #138808 66%, #138808 100%)',
                        }}
                      />
                    )}
                  </div>

                  {/* Simulated Tournament Feed */}
                  <div className="space-y-3 p-3.5">
                    <div
                      className="p-3.5"
                      style={{
                        backgroundColor: theme['card-bg'],
                        borderRadius: `${theme.cardRadius ?? 12}px`,
                        border: `1px solid ${theme['border-color']}`,
                        boxShadow: theme.cardGlow
                          ? `0 6px 20px -4px ${theme['accent-color']}33`
                          : undefined,
                      }}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase"
                          style={{
                            background: `${theme['accent-color']}22`,
                            color: theme['accent-color'],
                          }}
                        >
                          <Sparkles size={10} />
                          Festival Special
                        </span>
                        <span className="text-[10px]" style={{ color: theme['text-secondary'] }}>
                          Squad · Bermuda
                        </span>
                      </div>

                      <div className="mb-1 flex items-center gap-1.5 text-sm font-bold">
                        <Gamepad2 size={14} style={{ color: theme['accent-color'] }} />
                        <span>Grand Championship Cup</span>
                      </div>
                      <p
                        className="mb-3 flex items-center gap-1 text-[11px]"
                        style={{ color: theme['text-secondary'] }}
                      >
                        <Calendar size={11} />
                        Tonight, 8:30 PM
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          className="rounded-lg py-1.5 text-xs font-semibold"
                          style={{
                            background: theme['primary-button-bg'],
                            color: '#FFFFFF',
                          }}
                        >
                          Rules
                        </button>
                        <button
                          type="button"
                          className="rounded-lg py-1.5 text-xs font-bold"
                          style={{
                            background: `linear-gradient(135deg, ${theme['accent-color']}, ${theme['accent-secondary'] || theme['accent-color']})`,
                            color: theme['wallet-text'] || '#0F172A',
                          }}
                        >
                          ₹20 Join
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Simulated Bottom Navigation Footer */}
                  <div
                    className="relative flex items-center justify-around px-2 py-1.5"
                    style={{
                      background: footerBgPreview,
                      borderTop:
                        theme.footerStyle === 'floating'
                          ? undefined
                          : `1px solid ${theme['footer-border'] || theme['border-color']}`,
                      border:
                        theme.footerStyle === 'floating'
                          ? `1px solid ${theme['footer-border'] || theme['border-color']}`
                          : undefined,
                      margin: theme.footerStyle === 'floating' ? '0 10px 10px' : undefined,
                      borderRadius: theme.footerStyle === 'floating' ? '14px' : undefined,
                      backdropFilter: theme.footerStyle === 'glass' ? 'blur(12px)' : undefined,
                    }}
                  >
                    {isIndependence && (
                      <div
                        className="absolute top-0 right-0 left-0 h-0.5"
                        style={{
                          background:
                            'linear-gradient(90deg, #FF9933 0%, #FF9933 33%, #FFFFFF 33%, #FFFFFF 66%, #138808 66%, #138808 100%)',
                        }}
                      />
                    )}
                    <div
                      className="flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                      style={{
                        color: theme['footer-active'] || theme['accent-color'],
                        background: `${theme['footer-active'] || theme['accent-color']}1F`,
                      }}
                    >
                      <Home size={14} />
                      Home
                    </div>
                    <div
                      className="flex flex-col items-center gap-0.5 px-2 py-1 text-[10px]"
                      style={{ color: theme['footer-text'] || theme['text-secondary'] }}
                    >
                      <Wallet size={14} />
                      Wallet
                    </div>
                    <div
                      className="-mt-5 flex h-10 w-10 items-center justify-center rounded-full shadow-lg"
                      style={{
                        background: `linear-gradient(135deg, ${theme['footer-center-bg'] || theme['accent-color']}, ${theme['accent-secondary'] || theme['footer-center-bg'] || theme['accent-color']})`,
                        color: theme['footer-center-text'] || '#0F172A',
                        border: `2.5px solid ${theme['primary-bg']}`,
                      }}
                    >
                      <Trophy size={16} />
                    </div>
                    <div
                      className="flex flex-col items-center gap-0.5 px-2 py-1 text-[10px]"
                      style={{ color: theme['footer-text'] || theme['text-secondary'] }}
                    >
                      <Coins size={14} />
                      Earn
                    </div>
                    <div
                      className="flex flex-col items-center gap-0.5 px-2 py-1 text-[10px]"
                      style={{ color: theme['footer-text'] || theme['text-secondary'] }}
                    >
                      <User size={14} />
                      Profile
                    </div>
                  </div>
                </div>
              </Card.Content>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminTheme;
