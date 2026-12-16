import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  type User,
} from 'firebase/auth';
import { ref, onValue, get, set, update } from 'firebase/database';
import { isDemoMode } from '../firebase-database-wrapper';
import { DEMO_AUTH_USER } from '../demo/demoSeedData';
import { auth, db } from '../firebase';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  balance: number;
  winningCash: number;
  bonusCash: number;
  totalEarnings?: number;
  gameUid?: string;
  referralCode?: string;
  referredBy?: string;
  status?: 'active' | 'blocked' | 'deleted';
  banType?: 'permanent' | 'temporary';
  blockUntil?: number | null;
  blockReason?: string;
  blockedAt?: number;
  totalMatches?: number;
  wonMatches?: number;
  photoURL?: string;
  lastLogin?: number;
  createdAt?: number;
  matchHistory?: Record<string, {
    tournamentId: string;
    tournamentName: string;
    rank: number;
    kills: number;
    earnings: number;
    date: number;
  }>;
  isAdmin?: boolean;
  joinedTournaments?: Record<string, boolean>;
  usedCoupons?: Record<string, boolean>;
  notificationsEnabled?: boolean;
  referralEarnings?: number;
  lastCheckedNotifications?: number;
  appliedBadgeUrl?: string;
  appliedBadgeEffect?: string;
  appliedBadgeColor?: string;
  appliedFrameUrl?: string;
  appliedFrameEffect?: string;
  appliedFrameColor?: string;
  mobileNumber?: string;
  mobileVerified?: boolean;
  mobileVerifiedAt?: number;
  mobileVerificationMethod?: string;
}


interface AuthContextProps {
  currentUser: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  emailVerified: boolean;
  signupVerificationUid: string | null;
  loading: boolean;
  refreshUser: () => Promise<boolean>;
  beginSignupVerification: () => void;
  clearSignupVerification: () => void;
}

const SIGNUP_VERIFY_STORAGE_KEY = 'signup_verify_pending_uid';

const readPendingSignupUid = (): string | null => {
  try {
    return localStorage.getItem(SIGNUP_VERIFY_STORAGE_KEY);
  } catch {
    return null;
  }
};

const writePendingSignupUid = (uid: string | null) => {
  try {
    if (uid) {
      localStorage.setItem(SIGNUP_VERIFY_STORAGE_KEY, uid);
    } else {
      localStorage.removeItem(SIGNUP_VERIFY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
};

const AuthContext = createContext<AuthContextProps | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [signupVerificationUid, setSignupVerificationUid] = useState<string | null>(() =>
    readPendingSignupUid()
  );
  const [loading, setLoading] = useState<boolean>(true);
  const signupIntentRef = useRef<boolean>(false);
  const activeAuthUidRef = useRef<string | null>(null);

  const beginSignupVerification = useCallback(() => {
    signupIntentRef.current = true;
  }, []);

  const clearSignupVerification = useCallback(() => {
    signupIntentRef.current = false;
    writePendingSignupUid(null);
    setSignupVerificationUid(null);
  }, []);

  const refreshUser = async (): Promise<boolean> => {
    if (isDemoMode()) {
      setEmailVerified(true);
      return true;
    }
    if (!auth.currentUser) {
      setEmailVerified(false);
      return false;
    }
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      setCurrentUser(auth.currentUser);
      setEmailVerified(verified);
      if (verified) {
        clearSignupVerification();
      }
      return verified;
    } catch (err) {
      console.error('Failed to reload Firebase user:', err);
      return Boolean(auth.currentUser?.emailVerified);
    }
  };

  useEffect(() => {
    if (isDemoMode()) {
      const demoUser = DEMO_AUTH_USER as unknown as User;
      setCurrentUser(demoUser);
      setEmailVerified(true);
      setSignupVerificationUid(null);
      setIsAdmin(false);

      const unsubDemoProfile = onValue(ref(db, `users/${DEMO_AUTH_USER.uid}`), (snapshot) => {
        if (snapshot.exists()) {
          setUserProfile({
            uid: DEMO_AUTH_USER.uid,
            ...snapshot.val(),
          } as UserProfile);
        } else {
          setUserProfile(null);
        }
        setLoading(false);
      });

      return () => {
        unsubDemoProfile();
      };
    }

    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      const prevUid = activeAuthUidRef.current;
      activeAuthUidRef.current = user?.uid ?? null;

      setCurrentUser(user);
      setEmailVerified(Boolean(user?.emailVerified));

      if (user) {
        // Prevent any transient flash of wrong profile / admin status when logging in or switching accounts
        if (prevUid !== user.uid) {
          setUserProfile(null);
          setIsAdmin(false);
        }
        setLoading(true);
        // Keep session refresh token backed in localStorage so mobile/WebView sleep does not wipe IndexedDB
        setPersistence(auth, browserLocalPersistence).catch(() => {});
      }

      if (user) {
        const shouldGateSignup =
          !user.emailVerified &&
          (signupIntentRef.current || readPendingSignupUid() === user.uid);
        signupIntentRef.current = false;
        if (shouldGateSignup) {
          writePendingSignupUid(user.uid);
          setSignupVerificationUid(user.uid);
        } else {
          writePendingSignupUid(null);
          setSignupVerificationUid(null);
        }
      } else {
        signupIntentRef.current = false;
        writePendingSignupUid(null);
        setSignupVerificationUid(null);
      }

      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (user) {
        let profileSettled = false;
        let adminSettled = false;
        const finishInitialResolve = () => {
          if (profileSettled && adminSettled && activeAuthUidRef.current === user.uid) {
            setLoading(false);
          }
        };

        // Stream the user profile in real-time
        const userProfileRef = ref(db, `users/${user.uid}`);
        const unsubProfile = onValue(userProfileRef, async (snapshot) => {
          if (snapshot.exists()) {
            const profileData = snapshot.val();
            
            // Check if admin has the buggy 999999 / negative balance profile
            if (profileData.isAdmin && (profileData.balance === 999999 || profileData.winningCash === 999999 || profileData.bonusCash === 999999)) {
              try {
                await update(userProfileRef, {
                  balance: 0,
                  winningCash: 0,
                  bonusCash: 0
                });
                profileData.balance = 0;
                profileData.winningCash = 0;
                profileData.bonusCash = 0;
              } catch (err) {
                console.error('Failed to auto-repair admin balance:', err);
              }
            }

            // Auto-lift expired Time Lifting ban when timestamp is reached
            if (
              profileData.status === 'blocked' &&
              profileData.banType === 'temporary' &&
              typeof profileData.blockUntil === 'number' &&
              profileData.blockUntil <= Date.now()
            ) {
              try {
                await update(userProfileRef, {
                  status: 'active',
                  banType: null,
                  blockUntil: null,
                  blockReason: null,
                  blockedAt: null,
                });
                profileData.status = 'active';
                profileData.banType = undefined;
                profileData.blockUntil = null;
                profileData.blockReason = undefined;
                profileData.blockedAt = undefined;
              } catch (err) {
                console.error('Failed to auto-lift expired temporary ban:', err);
              }
            }

            setUserProfile({
              uid: user.uid,
              ...profileData
            } as UserProfile);

            // Register mapping in globalUserOrgs so import works seamlessly across tenants
            try {
              const currentPath = window.location.pathname;
              const currentOrgSlug = currentPath.split('/').filter(Boolean)[0] || 'default';
              if (currentOrgSlug !== 'master') {
                const globalOrgRef = ref(db, `globalUserOrgs/${user.uid}/${currentOrgSlug}`);
                const globalOrgSnap = await get(globalOrgRef);
                if (!globalOrgSnap.exists()) {
                  const settingsSnap = await get(ref(db, 'settings'));
                  await set(globalOrgRef, settingsSnap.val()?.appName || 'Esports App');
                }
              }
            } catch (err) {
              console.error('Error writing globalUserOrgs mapping:', err);
            }
          } else {
            setUserProfile(null);
          }
          profileSettled = true;
          finishInitialResolve();
        }, (profileErr) => {
          console.error('Error streaming user profile:', profileErr);
          profileSettled = true;
          finishInitialResolve();
        });

        // Stream the admin config in real-time to prevent race conditions during setup
        const adminConfigRef = ref(db, 'adminConfig');
        const unsubAdmin = onValue(adminConfigRef, (snapshot) => {
          if (snapshot.exists()) {
            const adminUid = snapshot.val().adminUid;
            setIsAdmin(user.uid === adminUid);
          } else {
            setIsAdmin(false);
          }
          adminSettled = true;
          finishInitialResolve();
        }, (err) => {
          console.error('Error listening to admin config:', err);
          setIsAdmin(false);
          adminSettled = true;
          finishInitialResolve();
        });

        unsubscribeProfile = () => {
          unsubProfile();
          unsubAdmin();
        };
      } else {
        setUserProfile(null);
        setIsAdmin(false);
        setEmailVerified(false);
        setLoading(false);
      }
    });

    const keepTokenFresh = () => {
      const activeUser = auth.currentUser;
      if (!activeUser) return;
      activeUser.getIdToken(false).catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        keepTokenFresh();
      }
    };

    const refreshIntervalId = window.setInterval(keepTokenFresh, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', keepTokenFresh);

    return () => {
      window.clearInterval(refreshIntervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', keepTokenFresh);
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        isAdmin,
        emailVerified,
        signupVerificationUid,
        loading,
        refreshUser,
        beginSignupVerification,
        clearSignupVerification,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
