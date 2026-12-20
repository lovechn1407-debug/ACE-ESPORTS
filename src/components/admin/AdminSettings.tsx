import React, { useEffect, useState } from 'react';
import { ref, get, set, update, remove, onValue } from 'firebase/database';
import { db } from '../../firebase';
import { getCurrentOrg } from '../../firebase-database-wrapper';
import {
  DEFAULT_MASTER_OTP_METHODS,
  OTP_METHOD_META,
  resolveOtpMethods,
  type MasterAntiSpamGlobalConfig,
  type MasterOrgAntiSpamConfig,
} from '../../utils/antiSpam';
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
  Separator,
  Skeleton,
  Spinner,
  Switch,
  Table,
  Tabs,
  TextArea,
  TextField,
} from '@heroui/react';
import {
  Cpu,
  DownloadCloud,
  PencilLine,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAdminPermissions } from '../../contexts/AdminPermissionsContext';
import { uploadImageOptimized } from '../../utils/uploadImage';
import RichMaintenanceEditor from '../common/RichMaintenanceEditor';
import {
  MAINTENANCE_TEMPLATES,
  type MaintenanceTemplateKey,
  formatDateTimeLocalValue,
  parseMaintenanceEndTime,
} from '../../utils/maintenancePresets';

interface Coupon {
  code: string;
  discountType: 'percentage' | 'flat';
  discountValue: number;
  minEntryFee: number;
  maxUses: number;
  timesUsed: number;
  status: 'active' | 'inactive';
}

const AdminSettings: React.FC = () => {
  const { canControl } = useAdminPermissions();
  const canSaveGeneral = canControl('settings', 'saveGeneral');
  const canMaintenance = canControl('settings', 'maintenance');
  const canHardRefresh = canControl('settings', 'hardRefresh');
  const canManageCoupons = canControl('settings', 'manageCoupons');

  const [appName, setAppName] = useState('');
  const [supportContact, setSupportContact] = useState('');
  const [minWithdraw, setMinWithdraw] = useState(50);
  const [signupBonus, setSignupBonus] = useState(10);
  const [referralBonus, setReferralBonus] = useState(5);
  const [upiDetails, setUpiDetails] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [qrCodeFile, setQrCodeFile] = useState<File | null>(null);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintTemplate, setMaintTemplate] = useState<MaintenanceTemplateKey>('maintenance');
  const [maintTitle, setMaintTitle] = useState(MAINTENANCE_TEMPLATES[1].defaultTitle);
  const [maintDescription, setMaintDescription] = useState(MAINTENANCE_TEMPLATES[1].defaultHtml);
  const [maintEndTime, setMaintEndTime] = useState('');
  const [showMaintCustomizer, setShowMaintCustomizer] = useState(false);
  const [savingMaintConfig, setSavingMaintConfig] = useState(false);
  const [registrationMode, setRegistrationMode] = useState<'manual' | 'api'>('manual');
  const [antiSpamEnabled, setAntiSpamEnabled] = useState(false);
  const [masterOrgAntiSpam, setMasterOrgAntiSpam] = useState<MasterOrgAntiSpamConfig | null>(null);
  const [masterGlobalAntiSpam, setMasterGlobalAntiSpam] =
    useState<MasterAntiSpamGlobalConfig | null>(null);
  const [announcementText, setAnnouncementText] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState<'rupee' | 'diamond'>('diamond');
  const [paymentMode, setPaymentMode] = useState<'manual_qr' | 'cashfree'>('manual_qr');
  const [masterCashfreeEnabled, setMasterCashfreeEnabled] = useState<boolean>(true);

  const [policyPrivacy, setPolicyPrivacy] = useState('');
  const [policyTerms, setPolicyTerms] = useState('');
  const [policyRefund, setPolicyRefund] = useState('');
  const [policyFairPlay, setPolicyFairPlay] = useState('');

  const [updateForce, setUpdateForce] = useState(false);
  const [updateAppLink, setUpdateAppLink] = useState('');
  const [updateVersion, setUpdateVersion] = useState('');
  const [lastHardRefresh, setLastHardRefresh] = useState(0);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'danger'; text: string } | null>(
    null
  );

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscType, setCouponDiscType] = useState<'percentage' | 'flat'>('flat');
  const [couponDiscVal, setCouponDiscVal] = useState(10);
  const [couponMinFee, setCouponMinFee] = useState(20);
  const [couponMaxUses, setCouponMaxUses] = useState(100);
  const [couponStatus, setCouponStatus] = useState<'active' | 'inactive'>('active');
  const [couponSaving, setCouponSaving] = useState(false);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [settingsSnap, couponsSnap] = await Promise.all([
        get(ref(db, 'settings')),
        get(ref(db, 'coupons')),
      ]);

      if (settingsSnap.exists()) {
        const s = settingsSnap.val();
        setAppName(s.appName || 'Esports App');
        setSupportContact(s.supportContact || '9389660753');
        setMinWithdraw(s.minWithdraw || 50);
        setSignupBonus(s.signupBonus || 10);
        setReferralBonus(s.referralBonus || 5);
        setUpiDetails(s.upiDetails || '8383090874@fam');
        setLogoUrl(s.logoUrl || '');
        setQrCodeUrl(s.qrCodeUrl || '');
        setMaintenanceMode(s.maintenanceMode || false);
        if (s.maintenance && typeof s.maintenance === 'object') {
          const tpl = (s.maintenance.template || 'maintenance') as MaintenanceTemplateKey;
          setMaintTemplate(tpl);
          setMaintTitle(s.maintenance.title || MAINTENANCE_TEMPLATES[1].defaultTitle);
          setMaintDescription(s.maintenance.description || MAINTENANCE_TEMPLATES[1].defaultHtml);
          setMaintEndTime(formatDateTimeLocalValue(s.maintenance.endTime));
          if (s.maintenanceMode || s.maintenance.isActive) {
            setShowMaintCustomizer(true);
          }
        }
        setRegistrationMode(s.registrationMode || 'manual');
        setAntiSpamEnabled(Boolean(s.antiSpamEnabled));
        setAnnouncementText(s.announcementText || '');
        setCurrencySymbol(s.currencySymbol === 'rupee' ? 'rupee' : 'diamond');
        setPaymentMode(s.paymentMode === 'cashfree' ? 'cashfree' : 'manual_qr');
        setPolicyPrivacy(s.policyPrivacy || '');
        setPolicyTerms(s.policyTerms || '');
        setPolicyRefund(s.policyRefund || '');
        setPolicyFairPlay(s.policyFairPlay || '');

        if (s.updateConfig) {
          setUpdateForce(s.updateConfig.forceUpdate || false);
          setUpdateAppLink(s.updateConfig.appLink || '');
          setUpdateVersion(s.updateConfig.appVersion || '');
          setLastHardRefresh(s.updateConfig.lastHardRefresh || 0);
        }
      }

      if (couponsSnap.exists()) {
        const list = Object.entries(couponsSnap.val()).map(([code, val]: any) => ({
          code,
          ...val,
        }));
        setCoupons(list);
      } else {
        setCoupons([]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  useEffect(() => {
    const orgSlug = getCurrentOrg() || 'default';
    const unsubOrgAntiSpam = onValue(
      ref(db, `organisations/${orgSlug}/masterAntiSpam`),
      (snap) => {
        setMasterOrgAntiSpam(snap.exists() ? (snap.val() as MasterOrgAntiSpamConfig) : null);
      }
    );
    const unsubGlobalAntiSpam = onValue(ref(db, 'masterLibrary/antiSpamConfig'), (snap) => {
      setMasterGlobalAntiSpam(
        snap.exists() ? (snap.val() as MasterAntiSpamGlobalConfig) : null
      );
    });
    const unsubMasterCashfree = onValue(
      ref(db, `organisations/${orgSlug}/masterCashfreeEnabled`),
      (snap) => {
        setMasterCashfreeEnabled(snap.exists() ? snap.val() !== false : true);
      }
    );
    return () => {
      unsubOrgAntiSpam();
      unsubGlobalAntiSpam();
      unsubMasterCashfree();
    };
  }, []);

  const isAntiSpamStickyDisabled = Boolean(
    masterOrgAntiSpam?.stickyDisabled || masterGlobalAntiSpam?.globalStickyDisabled
  );
  const effectiveOtpMethods = resolveOtpMethods(masterGlobalAntiSpam?.methods);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [logoFile]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveGeneral) return;
    setSavingSettings(true);
    setFeedback(null);
    let finalQrUrl = qrCodeUrl.trim();
    let finalLogoUrl = logoUrl.trim();

    try {
      if (logoFile) {
        finalLogoUrl = await uploadImageOptimized(logoFile, { maxDimension: 512 });
        setLogoUrl(finalLogoUrl);
      }

      if (qrCodeFile) {
        finalQrUrl = await uploadImageOptimized(qrCodeFile, { maxDimension: 900 });
        setQrCodeUrl(finalQrUrl);
      }

      const settingsData = {
        appName: appName.trim(),
        supportContact: supportContact.trim(),
        minWithdraw: Number(minWithdraw) || 50,
        signupBonus: Number(signupBonus) || 10,
        referralBonus: Number(referralBonus) || 5,
        upiDetails: upiDetails.trim(),
        logoUrl: finalLogoUrl,
        qrCodeUrl: finalQrUrl,
        maintenanceMode,
        maintenance: {
          isActive: maintenanceMode,
          template: maintTemplate,
          title: maintTitle.trim() || MAINTENANCE_TEMPLATES[1].defaultTitle,
          description: maintDescription.trim() || MAINTENANCE_TEMPLATES[1].defaultHtml,
          showTimer: Boolean(parseMaintenanceEndTime(maintEndTime)),
          endTime: parseMaintenanceEndTime(maintEndTime) || null,
          updatedAt: Date.now(),
        },
        registrationMode,
        antiSpamEnabled: isAntiSpamStickyDisabled ? false : antiSpamEnabled,
        announcementText: announcementText.trim(),
        currencySymbol,
        paymentMode: masterCashfreeEnabled ? paymentMode : 'manual_qr',
        policyPrivacy: policyPrivacy.trim(),
        policyTerms: policyTerms.trim(),
        policyRefund: policyRefund.trim(),
        policyFairPlay: policyFairPlay.trim(),
        updateConfig: {
          forceUpdate: updateForce,
          appLink: updateAppLink.trim(),
          appVersion: updateVersion.trim(),
          lastHardRefresh: lastHardRefresh,
        },
      };

      await update(ref(db, 'settings'), settingsData);
      setLogoFile(null);
      setQrCodeFile(null);
      setFeedback({ status: 'success', text: 'Global configurations saved successfully!' });
    } catch (err: any) {
      console.error(err);
      setFeedback({ status: 'danger', text: 'Save failed: ' + err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleMaintenance = async (value: boolean) => {
    if (!canMaintenance) return;
    setMaintenanceMode(value);
    if (value) setShowMaintCustomizer(true);
    try {
      await update(ref(db, 'settings'), {
        maintenanceMode: value,
        maintenance: {
          isActive: value,
          template: maintTemplate,
          title: maintTitle.trim() || MAINTENANCE_TEMPLATES[1].defaultTitle,
          description: maintDescription.trim() || MAINTENANCE_TEMPLATES[1].defaultHtml,
          showTimer: Boolean(parseMaintenanceEndTime(maintEndTime)),
          endTime: parseMaintenanceEndTime(maintEndTime) || null,
          updatedAt: Date.now(),
        },
      });
    } catch (err) {
      console.error('Failed to toggle maintenance mode:', err);
      setMaintenanceMode(!value);
    }
  };

  const handleSaveMaintenanceConfig = async () => {
    if (!canMaintenance) return;
    setSavingMaintConfig(true);
    setFeedback(null);
    try {
      await update(ref(db, 'settings'), {
        maintenanceMode,
        maintenance: {
          isActive: maintenanceMode,
          template: maintTemplate,
          title: maintTitle.trim() || MAINTENANCE_TEMPLATES[1].defaultTitle,
          description: maintDescription.trim() || MAINTENANCE_TEMPLATES[1].defaultHtml,
          showTimer: Boolean(parseMaintenanceEndTime(maintEndTime)),
          endTime: parseMaintenanceEndTime(maintEndTime) || null,
          updatedAt: Date.now(),
        },
      });
      setFeedback({ status: 'success', text: 'Maintenance template & comeback timer updated!' });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to save maintenance config: ' + err.message });
    } finally {
      setSavingMaintConfig(false);
    }
  };

  const handleToggleRegistrationMode = async (value: 'manual' | 'api') => {
    if (!canSaveGeneral) return;
    setRegistrationMode(value);
    try {
      await set(ref(db, 'settings/registrationMode'), value);
    } catch (err) {
      console.error('Failed to toggle registration mode:', err);
    }
  };

  const handleToggleAntiSpam = async (nextValue: boolean) => {
    if (!canSaveGeneral || isAntiSpamStickyDisabled) return;
    setAntiSpamEnabled(nextValue);
    try {
      await set(ref(db, 'settings/antiSpamEnabled'), nextValue);
      setFeedback({
        status: 'success',
        text: nextValue
          ? 'Anti-Spam Abusing enabled! Unverified players must verify their mobile number on entry.'
          : 'Anti-Spam Abusing disabled for your organisation.',
      });
    } catch (err: any) {
      console.error('Failed to toggle Anti-Spam Abusing:', err);
      setAntiSpamEnabled(!nextValue);
      setFeedback({
        status: 'danger',
        text: 'Failed to update Anti-Spam setting: ' + (err?.message || 'Unknown error'),
      });
    }
  };

  const handleTriggerHardRefresh = async () => {
    if (!canHardRefresh) return;
    if (
      !confirm(
        'This will immediately force clear browser caches and refresh the page for all active users. Are you sure you want to trigger this?'
      )
    ) {
      return;
    }
    try {
      const now = Date.now();
      setLastHardRefresh(now);
      await set(ref(db, 'settings/updateConfig/lastHardRefresh'), now);
      setFeedback({ status: 'success', text: 'Hard Refresh command broadcasted successfully!' });
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Failed to broadcast refresh command: ' + err.message });
    }
  };

  const handleOpenAddCoupon = () => {
    if (!canManageCoupons) return;
    setCouponCode('');
    setCouponDiscType('flat');
    setCouponDiscVal(10);
    setCouponMinFee(20);
    setCouponMaxUses(100);
    setCouponStatus('active');
    setShowCouponModal(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCoupons) return;
    const code = couponCode.toUpperCase().trim();
    if (!code) {
      setFeedback({ status: 'danger', text: 'Coupon code is required.' });
      return;
    }

    setCouponSaving(true);
    setFeedback(null);
    try {
      const couponData = {
        discountType: couponDiscType,
        discountValue: Number(couponDiscVal) || 0,
        minEntryFee: Number(couponMinFee) || 0,
        maxUses: Number(couponMaxUses) || 100,
        timesUsed: 0,
        status: couponStatus,
      };

      await set(ref(db, `coupons/${code}`), couponData);
      setFeedback({ status: 'success', text: `Coupon "${code}" created successfully!` });
      setShowCouponModal(false);
      fetchAllData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Save failed: ' + err.message });
    } finally {
      setCouponSaving(false);
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    if (!canManageCoupons) return;
    if (!confirm(`Are you sure you want to delete coupon "${code}"?`)) return;
    try {
      await remove(ref(db, `coupons/${code}`));
      setFeedback({ status: 'success', text: `Coupon "${code}" deleted.` });
      fetchAllData();
    } catch (err: any) {
      setFeedback({ status: 'danger', text: 'Delete failed: ' + err.message });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Global Site Settings
        </h1>
        <p className="text-sm text-muted">
          Configure wallet limits, UPI payment destination, registration checks, and promo coupons.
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
          {/* Settings form */}
          <div className="lg:col-span-7">
            <Card>
              <Card.Header>
                <Card.Title className="flex items-center gap-2">
                  <Settings size={17} className="text-accent" />
                  General Parameters &amp; Controls
                </Card.Title>
              </Card.Header>
              <Card.Content>
                <form onSubmit={handleSaveSettings} className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField isRequired fullWidth>
                      <Label>Application Name</Label>
                      <Input
                        variant="secondary"
                        value={appName}
                        onChange={(e) => setAppName(e.target.value)}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>WhatsApp Helpline Contact</Label>
                      <Input
                        variant="secondary"
                        value={supportContact}
                        onChange={(e) => setSupportContact(e.target.value)}
                      />
                    </TextField>
                  </div>

                  <div className="space-y-3 rounded-2xl bg-surface-secondary/60 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Organisation Logo (Header Image)
                        </p>
                        <p className="text-xs text-muted">
                          Displayed flush on the left of the user app header.
                        </p>
                      </div>
                      {(logoPreviewUrl || logoUrl) && (
                        <img
                          src={logoPreviewUrl || logoUrl}
                          alt="Organisation Logo Preview"
                          className="h-11 w-14 shrink-0 rounded-lg object-cover"
                        />
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      <div className="sm:col-span-7">
                        <TextField fullWidth>
                          <Label>Organisation Logo URL</Label>
                          <Input
                            variant="secondary"
                            type="url"
                            placeholder="https://... or upload below"
                            value={logoUrl}
                            onChange={(e) => setLogoUrl(e.target.value)}
                          />
                        </TextField>
                      </div>
                      <div className="space-y-1.5 sm:col-span-5">
                        <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <Upload size={14} className="text-muted" />
                          Or Upload Logo Image
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                          className="block w-full rounded-xl bg-surface px-3 py-2 text-xs text-muted file:mr-2 file:rounded-lg file:border-0 file:bg-default file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <TextField isRequired fullWidth>
                      <Label>Min Withdraw Amount</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        value={String(minWithdraw)}
                        onChange={(e) => setMinWithdraw(Number(e.target.value))}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>Signup Welcome Cash</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        value={String(signupBonus)}
                        onChange={(e) => setSignupBonus(Number(e.target.value))}
                      />
                    </TextField>
                    <TextField isRequired fullWidth>
                      <Label>Referral Reward Cash</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        value={String(referralBonus)}
                        onChange={(e) => setReferralBonus(Number(e.target.value))}
                      />
                    </TextField>
                  </div>

                  <div className="space-y-3 rounded-2xl bg-surface-secondary/60 p-3.5">
                    <div>
                      <p className="text-sm font-medium text-foreground">Balance Currency Symbol</p>
                      <p className="text-xs text-muted">
                        Choose the symbol shown next to balances and amounts across the user site.
                      </p>
                    </div>
                    <Tabs
                      selectedKey={currencySymbol}
                      onSelectionChange={(k) =>
                        setCurrencySymbol(String(k) as 'rupee' | 'diamond')
                      }
                      isDisabled={!canSaveGeneral}
                    >
                      <Tabs.ListContainer>
                        <Tabs.List aria-label="Balance currency symbol">
                          <Tabs.Tab id="diamond">
                            <span className="inline-flex items-center gap-2">
                              <span aria-hidden="true">💎</span>
                              Diamond
                            </span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="rupee">
                            <span className="inline-flex items-center gap-2">
                              <span aria-hidden="true">₹</span>
                              Rupee
                            </span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        </Tabs.List>
                      </Tabs.ListContainer>
                    </Tabs>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Label>Deposit Payment System (Choose One)</Label>
                        <p className="text-xs text-muted">
                          Select whether players add coins via your own Manual QR or the automated Cashfree Gateway.
                        </p>
                      </div>
                      {!masterCashfreeEnabled && (
                        <Chip size="sm" variant="soft" color="danger">
                          Cashfree locked by Master Host
                        </Chip>
                      )}
                    </div>
                    <Tabs
                      selectedKey={masterCashfreeEnabled ? paymentMode : 'manual_qr'}
                      onSelectionChange={(k) => {
                        const next = String(k) as 'manual_qr' | 'cashfree';
                        if (next === 'cashfree' && !masterCashfreeEnabled) return;
                        setPaymentMode(next);
                      }}
                      isDisabled={!canSaveGeneral}
                    >
                      <Tabs.ListContainer>
                        <Tabs.List aria-label="Deposit payment mode">
                          <Tabs.Tab id="manual_qr">
                            <span>Manual QR / UPI</span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="cashfree" isDisabled={!masterCashfreeEnabled}>
                            <span>Cashfree Gateway</span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        </Tabs.List>
                      </Tabs.ListContainer>
                    </Tabs>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div
                        className={`rounded-xl p-3 text-xs ${
                          (masterCashfreeEnabled ? paymentMode : 'manual_qr') === 'manual_qr'
                            ? 'bg-warning/10 text-foreground ring-1 ring-warning/30'
                            : 'bg-surface-secondary text-muted'
                        }`}
                      >
                        <div className="mb-1 font-semibold text-warning">Manual QR System</div>
                        Direct to your own wallet/UPI — no gateway delay, but you need to manually verify UTR and add coins.
                      </div>
                      <div
                        className={`rounded-xl p-3 text-xs ${
                          masterCashfreeEnabled && paymentMode === 'cashfree'
                            ? 'bg-success/10 text-foreground ring-1 ring-success/30'
                            : 'bg-surface-secondary text-muted'
                        }`}
                      >
                        <div className="mb-1 font-semibold text-success">Cashfree Gateway</div>
                        Automatic instant coin credit to player — all payments are collected and credited at end of the day to the admin. (Max ₹1,999, fees absorbed.)
                      </div>
                    </div>
                  </div>

                  <TextField isRequired fullWidth>
                    <Label>Admin UPI ID</Label>
                    <Input
                      variant="secondary"
                      value={upiDetails}
                      onChange={(e) => setUpiDetails(e.target.value)}
                    />
                  </TextField>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                    <div className="sm:col-span-7">
                      <TextField fullWidth>
                        <Label>UPI QR Code Image URL</Label>
                        <Input
                          variant="secondary"
                          type="url"
                          value={qrCodeUrl}
                          onChange={(e) => setQrCodeUrl(e.target.value)}
                        />
                      </TextField>
                    </div>
                    <div className="space-y-1.5 sm:col-span-5">
                      <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Upload size={14} className="text-muted" />
                        Or Upload QR File
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setQrCodeFile(e.target.files?.[0] || null)}
                        className="block w-full rounded-xl bg-surface-secondary px-3 py-2 text-xs text-muted file:mr-2 file:rounded-lg file:border-0 file:bg-default file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground"
                      />
                    </div>
                  </div>

                  <Separator />

                  <Card variant="secondary">
                    <Card.Content className="space-y-4 p-4">
                      <div className="flex flex-row items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                            {maintenanceMode ? (
                              <ShieldAlert size={16} className="text-danger" />
                            ) : (
                              <ShieldCheck size={16} className="text-warning" />
                            )}
                            Site Maintenance Mode
                          </div>
                          <p className="text-xs text-muted">
                            {maintenanceMode
                              ? 'ACTIVE — User portal is currently blocked.'
                              : 'Choose a template, rich message, and optional comeback countdown.'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onPress={() => setShowMaintCustomizer((p) => !p)}
                          >
                            {showMaintCustomizer ? 'Hide Options' : 'Customize'}
                          </Button>
                          <Switch
                            isSelected={maintenanceMode}
                            isDisabled={!canMaintenance}
                            onChange={handleToggleMaintenance}
                            aria-label="Toggle maintenance mode"
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        </div>
                      </div>

                      {showMaintCustomizer && (
                        <div className="space-y-4 border-t border-separator/70 pt-4">
                          <RichMaintenanceEditor
                            template={maintTemplate}
                            title={maintTitle}
                            description={maintDescription}
                            endTime={maintEndTime}
                            disabled={!canMaintenance}
                            onChange={(next) => {
                              setMaintTemplate(next.template);
                              setMaintTitle(next.title);
                              setMaintDescription(next.description);
                              setMaintEndTime(next.endTime);
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            isDisabled={!canMaintenance || savingMaintConfig}
                            onPress={handleSaveMaintenanceConfig}
                          >
                            {savingMaintConfig ? <Spinner size="sm" color="current" /> : <Save size={14} />}
                            {savingMaintConfig ? 'Saving...' : 'Save Maintenance Template & Timer'}
                          </Button>
                        </div>
                      )}
                    </Card.Content>
                  </Card>

                  <TextField fullWidth>
                    <Label>Global Notification / Announcement Headline</Label>
                    <TextArea
                      variant="secondary"
                      rows={2}
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder="e.g. Join the Diwali Grand Cup and win up to ₹5000 cash prizes today!"
                    />
                  </TextField>

                  <Separator />

                  {/* Anti-Spam Abusing (Mobile OTP Verification Gate) */}
                  <Card variant="secondary">
                    <Card.Content className="space-y-3 p-4">
                      <div className="flex flex-row items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                            {isAntiSpamStickyDisabled ? (
                              <ShieldAlert size={16} className="text-danger" />
                            ) : antiSpamEnabled ? (
                              <ShieldCheck size={16} className="text-success" />
                            ) : (
                              <ShieldAlert size={16} className="text-warning" />
                            )}
                            Anti-Spam Abusing (Mobile Verification)
                            {isAntiSpamStickyDisabled && (
                              <Chip size="sm" color="danger" variant="soft">
                                Sticky Disabled by Master
                              </Chip>
                            )}
                          </div>
                          <p className="text-xs text-muted">
                            {isAntiSpamStickyDisabled
                              ? 'The SaaS Host has sticky-disabled this feature for your organisation. Only the Master Host can unlock it.'
                              : antiSpamEnabled
                                ? 'ACTIVE — Players entering the site must verify an un-blacklisted mobile number.'
                                : 'Require unverified players to add and verify a mobile number upon entering.'}
                          </p>
                        </div>

                        <Switch
                          isSelected={!isAntiSpamStickyDisabled && antiSpamEnabled}
                          isDisabled={!canSaveGeneral || isAntiSpamStickyDisabled}
                          onChange={handleToggleAntiSpam}
                          aria-label="Toggle Anti-Spam Abusing"
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-separator/60 pt-2.5">
                        <span className="text-[11px] font-medium text-muted">
                          Host-enabled methods:
                        </span>
                        {OTP_METHOD_META.map((m) => {
                          const enabledByMaster =
                            effectiveOtpMethods[m.key] ?? DEFAULT_MASTER_OTP_METHODS[m.key];
                          return (
                            <Chip
                              key={m.key}
                              size="sm"
                              variant="soft"
                              color={
                                !enabledByMaster
                                  ? 'default'
                                  : m.implementedNow
                                    ? 'success'
                                    : 'warning'
                              }
                            >
                              {m.label}:{' '}
                              {!enabledByMaster
                                ? 'Off (Master)'
                                : m.implementedNow
                                  ? 'Active'
                                  : 'Coming Soon'}
                            </Chip>
                          );
                        })}
                      </div>
                    </Card.Content>
                  </Card>

                  <Separator />

                  <div className="space-y-3">
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">
                        Tournament Registration Mode
                      </h2>
                      <p className="text-xs text-muted">
                        API mode verifies nickname, level, rank, and ban status via UID lookup
                        before joining.
                      </p>
                    </div>
                    <Tabs
                      selectedKey={registrationMode}
                      onSelectionChange={(k) =>
                        handleToggleRegistrationMode(String(k) as 'manual' | 'api')
                      }
                    >
                      <Tabs.ListContainer>
                        <Tabs.List aria-label="Tournament registration mode">
                          <Tabs.Tab id="manual">
                            <span className="inline-flex items-center gap-2">
                              <PencilLine size={14} />
                              Manual IGN / UID
                            </span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                          <Tabs.Tab id="api">
                            <span className="inline-flex items-center gap-2">
                              <Cpu size={14} />
                              API Verify
                            </span>
                            <Tabs.Indicator />
                          </Tabs.Tab>
                        </Tabs.List>
                      </Tabs.ListContainer>
                    </Tabs>

                    {registrationMode === 'api' && (
                      <Alert status="success">
                        <Alert.Indicator />
                        <Alert.Content>
                          <Alert.Description>
                            API mode active — players must verify their UID before registering.
                          </Alert.Description>
                        </Alert.Content>
                      </Alert>
                    )}
                  </div>

                  <Separator />

                  <div className="space-y-4">
                    <div>
                      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <DownloadCloud size={16} className="text-accent" />
                        App Update &amp; Refresh Manager
                      </h2>
                      <p className="text-xs text-muted">
                        Manage client app updates and force cache invalidation.
                      </p>
                    </div>

                    <Card variant="secondary">
                      <Card.Content className="flex flex-row items-center justify-between gap-4 p-4">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium text-foreground">
                            Force Update Overlay
                          </div>
                          <p className="text-xs text-muted">
                            {updateForce
                              ? 'Force Update Banner is ACTIVE on user panel.'
                              : 'Enable overlay requiring users to download latest app build.'}
                          </p>
                        </div>
                        <Switch
                          isSelected={updateForce}
                          isDisabled={!canSaveGeneral}
                          onChange={setUpdateForce}
                          aria-label="Force update overlay"
                        >
                          <Switch.Content>
                            <Switch.Control>
                              <Switch.Thumb />
                            </Switch.Control>
                          </Switch.Content>
                        </Switch>
                      </Card.Content>
                    </Card>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      <div className="sm:col-span-8">
                        <TextField fullWidth>
                          <Label>New App Download Link (URL)</Label>
                          <Input
                            variant="secondary"
                            type="url"
                            placeholder="https://play.google.com/store/apps/details?id=..."
                            value={updateAppLink}
                            onChange={(e) => setUpdateAppLink(e.target.value)}
                          />
                        </TextField>
                      </div>
                      <div className="sm:col-span-4">
                        <TextField fullWidth>
                          <Label>Target Version Code</Label>
                          <Input
                            variant="secondary"
                            placeholder="e.g. 1.2.0"
                            value={updateVersion}
                            onChange={(e) => setUpdateVersion(e.target.value)}
                          />
                        </TextField>
                      </div>
                    </div>

                    <Card variant="secondary">
                      <Card.Content className="flex flex-row flex-wrap items-center justify-between gap-3 p-4">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium text-foreground">
                            Maintenance: Force Hard Refresh
                          </div>
                          <p className="max-w-md text-xs text-muted">
                            Triggers an instant reload across all active player sessions and clears
                            stale assets.
                          </p>
                        </div>
                        {canHardRefresh && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onPress={handleTriggerHardRefresh}
                          >
                            <RefreshCw size={14} />
                            Broadcast Hard Refresh
                          </Button>
                        )}
                      </Card.Content>
                    </Card>
                  </div>

                  <Separator />

                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-foreground">
                      Agreement &amp; Policy Editor
                    </h2>

                    <TextField fullWidth>
                      <Label>Privacy Policy</Label>
                      <TextArea
                        variant="secondary"
                        rows={3}
                        className="font-mono text-xs"
                        value={policyPrivacy}
                        onChange={(e) => setPolicyPrivacy(e.target.value)}
                      />
                    </TextField>

                    <TextField fullWidth>
                      <Label>Terms and Conditions</Label>
                      <TextArea
                        variant="secondary"
                        rows={3}
                        className="font-mono text-xs"
                        value={policyTerms}
                        onChange={(e) => setPolicyTerms(e.target.value)}
                      />
                    </TextField>

                    <TextField fullWidth>
                      <Label>Refund &amp; Cancellation Policy</Label>
                      <TextArea
                        variant="secondary"
                        rows={3}
                        className="font-mono text-xs"
                        value={policyRefund}
                        onChange={(e) => setPolicyRefund(e.target.value)}
                      />
                    </TextField>

                    <TextField fullWidth>
                      <Label>Fair Play Rules</Label>
                      <TextArea
                        variant="secondary"
                        rows={3}
                        className="font-mono text-xs"
                        value={policyFairPlay}
                        onChange={(e) => setPolicyFairPlay(e.target.value)}
                      />
                    </TextField>
                  </div>

                  {canSaveGeneral && (
                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      isDisabled={savingSettings}
                    >
                      {savingSettings ? (
                        <Spinner size="sm" color="current" />
                      ) : (
                        <Save size={15} />
                      )}
                      {savingSettings ? 'Saving Settings...' : 'Save Settings'}
                    </Button>
                  )}
                </form>
              </Card.Content>
            </Card>
          </div>

          {/* Coupons Card */}
          <div className="lg:col-span-5">
            <Card>
              <Card.Header className="flex flex-row items-center justify-between gap-3">
                <div>
                  <Card.Title className="flex items-center gap-2">
                    <Tag size={17} className="text-accent" />
                    Promo Coupons
                  </Card.Title>
                  <Card.Description>Entry fee discount codes for tournaments</Card.Description>
                </div>
                {canManageCoupons && (
                  <Button variant="primary" size="sm" onPress={handleOpenAddCoupon}>
                    <Plus size={15} />
                    Add
                  </Button>
                )}
              </Card.Header>
              <Card.Content className="p-0 sm:p-2">
                <Table variant="secondary">
                  <Table.ScrollContainer className="max-h-[540px]">
                    <Table.Content aria-label="Promo coupons table">
                      <Table.Header>
                        <Table.Column isRowHeader>Code</Table.Column>
                        <Table.Column>Discount</Table.Column>
                        <Table.Column>Uses</Table.Column>
                        <Table.Column className="text-right">Action</Table.Column>
                      </Table.Header>
                      <Table.Body
                        renderEmptyState={() => (
                          <div className="py-10 text-center text-sm text-muted">
                            No coupons found.
                          </div>
                        )}
                      >
                        {coupons.map((cp) => (
                          <Table.Row key={cp.code}>
                            <Table.Cell className="font-mono font-semibold text-warning">
                              {cp.code}
                            </Table.Cell>
                            <Table.Cell>
                              <Chip variant="soft" color="accent" size="sm">
                                {cp.discountType === 'percentage'
                                  ? `${cp.discountValue}%`
                                  : `₹${cp.discountValue}`}
                              </Chip>
                            </Table.Cell>
                            <Table.Cell className="text-xs text-muted tabular-nums">
                              {cp.timesUsed}/{cp.maxUses}
                            </Table.Cell>
                            <Table.Cell className="text-right">
                              {canManageCoupons && (
                                <Button
                                  isIconOnly
                                  variant="danger-soft"
                                  size="sm"
                                  aria-label={`Delete ${cp.code}`}
                                  onPress={() => handleDeleteCoupon(cp.code)}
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
      )}

      <Modal isOpen={showCouponModal} onOpenChange={(open) => !open && setShowCouponModal(false)}>
        <Modal.Backdrop variant="blur">
          <Modal.Container size="md" scroll="inside">
            <Modal.Dialog>
              <Modal.CloseTrigger />
              <Modal.Header>
                <Modal.Heading>Add Coupon Code</Modal.Heading>
              </Modal.Header>
              <form onSubmit={handleSaveCoupon} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <Modal.Body className="space-y-4 pt-2">
                  <TextField isRequired fullWidth>
                    <Label>Coupon Code (Uppercase)</Label>
                    <Input
                      variant="secondary"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="e.g. WELCOME50"
                    />
                  </TextField>

                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      variant="secondary"
                      selectedKey={couponDiscType}
                      onSelectionChange={(k) =>
                        k && setCouponDiscType(String(k) as 'percentage' | 'flat')
                      }
                      fullWidth
                    >
                      <Label>Discount Type</Label>
                      <Select.Trigger>
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          <ListBox.Item id="flat" textValue="Flat Cash (₹)">
                            Flat Cash (₹)
                          </ListBox.Item>
                          <ListBox.Item id="percentage" textValue="Percentage (%)">
                            Percentage (%)
                          </ListBox.Item>
                        </ListBox>
                      </Select.Popover>
                    </Select>

                    <TextField isRequired fullWidth>
                      <Label>Discount Value</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={1}
                        value={String(couponDiscVal)}
                        onChange={(e) => setCouponDiscVal(Number(e.target.value))}
                      />
                    </TextField>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <TextField isRequired fullWidth>
                      <Label>Min Match Fee (₹)</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={0}
                        value={String(couponMinFee)}
                        onChange={(e) => setCouponMinFee(Number(e.target.value))}
                      />
                    </TextField>

                    <TextField isRequired fullWidth>
                      <Label>Max Uses Limit</Label>
                      <Input
                        variant="secondary"
                        type="number"
                        min={1}
                        value={String(couponMaxUses)}
                        onChange={(e) => setCouponMaxUses(Number(e.target.value))}
                      />
                    </TextField>
                  </div>

                  <Select
                    variant="secondary"
                    selectedKey={couponStatus}
                    onSelectionChange={(k) =>
                      k && setCouponStatus(String(k) as 'active' | 'inactive')
                    }
                    fullWidth
                  >
                    <Label>Coupon Status</Label>
                    <Select.Trigger>
                      <Select.Value />
                      <Select.Indicator />
                    </Select.Trigger>
                    <Select.Popover>
                      <ListBox>
                        <ListBox.Item id="active" textValue="Active">
                          Active
                        </ListBox.Item>
                        <ListBox.Item id="inactive" textValue="Inactive">
                          Inactive
                        </ListBox.Item>
                      </ListBox>
                    </Select.Popover>
                  </Select>
                </Modal.Body>
                <Modal.Footer className="gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onPress={() => setShowCouponModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" isDisabled={couponSaving}>
                    {couponSaving && <Spinner size="sm" color="current" />}
                    {couponSaving ? 'Creating...' : 'Create'}
                  </Button>
                </Modal.Footer>
              </form>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
    </div>
  );
};

export default AdminSettings;
