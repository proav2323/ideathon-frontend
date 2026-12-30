import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Scene from '../components/Scene.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth, roleHome, formatPhone } from '../auth.jsx';
import { LANGS, makeT } from '../i18n.js';
import { VILLAGES } from '../data.js';

const ROLES = [
  { id: 'farmer', icon: 'leaf', titleKey: 'role_farmer', descKey: 'role_farmer_desc', homeKey: 'role_farmer_home' },
  { id: 'buyer', icon: 'market', titleKey: 'role_buyer', descKey: 'role_buyer_desc', homeKey: 'role_buyer_home' },
  { id: 'officer', icon: 'shield', titleKey: 'role_officer', descKey: 'role_officer_desc', homeKey: 'role_officer_home' },
];

export default function Register() {
  const { lang, setLang, user, ready, pending, completeRegistration, clearPending, logout } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [role, setRole] = useState('farmer');
  const [language, setLanguage] = useState(lang || 'en');
  const [village, setVillage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const regions = useMemo(() => {
    const map = new Map();
    VILLAGES.forEach((v) => {
      if (!map.has(v.region)) map.set(v.region, []);
      map.get(v.region).push(v);
    });
    return [...map.entries()];
  }, []);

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
        role,
        language,
        village: village || null,
      });
      navigate(roleHome(profile?.role || role), { replace: true });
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
      <Scene variant="field" />
      <header className="auth-top">
        <Link to="/" className="brand brand-name">CropCycle AI</Link>
        <span className="auth-status"><span className="status-dot is-ok" /> Firebase Phone Auth</span>
      </header>

      <div className="auth-center auth-center--top">
        <form className="auth-card auth-card--wide" onSubmit={submit}>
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

          <div className="field-label">{t('select_role')}</div>
          <div className="role-list" role="radiogroup">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={role === r.id}
                className={`role-option ${role === r.id ? 'is-active' : ''}`}
                onClick={() => setRole(r.id)}
              >
                <span className="role-icon"><Icon name={r.icon} size={19} /></span>
                <span className="role-text">
                  <strong>{t(r.titleKey)}</strong>
                  <small>{t(r.descKey)}</small>
                </span>
                <span className="role-home">{t(r.homeKey)}</span>
              </button>
            ))}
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

          <label className="field-label" htmlFor="reg-village">{t('village_optional')}</label>
          <select id="reg-village" className="input" value={village} onChange={(e) => setVillage(e.target.value)}>
            <option value="">—</option>
            {regions.map(([region, list]) => (
              <optgroup key={region} label={region}>
                {list.map((v) => (
                  <option key={v.id} value={v.name}>{v.name}</option>
                ))}
              </optgroup>
            ))}
          </select>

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
