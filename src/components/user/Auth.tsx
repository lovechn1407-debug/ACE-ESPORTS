import React, { useState, useEffect } from 'react';
import { FFIndiaLogo, FFIcon, FF_ICON } from '../common/FFSprite';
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

  return (
    <div className="ff-auth-stage">
      <div className="ff-auth-card">
        <div className="ff-modal-title-bar d-flex align-items-center justify-content-between mb-3">
          <FFIndiaLogo height={24} />
          <span className="small fw-bold text-uppercase text-warning" style={{ letterSpacing: '0.06em' }}>
            {isLogin ? 'PLAYER LOGIN' : 'NEW RECRUIT'}
          </span>
        </div>

        <div className="p-2">
          {/* Brand Header */}
          <div className="text-center mb-3">
            {(orgDetails?.logoUrl || settings?.logoUrl) ? (
              <img
                src={orgDetails?.logoUrl || settings?.logoUrl}
                alt="Logo"
                style={{ width: '58px', height: '58px', objectFit: 'cover' }}
                className="mb-2"
              />
            ) : (
              <div className="d-inline-flex align-items-center justify-content-center mb-2">
                <FFIcon slot={FF_ICON.CROWN_BARS} size={46} />
              </div>
            )}
            <h1 className="h5 fw-bold text-uppercase text-warning mb-1" style={{ letterSpacing: '0.04em' }}>
              {orgDetails?.name || settings?.appName || 'Esports League'}
            </h1>
            <p className="text-secondary small m-0">
              {isLogin ? 'Enter the arena lobby' : 'Create your tournament squad ID'}
            </p>
          </div>

          <div className="d-flex gap-2 mb-3">
            <button
              type="button"
              className={`ff-tab-btn flex-grow-1 ${isLogin ? 'active' : ''}`}
              onClick={() => { setIsLogin(true); setMessage(null); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`ff-tab-btn flex-grow-1 ${!isLogin ? 'active' : ''}`}
              onClick={() => { setIsLogin(false); setMessage(null); }}
            >
              Sign Up
            </button>
          </div>

          {message && (
            <div
              className={`alert alert-${message.type === 'danger' ? 'danger' : message.type === 'warning' ? 'warning' : 'success'} py-2 px-3 small mb-3 border-0`}
              role="alert"
              style={{
                fontSize: '0.8rem',
                borderRadius: 0,
                background: message.type === 'danger' ? 'rgba(239, 68, 68, 0.22)' : 'rgba(34, 197, 94, 0.22)',
                color: message.type === 'danger' ? '#FCA5A5' : '#86EFAC'
              }}
            >
              <i className={`bi bi-${message.type === 'danger' ? 'exclamation-octagon-fill' : 'check-circle-fill'} me-2`}></i>
              {message.text}
            </div>
          )}

          {isLogin ? (
            <form onSubmit={handleLogin} id="emailLoginForm">
              <div className="mb-3">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Email Address</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-envelope position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type="email"
                    className="form-control"
                    style={{ paddingLeft: '36px' }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    required
                  />
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Password</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-lock position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    style={{ paddingLeft: '36px', paddingRight: '38px' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-link position-absolute text-secondary p-0 border-0"
                    style={{ right: '12px', zIndex: 2, background: 'transparent' }}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    <i className={`bi bi-eye${showPassword ? '-slash' : ''}`}></i>
                  </button>
                </div>
              </div>

              <div className="d-flex flex-column gap-2">
                <button type="submit" className="ff-btn-gold w-100 py-2" disabled={loading}>
                  {loading ? (
                    <span><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Loading...</span>
                  ) : 'ENTER LOBBY'}
                </button>

                <div className="d-flex align-items-center justify-content-between mt-2">
                  <button
                    type="button"
                    className="btn btn-link p-0 text-warning text-decoration-none small fw-semibold"
                    onClick={() => { setIsLogin(false); setMessage(null); }}
                  >
                    New player? Sign Up
                  </button>

                  <a
                    href="#"
                    className="text-secondary text-decoration-none small"
                    onClick={(e) => { e.preventDefault(); handleForgotPassword(); }}
                  >
                    Forgot Password?
                  </a>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegister} id="emailSignupForm">
              <div className="mb-3">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Player Name</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-person position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type="text"
                    className="form-control"
                    style={{ paddingLeft: '36px' }}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter public name"
                    required
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Email Address</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-envelope position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type="email"
                    className="form-control"
                    style={{ paddingLeft: '36px' }}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    required
                  />
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Password (min 6 chars)</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-lock position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-control"
                    style={{ paddingLeft: '36px', paddingRight: '38px' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose password"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    className="btn btn-link position-absolute text-secondary p-0 border-0"
                    style={{ right: '12px', zIndex: 2, background: 'transparent' }}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    <i className={`bi bi-eye${showPassword ? '-slash' : ''}`}></i>
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <label className="form-label text-secondary small fw-semibold text-uppercase">Referral Code (Optional)</label>
                <div className="position-relative d-flex align-items-center">
                  <i className="bi bi-gift position-absolute text-warning" style={{ left: '12px', zIndex: 2 }}></i>
                  <input
                    type="text"
                    className="form-control"
                    style={{ paddingLeft: '36px' }}
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder="Enter code if referred"
                  />
                </div>
              </div>

              <div className="d-flex flex-column gap-2">
                <button type="submit" className="ff-btn-gold w-100 py-2" disabled={loading}>
                  {loading ? (
                    <span><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Creating...</span>
                  ) : 'CREATE ACCOUNT'}
                </button>

                <button
                  type="button"
                  className="btn btn-link p-0 text-warning text-decoration-none text-center w-100 mt-2 small fw-semibold"
                  onClick={() => { setIsLogin(true); setMessage(null); }}
                >
                  Already registered? Login here
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default Auth;
