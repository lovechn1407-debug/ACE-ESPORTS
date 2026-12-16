import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ref, update } from 'firebase/database';
import { db } from '../../firebase';
import { isDemoMode } from '../../firebase-database-wrapper';
import type { UserProfile } from '../../contexts/AuthContext';
import {
  OTP_METHOD_META,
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

const COOLDOWN_STORAGE_PREFIX = 'ace_otp_cd_';

const MobileVerificationModal: React.FC<MobileVerificationModalProps> = ({
  org,
  orgName,
  currentUser,
  userProfile,
  enabledMethods,
  onSignOut,
}) => {
  const availableMethods = OTP_METHOD_META.filter((m) => enabledMethods[m.key]);

  const [selectedMethod, setSelectedMethod] = useState<OtpMethodKey>(() => {
    if (enabledMethods.sms) return 'sms';
    return availableMethods[0]?.key || 'sms';
  });

  useEffect(() => {
    if (!enabledMethods[selectedMethod]) {
      const next = OTP_METHOD_META.find((m) => enabledMethods[m.key]);
      if (next) setSelectedMethod(next.key);
    }
  }, [enabledMethods, selectedMethod]);

  const [phoneInput, setPhoneInput] = useState(() => userProfile.mobileNumber || '');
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

  const handleSelectMethod = (key: OtpMethodKey) => {
    setSelectedMethod(key);
    setErrorMsg('');
    setInfoMsg('');
    if (key !== 'sms') {
      const meta = OTP_METHOD_META.find((m) => m.key === key);
      setInfoMsg(
        `${meta?.label || 'This option'} will be available soon. Please use OTP on SMS for verification right now.`
      );
    }
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!enabledMethods.sms || selectedMethod !== 'sms') {
      setErrorMsg('Please select OTP on SMS to verify your mobile number.');
      return;
    }

    const normalized = normalizePhoneNumber(phoneInput);
    if (!isValidPhoneNumber(normalized)) {
      setErrorMsg('Enter a valid 10-digit mobile number (or include country code, e.g. +91...).');
      return;
    }

    setSendingOtp(true);
    try {
      // 1. Check blacklist BEFORE consuming any SMS quota
      const blacklistedRecord = await findBlacklistedNumberRecord(
        db,
        normalized,
        userProfile.uid
      );
      if (blacklistedRecord) {
        await logBlacklistedNumberUsage(db, {
          attemptingUser: {
            uid: userProfile.uid,
            displayName: userProfile.displayName || currentUser.displayName || 'Player',
            email: userProfile.email || currentUser.email || '',
            photoURL: userProfile.photoURL || currentUser.photoURL || undefined,
            gameUid: userProfile.gameUid,
            mobileNumber: userProfile.mobileNumber || null,
          },
          suspiciousNumber: normalized,
          attemptedMethod: 'sms',
          associatedBannedAccount: blacklistedRecord,
        }).catch((logErr) => {
          console.error('Failed to log blacklisted number usage:', logErr);
        });

        setErrorMsg(
          'This number is blacklisted. Sign in with associated account to know more.'
        );
        return;
      }

      // 2. Demo mode simulation avoids consuming real Jio SIM quota
      if (isDemoMode()) {
        setVerifiedTargetPhone(normalized);
        setChallengeToken('demo_otp_challenge');
        setStep('otp');
        setCooldownSec(30);
        setInfoMsg(`Demo Mode: Enter 123456 to verify ${normalized}.`);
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
      setInfoMsg(`6-digit OTP sent via SMS to ${data.phone || normalized}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send OTP right now.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const targetPhone = verifiedTargetPhone || normalizePhoneNumber(phoneInput);
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code.');
      return;
    }

    setVerifyingOtp(true);
    try {
      // Safety re-check against blacklist prior to committing verification
      const blacklistedRecord = await findBlacklistedNumberRecord(
        db,
        targetPhone,
        userProfile.uid
      );
      if (blacklistedRecord) {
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
          attemptedMethod: 'sms',
          associatedBannedAccount: blacklistedRecord,
        }).catch(() => {});
        setErrorMsg(
          'This number is blacklisted. Sign in with associated account to know more.'
        );
        return;
      }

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-verify-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1800,
        background: 'rgba(0, 0, 0, 0.84)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '390px',
          background: '#0D1117',
          border: 'none',
          borderRadius: '20px',
          padding: '24px 20px 20px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.88)',
          color: '#F8FAFC',
        }}
      >
        {/* Header Icon + Title */}
        <div className="text-center mb-3">
          <div
            style={{
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              background: 'rgba(250, 204, 21, 0.14)',
              color: '#FACC15',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.45rem',
              marginBottom: '12px',
            }}
          >
            <i className="bi bi-shield-lock-fill"></i>
          </div>
          <h5
            id="mobile-verify-title"
            className="fw-bold mb-1"
            style={{ color: '#FFFFFF', fontSize: '1.12rem' }}
          >
            Verify Your Mobile Number
          </h5>
          <p className="mb-0" style={{ color: '#94A3B8', fontSize: '0.82rem', lineHeight: 1.45 }}>
            Anti-Spam protection is active. Add and verify your mobile number to continue using{' '}
            {orgName || 'the app'}.
          </p>
        </div>

        {/* Enabled Verification Methods Selector */}
        {availableMethods.length > 0 ? (
          <div className="mb-3 d-flex flex-column gap-2">
            {availableMethods.map((method) => {
              const isSelected = selectedMethod === method.key;
              return (
                <button
                  key={method.key}
                  type="button"
                  onClick={() => handleSelectMethod(method.key)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: isSelected
                      ? 'rgba(250, 204, 21, 0.14)'
                      : 'rgba(255, 255, 255, 0.05)',
                    color: isSelected ? '#FACC15' : '#E2E8F0',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                    <i
                      className={`bi ${method.iconClass}`}
                      style={{
                        fontSize: '1.05rem',
                        color:
                          method.key === 'whatsapp'
                            ? '#22C55E'
                            : method.key === 'truecaller'
                              ? '#38BDF8'
                              : '#FACC15',
                      }}
                    ></i>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>{method.label}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{method.subtitle}</div>
                    </div>
                  </div>
                  {!method.implementedNow ? (
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '3px 7px',
                        borderRadius: '999px',
                        background: 'rgba(245, 158, 11, 0.16)',
                        color: '#FBBF24',
                        flexShrink: 0,
                      }}
                    >
                      Soon
                    </span>
                  ) : (
                    <i
                      className={`bi ${isSelected ? 'bi-check-circle-fill' : 'bi-circle'}`}
                      style={{
                        fontSize: '0.95rem',
                        color: isSelected ? '#FACC15' : '#64748B',
                        flexShrink: 0,
                      }}
                    ></i>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div
            className="mb-3 p-3 text-center"
            style={{
              background: 'rgba(245, 158, 11, 0.12)',
              color: '#FBBF24',
              borderRadius: '12px',
              fontSize: '0.82rem',
            }}
          >
            All verification methods are currently disabled by the platform administrator. Contact
            support to proceed.
          </div>
        )}

        {/* Error & Info Messages */}
        {errorMsg && (
          <div
            role="alert"
            className="mb-3 p-2.5 d-flex align-items-start gap-2"
            style={{
              background: 'rgba(239, 68, 68, 0.14)',
              color: '#FCA5A5',
              borderRadius: '12px',
              padding: '10px 12px',
              fontSize: '0.8rem',
              lineHeight: 1.45,
            }}
          >
            <i className="bi bi-exclamation-octagon-fill mt-1" style={{ color: '#EF4444' }}></i>
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div
            className="mb-3 d-flex align-items-start gap-2"
            style={{
              background: 'rgba(56, 189, 248, 0.12)',
              color: '#BAE6FD',
              borderRadius: '12px',
              padding: '10px 12px',
              fontSize: '0.8rem',
              lineHeight: 1.45,
            }}
          >
            <i className="bi bi-info-circle-fill mt-1" style={{ color: '#38BDF8' }}></i>
            <span>{infoMsg}</span>
          </div>
        )}

        {/* Active SMS OTP Flow */}
        {availableMethods.length > 0 && selectedMethod === 'sms' && enabledMethods.sms && (
          step === 'phone' ? (
            <form onSubmit={handleSendOtp}>
              <div className="mb-3">
                <label
                  htmlFor="anti-spam-phone"
                  className="form-label"
                  style={{ fontSize: '0.78rem', fontWeight: 600, color: '#CBD5E1' }}
                >
                  Mobile Number
                </label>
                <input
                  id="anti-spam-phone"
                  type="tel"
                  inputMode="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="10-digit number or +91XXXXXXXXXX"
                  required
                  style={{
                    width: '100%',
                    background: '#161B26',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    fontSize: '0.94rem',
                    outline: 'none',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={sendingOtp}
                className="w-100 fw-bold"
                style={{
                  border: 'none',
                  borderRadius: '12px',
                  padding: '12px',
                  fontSize: '0.92rem',
                  background: '#FACC15',
                  color: '#0F172A',
                  cursor: sendingOtp ? 'not-allowed' : 'pointer',
                  opacity: sendingOtp ? 0.7 : 1,
                }}
              >
                {sendingOtp ? 'Sending OTP SMS...' : 'Send OTP on SMS'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp}>
              <div className="mb-2 d-flex align-items-center justify-content-between">
                <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
                  SMS to <strong style={{ color: '#FFFFFF' }}>{verifiedTargetPhone}</strong>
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
                  Change number
                </button>
              </div>

              <div className="mb-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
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
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    letterSpacing: '0.28em',
                    textAlign: 'center',
                    outline: 'none',
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={verifyingOtp}
                className="w-100 fw-bold mb-2"
                style={{
                  border: 'none',
                  borderRadius: '12px',
                  padding: '12px',
                  fontSize: '0.92rem',
                  background: '#FACC15',
                  color: '#0F172A',
                  cursor: verifyingOtp ? 'not-allowed' : 'pointer',
                  opacity: verifyingOtp ? 0.7 : 1,
                }}
              >
                {verifyingOtp ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <button
                type="button"
                disabled={cooldownSec > 0 || sendingOtp}
                onClick={() => handleSendOtp()}
                className="w-100"
                style={{
                  border: 'none',
                  borderRadius: '10px',
                  padding: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: cooldownSec > 0 ? '#64748B' : '#CBD5E1',
                  cursor: cooldownSec > 0 || sendingOtp ? 'not-allowed' : 'pointer',
                }}
              >
                {cooldownSec > 0 ? `Resend OTP in ${cooldownSec}s` : 'Resend OTP'}
              </button>
            </form>
          )
        )}

        {/* Secondary Switch Account Action */}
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
