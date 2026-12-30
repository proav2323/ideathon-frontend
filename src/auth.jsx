import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth, isFirebaseConfigured, onAuthStateChanged, signOut } from './firebase.js';
import { getMe, registerUser, updateMe, verifyToken } from './api.js';
import { stopSpeak } from './helpers.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const LANG_KEY = 'cc_lang';

function cleanPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 10) return `+91${d}`;
  if (d.length === 12 && d.startsWith('91')) return `+${d}`;
  return `+${d}`;
}

export function formatPhone(e164) {
  const d = String(e164 || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return e164 || '';
}

function roleHome(role) {
  if (role === 'buyer') return '/buyer';
  if (role === 'officer') return '/officer';
  return '/farmer';
}

// GET /users/me may send the user directly or inside a wrapper.
function pickProfile(data) {
  if (!data || typeof data !== 'object') return null;
  return data.user ?? data.user_data ?? data.data ?? (data.role || data.id || data.phone ? data : null);
}

// Read the phone number from the POST /users/verify reply.
function pickPhone(data) {
  if (!data || typeof data !== 'object') return '';
  const list = [
    data.phone,
    data.phone_number,
    data.phoneNumber,
    data.mobile,
    data.mobile_number,
    data.user?.phone,
    data.user?.phone_number,
    data.user_data?.phone,
    data.data?.phone,
    data.data?.phone_number,
  ];
  const hit = list.find((v) => typeof v === 'string' && v.trim());
  return hit ? cleanPhone(hit) : '';
}

// Step 1: send the Firebase ID token to POST /users/verify and get the phone
// number from the backend. The phone number stays in memory only.
// A 4xx reply that is not a bad token gives no phone number.
async function fetchVerifiedPhone(token) {
  try {
    return pickPhone(await verifyToken(token));
  } catch (err) {
    if (!err || err.name === 'TypeError') throw err;
    if (err.status === 0 || (err.status >= 500 && err.status < 600)) throw err;
    if (err.status === 401 && /invalid|expired/i.test(String(err.message || ''))) throw err;
    if (err.status >= 400 && err.status < 500) return '';
    throw err;
  }
}

// Step 2: get the user profile with GET /users/me (the backend reads the phone
// number from the verified token).
// Check the user with GET /users/me.
// Returns the profile if the phone has an account, or null if the backend says
// the user does not exist. Network and server errors are thrown to the caller.
async function fetchProfile(token) {
  try {
    const profile = pickProfile(await getMe(token));
    if (!profile) throw new Error('The server sent an empty profile. Please try again.');
    return profile;
  } catch (err) {
    if (!err || err.name === 'TypeError') throw err;
    if (err.status === 0 || (err.status >= 500 && err.status < 600)) throw err;
    // A bad or expired Firebase token is a real error, not a new user.
    if (err.status === 401 && /invalid|expired/i.test(String(err.message || ''))) throw err;
    // Any other 4xx from /users/me means this phone has no account yet.
    if (err.status >= 400 && err.status < 500) return null;
    throw err;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [pending, setPending] = useState(null); // { token, phone } while a new user fills the profile
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || 'en');

  const applyProfile = useCallback((profile) => {
    setUser(profile);
    setPending(null);
    if (!localStorage.getItem(LANG_KEY) && profile?.language) setLangState(profile.language);
  }, []);

  // Verify the token on the backend, then load the user profile.
  // Nothing is saved in localStorage (no phone, no user id, no token).
  const loadSession = useCallback(async (token, fallbackPhone = '') => {
    const phone = (await fetchVerifiedPhone(token)) || cleanPhone(fallbackPhone);
    const profile = await fetchProfile(token);
    return { phone, profile };
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth?.currentUser) return null;
    const token = await auth.currentUser.getIdToken(true);
    const profile = await getMe(token);
    applyProfile(profile);
    return profile;
  }, [applyProfile]);

  // Check the Firebase user: get a token, call /users/verify for the phone,
  // then call /users/me to see if the user has an account.
  const checkSession = useCallback(async (fbUser, forceToken = false) => {
    try {
      const token = await fbUser.getIdToken(forceToken);
      const { phone, profile } = await loadSession(token, fbUser.phoneNumber || '');
      if (profile) {
        applyProfile(profile.phone ? profile : { ...profile, phone });
      } else {
        setPending({ token, phone });
      }
      setAuthError('');
    } catch (err) {
      console.warn('Session check failed:', err?.message);
      setAuthError(err?.message || 'Could not check your sign-in. Please try again.');
    }
  }, [applyProfile, loadSession]);

  // Try the check again after a network or server error.
  const retrySession = useCallback(async () => {
    setReady(false);
    setAuthError('');
    if (auth?.currentUser) {
      await checkSession(auth.currentUser, true);
    }
    setReady(true);
  }, [checkSession]);

  useEffect(() => {
    let active = true;
    if (!isFirebaseConfigured || !auth) {
      setReady(true);
      return () => { active = false; };
    }
    const off = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        setPending(null);
        setAuthError('');
        setReady(true);
        return;
      }
      // Stay in the loading state until the token and the backend answer arrive.
      setReady(false);
      await checkSession(fbUser);
      if (active) setReady(true);
    });
    return () => { active = false; off(); };
  }, [checkSession]);

  // After OTP: verify the token, read the phone number, then check /users/me.
  // No profile yet means the phone has no account, so the user signs up.
  const resolveToken = useCallback(async (idToken, fallbackPhone = '') => {
    const { phone, profile } = await loadSession(idToken, fallbackPhone);
    if (profile) {
      const full = profile.phone ? profile : { ...profile, phone };
      applyProfile(full);
      return { exists: true, user: full };
    }
    setPending({ token: idToken, phone });
    return { exists: false, user: null };
  }, [applyProfile, loadSession]);

  // Step 5b: create the user in the backend after the profile form.
  const completeRegistration = useCallback(async (payload) => {
    let token = pending?.token;
    if (!token && auth?.currentUser) token = await auth.currentUser.getIdToken();
    if (!token) throw new Error('Your verification expired. Please request a new OTP.');
    const verified = pending?.phone || (await fetchVerifiedPhone(token)) ||
      (auth?.currentUser?.phoneNumber ? cleanPhone(auth.currentUser.phoneNumber) : '');
    const phone = verified;
    // New accounts always sign up as farmers. Buyers and officers are made by the district admin.
    const res = await registerUser(token, { ...payload, role: 'farmer', phone });
    // The backend may send the new user directly, inside `user`, or only a message.
    let profile = null;
    if (res && typeof res === 'object') {
      profile = res.user ?? res.user_data ?? res.data ?? (res.role || res.id ? res : null);
    }
    if (!profile) {
      try {
        profile = await getMe(token);
      } catch {
        profile = null;
      }
    }
    const merged = { ...payload, role: 'farmer', phone, ...(profile || {}) };
    if (!merged.role) merged.role = 'farmer';
    if (!merged.phone) merged.phone = phone;
    applyProfile(merged);
    return merged;
  }, [pending, applyProfile]);

  const logout = useCallback(async () => {
    stopSpeak();
    try {
      if (auth) await signOut(auth);
    } catch {
      // ignore
    }
    setUser(null);
    setPending(null);
  }, []);

  const getToken = useCallback(async (force = false) => {
    if (auth?.currentUser) {
      try {
        return await auth.currentUser.getIdToken(force);
      } catch {
        // fall through to pending token
      }
    }
    return pending?.token || null;
  }, [pending]);

  const setLang = useCallback((next) => {
    if (!next) return;
    setLangState(next);
    localStorage.setItem(LANG_KEY, next);
    if (user && user.language !== next) {
      getToken().then((token) => token && updateMe(token, { language: next })).catch(() => {});
      setUser((u) => (u ? { ...u, language: next } : u));
    }
  }, [user, getToken]);

  const updateUser = useCallback(async (patch) => {
    const token = await getToken();
    if (!token) throw new Error('Not signed in.');
    const profile = await updateMe(token, patch);
    setUser((u) => ({ ...u, ...patch, ...(profile || {}) }));
    return profile;
  }, [getToken]);

  const value = useMemo(
    () => ({
      user,
      ready,
      authError,
      retrySession,
      pending,
      lang,
      setLang,
      isAuthed: Boolean(user),
      resolveToken,
      completeRegistration,
      logout,
      getToken,
      refreshUser,
      updateUser,
      roleHome,
      configured: isFirebaseConfigured,
      clearPending: () => setPending(null),
    }),
    [user, ready, authError, retrySession, pending, lang, setLang, resolveToken, completeRegistration, logout, getToken, refreshUser, updateUser]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export { roleHome, cleanPhone };
