import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import AdvisoryCard from '../components/Advisory.jsx';
import Forecast from '../components/Forecast.jsx';
import {
  SAMPLE_DX, DxVisual, ResidueFate, dxSummary, dxSteps, dxResidueAdvice, dxClean,
} from '../components/Diagnosis.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, SOILS, DEFAULT_LOCATION, villageByName } from '../data.js';
import { getWeather, getTodayPrediction, getAdvisories, listMyDiagnoses, pickLang } from '../api.js';
import { speak, stopSpeak, num, planIrrigation } from '../helpers.js';

function riskKey(level) {
  const v = String(level || '').toLowerCase();
  if (v === 'high') return 'high';
  if (v === 'medium') return 'medium';
  return 'low';
}

export default function Home() {
  const { user, lang, getToken } = useAuth();
  const t = makeT(lang);
  const [bg, setBg] = useState('wheat');
  const [loc, setLoc] = useState(() => {
    const v = user?.village ? villageByName(user.village) : null;
    return v ? { lat: v.lat, lng: v.lng, name: v.name } : { ...DEFAULT_LOCATION };
  });
  const [crop, setCrop] = useState('wheat');
  const [weather, setWeather] = useState(null);
  const [today, setToday] = useState(null);
  const [advisories, setAdvisories] = useState([]);
  const [latest, setLatest] = useState(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    const v = user?.village ? villageByName(user.village) : null;
    if (v) setLoc({ lat: v.lat, lng: v.lng, name: v.name });
  }, [user]);

  useEffect(() => {
    let on = true;
    getWeather(loc.lat, loc.lng).then((w) => on && setWeather(w)).catch(() => {});
    getTodayPrediction(crop, loc.lat, loc.lng).then((d) => on && setToday(d)).catch(() => on && setToday(null));
    return () => { on = false; };
  }, [loc, crop]);

  useEffect(() => {
    let on = true;
    getAdvisories({ latitude: loc.lat, longitude: loc.lng, radius_km: 100 })
      .then((list) => on && setAdvisories(Array.isArray(list) ? list : []))
      .catch(() => {});
    return () => { on = false; };
  }, [loc]);

  useEffect(() => {
    if (!user) {
      setLatest(null);
      return;
    }
    let on = true;
    getToken()
      .then((token) => token && listMyDiagnoses(token, user.id, { limit: 1 }))
      .then((list) => {
        if (on && Array.isArray(list) && list.length) setLatest(list[0]);
      })
      .catch(() => {});
    return () => { on = false; };
  }, [user, getToken]);

  useEffect(() => () => stopSpeak(), []);

  const dx = latest || SAMPLE_DX;
  const isSample = !latest;
  const summary = dxSummary(dx, lang) || '';
  const steps = dxSteps(dx, lang);
  const clean = dxClean(dx);
  const cur = weather?.current_weather;
  const risk = riskKey(today?.risk_level);
  const riskLabel = risk === 'high' ? 'High risk' : risk === 'medium' ? 'Moderate risk' : 'Low risk';

  function toggleSpeak() {
    if (speaking) {
      stopSpeak();
      setSpeaking(false);
      return;
    }
    const text = [summary, ...steps.map((s, i) => `${i + 1}. ${s}`), dxResidueAdvice(dx, lang)].filter(Boolean).join(' ');
    const ok = speak(text, lang, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  }

  // Irrigation planner (local rule + live forecast)
  const [irrForm, setIrrForm] = useState({ crop: 'wheat', soil: 'loam', days: 3, acres: 1 });
  const [irrPlan, setIrrPlan] = useState(null);
  function runIrrigation(e) {
    e.preventDefault();
    setIrrPlan(planIrrigation({ crop: irrForm.crop, soil: irrForm.soil, daysSince: Number(irrForm.days), acres: Number(irrForm.acres) }, weather?.forecast));
  }
  const tipKey = irrPlan ? ({ rain: 'tip_rain', dry: 'tip_dry', late: 'tip_late', normal: 'tip_normal' }[irrPlan.tip] || 'tip_normal') : null;

  return (
    <>
      {/* ---------------- HERO ---------------- */}
      <section className={`hero hero--${bg}`}>
        <div className="hero-shade" />
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <div className="eyebrow eyebrow--light">{t('hero_area')}</div>
            <h1 className="display">{t('hero_title')}</h1>
            <p className="hero-sub">{t('hero_sub')}</p>
            <div className="hero-ctas">
              <Link to="/scan" className="btn btn-amber btn-lg">
                <Icon name="camera" size={18} /> {t('hero_scan_btn')}
              </Link>
              <Link to="/market" className="btn btn-glass btn-lg">
                <Icon name="market" size={18} /> {t('hero_buyers_btn')}
              </Link>
            </div>
          </div>
        </div>
        <div className="hero-bottom">
          <div className="wrap hero-bottom-inner">
            <div className="hero-switch" role="group" aria-label="Background">
              <button type="button" className={bg === 'wheat' ? 'is-active' : ''} onClick={() => setBg('wheat')}>{t('hero_wheat')}</button>
              <button type="button" className={bg === 'leaf' ? 'is-active' : ''} onClick={() => setBg('leaf')}>{t('hero_leaf')}</button>
            </div>
            <div className="hero-weather-line">
              <span>{num(cur?.temperature_2m, 0)}°C</span>
              <i />
              <span>{num(cur?.relative_humidity_2m, 0)}% {t('humidity')}</span>
              <i />
              <span>{num(cur?.wind_speed_10m, 0)} km/h</span>
              <i />
              <span><span className="risk-dot" /> {riskLabel}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- SCAN DEMO ---------------- */}
      <section className="section section--cream" id="latest-scan">
        <div className="wrap">
          <div className="section-top">
            <div>
              <div className="eyebrow">01 · {t('sec_scan')}</div>
              <h2 className="h2">{t('sec_scan_title')}</h2>
            </div>
            <Link to="/scan" className="link-arrow">{t('scan_cta')} <Icon name="arrow" size={16} /></Link>
          </div>

          <div className="home-scan-grid">
            <div className="scan-left">
              <DxVisual dx={dx} t={t} lang={lang} />
              <div className="dx-upload-strip">
                <span className="dx-upload-ico"><Icon name="camera" size={20} /></span>
                <span className="dx-upload-text">
                  <strong>{t('upload_scan_title')}</strong>
                  <small>{t('upload_scan_sub')}</small>
                </span>
                <Link to="/scan" className="btn btn-green">{t('upload_photo')}</Link>
              </div>
            </div>

            <div className="scan-right">
              <section className="card card--cream treatment-card">
                <div className="treatment-head">
                  <div>
                    <h3>{t('step_treatment')}</h3>
                    <small>{[dx?.village || loc.name, 'Advisory · Hindi / Dogri / EN'].filter(Boolean).join(' · ')}</small>
                  </div>
                  <button type="button" className="btn btn-green" onClick={toggleSpeak}>
                    <Icon name={speaking ? 'stop' : 'speaker'} size={16} /> {speaking ? t('stop') : t('listen')}
                  </button>
                </div>
                <ol className="steps">
                  {steps.length ? steps.map((s, i) => {
                    const parts = String(s).split(/\.\s+/);
                    const head = parts.length > 1 ? parts[0] : '';
                    const rest = parts.length > 1 ? parts.slice(1).join('. ') : s;
                    return (
                      <li key={i}>
                        <span>{i + 1}</span>
                        <div>
                          {head ? <strong>{head}</strong> : null}
                          <p>{rest}</p>
                        </div>
                      </li>
                    );
                  }) : <li><span>1</span><div><p>{summary}</p></div></li>}
                </ol>
              </section>

              <ResidueFate dx={dx} t={Object.assign(t, { lang })}>
                <Link to={latest ? `/scan/${latest.id}` : '/scan'} className="btn btn-green">
                  <Icon name="truck" size={17} /> {clean ? t('sell_this_residue') : t('route_buyer_btn')}
                </Link>
              </ResidueFate>
              {isSample ? <div className="source-note source-note--dark" style={{ marginTop: 10 }}>{t('sample_preview')}</div> : null}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- WEATHER ---------------- */}
      <section className="section section--tint" id="weather">
        <div className="wrap">
          <div className="chips filter-chips">
            {CROPS.filter((c) => c.id !== 'weed').map((c) => (
              <button key={c.id} type="button" className={`chip-btn ${crop === c.id ? 'is-active' : ''}`} onClick={() => setCrop(c.id)}>
                {c.name[lang] || c.name.en}
              </button>
            ))}
          </div>
          <Forecast loc={loc} onLocChange={setLoc} crop={crop} lang={lang} />
        </div>
      </section>

      {/* ---------------- IRRIGATION ---------------- */}
      <section className="section section--cream" id="irrigation">
        <div className="wrap">
          <div className="eyebrow">03 · {t('sec_irrigation')}</div>
          <h2 className="h2">{t('irr_title')}</h2>
          <p className="section-sub">{t('irr_sub')}</p>

          <div className="irr-grid">
            <form className="card card--cream irr-form" onSubmit={runIrrigation}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="irr-crop">{t('irr_crop')}</label>
                  <select id="irr-crop" className="input" value={irrForm.crop} onChange={(e) => setIrrForm({ ...irrForm, crop: e.target.value })}>
                    {CROPS.filter((c) => c.id !== 'weed').map((c) => (
                      <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="irr-soil">{t('irr_soil')}</label>
                  <select id="irr-soil" className="input" value={irrForm.soil} onChange={(e) => setIrrForm({ ...irrForm, soil: e.target.value })}>
                    {SOILS.map((s) => <option key={s.id} value={s.id}>{t(s.key)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="irr-days">{t('irr_last')} ({t('irr_days')})</label>
                  <input id="irr-days" className="input" type="number" min="0" max="30" value={irrForm.days} onChange={(e) => setIrrForm({ ...irrForm, days: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor="irr-acre">{t('irr_area')} ({t('acres')})</label>
                  <input id="irr-acre" className="input" type="number" min="0.1" step="0.1" value={irrForm.acres} onChange={(e) => setIrrForm({ ...irrForm, acres: e.target.value })} />
                </div>
              </div>
              <button type="submit" className="btn btn-amber btn-block">
                <Icon name="drop" size={17} /> {t('plan_irrigation')}
              </button>
            </form>

            <div className={`irr-result card ${irrPlan ? 'is-ready' : ''}`}>
              {irrPlan ? (
                <>
                  <div className="eyebrow eyebrow--light">{t('irr_result_title')} · {loc.name}</div>
                  <h3 className="irr-big">{irrPlan.when === 'now' ? t('irr_now') : `${t('irr_wait')} ${irrPlan.days} ${t('irr_days_left')}`}</h3>
                  <div className="irr-metric">
                    <span>{t('irr_amount')}</span>
                    <strong>{irrPlan.m3} m³ <small>· {irrPlan.depthMm} mm</small></strong>
                  </div>
                  <div className="irr-tip"><strong>{t('irr_tip')}:</strong> {t(tipKey)}</div>
                  <div className="irr-basis">{t('irr_basis')}</div>
                </>
              ) : (
                <div className="irr-empty">
                  <Icon name="drop" size={34} />
                  <h3 className="h3">{t('irr_result_title')}</h3>
                  <p>{t('irr_basis')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- ADVISORIES ---------------- */}
      {latest || advisories.length || true ? (
        <section className="section section--scene" id="advisories">
          <div className="page-bg page-bg--officer" />
          <div className="page-bg-shade" />
          <div className="wrap section-inner">
            <div className="section-top">
              <div>
                <div className="eyebrow">04 · {t('sec_audio')}</div>
                <h2 className="h2 h2--light">{t('audio_title')}</h2>
                <p className="section-sub section-sub--light">{t('audio_sub')}</p>
              </div>
            </div>
            {advisories.length ? (
              <div className="grid-2">
                {advisories.slice(0, 4).map((a) => <AdvisoryCard key={a.id} adv={a} lang={lang} showVillage={false} />)}
              </div>
            ) : (
              <div className="empty-box empty-box--dark">{t('no_advisories')}</div>
            )}
          </div>
        </section>
      ) : null}
    </>
  );
}
