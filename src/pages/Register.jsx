import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAuth, roleHome, formatPhone } from '../auth.jsx';
import { LANGS, makeT } from '../i18n.js';

// New sign-ups are always farmer accounts. Buyers and officers are made by the district admin.
const SIGNUP_ROLE = 'farmer';
const SIGNUP_NOTE =
  'New accounts are registered as Farmer accounts by default. Officer and Residue Buyer accounts are created by your district administrator.';

export default function Register() {
  const { lang, setLang, user, ready, pending, completeRegistration, clearPending, logout, configured } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [language, setLanguage] = useState(lang || 'en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!ready) {
    return (
      <div className="page-loader">
        <span className="spinner" /> Loading...
      </div>
    );
  }
  if (user) return <Navigate to={roleHome(user.role)} replace />;
  if (!pending) return <Navigate to="/login" replace />;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError(t('name_required'));
      return;
    }
    setBusy(true);
    try {
      setLang(language);
      const profile = await completeRegistration({
        name: name.trim(),
        role: SIGNUP_ROLE,
        language,
        village: null,
      });
      navigate(roleHome(profile?.role || SIGNUP_ROLE), { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not create the account. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function useDifferentNumber() {
    clearPending();
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="auth-page">
      <header className="auth-top">
        <Link to="/" className="brand brand-name">CropCycle AI</Link>
        <span className="auth-status">
          <span className={`status-dot ${configured ? 'is-ok' : 'is-off'}`} />
          {configured ? t('login_status') : 'Firebase set up needed'}
        </span>
      </header>

      <div className="auth-center">
        <form className="auth-card" onSubmit={submit}>
          <div className="eyebrow">{t('register_eyebrow')}</div>
          <h1 className="auth-title">{t('register_title')}</h1>
          <p className="auth-sub">
            {t('verified_number')}: <strong>{formatPhone(pending.phone || '')}</strong>
          </p>

          <label className="field-label" htmlFor="reg-name">{t('full_name')}</label>
          <input
            id="reg-name"
            className="input"
            type="text"
            placeholder={t('name_placeholder')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            autoFocus
          />

          <div className="auth-note auth-note--ok" role="note" style={{ marginTop: 14 }}>
            <strong>{SIGNUP_NOTE}</strong>
          </div>

          <div className="field-label">{t('pref_lang')}</div>
          <div className="lang-grid">
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                className={`lang-choice ${language === l.code ? 'is-active' : ''}`}
                onClick={() => { setLanguage(l.code); setLang(l.code); }}
              >
                {l.label}
              </button>
            ))}
          </div>

          {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}

          <button type="submit" className="btn btn-amber btn-block btn-lg" disabled={busy}>
            {busy ? t('creating') : t('create_account')}
          </button>
          <button type="button" className="link-btn center" onClick={useDifferentNumber}>
            {t('different_number')}
          </button>
        </form>
      </div>
    </div>
  );
}
