import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { 
  ref, 
  get, 
  set, 
  push, 
  serverTimestamp 
} from 'firebase/database';

import { auth, db } from '../../firebase';
import { useSettings } from '../../contexts/SettingsContext';

const generateReferralCode = (length = 8) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const Auth: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { settings } = useSettings();

  useEffect(() => {
    if (!org) return;
    get(ref(db, `organisations/${org}`)).then(snap => {
      if (snap.exists()) {
        setOrgDetails(snap.val());
      }
    });
  }, [org]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setMessage({ text: 'Enter email & password.', type: 'warning' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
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
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      
      // Update Firebase Auth profile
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
        status: 'active'
      };

      // Process referral code if provided
      if (referralCode.trim()) {
        const usersSnap = await get(ref(db, 'users'));
        let referrerId: string | null = null;
        let referrerProfile: any = null;

        if (usersSnap.exists()) {
          const targetCode = referralCode.trim().toUpperCase();
          const found = Object.entries(usersSnap.val()).find(([_, val]: any) => val?.referralCode === targetCode);
          if (found) {
            referrerId = found[0];
            referrerProfile = found[1];
          }
        }
        
        if (referrerId && referrerProfile) {
          
          // Log a pending referral
          const pendingReferralRef = push(ref(db, 'pendingReferrals'));
          await set(pendingReferralRef, {
            referrerUid: referrerId,
            referrerEmail: referrerProfile.email,
            referredUid: cred.user.uid,
            referredEmail: cred.user.email,
            status: 'pending',
            timestamp: serverTimestamp()
          });
          
          newUserProfile.referredBy = referrerId;
        }
      }

      await set(ref(db, `users/${cred.user.uid}`), newUserProfile);
      
      // Log signup transaction
      if (signupBonus > 0) {
        const txKey = push(ref(db, `transactions/${cred.user.uid}`)).key;
        await set(ref(db, `transactions/${cred.user.uid}/${txKey}`), {
          type: 'signup_bonus',
          amount: signupBonus,
          description: 'Welcome Bonus',
          timestamp: serverTimestamp(),
          balanceAfter: signupBonus
        });
      }
    } catch (err: any) {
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
          background: linear-gradient(180deg, rgba(19, 27, 46, 0.94) 0%, rgba(11, 17, 32, 0.98) 100%);
          border: none;
          border-radius: 20px;
          width: 100%;
          max-width: 400px;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
          overflow: hidden;
          z-index: 10;
        }

        .auth-hero-glow {
          position: relative;
          padding: 26px 20px 18px;
          background: radial-gradient(ellipse 90% 100% at 50% 0%, rgba(250, 204, 21, 0.14) 0%, transparent 72%);
          text-align: center;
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
        }

        .auth-segment-track {
          display: flex;
          gap: 4px;
          background: rgba(255, 255, 255, 0.04);
          padding: 4px;
          border-radius: 12px;
          margin-bottom: 18px;
        }

        .auth-segment-btn {
          flex: 1;
          border: none;
          border-radius: 9px;
          padding: 8px 10px;
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          background: transparent;
          color: #94A3B8;
          transition: background 0.18s ease, color 0.18s ease;
        }

        .auth-segment-btn.active {
          background: rgba(250, 204, 21, 0.18);
          color: #FACC15;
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
        {/* Hero Header */}
        <div className="auth-hero-glow">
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
                background: 'rgba(250, 204, 21, 0.14)',
                color: '#FACC15',
                fontSize: '0.62rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              Player Portal
            </span>
          </div>

          <h1 className="auth-brand-name">{appTitle}</h1>
          <p style={{ fontSize: '0.78rem', color: '#94A3B8', margin: 0 }}>
            {isLogin ? 'Welcome back, challenger!' : 'Create your account & start competing'}
          </p>
        </div>

        {/* Body */}
        <div style={{ padding: '4px 20px 24px' }}>
          {/* Segmented Mode Toggle */}
          <div className="auth-segment-track">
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
                className={`bi bi-${
                  message.type === 'danger'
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

          {isLogin ? (
            <form onSubmit={handleLogin} id="emailLoginForm">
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

              <button type="submit" className="auth-btn-primary" disabled={loading}>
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
            <form onSubmit={handleRegister} id="emailSignupForm">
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

              <button type="submit" className="auth-btn-primary" disabled={loading}>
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
    </div>
  );
};

export default Auth;
