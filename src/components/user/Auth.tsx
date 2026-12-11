import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  GoogleAuthProvider,
  applyActionCode,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { ref, get, set, update, push, serverTimestamp } from 'firebase/database';

import { auth, db } from '../../firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useSettings } from '../../contexts/SettingsContext';

interface AuthProps {
  initialVerificationPending?: boolean;
}

const generateReferralCode = (length = 8) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

/**
 * Extracts Firebase's oobCode either from a pasted verification URL or raw code string.
 */
const extractOobCode = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('oobCode=')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://dummy.local/?${trimmed}`);
      return url.searchParams.get('oobCode')?.trim() || trimmed;
    }
  } catch {
    const match = trimmed.match(/oobCode=([^&\s]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]).trim();
  }
  return trimmed;
};

const Auth: React.FC<AuthProps> = ({ initialVerificationPending = false }) => {
  const { org } = useParams<{ org: string }>();
  const { currentUser, refreshUser, beginSignupVerification, clearSignupVerification } = useAuth();
  const { settings } = useSettings();

  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const formMeasureRef = useRef<HTMLDivElement>(null);
  const [animatedBodyHeight, setAnimatedBodyHeight] = useState<number | undefined>(undefined);

  const isVerificationStep = initialVerificationPending && Boolean(currentUser);
  const hasMessage = Boolean(message);

  useEffect(() => {
    const el = formMeasureRef.current;
    if (!el) return;
    const syncHeight = () => setAnimatedBodyHeight(el.scrollHeight);
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLogin, isVerificationStep, hasMessage]);

  useEffect(() => {
    if (!org) return;
    get(ref(db, `organisations/${org}`)).then((snap) => {
      if (snap.exists()) {
        setOrgDetails(snap.val());
      }
    });
  }, [org]);

  // Handle Google Redirect sign-in errors cleanly if mobile fell back to redirect
  useEffect(() => {
    getRedirectResult(auth).catch((err: any) => {
      if (err?.code && err.code !== 'auth/popup-closed-by-user') {
        setMessage({ text: err.message || 'Google sign-in failed.', type: 'danger' });
      }
    });
  }, []);

  const triggerVerificationEmail = useCallback(async (force = false) => {
    const user = auth.currentUser;
    if (!user || user.emailVerified) return;

    const storageKey = `email_verify_sent_${user.uid}`;
    const lastSent = Number(sessionStorage.getItem(storageKey) || '0');
    if (!force && lastSent && Date.now() - lastSent < 60000) {
      const remaining = Math.ceil((60000 - (Date.now() - lastSent)) / 1000);
      setResendCooldown((prev) => (prev > 0 ? prev : remaining));
      return;
    }

    try {
      await sendEmailVerification(user);
      sessionStorage.setItem(storageKey, String(Date.now()));
      setResendCooldown(60);
      setMessage({
        text: `Verification email sent to ${user.email}. Click the link or paste the confirmation code below.`,
        type: 'success',
      });
    } catch (err: any) {
      if (err?.code === 'auth/too-many-requests') {
        setMessage({
          text: 'Verification email was already sent recently. Check your inbox/spam folder.',
          type: 'warning',
        });
      } else {
        setMessage({
          text: err?.message || 'Could not send verification email.',
          type: 'danger',
        });
      }
    }
  }, []);

  // Automatically send verification email once when entering verification gate
  useEffect(() => {
    if (isVerificationStep) {
      triggerVerificationEmail(false);
    }
  }, [isVerificationStep, triggerVerificationEmail]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Auto-detect verification when user taps link in inbox & returns to tab
  useEffect(() => {
    if (!isVerificationStep) return;
    const checkVerified = () => {
      void refreshUser();
    };
    const intervalId = window.setInterval(checkVerified, 4000);
    window.addEventListener('focus', checkVerified);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkVerified);
    };
  }, [isVerificationStep, refreshUser]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setMessage({ text: 'Enter email & password.', type: 'warning' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      clearSignupVerification();
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: any) {
      console.error(err);
      let errMsg = 'Login failed.';
      switch (err.code) {
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          errMsg = 'Invalid email or password.';
          break;
        case 'auth/invalid-email':
          errMsg = 'Invalid email format.';
          break;
        case 'auth/too-many-requests':
          errMsg = 'Too many attempts. Reset password or wait.';
          break;
        case 'auth/network-request-failed':
          errMsg = 'Network error.';
          break;
        case 'auth/user-disabled':
          errMsg = 'Account disabled.';
          break;
        default:
          errMsg = err.message;
      }
      setMessage({ text: errMsg, type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setMessage({ text: 'Name, Email and Password are required.', type: 'warning' });
      return;
    }
    if (password.length < 6) {
      setMessage({ text: 'Password must be at least 6 characters.', type: 'warning' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      beginSignupVerification();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);

      await updateProfile(cred.user, { displayName: name.trim() });

      const signupBonus = settings.signupBonus ?? 10;
      const refCode = generateReferralCode();

      const newUserProfile: any = {
        uid: cred.user.uid,
        displayName: name.trim(),
        email: cred.user.email,
        photoURL: null,
        balance: signupBonus,
        winningCash: 0,
        bonusCash: signupBonus,
        totalMatches: 0,
        wonMatches: 0,
        totalEarnings: 0,
        referralEarnings: 0,
        createdAt: serverTimestamp(),
        referralCode: refCode,
        joinedTournaments: {},
        isAdmin: false,
        lastCheckedNotifications: Date.now(),
        lastLogin: serverTimestamp(),
        status: 'active',
      };

      if (referralCode.trim()) {
        const usersSnap = await get(ref(db, 'users'));
        let referrerId: string | null = null;
        let referrerProfile: any = null;

        if (usersSnap.exists()) {
          const targetCode = referralCode.trim().toUpperCase();
          const found = Object.entries(usersSnap.val()).find(
            ([_, val]: any) => val?.referralCode === targetCode
          );
          if (found) {
            referrerId = found[0];
            referrerProfile = found[1];
          }
        }

        if (referrerId && referrerProfile) {
          const pendingReferralRef = push(ref(db, 'pendingReferrals'));
          await set(pendingReferralRef, {
            referrerUid: referrerId,
            referrerEmail: referrerProfile.email,
            referredUid: cred.user.uid,
            referredEmail: cred.user.email,
            status: 'pending',
            timestamp: serverTimestamp(),
          });

          newUserProfile.referredBy = referrerId;
        }
      }

      await set(ref(db, `users/${cred.user.uid}`), newUserProfile);

      if (signupBonus > 0) {
        const txKey = push(ref(db, `transactions/${cred.user.uid}`)).key;
        await set(ref(db, `transactions/${cred.user.uid}/${txKey}`), {
          type: 'signup_bonus',
          amount: signupBonus,
          description: 'Welcome Bonus',
          timestamp: serverTimestamp(),
          balanceAfter: signupBonus,
        });
      }

      await sendEmailVerification(cred.user).catch(() => undefined);
      sessionStorage.setItem(`email_verify_sent_${cred.user.uid}`, String(Date.now()));
    } catch (err: any) {
      clearSignupVerification();
      console.error(err);
      let errMsg = 'Signup failed.';
      switch (err.code) {
        case 'auth/email-already-in-use':
          errMsg = 'Email already registered.';
          break;
        case 'auth/weak-password':
          errMsg = 'Password too weak.';
          break;
        case 'auth/invalid-email':
          errMsg = 'Invalid email.';
          break;
        case 'auth/network-request-failed':
          errMsg = 'Network error.';
          break;
        default:
          errMsg = err.message;
      }
      setMessage({ text: errMsg, type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setMessage(null);
    setGoogleLoading(true);
    clearSignupVerification();
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      if (cred.user) {
        const userRef = ref(db, `users/${cred.user.uid}`);
        const existingSnap = await get(userRef);
        if (existingSnap.exists()) {
          await update(userRef, { lastLogin: serverTimestamp() }).catch(() => undefined);
        }
      }
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirErr: any) {
          setMessage({ text: redirErr?.message || 'Google redirect failed.', type: 'danger' });
        }
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setMessage({ text: 'Google sign-in popup was closed.', type: 'warning' });
      } else if (err?.code === 'auth/account-exists-with-different-credential') {
        setMessage({
          text: 'An account already exists with this email using a different sign-in method.',
          type: 'danger',
        });
      } else {
        setMessage({ text: err?.message || 'Google sign-in failed.', type: 'danger' });
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleVerifyWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const parsedCode = extractOobCode(confirmationCode);
    if (!parsedCode) {
      // Allow single-tap re-check when input is empty (if user already clicked inbox link)
      setVerifyLoading(true);
      try {
        const verified = await refreshUser();
        if (!verified) {
          setMessage({
            text: 'Not verified yet. Click the link in your email or paste the confirmation code/link.',
            type: 'warning',
          });
        }
      } finally {
        setVerifyLoading(false);
      }
      return;
    }

    setVerifyLoading(true);
    try {
      await applyActionCode(auth, parsedCode);
      const verified = await refreshUser();
      if (!verified) {
        setMessage({ text: 'Verification applied. Finalizing login...', type: 'success' });
      }
    } catch (err: any) {
      let errMsg = 'Invalid or expired confirmation code.';
      if (err?.code === 'auth/expired-action-code') {
        errMsg = 'Confirmation code has expired. Request a new email below.';
      } else if (err?.code === 'auth/invalid-action-code') {
        errMsg = 'Invalid confirmation code. Copy the full link or code from your verification email.';
      }
      setMessage({ text: errMsg, type: 'danger' });
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setMessage({ text: 'Enter email for password reset.', type: 'warning' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMessage({ text: 'Password reset email sent! Check inbox/spam.', type: 'success' });
    } catch (err: any) {
      console.error(err);
      let errMsg = 'Failed to send reset email.';
      if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-email') {
        errMsg = 'Email not found.';
      } else if (err.code === 'auth/network-request-failed') {
        errMsg = 'Network error.';
      }
      setMessage({ text: errMsg, type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const logoSrc = orgDetails?.logoUrl || settings?.logoUrl || '';
  const appTitle = orgDetails?.name || settings?.appName || 'Esports League';
  const signupBonus = settings.signupBonus ?? 10;

  return (
    <div className="auth-page-container">
      <style>{`
        .auth-page-container {
          min-height: 100vh;
          width: 100%;
          margin-top: calc(var(--header-height, 60px) * -1);
          margin-bottom: calc(clamp(82px, 21vw, 92px) * -1);
          display: flex;
          align-items: center;
          justify-content: center;
          background:
            radial-gradient(ellipse 85% 45% at 50% 0%, rgba(250, 204, 21, 0.11) 0%, transparent 65%),
            radial-gradient(circle at 82% 88%, rgba(56, 189, 248, 0.08) 0%, transparent 55%),
            #090E1A;
          position: relative;
          padding: 24px 16px;
        }

        .auth-glass-card {
          position: relative;
          background: linear-gradient(180deg, rgba(19, 27, 46, 0.96) 0%, rgba(11, 17, 32, 0.99) 100%);
          border: none;
          border-radius: 20px;
          width: 100%;
          max-width: 400px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
          overflow: hidden;
          z-index: 10;
        }

        /* Blurred gradient color wash extracted from top logo image */
        .auth-card-top-blur {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 220px;
          overflow: hidden;
          pointer-events: none;
          z-index: 0;
          -webkit-mask-image: linear-gradient(
            to bottom,
            rgba(0, 0, 0, 1) 0%,
            rgba(0, 0, 0, 0.72) 38%,
            rgba(0, 0, 0, 0.22) 72%,
            rgba(0, 0, 0, 0) 100%
          );
          mask-image: linear-gradient(
            to bottom,
            rgba(0, 0, 0, 1) 0%,
            rgba(0, 0, 0, 0.72) 38%,
            rgba(0, 0, 0, 0.22) 72%,
            rgba(0, 0, 0, 0) 100%
          );
        }

        .auth-card-top-blur img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          filter: blur(36px) saturate(2.1) brightness(1.12);
          opacity: 0.56;
          transform: scale(1.36);
        }

        .auth-hero-glow {
          position: relative;
          z-index: 1;
          padding: 26px 20px 18px;
          text-align: center;
        }

        .auth-hero-fallback {
          background: radial-gradient(ellipse 90% 100% at 50% 0%, rgba(250, 204, 21, 0.16) 0%, transparent 72%);
        }

        .auth-brand-aura {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 14px;
        }

        .auth-brand-aura-blur {
          position: absolute;
          inset: -14px;
          border-radius: 999px;
          background: radial-gradient(circle, rgba(250, 204, 21, 0.25) 0%, transparent 70%);
          filter: blur(14px);
          pointer-events: none;
        }

        .auth-brand-logo {
          position: relative;
          z-index: 1;
          width: 64px;
          height: 64px;
          border-radius: 14px;
          object-fit: cover;
          border: none;
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5);
        }

        .auth-brand-name {
          font-size: 1.32rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: #F8FAFC;
          margin: 0 0 4px;
          text-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
        }

        .auth-segment-track {
          position: relative;
          display: flex;
          gap: 0;
          background: rgba(255, 255, 255, 0.04);
          padding: 4px;
          border-radius: 12px;
          margin-bottom: 18px;
        }

        .auth-segment-slider {
          position: absolute;
          top: 4px;
          left: 4px;
          width: calc(50% - 4px);
          height: calc(100% - 8px);
          border-radius: 9px;
          background: rgba(250, 204, 21, 0.18);
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
          pointer-events: none;
          z-index: 0;
        }

        .auth-segment-btn {
          position: relative;
          z-index: 1;
          flex: 1;
          border: none;
          border-radius: 9px;
          padding: 8px 10px;
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          background: transparent;
          color: #94A3B8;
          transition: color 0.22s ease;
        }

        .auth-segment-btn.active {
          color: #FACC15;
        }

        .auth-height-collapse {
          overflow: hidden;
          transition: height 0.36s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: height;
        }

        @keyframes authPanelFadeIn {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .auth-panel-swap {
          animation: authPanelFadeIn 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .auth-field-label {
          display: block;
          font-size: 0.68rem;
          font-weight: 700;
          color: #94A3B8;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 6px;
        }

        .auth-input-group {
          position: relative;
          display: flex;
          align-items: center;
        }

        .auth-input-icon {
          position: absolute;
          left: 13px;
          color: #64748B;
          font-size: 0.95rem;
          transition: color 0.2s ease;
          pointer-events: none;
        }

        .auth-input-field {
          width: 100%;
          padding: 11px 14px 11px 39px;
          background: rgba(9, 15, 27, 0.85);
          border: none;
          border-radius: 11px;
          color: #F8FAFC;
          font-size: 0.84rem;
          transition: box-shadow 0.2s ease, background 0.2s ease;
        }

        .auth-input-field::placeholder {
          color: #475569;
        }

        .auth-input-field:focus {
          outline: none;
          background: rgba(9, 15, 27, 0.98);
          box-shadow: 0 0 0 1.5px rgba(250, 204, 21, 0.5);
        }

        .auth-input-field:focus + .auth-input-icon {
          color: #FACC15;
        }

        .auth-password-toggle {
          position: absolute;
          right: 12px;
          color: #64748B;
          cursor: pointer;
          font-size: 0.95rem;
          background: none;
          border: none;
          padding: 4px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .auth-password-toggle:hover {
          color: #CBD5E1;
        }

        .auth-btn-primary {
          width: 100%;
          background: linear-gradient(135deg, #FACC15 0%, #F59E0B 100%);
          color: #0F172A;
          border: none;
          padding: 12px 16px;
          border-radius: 12px;
          font-size: 0.88rem;
          font-weight: 800;
          letter-spacing: 0.01em;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          transition: filter 0.18s ease, transform 0.15s ease;
        }

        .auth-btn-primary:hover:not(:disabled) {
          filter: brightness(1.06);
        }

        .auth-btn-primary:active:not(:disabled) {
          transform: scale(0.99);
        }

        .auth-btn-primary:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .auth-btn-secondary {
          width: 100%;
          background: rgba(255, 255, 255, 0.07);
          color: #E2E8F0;
          border: none;
          padding: 11px 14px;
          border-radius: 12px;
          font-size: 0.82rem;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          transition: background 0.18s ease;
        }

        .auth-btn-secondary:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.12);
        }

        .auth-btn-secondary:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .auth-or-divider {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 14px 0;
          color: #64748B;
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }

        .auth-or-divider::before,
        .auth-or-divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: rgba(255, 255, 255, 0.08);
        }

        .auth-google-btn {
          width: 100%;
          background: rgba(255, 255, 255, 0.06);
          color: #F8FAFC;
          border: none;
          padding: 11px 16px;
          border-radius: 12px;
          font-size: 0.84rem;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          transition: background 0.18s ease, transform 0.15s ease;
        }

        .auth-google-btn:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.11);
        }

        .auth-google-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .auth-link {
          color: #94A3B8;
          text-decoration: none;
          font-size: 0.76rem;
          font-weight: 600;
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
          transition: color 0.18s ease;
        }

        .auth-link:hover {
          color: #FACC15;
        }
      `}</style>

      <div className="auth-glass-card">
        {/* Blurred Image Gradient Glow From Top Edge */}
        {logoSrc && (
          <div className="auth-card-top-blur" aria-hidden="true">
            <img src={logoSrc} alt="" />
          </div>
        )}

        {/* Hero Header */}
        <div className={`auth-hero-glow ${!logoSrc ? 'auth-hero-fallback' : ''}`}>
          <div className="auth-brand-aura">
            <div className="auth-brand-aura-blur" aria-hidden="true" />
            {logoSrc ? (
              <img src={logoSrc} alt={appTitle} className="auth-brand-logo" />
            ) : (
              <div
                className="auth-brand-logo d-inline-flex align-items-center justify-content-center"
                style={{ background: 'linear-gradient(135deg, rgba(250, 204, 21, 0.2), rgba(245, 158, 11, 0.12))' }}
              >
                <i className="bi bi-controller" style={{ fontSize: '1.85rem', color: '#FACC15' }} />
              </div>
            )}
          </div>

          <div style={{ marginBottom: '6px' }}>
            <span
              style={{
                display: 'inline-block',
                padding: '2px 9px',
                borderRadius: '999px',
                background: 'rgba(250, 204, 21, 0.16)',
                color: '#FACC15',
                fontSize: '0.62rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              {isVerificationStep ? 'Email Verification' : 'Player Portal'}
            </span>
          </div>

          <h1 className="auth-brand-name">{appTitle}</h1>
          <p style={{ fontSize: '0.78rem', color: '#CBD5E1', margin: 0 }}>
            {isVerificationStep
              ? 'Verify your email to enter the arena'
              : isLogin
                ? 'Welcome back, challenger!'
                : 'Create your account & start competing'}
          </p>
        </div>

        {/* Body */}
        <div style={{ position: 'relative', zIndex: 1, padding: '4px 20px 24px' }}>
          {message && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: '11px',
                border: 'none',
                marginBottom: '14px',
                fontSize: '0.78rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background:
                  message.type === 'danger'
                    ? 'rgba(239, 68, 68, 0.14)'
                    : message.type === 'warning'
                      ? 'rgba(245, 158, 11, 0.14)'
                      : 'rgba(16, 185, 129, 0.14)',
                color:
                  message.type === 'danger'
                    ? '#FCA5A5'
                    : message.type === 'warning'
                      ? '#FCD34D'
                      : '#34D399',
              }}
            >
              <i
                className={`bi bi-${message.type === 'danger'
                  ? 'exclamation-octagon-fill'
                  : message.type === 'warning'
                    ? 'exclamation-triangle-fill'
                    : 'check-circle-fill'
                  }`}
                style={{ flexShrink: 0 }}
              />
              <span>{message.text}</span>
            </div>
          )}

          {isVerificationStep ? (
            <form onSubmit={handleVerifyWithCode}>
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  borderRadius: '12px',
                  padding: '13px 14px',
                  marginBottom: '14px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginBottom: '4px' }}>
                  Confirmation email sent to
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#F8FAFC', wordBreak: 'break-all' }}>
                  {currentUser?.email}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '6px', lineHeight: 1.5 }}>
                  Click the verification link in your inbox (check spam too), or paste the confirmation code / link below.
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label className="auth-field-label">Confirmation Code or Verification Link</label>
                <div className="auth-input-group">
                  <input
                    type="text"
                    className="auth-input-field"
                    value={confirmationCode}
                    onChange={(e) => setConfirmationCode(e.target.value)}
                    placeholder="Paste code or verification URL"
                  />
                  <i className="bi bi-shield-check auth-input-icon" />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <button type="submit" className="auth-btn-primary" disabled={verifyLoading}>
                  {verifyLoading ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                      <span>Verifying...</span>
                    </>
                  ) : confirmationCode.trim() ? (
                    <>
                      <i className="bi bi-patch-check-fill" />
                      <span>Verify Confirmation Code</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check2-circle" />
                      <span>I&apos;ve Verified — Continue</span>
                    </>
                  )}
                </button>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="auth-btn-secondary"
                    disabled={resendCooldown > 0}
                    onClick={() => triggerVerificationEmail(true)}
                  >
                    <i className="bi bi-envelope-arrow-up" />
                    <span>{resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend Email'}</span>
                  </button>
                  <button
                    type="button"
                    className="auth-btn-secondary"
                    onClick={() => {
                      setMessage(null);
                      clearSignupVerification();
                      auth.signOut();
                    }}
                  >
                    <i className="bi bi-box-arrow-left" />
                    <span>Switch Account</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <>
              {/* Segmented Mode Toggle with gliding pill */}
              <div className="auth-segment-track">
                <span
                  className="auth-segment-slider"
                  aria-hidden="true"
                  style={{ transform: `translateX(${isLogin ? '0%' : '100%'})` }}
                />
                <button
                  type="button"
                  className={`auth-segment-btn ${isLogin ? 'active' : ''}`}
                  onClick={() => {
                    setIsLogin(true);
                    setMessage(null);
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`auth-segment-btn ${!isLogin ? 'active' : ''}`}
                  onClick={() => {
                    setIsLogin(false);
                    setMessage(null);
                  }}
                >
                  Create Account
                </button>
              </div>

              <div
                className="auth-height-collapse"
                style={{ height: animatedBodyHeight !== undefined ? `${animatedBodyHeight}px` : 'auto' }}
              >
                <div ref={formMeasureRef}>
                  {isLogin ? (
                    <form key="login-panel" className="auth-panel-swap" onSubmit={handleLogin} id="emailLoginForm">
                      <div style={{ marginBottom: '13px' }}>
                        <label className="auth-field-label">Email Address</label>
                        <div className="auth-input-group">
                          <input
                            type="email"
                            className="auth-input-field"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            required
                          />
                          <i className="bi bi-envelope auth-input-icon" />
                        </div>
                      </div>

                      <div style={{ marginBottom: '18px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <label className="auth-field-label" style={{ marginBottom: 0 }}>Password</label>
                          <button
                            type="button"
                            className="auth-link"
                            style={{ fontSize: '0.7rem', color: '#FACC15' }}
                            onClick={handleForgotPassword}
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="auth-input-group">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            className="auth-input-field"
                            style={{ paddingRight: '40px' }}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            required
                          />
                          <i className="bi bi-lock auth-input-icon" />
                          <button
                            type="button"
                            className="auth-password-toggle"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            <i className={`bi bi-eye${showPassword ? '-slash' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <button type="submit" className="auth-btn-primary" disabled={loading || googleLoading}>
                        {loading ? (
                          <>
                            <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                            <span>Signing In...</span>
                          </>
                        ) : (
                          <>
                            <i className="bi bi-box-arrow-in-right" />
                            <span>Sign In</span>
                          </>
                        )}
                      </button>
                    </form>
                  ) : (
                    <form key="signup-panel" className="auth-panel-swap" onSubmit={handleRegister} id="emailSignupForm">
                      {signupBonus > 0 && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            padding: '7px 12px',
                            borderRadius: '10px',
                            background: 'rgba(16, 185, 129, 0.12)',
                            color: '#34D399',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            marginBottom: '14px',
                          }}
                        >
                          <i className="bi bi-gift-fill" />
                          <span>Get ₹{signupBonus} Welcome Bonus on Sign Up</span>
                        </div>
                      )}

                      <div style={{ marginBottom: '12px' }}>
                        <label className="auth-field-label">Player Name</label>
                        <div className="auth-input-group">
                          <input
                            type="text"
                            className="auth-input-field"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter public name"
                            required
                          />
                          <i className="bi bi-person auth-input-icon" />
                        </div>
                      </div>

                      <div style={{ marginBottom: '12px' }}>
                        <label className="auth-field-label">Email Address</label>
                        <div className="auth-input-group">
                          <input
                            type="email"
                            className="auth-input-field"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="name@example.com"
                            required
                          />
                          <i className="bi bi-envelope auth-input-icon" />
                        </div>
                      </div>

                      <div style={{ marginBottom: '12px' }}>
                        <label className="auth-field-label">Password (min 6 chars)</label>
                        <div className="auth-input-group">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            className="auth-input-field"
                            style={{ paddingRight: '40px' }}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Choose password"
                            required
                            minLength={6}
                          />
                          <i className="bi bi-lock auth-input-icon" />
                          <button
                            type="button"
                            className="auth-password-toggle"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            <i className={`bi bi-eye${showPassword ? '-slash' : ''}`} />
                          </button>
                        </div>
                      </div>

                      <div style={{ marginBottom: '18px' }}>
                        <label className="auth-field-label">Referral Code (Optional)</label>
                        <div className="auth-input-group">
                          <input
                            type="text"
                            className="auth-input-field"
                            value={referralCode}
                            onChange={(e) => setReferralCode(e.target.value)}
                            placeholder="Enter code if referred"
                          />
                          <i className="bi bi-gift auth-input-icon" />
                        </div>
                      </div>

                      <button type="submit" className="auth-btn-primary" disabled={loading || googleLoading}>
                        {loading ? (
                          <>
                            <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                            <span>Creating Account...</span>
                          </>
                        ) : (
                          <>
                            <i className="bi bi-person-plus-fill" />
                            <span>Create Account</span>
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              </div>

              <div className="auth-or-divider">or</div>

              <button
                type="button"
                className="auth-google-btn"
                onClick={handleGoogleSignIn}
                disabled={loading || googleLoading}
              >
                {googleLoading ? (
                  <>
                    <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
                    <span>Connecting Google...</span>
                  </>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.47 0-.72-.06-1.41-.19-2.03H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.3-2.56c-.91.61-2.07.98-3.33.98-2.56 0-4.73-1.73-5.51-4.05H3.08v2.64A10 10 0 0 0 12 22z"
                      />
                      <path
                        fill="#4A90E2"
                        d="M6.49 13.94A6 6 0 0 1 6.18 12c0-.67.11-1.32.31-1.94V7.42H3.08A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.58l3.41-2.64z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 3.03 14.7 2 12 2A10 10 0 0 0 3.08 7.42l3.41 2.64C7.27 7.74 9.44 6.01 12 6.01z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
