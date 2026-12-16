import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ref, update } from 'firebase/database';
import { db } from '../../firebase';
import { isDemoMode } from '../../firebase-database-wrapper';
import type { UserProfile } from '../../contexts/AuthContext';
import {
  type MasterOtpMethodsConfig,
  type OtpMethodKey,
  findBlacklistedNumberRecord,
  findVerifiedNumberOwner,
  isValidPhoneNumber,
  logBlacklistedNumberUsage,
  normalizePhoneNumber,
  saveVerifiedNumberIndex,
} from '../../utils/antiSpam';

interface MobileVerificationModalProps {
  org: string;
  orgName?: string;
  currentUser: User;
  userProfile: UserProfile;
  enabledMethods: MasterOtpMethodsConfig;
  onSignOut: () => void;
}

const COUNTRY_CODES = [
  { code: '+91', label: 'IN +91' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'UK +44' },
  { code: '+971', label: 'AE +971' },
  { code: '+977', label: 'NP +977' },
  { code: '+880', label: 'BD +880' },
  { code: '+65', label: 'SG +65' },
  { code: '+60', label: 'MY +60' },
  { code: '+61', label: 'AU +61' },
];

const COOLDOWN_STORAGE_PREFIX = 'ace_otp_cd_';
const EMPTY_OTP = ['', '', '', '', '', ''];

function extractInitialPhone(raw?: string): { code: string; local: string } {
  if (!raw) return { code: '+91', local: '' };
  const trimmed = raw.trim();
  const matched = COUNTRY_CODES.find((c) => trimmed.startsWith(c.code));
  if (matched) {
    return {
      code: matched.code,
      local: trimmed.slice(matched.code.length).replace(/\D/g, ''),
    };
  }
  return { code: '+91', local: trimmed.replace(/\D/g, '') };
}

const MobileVerificationModal: React.FC<MobileVerificationModalProps> = ({
  org,
  orgName,
  currentUser,
  userProfile,
  enabledMethods,
  onSignOut,
}) => {
  const initialPhone = extractInitialPhone(userProfile.mobileNumber);
  const [countryCode, setCountryCode] = useState(initialPhone.code);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone.local);
  const [otpDigits, setOtpDigits] = useState<string[]>([...EMPTY_OTP]);
  const [otpStatus, setOtpStatus] = useState<'idle' | 'error' | 'confirmed'>('idle');
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [focusedBox, setFocusedBox] = useState<number>(-1);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [challengeToken, setChallengeToken] = useState('');
  const [verifiedTargetPhone, setVerifiedTargetPhone] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = window.setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 90);
    return () => window.clearTimeout(timer);
  }, [step]);

  const buildNormalizedPhone = () => {
    const digits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!digits) return '';
    const ccDigits = countryCode.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith(ccDigits)) {
      return normalizePhoneNumber(`+${digits}`);
    }
    return normalizePhoneNumber(`${countryCode}${digits}`);
  };

  const triggerOtpError = (message: string) => {
    setErrorMsg(message);
    setOtpStatus('error');
    setErrorShakeKey((k) => k + 1);
  };

  const logBlacklistedAttempt = async (
    targetPhone: string,
    method: OtpMethodKey
  ): Promise<boolean> => {
    const blacklistedRecord = await findBlacklistedNumberRecord(
      db,
      targetPhone,
      userProfile.uid
    );
    if (blacklistedRecord) {
      await logBlacklistedNumberUsage(db, {
        violationType: 'blacklisted',
        attemptingUser: {
          uid: userProfile.uid,
          displayName: userProfile.displayName || currentUser.displayName || 'Player',
          email: userProfile.email || currentUser.email || '',
          photoURL: userProfile.photoURL || currentUser.photoURL || undefined,
          gameUid: userProfile.gameUid,
          mobileNumber: userProfile.mobileNumber || null,
        },
        suspiciousNumber: targetPhone,
        attemptedMethod: method,
        associatedBannedAccount: blacklistedRecord,
      }).catch((logErr) => {
        console.error('Failed to log blacklisted number usage:', logErr);
      });

      setErrorMsg('This number is blacklisted. Sign in with associated account to know more.');
      return true;
    }

    const existingOwner = await findVerifiedNumberOwner(db, targetPhone, userProfile.uid);
    if (existingOwner) {
      await logBlacklistedNumberUsage(db, {
        violationType: 'duplicate',
        attemptingUser: {
          uid: userProfile.uid,
          displayName: userProfile.displayName || currentUser.displayName || 'Player',
          email: userProfile.email || currentUser.email || '',
          photoURL: userProfile.photoURL || currentUser.photoURL || undefined,
          gameUid: userProfile.gameUid,
          mobileNumber: userProfile.mobileNumber || null,
        },
        suspiciousNumber: targetPhone,
        attemptedMethod: method,
        associatedBannedAccount: {
          uid: existingOwner.uid,
          displayName: existingOwner.displayName,
          email: existingOwner.email,
          photoURL: existingOwner.photoURL,
          banType: 'active',
          blockReason: 'Already verified on another account in this organisation',
          bannedAt: existingOwner.verifiedAt,
        },
      }).catch((logErr) => {
        console.error('Failed to log duplicate number attempt:', logErr);
      });

      setErrorMsg(
        'This number is already registered with another account. Use a different number or sign in with the existing account.'
      );
      return true;
    }

    return false;
  };

  const handleSendSmsOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setOtpStatus('idle');

    const normalized = buildNormalizedPhone();
    if (!isValidPhoneNumber(normalized)) {
      setErrorMsg('Enter a valid mobile number.');
      return;
    }

    setSendingOtp(true);
    try {
      const isBlacklisted = await logBlacklistedAttempt(normalized, 'sms');
      if (isBlacklisted) return;

      if (isDemoMode()) {
        setVerifiedTargetPhone(normalized);
        setChallengeToken('demo_otp_challenge');
        setOtpDigits([...EMPTY_OTP]);
        setOtpStatus('idle');
        setStep('otp');
        setCooldownSec(30);
        setInfoMsg(`Demo Mode: Enter 123456 for ${normalized}.`);
        return;
      }

      const storageKey = `${COOLDOWN_STORAGE_PREFIX}${userProfile.uid}`;
      const existingCooldownToken = localStorage.getItem(storageKey) || '';

      const resp = await fetch('/api/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          phone: normalized,
          uid: userProfile.uid,
          org: org || 'default',
          orgName: orgName || 'Ace Esports',
          cooldownToken: existingCooldownToken,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        if (typeof data?.retryAfterSeconds === 'number') {
          setCooldownSec(data.retryAfterSeconds);
        }
        setErrorMsg(data?.error || 'Failed to send OTP SMS. Please try again.');
        return;
      }

      if (data.cooldownToken) {
        localStorage.setItem(storageKey, data.cooldownToken);
      }

      setVerifiedTargetPhone(data.phone || normalized);
      setChallengeToken(data.challengeToken || '');
      setOtpDigits([...EMPTY_OTP]);
      setOtpStatus('idle');
      setStep('otp');
      setCooldownSec(Number(data.cooldownSeconds) || 60);
      setInfoMsg(`OTP sent to ${data.phone || normalized}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send OTP right now.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleUpcomingMethod = async (method: 'whatsapp' | 'truecaller') => {
    setErrorMsg('');
    setInfoMsg('');

    const normalized = buildNormalizedPhone();
    if (isValidPhoneNumber(normalized)) {
      setSendingOtp(true);
      try {
        const isBlacklisted = await logBlacklistedAttempt(normalized, method);
        if (isBlacklisted) return;
      } finally {
        setSendingOtp(false);
      }
    }

    setInfoMsg(
      method === 'whatsapp'
        ? 'OTP on WhatsApp will be available soon. Please use OTP on SMS.'
        : 'Continue with Truecaller will be available soon. Please use OTP on SMS.'
    );
  };

  const verifyCode = async (overrideCode?: string) => {
    if (verifyingOtp || otpStatus === 'confirmed') return;
    setErrorMsg('');
    setInfoMsg('');

    const targetPhone = verifiedTargetPhone || buildNormalizedPhone();
    const cleanOtp = (overrideCode ?? otpDigits.join('')).replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      triggerOtpError('Enter all 6 digits of the OTP.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const isBlacklisted = await logBlacklistedAttempt(targetPhone, 'sms');
      if (isBlacklisted) {
        setOtpStatus('error');
        setErrorShakeKey((k) => k + 1);
        return;
      }

      if (isDemoMode()) {
        if (cleanOtp !== '123456') {
          triggerOtpError('Invalid OTP. In demo mode, enter 123456.');
          return;
        }
      } else {
        const resp = await fetch('/api/otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'verify',
            phone: targetPhone,
            uid: userProfile.uid,
            org: org || 'default',
            otp: cleanOtp,
            challengeToken,
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.verified) {
          triggerOtpError(data?.error || 'Incorrect or expired OTP. Please try again.');
          return;
        }
      }

      // Play confirm emerald wave across all 6 boxes before committing verification
      setOtpStatus('confirmed');
      setErrorMsg('');
      setInfoMsg('Mobile number verified!');

      await new Promise((resolve) => window.setTimeout(resolve, 820));
      if (!mountedRef.current) return;

      await update(ref(db, `users/${userProfile.uid}`), {
        mobileNumber: targetPhone,
        mobileVerified: true,
        mobileVerifiedAt: Date.now(),
        mobileVerificationMethod: 'sms',
      });

      await saveVerifiedNumberIndex(
        db,
        {
          uid: userProfile.uid,
          displayName: userProfile.displayName || currentUser.displayName || 'Player',
          email: userProfile.email || currentUser.email || '',
          gameUid: userProfile.gameUid,
          photoURL: userProfile.photoURL || currentUser.photoURL || undefined,
        },
        targetPhone
      ).catch(() => {});
    } catch (err: any) {
      triggerOtpError(err?.message || 'Verification failed. Please try again.');
    } finally {
      if (mountedRef.current) {
        setVerifyingOtp(false);
      }
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyCode();
  };

  const handleDigitChange = (idx: number, rawVal: string) => {
    if (otpStatus === 'confirmed' || verifyingOtp) return;
    if (otpStatus === 'error') setOtpStatus('idle');
    if (errorMsg) setErrorMsg('');

    const clean = rawVal.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[idx] = '';
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split('');
      const next = [...otpDigits];
      pasted.forEach((digit, offset) => {
        if (idx + offset < 6) {
          next[idx + offset] = digit;
        }
      });
      setOtpDigits(next);
      const focusTarget = Math.min(5, idx + pasted.length);
      otpInputRefs.current[focusTarget]?.focus();
      if (next.every((d) => d !== '')) {
        void verifyCode(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);

    if (idx < 5) {
      otpInputRefs.current[idx + 1]?.focus();
    } else if (next.every((d) => d !== '')) {
      void verifyCode(next.join(''));
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (otpStatus === 'confirmed' || verifyingOtp) return;
    if (e.key === 'Backspace') {
      if (otpStatus === 'error') setOtpStatus('idle');
      if (errorMsg) setErrorMsg('');
      e.preventDefault();
      const next = [...otpDigits];
      if (next[idx]) {
        next[idx] = '';
        setOtpDigits(next);
      } else if (idx > 0) {
        next[idx - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      otpInputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      e.preventDefault();
      otpInputRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (otpStatus === 'confirmed' || verifyingOtp) return;
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    e.preventDefault();
    if (otpStatus === 'error') setOtpStatus('idle');
    if (errorMsg) setErrorMsg('');
    const next = Array.from({ length: 6 }, (_, i) => text[i] || '');
    setOtpDigits(next);
    const focusIdx = Math.min(5, Math.max(0, text.length - 1));
    otpInputRefs.current[focusIdx]?.focus();
    if (text.length === 6) {
      void verifyCode(text);
    }
  };

  const noMethodsEnabled =
    !enabledMethods.sms && !enabledMethods.whatsapp && !enabledMethods.truecaller;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-verify-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1800,
        background: 'rgba(0, 0, 0, 0.82)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <style>{`
        @keyframes aceOtpPop {
          0% { transform: scale(0.84); }
          55% { transform: scale(1.1); }
          100% { transform: scale(1); }
        }
        @keyframes aceOtpErrorShake {
          0%, 100% { transform: translateX(0); }
          14% { transform: translateX(-9px) rotate(-1deg); }
          28% { transform: translateX(9px) rotate(1deg); }
          42% { transform: translateX(-7px) rotate(-0.6deg); }
          56% { transform: translateX(6px) rotate(0.6deg); }
          72% { transform: translateX(-3px); }
          86% { transform: translateX(2px); }
        }
        @keyframes aceOtpConfirmWave {
          0% { transform: translateY(0) scale(1); }
          42% { transform: translateY(-7px) scale(1.1); }
          74% { transform: translateY(2px) scale(0.98); }
          100% { transform: translateY(0) scale(1.03); }
        }
        @keyframes aceOtpBtnMorph {
          0% { transform: scale(0.96); }
          50% { transform: scale(1.02); }
          100% { transform: scale(1); }
        }
        .ace-otp-row--error {
          animation: aceOtpErrorShake 0.46s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
        }
        .ace-otp-box--pop {
          animation: aceOtpPop 0.24s cubic-bezier(0.34, 1.56, 0.64, 1) both;
        }
        .ace-otp-box--confirm {
          animation: aceOtpConfirmWave 0.48s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .ace-otp-btn--confirmed {
          animation: aceOtpBtnMorph 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .ace-otp-row--error,
          .ace-otp-box--pop,
          .ace-otp-box--confirm,
          .ace-otp-btn--confirmed {
            animation: none !important;
          }
        }
      `}</style>

      <div
        style={{
          width: '100%',
          maxWidth: '370px',
          background: '#0D1117',
          border: 'none',
          borderRadius: '18px',
          padding: '22px 20px 18px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.9)',
          color: '#F8FAFC',
        }}
      >
        <h5
          id="phone-verify-title"
          className="fw-bold mb-3"
          style={{ color: '#FFFFFF', fontSize: '1.1rem', letterSpacing: '-0.01em' }}
        >
          Phone verification
        </h5>

        {errorMsg && (
          <div
            role="alert"
            className="mb-3 d-flex align-items-start gap-2"
            style={{
              background: 'rgba(239, 68, 68, 0.14)',
              color: '#FCA5A5',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '0.8rem',
              lineHeight: 1.45,
            }}
          >
            <i className="bi bi-exclamation-octagon-fill" style={{ color: '#EF4444', marginTop: '2px' }}></i>
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div
            className="mb-3 d-flex align-items-start gap-2"
            style={{
              background:
                otpStatus === 'confirmed'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(56, 189, 248, 0.12)',
              color: otpStatus === 'confirmed' ? '#6EE7B7' : '#BAE6FD',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '0.8rem',
              lineHeight: 1.45,
              transition: 'background-color 0.25s ease, color 0.25s ease',
            }}
          >
            <i
              className={`bi ${
                otpStatus === 'confirmed' ? 'bi-check-circle-fill' : 'bi-info-circle-fill'
              }`}
              style={{
                color: otpStatus === 'confirmed' ? '#10B981' : '#38BDF8',
                marginTop: '2px',
              }}
            ></i>
            <span>{infoMsg}</span>
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendSmsOtp}>
            {/* Country Code Dropdown + Mobile Number Input */}
            <div
              className="mb-3 d-flex align-items-center"
              style={{
                background: '#161B26',
                borderRadius: '12px',
                overflow: 'hidden',
              }}
            >
              <select
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                style={{
                  background: '#1C2230',
                  color: '#F8FAFC',
                  border: 'none',
                  outline: 'none',
                  padding: '12px 10px',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code} style={{ background: '#0D1117', color: '#F8FAFC' }}>
                    {c.label}
                  </option>
                ))}
              </select>

              <input
                type="tel"
                inputMode="numeric"
                aria-label="Mobile number"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 14));
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter mobile number"
                required
                style={{
                  flex: 1,
                  minWidth: 0,
                  background: 'transparent',
                  color: '#FFFFFF',
                  border: 'none',
                  outline: 'none',
                  padding: '12px 14px',
                  fontSize: '0.94rem',
                }}
              />
            </div>

            {/* Method Buttons Below Input */}
            {noMethodsEnabled ? (
              <div
                className="p-3 text-center"
                style={{
                  background: 'rgba(245, 158, 11, 0.12)',
                  color: '#FBBF24',
                  borderRadius: '12px',
                  fontSize: '0.8rem',
                }}
              >
                No verification method is currently enabled. Contact support.
              </div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {enabledMethods.sms && (
                  <button
                    type="submit"
                    disabled={sendingOtp}
                    className="w-100 fw-bold d-flex align-items-center justify-content-center gap-2"
                    style={{
                      border: 'none',
                      borderRadius: '11px',
                      padding: '11px 14px',
                      fontSize: '0.9rem',
                      background: '#FACC15',
                      color: '#0F172A',
                      cursor: sendingOtp ? 'not-allowed' : 'pointer',
                      opacity: sendingOtp ? 0.72 : 1,
                    }}
                  >
                    <i className="bi bi-chat-dots-fill"></i>
                    <span>{sendingOtp ? 'Sending OTP...' : 'OTP on SMS'}</span>
                  </button>
                )}

                {enabledMethods.whatsapp && (
                  <button
                    type="button"
                    disabled={sendingOtp}
                    onClick={() => handleUpcomingMethod('whatsapp')}
                    className="w-100 fw-semibold d-flex align-items-center justify-content-center gap-2"
                    style={{
                      border: 'none',
                      borderRadius: '11px',
                      padding: '11px 14px',
                      fontSize: '0.88rem',
                      background: 'rgba(34, 197, 94, 0.14)',
                      color: '#4ADE80',
                      cursor: 'pointer',
                    }}
                  >
                    <i className="bi bi-whatsapp"></i>
                    <span>OTP on WhatsApp</span>
                  </button>
                )}

                {enabledMethods.truecaller && (
                  <button
                    type="button"
                    disabled={sendingOtp}
                    onClick={() => handleUpcomingMethod('truecaller')}
                    className="w-100 fw-semibold d-flex align-items-center justify-content-center gap-2"
                    style={{
                      border: 'none',
                      borderRadius: '11px',
                      padding: '11px 14px',
                      fontSize: '0.88rem',
                      background: 'rgba(56, 189, 248, 0.14)',
                      color: '#38BDF8',
                      cursor: 'pointer',
                    }}
                  >
                    <i className="bi bi-telephone-forward-fill"></i>
                    <span>Continue with Truecaller</span>
                  </button>
                )}
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div className="mb-2 d-flex align-items-center justify-content-between">
              <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
                Sent to <strong style={{ color: '#FFFFFF' }}>{verifiedTargetPhone}</strong>
              </span>
              {otpStatus !== 'confirmed' && (
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setOtpDigits([...EMPTY_OTP]);
                    setOtpStatus('idle');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#38BDF8',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    padding: 0,
                    cursor: 'pointer',
                  }}
                >
                  Change
                </button>
              )}
            </div>

            {/* 6 Animated OTP Digit Boxes */}
            <div
              key={otpStatus === 'error' ? `err-${errorShakeKey}` : 'otp-row'}
              className={`mb-3 d-grid ${otpStatus === 'error' ? 'ace-otp-row--error' : ''}`}
              style={{
                gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                gap: '8px',
              }}
            >
              {otpDigits.map((digit, idx) => {
                const isFocused = focusedBox === idx;
                const isConfirmed = otpStatus === 'confirmed';
                const isError = otpStatus === 'error';
                const hasVal = digit !== '';

                let bg = '#161B26';
                let color = '#FFFFFF';
                let shadow = 'none';
                if (isConfirmed) {
                  bg = 'rgba(16, 185, 129, 0.2)';
                  color = '#6EE7B7';
                  shadow = '0 0 0 2px #10B981, 0 0 20px rgba(16, 185, 129, 0.35)';
                } else if (isError) {
                  bg = 'rgba(239, 68, 68, 0.18)';
                  color = '#FCA5A5';
                  shadow = '0 0 0 2px rgba(239, 68, 68, 0.85), 0 6px 18px rgba(239, 68, 68, 0.24)';
                } else if (isFocused) {
                  bg = '#1D2434';
                  shadow = '0 0 0 2px rgba(250, 204, 21, 0.72), 0 8px 18px rgba(250, 204, 21, 0.14)';
                } else if (hasVal) {
                  bg = '#1B2231';
                  shadow = '0 0 0 1.5px rgba(255, 255, 255, 0.14)';
                }

                const boxClass = isConfirmed
                  ? 'ace-otp-box--confirm'
                  : hasVal && !isError
                    ? 'ace-otp-box--pop'
                    : '';

                return (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    aria-label={`OTP digit ${idx + 1}`}
                    disabled={isConfirmed}
                    value={digit}
                    onFocus={(e) => {
                      setFocusedBox(idx);
                      e.target.select();
                    }}
                    onBlur={() => setFocusedBox((prev) => (prev === idx ? -1 : prev))}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    className={boxClass}
                    style={{
                      width: '100%',
                      height: '50px',
                      background: bg,
                      color,
                      boxShadow: shadow,
                      border: 'none',
                      borderRadius: '12px',
                      textAlign: 'center',
                      fontSize: '1.22rem',
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      outline: 'none',
                      transform: isFocused && !isConfirmed && !isError ? 'scale(1.04)' : undefined,
                      transition:
                        'background-color 0.22s ease, box-shadow 0.22s ease, color 0.2s ease, transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
                      animationDelay: isConfirmed ? `${idx * 55}ms` : undefined,
                    }}
                  />
                );
              })}
            </div>

            <div className="d-flex flex-column gap-2">
              <button
                type="submit"
                disabled={verifyingOtp || otpStatus === 'confirmed'}
                className={`w-100 fw-bold d-flex align-items-center justify-content-center gap-2 ${
                  otpStatus === 'confirmed' ? 'ace-otp-btn--confirmed' : ''
                }`}
                style={{
                  border: 'none',
                  borderRadius: '11px',
                  padding: '11px 14px',
                  fontSize: '0.9rem',
                  background: otpStatus === 'confirmed' ? '#10B981' : '#FACC15',
                  color: otpStatus === 'confirmed' ? '#FFFFFF' : '#0F172A',
                  cursor: verifyingOtp || otpStatus === 'confirmed' ? 'default' : 'pointer',
                  opacity: verifyingOtp && otpStatus !== 'confirmed' ? 0.72 : 1,
                  transition: 'background-color 0.25s ease, color 0.25s ease',
                }}
              >
                {otpStatus === 'confirmed' ? (
                  <>
                    <i className="bi bi-check-circle-fill"></i>
                    <span>Verified</span>
                  </>
                ) : verifyingOtp ? (
                  <span>Verifying...</span>
                ) : (
                  <span>Verify OTP</span>
                )}
              </button>

              {otpStatus !== 'confirmed' && (
                <button
                  type="button"
                  disabled={cooldownSec > 0 || sendingOtp}
                  onClick={() => handleSendSmsOtp()}
                  className="w-100"
                  style={{
                    border: 'none',
                    borderRadius: '10px',
                    padding: '9px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: cooldownSec > 0 ? '#64748B' : '#CBD5E1',
                    cursor: cooldownSec > 0 || sendingOtp ? 'not-allowed' : 'pointer',
                  }}
                >
                  {cooldownSec > 0 ? `Resend OTP in ${cooldownSec}s` : 'Resend OTP'}
                </button>
              )}
            </div>
          </form>
        )}

        <div className="mt-3 pt-2 text-center" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <button
            type="button"
            onClick={onSignOut}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#94A3B8',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Sign out / Switch account
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobileVerificationModal;
