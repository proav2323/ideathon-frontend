import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Scene from '../components/Scene.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth, roleHome } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { auth, isFirebaseConfigured, RecaptchaVerifier, signInWithPhoneNumber } from '../firebase.js';

function firebaseError(err, t) {
  const code = err?.code || '';
  if (code.includes('invalid-phone')) return t('phone_invalid');
  if (code.includes('invalid-verification-code') || code.includes('code-expired')) return t('otp_invalid');
  if (code.includes('too-many-requests') || code.includes('quota-exceeded')) return 'Too many attempts. Please try again later.';
  if (code.includes('captcha')) return 'Security check failed. Reload the page and try again.';
  if (code.includes('operation-not-allowed')) return 'Phone sign-in is not enabled in Firebase. Enable it in Authentication > Sign-in method.';
  if (code.includes('unauthorized-domain')) return 'This domain is not allowed in Firebase Auth. Add it under Authentication > Settings > Authorized domains.';
  if (code.includes('network')) return t('offline');
  return err?.message || 'Something went wrong. Please try again.';
}

export default function Login() {
  const { lang, user, pending, resolveToken, configured, ready } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const confirmationRef = useRef(null);
  const verifierRef = useRef(null);
  const phoneRef = useRef('');

  useEffect(() => () => {
    try {
      verifierRef.current?.clear();
    } catch {
      // ignore
    }
  }, []);

  if (!ready) {
    return (
      <div className="page-loader">
        <span className="spinner" /> Loading...
      </div>
    );
  }
  if (user) return <Navigate to={roleHome(user.role)} replace />;

  function getVerifier() {
    if (!verifierRef.current) {
      verifierRef.current = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' });
    }
    return verifierRef.current;
  }

  function resetVerifier() {
    try {
      verifierRef.current?.clear();
    } catch {
      // ignore
    }
    verifierRef.current = null;
  }

  async function sendOtp(e) {
    if (e) e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
      setError(t('phone_invalid'));
      return;
    }
    if (!isFirebaseConfigured || !auth) {
      setError(t('fb_missing_title'));
      return;
    }
    setBusy(true);
    try {
      const e164 = `+91${digits}`;
      const verifier = getVerifier();
      const confirmation = await signInWithPhoneNumber(auth, e164, verifier);
      confirmationRef.current = confirmation;
      phoneRef.current = e164;
      setStep('otp');
      setOtp('');
    } catch (err) {
      resetVerifier();
      setError(firebaseError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e) {
    if (e) e.preventDefault();
    setError('');
    const code = otp.replace(/\D/g, '');
    if (code.length !== 6) {
      setError(t('otp_invalid'));
      return;
    }
    setBusy(true);
    try {
      const cred = await confirmationRef.current.confirm(code);
      const token = await cred.user.getIdToken();
      const res = await resolveToken(token, cred.user.phoneNumber || phoneRef.current);
      if (res.exists) {
        const from = location.state?.from;
        const home = roleHome(res.user?.role);
        navigate(from && from !== '/login' ? from : home, { replace: true });
      } else {
        navigate('/register', { replace: true });
      }
    } catch (err) {
      setError(firebaseError(err, t));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    resetVerifier();
    confirmationRef.current = null;
    setStep('phone');
    setOtp('');
    setError('');
  }

  return (
    <div className="auth-page">
      <Scene variant="field" />
      <header className="auth-top">
        <Link to="/" className="brand brand-name">CropCycle AI</Link>
        <span className="auth-status">
          <span className={`status-dot ${configured ? 'is-ok' : 'is-off'}`} />
          {configured ? t('login_status') : 'Firebase set up needed'}
        </span>
      </header>

      <div className="auth-center">
        {step === 'phone' ? (
          <form className="auth-card" onSubmit={sendOtp}>
            <div className="eyebrow">{t('login_eyebrow')}</div>
            <h1 className="auth-title">{t('login_title')}</h1>
            <p className="auth-sub">{t('login_sub')}</p>

            <label className="field-label" htmlFor="phone">{t('mobile_label')}</label>
            <div className="phone-row">
              <span className="dial-code">+91</span>
              <input
                id="phone"
                className="input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                placeholder={t('phone_placeholder')}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
            </div>

            {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}

            <button type="submit" className="btn btn-amber btn-block btn-lg" disabled={busy || !configured}>
              <Icon name="phone" size={18} /> {busy ? t('sending_otp') : t('send_otp')}
            </button>

            {!configured ? (
              <div className="auth-note auth-note--warn">
                <strong>{t('fb_missing_title')}.</strong> {t('fb_missing_body')}
              </div>
            ) : (
              <div className="auth-note">
                <strong>Secure sign in:</strong> Firebase sends a one-time code to your phone. Your number is used only to verify you and load your CropCycle AI account.
              </div>
            )}
            {pending && (
              <button type="button" className="link-btn" onClick={() => navigate('/register')}>
                {t('register_title')} →
              </button>
            )}
          </form>
        ) : (
          <form className="auth-card" onSubmit={verifyOtp}>
            <div className="eyebrow">{t('otp_eyebrow')}</div>
            <h1 className="auth-title">{t('otp_title')}</h1>
            <p className="auth-sub">{t('otp_sub')} <strong>+91 {phone.replace(/\D/g, '')}</strong></p>

            <label className="field-label" htmlFor="otp">{t('otp_title')}</label>
            <input
              id="otp"
              className="input otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="••••••"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              autoFocus
            />

            {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}

            <button type="submit" className="btn btn-amber btn-block btn-lg" disabled={busy}>
              <Icon name="check" size={18} /> {busy ? t('verifying') : t('verify_btn')}
            </button>

            <div className="auth-links">
              <button type="button" className="link-btn" onClick={resend}>{t('resend_otp')}</button>
              <button type="button" className="link-btn" onClick={() => { setStep('phone'); setOtp(''); setError(''); resetVerifier(); }}>
                {t('change_number')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
