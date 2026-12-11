import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  createUserWithEmailAndPassword,
  updateProfile,
  type User
} from 'firebase/auth';
import { ref, get, set, update, serverTimestamp } from 'firebase/database';
import { auth, db } from '../../firebase';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Input,
  Label,
  Separator,
  Spinner,
  Tabs,
  TextField
} from '@heroui/react';
import { Eye, EyeOff, KeyRound, ShieldCheck, UserCog } from 'lucide-react';

const GoogleMark: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.73-2.46 1.16-4.23 1.16-3.25 0-6.01-2.19-7-5.15H.98v3.14C3.03 21.2 7.21 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5 14c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.24H.98C.35 7.5 0 8.91 0 11.69s.35 4.19.98 5.45L5 14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.29 0 12 0 7.21 0 3.03 2.8.98 6.86L5 9.99c.99-2.96 3.75-5.24 7-5.24Z"
    />
  </svg>
);

const AdminAuth: React.FC = () => {
  const { org } = useParams<{ org: string }>();
  const [isSetup, setIsSetup] = useState(false);
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupKey, setSetupKey] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'danger' | 'warning' } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [orgDetails, setOrgDetails] = useState<any>(null);
  const [loginMode, setLoginMode] = useState<'admin' | 'staff'>('admin');
  const redirectStorageKey = `admin_google_pending_${org || 'default'}`;

  const finalizeGoogleAdminSetup = async (user: User, codeToConsume: string) => {
    const codeRef = ref(db, `organisations/${org}/initCode`);
    const codeSnap = await get(codeRef);
    if (!codeSnap.exists() || codeSnap.val() !== codeToConsume.trim()) {
      await auth.signOut();
      throw new Error('Initialization code expired or invalid.');
    }

    const existingAdminSnap = await get(ref(db, 'adminConfig/adminUid'));
    if (existingAdminSnap.exists() && existingAdminSnap.val() !== user.uid) {
      await auth.signOut();
      throw new Error('Administrator account has already been initialized for this organisation.');
    }

    const adminEmail = user.email || '';
    const adminName = user.displayName?.trim() || 'System Admin';

    await set(ref(db, 'adminConfig'), {
      adminUid: user.uid,
      adminEmail,
      createdAt: serverTimestamp(),
    });

    const userProfileRef = ref(db, `users/${user.uid}`);
    const existingProfileSnap = await get(userProfileRef);
    if (existingProfileSnap.exists()) {
      await update(userProfileRef, {
        isAdmin: true,
        status: 'active',
        ...(adminEmail ? { email: adminEmail } : {}),
        ...(user.photoURL ? { photoURL: user.photoURL } : {}),
      });
    } else {
      await set(userProfileRef, {
        uid: user.uid,
        displayName: adminName,
        email: adminEmail,
        photoURL: user.photoURL || null,
        isAdmin: true,
        balance: 0,
        winningCash: 0,
        bonusCash: 0,
        createdAt: serverTimestamp(),
        status: 'active',
      });
    }

    await set(codeRef, 'USED');
    sessionStorage.removeItem('loggedInStaff');
    setIsSetup(false);
  };

  const finalizeGoogleAdminLogin = async (user: User) => {
    const snap = await get(ref(db, 'adminConfig/adminUid'));
    const adminUid = snap.val();
    if (!adminUid) {
      await auth.signOut();
      throw new Error('Admin account not set up yet. Refresh page to initialize setup.');
    }
    if (user.uid !== adminUid) {
      await auth.signOut();
      throw new Error('Unauthorized Access. This Google account is not configured as the system administrator.');
    }
    sessionStorage.removeItem('loggedInStaff');
  };

  useEffect(() => {
    const checkAdminConfig = async () => {
      try {
        const snap = await get(ref(db, 'adminConfig/adminUid'));
        if (!snap.exists()) {
          setIsSetup(true);
        }
      } catch (err) {
        console.error('Error checking admin config:', err);
      } finally {
        setChecking(false);
      }
    };
    checkAdminConfig();

    if (org) {
      get(ref(db, 'settings'))
        .then((snap) => {
          if (snap.exists()) {
            setOrgDetails(snap.val());
          }
        })
        .catch((err) => console.error('Error fetching org settings:', err));
    }

    const rawPending = sessionStorage.getItem(redirectStorageKey);
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result?.user) return;
        let parsed: { mode?: 'setup' | 'login'; setupKey?: string } | null = null;
        try {
          parsed = rawPending ? JSON.parse(rawPending) : null;
        } catch {
          parsed = null;
        }
        sessionStorage.removeItem(redirectStorageKey);

        setGoogleLoading(true);
        try {
          if (parsed?.mode === 'setup' && parsed.setupKey) {
            await finalizeGoogleAdminSetup(result.user, parsed.setupKey);
          } else {
            await finalizeGoogleAdminLogin(result.user);
          }
        } catch (err: any) {
          setMsg({ text: err?.message || 'Google authentication failed.', type: 'danger' });
        } finally {
          setGoogleLoading(false);
        }
      })
      .catch((err: any) => {
        sessionStorage.removeItem(redirectStorageKey);
        if (err?.code && err.code !== 'auth/popup-closed-by-user') {
          setMsg({ text: err?.message || 'Google authentication failed.', type: 'danger' });
        }
      });
  }, [org]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupKey) {
      setMsg({ text: 'Initialization code is required.', type: 'warning' });
      return;
    }
    if (setupKey.trim().length !== 12) {
      setMsg({ text: 'The code must be exactly 12 digits.', type: 'warning' });
      return;
    }

    setLoading(true);
    setMsg(null);

    try {
      const codeRef = ref(db, `organisations/${org}/initCode`);
      const snap = await get(codeRef);
      if (snap.exists() && snap.val() === setupKey.trim()) {
        setSetupStep(2);
        setMsg({ text: 'Code verified successfully! Enter your admin login details below.', type: 'success' });
      } else {
        setMsg({ text: 'Invalid initialization code. Please contact your host operator.', type: 'danger' });
      }
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Verification failed.', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminAuth = async (mode: 'setup' | 'login') => {
    setMsg(null);
    setGoogleLoading(true);
    try {
      if (mode === 'setup') {
        const codeSnap = await get(ref(db, `organisations/${org}/initCode`));
        if (!codeSnap.exists() || codeSnap.val() !== setupKey.trim()) {
          throw new Error('Initialization code expired or invalid.');
        }
      } else {
        const adminUidSnap = await get(ref(db, 'adminConfig/adminUid'));
        if (!adminUidSnap.val()) {
          throw new Error('Admin account not set up yet. Refresh page to initialize setup.');
        }
      }

      if (auth.currentUser) {
        await auth.signOut();
      }

      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);

      if (mode === 'setup') {
        await finalizeGoogleAdminSetup(cred.user, setupKey);
      } else {
        await finalizeGoogleAdminLogin(cred.user);
      }
    } catch (err: any) {
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem(
            redirectStorageKey,
            JSON.stringify({ mode, ...(mode === 'setup' ? { setupKey } : {}) })
          );
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirErr: any) {
          sessionStorage.removeItem(redirectStorageKey);
          setMsg({ text: redirErr?.message || 'Google redirect failed.', type: 'danger' });
        }
      } else if (err?.code === 'auth/popup-closed-by-user') {
        setMsg({ text: 'Google sign-in popup was closed.', type: 'warning' });
      } else if (err?.code === 'auth/account-exists-with-different-credential') {
        setMsg({
          text: 'An account already exists with this email using a different sign-in method.',
          type: 'danger',
        });
      } else {
        setMsg({ text: err?.message || 'Google sign-in failed.', type: 'danger' });
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setMsg({ text: 'All fields are required.', type: 'warning' });
      return;
    }

    setLoading(true);
    setMsg(null);

    try {
      const codeRef = ref(db, `organisations/${org}/initCode`);
      const codeSnap = await get(codeRef);
      if (!codeSnap.exists() || codeSnap.val() !== setupKey.trim()) {
        throw new Error('Initialization code expired or invalid.');
      }

      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: 'System Admin' });

      await set(ref(db, 'adminConfig'), {
        adminUid: cred.user.uid,
        adminEmail: email.trim(),
        createdAt: serverTimestamp()
      });

      await set(ref(db, `users/${cred.user.uid}`), {
        uid: cred.user.uid,
        displayName: 'System Admin',
        email: email.trim(),
        isAdmin: true,
        balance: 0,
        winningCash: 0,
        bonusCash: 0,
        createdAt: serverTimestamp(),
        status: 'active'
      });

      await set(codeRef, 'USED');
      alert('Admin account initialized successfully! Logging in...');
      setIsSetup(false);
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Setup failed.', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setMsg({ text: 'Enter email & password.', type: 'warning' });
      return;
    }

    setLoading(true);
    setMsg(null);

    try {
      const snap = await get(ref(db, 'adminConfig/adminUid'));
      const adminUid = snap.val();

      if (!adminUid) {
        throw new Error('Admin account not set up yet. Refresh page to initialize setup.');
      }

      if (auth.currentUser) {
        await auth.signOut();
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);

      if (cred.user.uid !== adminUid) {
        await auth.signOut();
        throw new Error('Unauthorized Access. You are not configured as the system administrator.');
      }

      sessionStorage.removeItem('loggedInStaff');
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Login failed.', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setMsg({ text: 'Enter Staff ID & Password.', type: 'warning' });
      return;
    }

    setLoading(true);
    setMsg(null);

    try {
      const staffId = email.trim().toLowerCase();
      const staffEmail = `${staffId}@${org}.esports.com`;

      if (auth.currentUser) {
        await auth.signOut();
      }

      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, staffEmail, password.trim());
      } catch {
        throw new Error('Invalid Staff ID or password.');
      }

      const staffRef = ref(db, `organisations/${org}/staffs/${cred.user.uid}`);
      const snap = await get(staffRef);

      if (!snap.exists()) {
        await auth.signOut();
        throw new Error('Staff configuration record not found.');
      }

      const staffData = snap.val();
      if (!staffData.active) {
        await auth.signOut();
        throw new Error('Your staff account is currently suspended. Please contact the administrator.');
      }

      sessionStorage.setItem(
        'loggedInStaff',
        JSON.stringify({
          id: staffData.id,
          uid: cred.user.uid,
          org,
          accessibleMenus: staffData.accessibleMenus || [],
          controlPermissions: staffData.controlPermissions || {}
        })
      );

      const { push: pushLog, ref: refLog, set: setLog } = await import('firebase/database');
      const logRef = pushLog(refLog(db, 'adminLoginLogs'));
      setLog(logRef, {
        actor: staffData.id,
        actorType: 'staff',
        event: 'login',
        timestamp: Date.now(),
        userAgent: navigator.userAgent.slice(0, 200)
      }).catch(() => {});

      window.location.reload();
    } catch (err: any) {
      console.error(err);
      setMsg({ text: err.message || 'Login failed.', type: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background">
        <Spinner size="lg" color="accent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-background p-4 sm:p-6">
      <Card className="w-full max-w-md p-2 sm:p-4">
        <Card.Header className="items-center text-center gap-3 pb-2">
          {orgDetails?.logoUrl ? (
            <Avatar size="lg">
              <Avatar.Image src={orgDetails.logoUrl} alt="Organisation logo" />
              <Avatar.Fallback>AE</Avatar.Fallback>
            </Avatar>
          ) : (
            <Avatar size="lg" color="accent" variant="soft">
              <Avatar.Fallback>
                {isSetup ? <KeyRound className="size-6" /> : <ShieldCheck className="size-6" />}
              </Avatar.Fallback>
            </Avatar>
          )}
          <div className="space-y-1">
            <Card.Title className="text-xl font-semibold tracking-tight">
              {orgDetails?.appName || (isSetup ? 'Admin Initialization' : 'Admin Console')}
            </Card.Title>
            <Card.Description>
              {isSetup
                ? 'Verify your 12-digit host code to create the administrator account.'
                : 'Sign in with your administrator or staff credentials.'}
            </Card.Description>
          </div>
        </Card.Header>

        <Card.Content className="gap-4 pt-3">
          {msg && (
            <Alert status={msg.type}>
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description>{msg.text}</Alert.Description>
              </Alert.Content>
            </Alert>
          )}

          {isSetup ? (
            setupStep === 1 ? (
              <form onSubmit={handleVerifyCode} className="flex flex-col gap-4">
                <TextField isRequired fullWidth>
                  <Label>12-Digit Setup Code</Label>
                  <Input
                    variant="secondary"
                    className="font-mono text-center tracking-widest"
                    maxLength={12}
                    value={setupKey}
                    onChange={(e) => setSetupKey(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000000000"
                  />
                </TextField>
                <Button type="submit" variant="primary" fullWidth isDisabled={loading}>
                  {loading ? <Spinner size="sm" color="current" /> : 'Verify Setup Code'}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleSetup} className="flex flex-col gap-4">
                <TextField isRequired fullWidth>
                  <Label>Admin Email</Label>
                  <Input
                    variant="secondary"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@esports.com"
                  />
                </TextField>
                <TextField isRequired fullWidth>
                  <Label>Password (min 6 chars)</Label>
                  <div className="relative flex items-center">
                    <Input
                      variant="secondary"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Choose a strong password"
                      minLength={6}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 text-muted hover:text-foreground"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </TextField>
                <Button type="submit" variant="primary" fullWidth isDisabled={loading || googleLoading}>
                  {loading ? <Spinner size="sm" color="current" /> : 'Register Admin Account'}
                </Button>

                <div className="flex items-center gap-3 py-1">
                  <Separator className="flex-1" />
                  <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    or
                  </span>
                  <Separator className="flex-1" />
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  isDisabled={loading || googleLoading}
                  onPress={() => handleGoogleAdminAuth('setup')}
                >
                  {googleLoading ? <Spinner size="sm" color="current" /> : <GoogleMark />}
                  {googleLoading ? 'Connecting Google...' : 'Create Admin with Google'}
                </Button>
              </form>
            )
          ) : (
            <div className="flex flex-col gap-4">
              <Tabs
                selectedKey={loginMode}
                onSelectionChange={(key) => {
                  setLoginMode(key as 'admin' | 'staff');
                  setEmail('');
                  setPassword('');
                  setMsg(null);
                }}
              >
                <Tabs.ListContainer>
                  <Tabs.List aria-label="Sign in mode" className="w-full">
                    <Tabs.Tab id="admin" className="flex-1 gap-1.5">
                      <ShieldCheck className="size-3.5" />
                      System Admin
                      <Tabs.Indicator />
                    </Tabs.Tab>
                    <Tabs.Tab id="staff" className="flex-1 gap-1.5">
                      <UserCog className="size-3.5" />
                      Staff Member
                      <Tabs.Indicator />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>

              <form
                onSubmit={loginMode === 'staff' ? handleStaffLogin : handleLogin}
                className="flex flex-col gap-4"
              >
                <TextField isRequired fullWidth>
                  <Label>{loginMode === 'staff' ? 'Staff Username / ID' : 'Admin Email'}</Label>
                  <Input
                    variant="secondary"
                    type={loginMode === 'staff' ? 'text' : 'email'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={loginMode === 'staff' ? 'e.g. support_john' : 'admin@esports.com'}
                  />
                </TextField>

                <TextField isRequired fullWidth>
                  <Label>Password</Label>
                  <div className="relative flex items-center">
                    <Input
                      variant="secondary"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 text-muted hover:text-foreground"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </TextField>

                <Button type="submit" variant="primary" fullWidth isDisabled={loading || googleLoading}>
                  {loading ? (
                    <Spinner size="sm" color="current" />
                  ) : loginMode === 'staff' ? (
                    'Sign In as Staff'
                  ) : (
                    'Sign In to Console'
                  )}
                </Button>

                {loginMode === 'admin' && (
                  <>
                    <div className="flex items-center gap-3 py-1">
                      <Separator className="flex-1" />
                      <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                        or
                      </span>
                      <Separator className="flex-1" />
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      fullWidth
                      isDisabled={loading || googleLoading}
                      onPress={() => handleGoogleAdminAuth('login')}
                    >
                      {googleLoading ? <Spinner size="sm" color="current" /> : <GoogleMark />}
                      {googleLoading ? 'Connecting Google...' : 'Sign In with Google'}
                    </Button>
                  </>
                )}
              </form>
            </div>
          )}
        </Card.Content>
      </Card>
    </div>
  );
};

export default AdminAuth;
