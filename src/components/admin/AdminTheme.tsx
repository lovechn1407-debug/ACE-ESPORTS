import React, { useEffect, useState } from 'react';
import { ref, get, set } from 'firebase/database';
import { db } from '../../firebase';
import {
  Alert,
  Button,
  Card,
  Chip,
  Separator,
  Skeleton,
  Slider,
  Spinner,
} from '@heroui/react';
import { Check, Palette, Sparkles } from 'lucide-react';

interface ThemeConfig {
  primaryH: number;
  primaryS: number;
  primaryL: number;
  accentH: number;
  accentS: number;
  accentL: number;
  bgL: number;
  cardOpacity: number;
  activePreset?: string;
}

const PRESETS: Record<string, ThemeConfig> = {
  'Default Theme (Esports Dark)': {
    primaryH: 217,
    primaryS: 91,
    primaryL: 60,
    accentH: 47,
    accentS: 95,
    accentL: 53,
    bgL: 9,
    cardOpacity: 0.12,
    activePreset: 'default',
  },
  'Holi Festival (Dynamic Pink)': {
    primaryH: 330,
    primaryS: 85,
    primaryL: 55,
    accentH: 190,
    accentS: 90,
    accentL: 50,
    bgL: 8,
    cardOpacity: 0.12,
    activePreset: 'holi',
  },
  'Diwali Light (Bright Gold)': {
    primaryH: 35,
    primaryS: 90,
    primaryL: 50,
    accentH: 15,
    accentS: 95,
    accentL: 50,
    bgL: 6,
    cardOpacity: 0.15,
    activePreset: 'diwali',
  },
  'Gaming Cyberpunk (Red & Cyan)': {
    primaryH: 345,
    primaryS: 95,
    primaryL: 48,
    accentH: 180,
    accentS: 100,
    accentL: 45,
    bgL: 7,
    cardOpacity: 0.1,
    activePreset: 'cyberpunk',
  },
  'Deep Emerald (Modern Forest)': {
    primaryH: 160,
    primaryS: 80,
    primaryL: 40,
    accentH: 45,
    accentS: 90,
    accentL: 50,
    bgL: 9,
    cardOpacity: 0.14,
    activePreset: 'emerald',
  },
};

interface SliderRowProps {
  label: string;
  valueText: string;
  value: number;
  minValue: number;
  maxValue: number;
  step?: number;
  onChange: (val: number) => void;
}

const ThemeSliderRow: React.FC<SliderRowProps> = ({
  label,
  valueText,
  value,
  minValue,
  maxValue,
  step = 1,
  onChange,
}) => (
  <Slider
    minValue={minValue}
    maxValue={maxValue}
    step={step}
    value={value}
    onChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
    aria-label={label}
  >
    <div className="mb-1.5 flex items-center justify-between text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <span className="font-mono text-xs text-muted">{valueText}</span>
    </div>
    <Slider.Track>
      <Slider.Fill />
      <Slider.Thumb />
    </Slider.Track>
  </Slider>
);

const AdminTheme: React.FC = () => {
  const [theme, setTheme] = useState<ThemeConfig>({
    primaryH: 345,
    primaryS: 95,
    primaryL: 48,
    accentH: 180,
    accentS: 100,
    accentL: 45,
    bgL: 7,
    cardOpacity: 0.1,
    activePreset: 'custom',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    const fetchTheme = async () => {
      try {
        const snap = await get(ref(db, 'settings/theme'));
        if (snap.exists()) {
          setTheme(snap.val());
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchTheme();
  }, []);

  const handleSliderChange = (field: keyof ThemeConfig, val: number) => {
    setTheme((prev) => ({
      ...prev,
      [field]: val,
      activePreset: 'custom',
    }));
  };

  const applyPreset = async (presetName: string) => {
    const preset = PRESETS[presetName];
    if (preset) {
      setTheme(preset);
      setFeedback(null);
      try {
        await set(ref(db, 'settings/theme'), preset);
        setFeedback({ status: 'success', text: `Applied preset "${presetName}" live.` });
      } catch (err) {
        console.error('Failed to auto-apply preset:', err);
        setFeedback({ status: 'danger', text: 'Failed to apply preset.' });
      }
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await set(ref(db, 'settings/theme'), theme);
      setFeedback({
        status: 'success',
        text: 'Theme configuration updated successfully! Changes propagate in real-time to all clients.',
      });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to save theme: ' + err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Live Theme Customization
        </h1>
        <p className="text-sm text-muted">
          Adjust client app HSL color tokens, backdrop depth, and seasonal presets in real time.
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

      {loading ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls Card */}
          <div className="lg:col-span-7">
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <Palette size={17} className="text-accent" />
                  Visual Settings &amp; Presets
                </Card.Title>
                <Card.Description>
                  One-click presets or fine-grained HSL tuning for the player portal.
                </Card.Description>
              </Card.Header>
              <Card.Content className="space-y-5">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold tracking-wider text-muted uppercase">
                    Preconfigured Presets
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {Object.entries(PRESETS).map(([name, preset]) => {
                      const isActive = theme.activePreset === preset.activePreset;
                      return (
                        <Button
                          key={name}
                          variant={isActive ? 'primary' : 'secondary'}
                          size="sm"
                          onPress={() => applyPreset(name)}
                          className="justify-between"
                        >
                          <span className="truncate">{name}</span>
                          {isActive && <Check size={14} />}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <ThemeSliderRow
                    label="Primary Color Hue"
                    valueText={`${theme.primaryH}°`}
                    value={theme.primaryH}
                    minValue={0}
                    maxValue={360}
                    onChange={(v) => handleSliderChange('primaryH', v)}
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <ThemeSliderRow
                      label="Primary Saturation"
                      valueText={`${theme.primaryS}%`}
                      value={theme.primaryS}
                      minValue={0}
                      maxValue={100}
                      onChange={(v) => handleSliderChange('primaryS', v)}
                    />
                    <ThemeSliderRow
                      label="Primary Lightness"
                      valueText={`${theme.primaryL}%`}
                      value={theme.primaryL}
                      minValue={20}
                      maxValue={80}
                      onChange={(v) => handleSliderChange('primaryL', v)}
                    />
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <ThemeSliderRow
                    label="Accent Color Hue"
                    valueText={`${theme.accentH}°`}
                    value={theme.accentH}
                    minValue={0}
                    maxValue={360}
                    onChange={(v) => handleSliderChange('accentH', v)}
                  />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <ThemeSliderRow
                      label="Accent Saturation"
                      valueText={`${theme.accentS}%`}
                      value={theme.accentS}
                      minValue={0}
                      maxValue={100}
                      onChange={(v) => handleSliderChange('accentS', v)}
                    />
                    <ThemeSliderRow
                      label="Accent Lightness"
                      valueText={`${theme.accentL}%`}
                      value={theme.accentL}
                      minValue={20}
                      maxValue={80}
                      onChange={(v) => handleSliderChange('accentL', v)}
                    />
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <ThemeSliderRow
                    label="Dark BG Lightness"
                    valueText={`${theme.bgL}%`}
                    value={theme.bgL}
                    minValue={2}
                    maxValue={15}
                    onChange={(v) => handleSliderChange('bgL', v)}
                  />
                  <ThemeSliderRow
                    label="Card Glass Opacity"
                    valueText={`${theme.cardOpacity}`}
                    value={theme.cardOpacity}
                    minValue={0.05}
                    maxValue={0.3}
                    step={0.01}
                    onChange={(v) => handleSliderChange('cardOpacity', v)}
                  />
                </div>

                <Button
                  variant="primary"
                  fullWidth
                  onPress={handleSave}
                  isDisabled={saving}
                >
                  {saving ? <Spinner size="sm" color="current" /> : <Sparkles size={15} />}
                  {saving ? 'Updating Live DB...' : 'Apply Live Theme'}
                </Button>
              </Card.Content>
            </Card>
          </div>

          {/* Preview Panel Card */}
          <div className="lg:col-span-5">
            <Card className="h-full">
              <Card.Header className="flex flex-row items-center justify-between">
                <div>
                  <Card.Title>Live Client Preview</Card.Title>
                  <Card.Description>Real-time sample of user portal surface</Card.Description>
                </div>
                <Chip variant="soft" size="sm">
                  {theme.activePreset || 'custom'}
                </Chip>
              </Card.Header>
              <Card.Content>
                <div
                  className="flex flex-col gap-4 rounded-2xl p-5"
                  style={{
                    background: `hsl(${theme.primaryH}, ${theme.primaryS}%, ${theme.bgL}%)`,
                  }}
                >
                  <div
                    className="rounded-xl p-4"
                    style={{
                      background: `hsla(0, 0%, 100%, ${theme.cardOpacity})`,
                      backdropFilter: 'blur(10px)',
                    }}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className="text-xs font-bold tracking-wider uppercase"
                        style={{
                          color: `hsl(${theme.accentH}, ${theme.accentS}%, ${theme.accentL}%)`,
                        }}
                      >
                        PREVIEW ACCENT
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-white uppercase"
                        style={{
                          background: `hsl(${theme.primaryH}, ${theme.primaryS}%, ${theme.primaryL}%)`,
                        }}
                      >
                        status
                      </span>
                    </div>
                    <h3 className="mb-1 text-sm font-semibold text-white">Glassmorphic Container</h3>
                    <p className="text-xs text-white/70">
                      This demonstrates card contrast against your configured backdrop lightness.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                    style={{
                      background: `linear-gradient(135deg, hsl(${theme.primaryH}, ${theme.primaryS}%, ${theme.primaryL}%), hsl(${theme.primaryH}, ${theme.primaryS}%, ${theme.primaryL - 10}%))`,
                    }}
                  >
                    Primary Button
                  </button>

                  <button
                    type="button"
                    className="w-full rounded-xl px-4 py-2.5 text-sm font-bold text-slate-950"
                    style={{
                      background: `linear-gradient(135deg, hsl(${theme.accentH}, ${theme.accentS}%, ${theme.accentL}%), hsl(${theme.accentH}, ${theme.accentS}%, ${theme.accentL - 10}%))`,
                    }}
                  >
                    Accent Button
                  </button>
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
