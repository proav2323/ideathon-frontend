import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth, isFirebaseConfigured, onAuthStateChanged, signOut } from './firebase.js';
import { verifyPhoneToken, getMe, registerUser, updateMe } from './api.js';
import { stopSpeak } from './helpers.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

const LANG_KEY = 'cc_lang';
const PHONE_KEY = 'cc_phone';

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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(null); // { token, phone } while a new user fills the profile
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || 'en');

  const savePhone = useCallback((phone) => {
    const p = cleanPhone(phone);
    if (p) {
      localStorage.setItem(PHONE_KEY, p);
      return p;
    }
    return '';
  }, []);

  const applyProfile = useCallback((profile) => {
    setUser(profile);
    setPending(null);
    if (profile?.phone) savePhone(profile.phone);
    if (!localStorage.getItem(LANG_KEY) && profile?.language) setLangState(profile.language);
  }, [savePhone]);

  const refreshUser = useCallback(async () => {
    if (!auth?.currentUser) return null;
    const token = await auth.currentUser.getIdToken(true);
    const profile = await getMe(token);
    applyProfile(profile);
    return profile;
  }, [applyProfile]);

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
        setReady(true);
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        const res = await verifyPhoneToken(token);
        if (!active) return;
        if (res.exists) {
          let profile = res.user;
          if (!profile) profile = await getMe(token);
          applyProfile(profile);
          if (profile?.phone || fbUser.phoneNumber) savePhone(profile?.phone || fbUser.phoneNumber);
        } else {
          const phone = fbUser.phoneNumber || localStorage.getItem(PHONE_KEY) || '';
          setPending({ token, phone: savePhone(phone) });
        }
      } catch (err) {
        console.warn('Session check failed:', err.message);
      } finally {
        if (active) setReady(true);
      }
    });
    return () => { active = false; off(); };
  }, [applyProfile, savePhone]);

  // Step 3 + 4: send the Firebase token to the backend and check the user.
  const resolveToken = useCallback(async (idToken, phone) => {
    const res = await verifyPhoneToken(idToken);
    if (res.exists) {
      let profile = res.user;
      if (!profile) profile = await getMe(idToken);
      applyProfile(profile);
      if (phone) savePhone(phone);
      return { exists: true, user: profile };
    }
    const p = savePhone(phone || '');
    setPending({ token: idToken, phone: p });
    return { exists: false, user: null };
  }, [applyProfile, savePhone]);

  // Step 5b: create the user in the backend after the profile form.
  const completeRegistration = useCallback(async (payload) => {
    let token = pending?.token;
    if (!token && auth?.currentUser) token = await auth.currentUser.getIdToken();
    if (!token) throw new Error('Your verification expired. Please request a new OTP.');
    const phone = pending?.phone || (auth?.currentUser?.phoneNumber ? cleanPhone(auth.currentUser.phoneNumber) : '');
    const res = await registerUser(token, { ...payload, phone });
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
    const merged = { ...payload, phone, ...(profile || {}) };
    if (!merged.role) merged.role = payload.role || 'farmer';
    if (!merged.phone) merged.phone = phone;
    applyProfile(merged);
    if (phone) savePhone(phone);
    return merged;
  }, [pending, applyProfile, savePhone]);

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
    [user, ready, pending, lang, setLang, resolveToken, completeRegistration, logout, getToken, refreshUser, updateUser]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export { roleHome, cleanPhone };
