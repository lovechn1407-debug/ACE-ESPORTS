import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ref, update } from 'firebase/database';
import { db } from '../../firebase';
import { isDemoMode } from '../../firebase-database-wrapper';
import type { UserProfile } from '../../contexts/AuthContext';
import {
  type MasterOtpMethodsConfig,
  type OtpMethodKey,
  findBlacklistedNumberRecord,
  isValidPhoneNumber,
  logBlacklistedNumberUsage,
  normalizePhoneNumber,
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
  const [otpInput, setOtpInput] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [challengeToken, setChallengeToken] = useState('');
  const [verifiedTargetPhone, setVerifiedTargetPhone] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  const buildNormalizedPhone = () => {
    const digits = phoneNumber.replace(/\D/g, '').replace(/^0+/, '');
    if (!digits) return '';
    const ccDigits = countryCode.replace(/\D/g, '');
    if (digits.length > 10 && digits.startsWith(ccDigits)) {
      return normalizePhoneNumber(`+${digits}`);
    }
    return normalizePhoneNumber(`${countryCode}${digits}`);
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
    if (!blacklistedRecord) return false;

    await logBlacklistedNumberUsage(db, {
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
  };

  const handleSendSmsOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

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
      setStep('otp');
      setOtpInput('');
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

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const targetPhone = verifiedTargetPhone || buildNormalizedPhone();
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Enter the 6-digit OTP.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const isBlacklisted = await logBlacklistedAttempt(targetPhone, 'sms');
      if (isBlacklisted) return;

      if (isDemoMode()) {
        if (cleanOtp !== '123456') {
          setErrorMsg('Invalid OTP. In demo mode, enter 123456.');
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
          setErrorMsg(data?.error || 'Incorrect or expired OTP. Please try again.');
          return;
        }
      }

      await update(ref(db, `users/${userProfile.uid}`), {
        mobileNumber: targetPhone,
        mobileVerified: true,
        mobileVerifiedAt: Date.now(),
        mobileVerificationMethod: 'sms',
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification failed. Please try again.');
    } finally {
      setVerifyingOtp(false);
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
              background: 'rgba(56, 189, 248, 0.12)',
              color: '#BAE6FD',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '0.8rem',
              lineHeight: 1.45,
            }}
          >
            <i className="bi bi-info-circle-fill" style={{ color: '#38BDF8', marginTop: '2px' }}></i>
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
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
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
            </div>

            <div className="mb-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                aria-label="6-digit OTP"
                value={otpInput}
                onChange={(e) => {
                  setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Enter 6-digit OTP"
                required
                style={{
                  width: '100%',
                  background: '#161B26',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  letterSpacing: '0.26em',
                  textAlign: 'center',
                  outline: 'none',
                }}
              />
            </div>

            <div className="d-flex flex-column gap-2">
              <button
                type="submit"
                disabled={verifyingOtp}
                className="w-100 fw-bold"
                style={{
                  border: 'none',
                  borderRadius: '11px',
                  padding: '11px 14px',
                  fontSize: '0.9rem',
                  background: '#FACC15',
                  color: '#0F172A',
                  cursor: verifyingOtp ? 'not-allowed' : 'pointer',
                  opacity: verifyingOtp ? 0.72 : 1,
                }}
              >
                {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
              </button>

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
