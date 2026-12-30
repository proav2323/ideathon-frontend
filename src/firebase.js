// Firebase phone authentication. Keys come from .env (VITE_FIREBASE_*).
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  onAuthStateChanged,
  signOut,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';

const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);

let app = null;
let auth = null;
if (isFirebaseConfigured) {
  try {
    app = initializeApp(cfg);
    auth = getAuth(app);
    auth.languageCode = 'en';
    setPersistence(auth, browserLocalPersistence).catch(() => {});
  } catch (err) {
    console.error('Firebase init failed', err);
    auth = null;
  }
}

export { auth };
export { RecaptchaVerifier, signInWithPhoneNumber, onAuthStateChanged, signOut };
