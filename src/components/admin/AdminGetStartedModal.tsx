import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ref, get, update, onValue } from 'firebase/database';
import { db } from '../../firebase';
import { getCurrentOrg } from '../../firebase-database-wrapper';
import { uploadImageOptimized } from '../../utils/uploadImage';
import {
  Alert,
  Button,
  Card,
  Chip,
  Input,
  Label,
  Modal,
  Separator,
  Spinner,
  Switch,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  CreditCard,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  MessageCircle,
  QrCode,
  Rocket,
  SkipForward,
  Upload,
} from 'lucide-react';

interface AdminGetStartedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompleted?: () => void;
}

interface GameRow {
  id: string;
  name: string;
  imageUrl?: string;
  hidden?: boolean;
}

type StepId =
  | 'orgName'
  | 'orgLogo'
  | 'whatsapp'
  | 'qrUpi'
  | 'games'
  | 'currency'
  | 'paymentSystem'
  | 'agreements';

interface StepDef {
  id: StepId;
  title: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_STEPS: StepDef[] = [
  {
    id: 'orgName',
    title: 'Organisation Name',
    shortLabel: 'Name',
    description:
      'Set the official name of your esports organisation. This is shown in the player header, login screen, push notifications, invoices, and your app download page.',
    icon: Building2,
  },
  {
    id: 'orgLogo',
    title: 'Organisation Image / Logo',
    shortLabel: 'Logo',
    description:
      'Upload or paste a square logo for your organisation. It appears in the top header, invoices, and your public download page.',
    icon: ImageIcon,
  },
  {
    id: 'whatsapp',
    title: 'Helpline WhatsApp Number',
    shortLabel: 'Helpline',
    description:
      'Provide your organisation support WhatsApp number so players can reach you for help. It is also used as the default contact number for Cashfree checkout orders.',
    icon: MessageCircle,
  },
  {
    id: 'qrUpi',
    title: 'Payment QR Code & UPI ID',
    shortLabel: 'QR & UPI',
    description:
      'Add your UPI ID and upload your payment QR image. Players see these details whenever Manual QR deposits are active.',
    icon: QrCode,
  },
  {
    id: 'games',
    title: 'Manage Games Visibility',
    shortLabel: 'Games',
    description:
      'Toggle any game ON to display it in your player app or OFF to hide it. You can change visibility anytime later from Manage Games.',
    icon: Gamepad2,
  },
  {
    id: 'currency',
    title: 'Balance Symbol',
    shortLabel: 'Symbol',
    description:
      'Choose whether player wallets, match fees, and prize pools display as Diamonds or Indian Rupees (₹).',
    icon: Coins,
  },
  {
    id: 'paymentSystem',
    title: 'Deposit Payment System',
    shortLabel: 'Payments',
    description:
      'Choose how players add funds to their wallet: Manual QR (direct to your own wallet, manual coin approval) or Cashfree Gateway (instant automatic coin credit, EOD settlement to admin).',
    icon: CreditCard,
  },
  {
    id: 'agreements',
    title: 'Edit Org Agreements',
    shortLabel: 'Policies',
    description:
      'Review and customize your Privacy Policy, Terms & Conditions, Refund Policy, and Fair Play rules displayed to players.',
    icon: FileText,
  },
];

const AdminGetStartedModal: React.FC<AdminGetStartedModalProps> = ({
  isOpen,
  onClose,
  onCompleted,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const [masterCashfreeEnabled, setMasterCashfreeEnabled] = useState(true);

  // Form states
  const [appName, setAppName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [supportContact, setSupportContact] = useState('');
  const [upiDetails, setUpiDetails] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState('');
  const [games, setGames] = useState<GameRow[]>([]);
  const [currencySymbol, setCurrencySymbol] = useState<'diamond' | 'rupee'>('diamond');
  const [paymentMode, setPaymentMode] = useState<'manual_qr' | 'cashfree'>('manual_qr');
  const [policyTab, setPolicyTab] = useState<'privacy' | 'terms' | 'refund' | 'fairPlay'>('privacy');
  const [policyPrivacy, setPolicyPrivacy] = useState('');
  const [policyTerms, setPolicyTerms] = useState('');
  const [policyRefund, setPolicyRefund] = useState('');
  const [policyFairPlay, setPolicyFairPlay] = useState('');

  const logoInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const orgSlug = getCurrentOrg() || 'default';
    const unsub = onValue(
      ref(db, `organisations/${orgSlug}/masterCashfreeEnabled`),
      (snap) => {
        setMasterCashfreeEnabled(snap.exists() ? snap.val() !== false : true);
      }
    );
    return () => unsub();
  }, []);

  const steps = useMemo(
    () =>
      masterCashfreeEnabled
        ? ALL_STEPS
        : ALL_STEPS.filter((s) => s.id !== 'paymentSystem'),
    [masterCashfreeEnabled]
  );

  useEffect(() => {
    if (stepIndex >= steps.length) {
      setStepIndex(Math.max(0, steps.length - 1));
    }
  }, [steps.length, stepIndex]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setStepIndex(0);
    setLogoFile(null);
    setQrFile(null);

    const loadCurrentValues = async () => {
      setLoading(true);
      try {
        const [settingsSnap, gamesSnap] = await Promise.all([
          get(ref(db, 'settings')),
          get(ref(db, 'games')),
        ]);
        if (settingsSnap.exists()) {
          const s = settingsSnap.val() || {};
          setAppName(String(s.appName || ''));
          setLogoUrl(String(s.logoUrl || ''));
          setSupportContact(String(s.supportContact || ''));
          setUpiDetails(String(s.upiDetails || ''));
          setQrCodeUrl(String(s.qrCodeUrl || ''));
          setCurrencySymbol(s.currencySymbol === 'rupee' ? 'rupee' : 'diamond');
          setPaymentMode(s.paymentMode === 'cashfree' ? 'cashfree' : 'manual_qr');
          setPolicyPrivacy(String(s.policyPrivacy || ''));
          setPolicyTerms(String(s.policyTerms || ''));
          setPolicyRefund(String(s.policyRefund || ''));
          setPolicyFairPlay(String(s.policyFairPlay || ''));
        }
        if (gamesSnap.exists()) {
          const rows: GameRow[] = Object.entries(gamesSnap.val())
            .filter(([, v]) => Boolean(v && typeof v === 'object'))
            .map(([id, v]: [string, any]) => ({
              id,
              name: String(v.name || 'Game'),
              imageUrl: typeof v.imageUrl === 'string' ? v.imageUrl : '',
              hidden: Boolean(v.hidden),
            }));
          setGames(rows);
        } else {
          setGames([]);
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load current organisation settings.');
      } finally {
        setLoading(false);
      }
    };

    void loadCurrentValues();
  }, [isOpen]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview('');
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!qrFile) {
      setQrPreview('');
      return;
    }
    const url = URL.createObjectURL(qrFile);
    setQrPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [qrFile]);

  const currentStep = steps[stepIndex] || steps[0];
  const isLastStep = stepIndex === steps.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / steps.length) * 100);
  const StepIcon = currentStep.icon;

  const advanceOrFinish = async (markComplete: boolean) => {
    if (markComplete) {
      await update(ref(db, 'settings'), {
        setupCompleted: true,
        setupCompletedAt: Date.now(),
      }).catch(() => undefined);
      onCompleted?.();
      onClose();
      return;
    }
    setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  };

  const handleToggleGame = async (game: GameRow, visible: boolean) => {
    try {
      await update(ref(db, `games/${game.id}`), { hidden: !visible });
      setGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, hidden: !visible } : g))
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to update game visibility.');
    }
  };

  const handleSaveAndNext = async () => {
    setError('');
    setSaving(true);
    try {
      const updates: Record<string, any> = {};

      if (currentStep.id === 'orgName') {
        if (!appName.trim()) {
          setError('Please enter your organisation name or click Skip.');
          setSaving(false);
          return;
        }
        updates.appName = appName.trim();
      } else if (currentStep.id === 'orgLogo') {
        let finalUrl = logoUrl.trim();
        if (logoFile) {
          finalUrl = await uploadImageOptimized(logoFile, { maxDimension: 512 });
          setLogoUrl(finalUrl);
          setLogoFile(null);
        }
        if (finalUrl) updates.logoUrl = finalUrl;
      } else if (currentStep.id === 'whatsapp') {
        updates.supportContact = supportContact.trim();
      } else if (currentStep.id === 'qrUpi') {
        let finalQr = qrCodeUrl.trim();
        if (qrFile) {
          finalQr = await uploadImageOptimized(qrFile, { maxDimension: 900 });
          setQrCodeUrl(finalQr);
          setQrFile(null);
        }
        updates.upiDetails = upiDetails.trim();
        if (finalQr) updates.qrCodeUrl = finalQr;
      } else if (currentStep.id === 'currency') {
        updates.currencySymbol = currencySymbol;
      } else if (currentStep.id === 'paymentSystem') {
        updates.paymentMode = masterCashfreeEnabled ? paymentMode : 'manual_qr';
      } else if (currentStep.id === 'agreements') {
        updates.policyPrivacy = policyPrivacy.trim();
        updates.policyTerms = policyTerms.trim();
        updates.policyRefund = policyRefund.trim();
        updates.policyFairPlay = policyFairPlay.trim();
      }

      if (Object.keys(updates).length > 0) {
        await update(ref(db, 'settings'), updates);
      }

      await advanceOrFinish(isLastStep);
    } catch (err: any) {
      setError(err?.message || 'Failed to save step.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkipStep = async () => {
    setError('');
    await advanceOrFinish(isLastStep);
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Modal.Backdrop variant="blur">
        <Modal.Container size="lg" scroll="inside">
          <Modal.Dialog className="sm:max-w-xl">
            <Modal.CloseTrigger />
            <Modal.Header className="space-y-3 pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                <div className="flex items-center gap-2">
                  <div className="flex size-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <Rocket className="size-4" />
                  </div>
                  <Modal.Heading className="text-base font-semibold">
                    Get Started Setup
                  </Modal.Heading>
                </div>
                <Chip size="sm" variant="soft" color="accent">
                  Step {stepIndex + 1} of {steps.length}
                </Chip>
              </div>

              {/* Progress bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary">
                <div
                  className="h-full rounded-full bg-accent transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Compact step pills */}
              <div className="flex flex-wrap gap-1.5">
                {steps.map((s, idx) => {
                  const isActive = idx === stepIndex;
                  const isDone = idx < stepIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setError('');
                        setStepIndex(idx);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'bg-accent text-accent-foreground'
                          : isDone
                            ? 'bg-success/15 text-success'
                            : 'bg-surface-secondary text-muted hover:text-foreground'
                      }`}
                    >
                      {isDone && <Check className="size-3" />}
                      {s.shortLabel}
                    </button>
                  );
                })}
              </div>
            </Modal.Header>

            <Modal.Body className="space-y-4 pt-2">
              {error && (
                <Alert status="danger">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description>{error}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <Card variant="secondary">
                <Card.Content className="flex items-start gap-3 p-3.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                    <StepIcon className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground">
                      {currentStep.title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {currentStep.description}
                    </p>
                  </div>
                </Card.Content>
              </Card>

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                  <Spinner size="sm" /> Loading current setup...
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Step 1: Organisation Name */}
                  {currentStep.id === 'orgName' && (
                    <TextField fullWidth isRequired>
                      <Label>Organisation Name</Label>
                      <Input
                        variant="secondary"
                        value={appName}
                        onChange={(e) => setAppName(e.target.value)}
                        placeholder="e.g. Phoenix Esports"
                      />
                    </TextField>
                  )}

                  {/* Step 2: Organisation Image / Logo */}
                  {currentStep.id === 'orgLogo' && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-4">
                        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-secondary">
                          {logoPreview || logoUrl ? (
                            <img
                              src={logoPreview || logoUrl}
                              alt="Organisation Logo Preview"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="size-7 text-muted" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-2">
                          <TextField fullWidth>
                            <Label>Logo Image URL</Label>
                            <Input
                              variant="secondary"
                              type="url"
                              value={logoUrl}
                              onChange={(e) => setLogoUrl(e.target.value)}
                              placeholder="https://..."
                            />
                          </TextField>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onPress={() => logoInputRef.current?.click()}
                        >
                          <Upload className="size-3.5" />
                          {logoFile ? logoFile.name : 'Upload Logo File'}
                        </Button>
                        {logoFile && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onPress={() => setLogoFile(null)}
                          >
                            Clear
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Step 3: Helpline WhatsApp Number */}
                  {currentStep.id === 'whatsapp' && (
                    <TextField fullWidth>
                      <Label>Helpline WhatsApp Number</Label>
                      <Input
                        variant="secondary"
                        type="tel"
                        value={supportContact}
                        onChange={(e) => setSupportContact(e.target.value)}
                        placeholder="e.g. 919876543210"
                      />
                    </TextField>
                  )}

                  {/* Step 4: Payment QR & UPI ID */}
                  {currentStep.id === 'qrUpi' && (
                    <div className="space-y-3">
                      <TextField fullWidth>
                        <Label>Admin UPI ID</Label>
                        <Input
                          variant="secondary"
                          value={upiDetails}
                          onChange={(e) => setUpiDetails(e.target.value)}
                          placeholder="e.g. yourname@upi"
                        />
                      </TextField>
                      <div className="flex items-center gap-4">
                        <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-secondary">
                          {qrPreview || qrCodeUrl ? (
                            <img
                              src={qrPreview || qrCodeUrl}
                              alt="QR Code Preview"
                              className="h-full w-full object-contain p-1"
                            />
                          ) : (
                            <QrCode className="size-7 text-muted" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-2">
                          <TextField fullWidth>
                            <Label>Payment QR Image URL</Label>
                            <Input
                              variant="secondary"
                              type="url"
                              value={qrCodeUrl}
                              onChange={(e) => setQrCodeUrl(e.target.value)}
                              placeholder="https://..."
                            />
                          </TextField>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={qrInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onPress={() => qrInputRef.current?.click()}
                        >
                          <Upload className="size-3.5" />
                          {qrFile ? qrFile.name : 'Upload QR Image'}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Step 5: Manage Games Visibility */}
                  {currentStep.id === 'games' && (
                    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                      {games.length === 0 ? (
                        <div className="rounded-xl bg-surface-secondary p-6 text-center text-xs text-muted">
                          No games found yet. You can add games from the Manage Games tab.
                        </div>
                      ) : (
                        games.map((g) => (
                          <div
                            key={g.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-surface-secondary px-3 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {g.imageUrl ? (
                                <img
                                  src={g.imageUrl}
                                  alt={g.name}
                                  className="h-9 w-14 shrink-0 rounded-lg object-cover"
                                />
                              ) : (
                                <div className="flex h-9 w-14 shrink-0 items-center justify-center rounded-lg bg-surface">
                                  <Gamepad2 className="size-4 text-muted" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-foreground">
                                  {g.name}
                                </div>
                                <div className="text-[11px] text-muted">
                                  {g.hidden ? 'Hidden from players' : 'Visible to players'}
                                </div>
                              </div>
                            </div>
                            <Switch
                              isSelected={!g.hidden}
                              onChange={(val) => void handleToggleGame(g, val)}
                              aria-label={`Show ${g.name}`}
                            >
                              <Switch.Content>
                                <Switch.Control>
                                  <Switch.Thumb />
                                </Switch.Control>
                              </Switch.Content>
                            </Switch>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Step 6: Balance Symbol */}
                  {currentStep.id === 'currency' && (
                    <div className="space-y-3">
                      <Tabs
                        selectedKey={currencySymbol}
                        onSelectionChange={(k) =>
                          setCurrencySymbol(String(k) as 'diamond' | 'rupee')
                        }
                      >
                        <Tabs.ListContainer>
                          <Tabs.List aria-label="Balance currency symbol">
                            <Tabs.Tab id="diamond">
                              <span className="inline-flex items-center gap-2">
                                <span aria-hidden="true">💎</span> Diamond
                              </span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="rupee">
                              <span className="inline-flex items-center gap-2">
                                <span aria-hidden="true">₹</span> Rupee
                              </span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                          </Tabs.List>
                        </Tabs.ListContainer>
                      </Tabs>
                      <div className="rounded-xl bg-surface-secondary p-3.5 text-center text-sm text-muted">
                        Preview:{' '}
                        <strong className="text-foreground">
                          {currencySymbol === 'rupee' ? '₹500.00' : '💎 500.00'}
                        </strong>
                      </div>
                    </div>
                  )}

                  {/* Step 7: Deposit Payment System (Dynamically skipped if Master disabled) */}
                  {currentStep.id === 'paymentSystem' && (
                    <div className="space-y-3">
                      <Tabs
                        selectedKey={paymentMode}
                        onSelectionChange={(k) =>
                          setPaymentMode(String(k) as 'manual_qr' | 'cashfree')
                        }
                      >
                        <Tabs.ListContainer>
                          <Tabs.List aria-label="Deposit payment system">
                            <Tabs.Tab id="manual_qr">
                              <span>Manual QR / UPI</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="cashfree">
                              <span>Cashfree Gateway</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                          </Tabs.List>
                        </Tabs.ListContainer>
                      </Tabs>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div
                          className={`rounded-xl p-3 text-xs ${
                            paymentMode === 'manual_qr'
                              ? 'bg-warning/10 text-foreground ring-1 ring-warning/30'
                              : 'bg-surface-secondary text-muted'
                          }`}
                        >
                          <div className="mb-1 font-semibold text-warning">Manual QR System</div>
                          Direct to your own wallet/UPI — you must manually verify UTR and add coins.
                        </div>
                        <div
                          className={`rounded-xl p-3 text-xs ${
                            paymentMode === 'cashfree'
                              ? 'bg-success/10 text-foreground ring-1 ring-success/30'
                              : 'bg-surface-secondary text-muted'
                          }`}
                        >
                          <div className="mb-1 font-semibold text-success">Cashfree Gateway</div>
                          Automatic instant coin credit to player — payments credited at end of day to admin (Max ₹1,999, fees absorbed).
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 8: Edit Org Agreements */}
                  {currentStep.id === 'agreements' && (
                    <div className="space-y-3">
                      <Tabs
                        selectedKey={policyTab}
                        onSelectionChange={(k) =>
                          setPolicyTab(String(k) as 'privacy' | 'terms' | 'refund' | 'fairPlay')
                        }
                      >
                        <Tabs.ListContainer>
                          <Tabs.List aria-label="Agreement policy tab">
                            <Tabs.Tab id="privacy">
                              <span>Privacy</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="terms">
                              <span>Terms</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="refund">
                              <span>Refund</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="fairPlay">
                              <span>Fair Play</span>
                              <Tabs.Indicator />
                            </Tabs.Tab>
                          </Tabs.List>
                        </Tabs.ListContainer>
                      </Tabs>

                      {policyTab === 'privacy' && (
                        <TextField fullWidth>
                          <Label>Privacy Policy</Label>
                          <TextArea
                            variant="secondary"
                            rows={5}
                            value={policyPrivacy}
                            onChange={(e) => setPolicyPrivacy(e.target.value)}
                            placeholder="Write your organisation privacy policy..."
                          />
                        </TextField>
                      )}
                      {policyTab === 'terms' && (
                        <TextField fullWidth>
                          <Label>Terms &amp; Conditions</Label>
                          <TextArea
                            variant="secondary"
                            rows={5}
                            value={policyTerms}
                            onChange={(e) => setPolicyTerms(e.target.value)}
                            placeholder="Write your tournament terms & conditions..."
                          />
                        </TextField>
                      )}
                      {policyTab === 'refund' && (
                        <TextField fullWidth>
                          <Label>Refund Policy</Label>
                          <TextArea
                            variant="secondary"
                            rows={5}
                            value={policyRefund}
                            onChange={(e) => setPolicyRefund(e.target.value)}
                            placeholder="Write your refund & cancellation policy..."
                          />
                        </TextField>
                      )}
                      {policyTab === 'fairPlay' && (
                        <TextField fullWidth>
                          <Label>Fair Play Policy</Label>
                          <TextArea
                            variant="secondary"
                            rows={5}
                            value={policyFairPlay}
                            onChange={(e) => setPolicyFairPlay(e.target.value)}
                            placeholder="Write your anti-cheat & fair play rules..."
                          />
                        </TextField>
                      )}
                    </div>
                  )}
                </div>
              )}
            </Modal.Body>

            <Separator />

            <Modal.Footer className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  isDisabled={stepIndex === 0 || saving}
                  onPress={() => {
                    setError('');
                    setStepIndex((i) => Math.max(0, i - 1));
                  }}
                >
                  <ChevronLeft className="size-4" />
                  Back
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  isDisabled={saving || loading}
                  onPress={() => void handleSkipStep()}
                >
                  <SkipForward className="size-3.5" />
                  {isLastStep ? 'Skip & Finish' : 'Skip'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  isDisabled={saving || loading}
                  onPress={() => void handleSaveAndNext()}
                >
                  {saving ? <Spinner size="sm" color="current" /> : null}
                  {saving
                    ? 'Saving...'
                    : isLastStep
                      ? 'Finish Setup'
                      : 'Save & Next'}
                  {!saving && !isLastStep && <ChevronRight className="size-4" />}
                </Button>
              </div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
};

export default AdminGetStartedModal;
