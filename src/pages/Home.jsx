import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Scene from '../components/Scene.jsx';
import Icon from '../components/Icon.jsx';
import AdvisoryCard from '../components/Advisory.jsx';
import {
  SAMPLE_DX, DxVisual, ResidueFate, dxSummary, dxSteps, dxResidueAdvice, dxClean,
} from '../components/Diagnosis.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, SOILS, DEFAULT_LOCATION, villageByName, buyerTypeLabel } from '../data.js';
import {
  getWeather, getPredictions, getTodayPrediction, nearbyBuyers, listBuyers,
  getOfficerStats, getClusters, getOutbreaks, normalizeClusters, getAdvisories, listDiagnoses, pickLang,
} from '../api.js';
import { speak, stopSpeak, inr, num, planIrrigation, formatDateShort, severityKey } from '../helpers.js';

function riskKey(level) {
  const v = String(level || '').toLowerCase();
  if (v === 'high') return 'high';
  if (v === 'medium') return 'medium';
  return 'low';
}

function forecastIcon(day) {
  if ((day.precipitation_sum || 0) >= 1) return 'rain';
  if ((day.relative_humidity_2m_mean || 0) >= 70) return 'cloud';
  return 'sun';
}

export default function Home() {
  const { user, lang, getToken } = useAuth();
  const t = makeT(lang);

  const loc = useMemo(() => {
    const v = user?.village ? villageByName(user.village) : null;
    if (v) return { lat: v.lat, lng: v.lng, name: v.name };
    return { ...DEFAULT_LOCATION };
  }, [user]);

  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [preds, setPreds] = useState([]);
  const [today, setToday] = useState(null);
  const [crop, setCrop] = useState('wheat');
  const [buyers, setBuyers] = useState([]);
  const [buyersLoaded, setBuyersLoaded] = useState(false);
  const [stats, setStats] = useState(null);
  const [clusters, setClusters] = useState([]);
  const [advisories, setAdvisories] = useState([]);
  const [latest, setLatest] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopSpeak();
    };
  }, []);

  useEffect(() => {
    let on = true;
    setWeatherLoading(true);
    getWeather(loc.lat, loc.lng)
      .then((w) => on && setWeather(w))
      .catch(() => {})
      .finally(() => on && setWeatherLoading(false));
    return () => { on = false; };
  }, [loc]);

  useEffect(() => {
    let on = true;
    const pc = crop === 'weed' ? 'maize' : crop;
    getPredictions(pc, loc.lat, loc.lng)
      .then((v) => on && setPreds(Array.isArray(v) ? v : []))
      .catch(() => on && setPreds([]));
    getTodayPrediction(pc, loc.lat, loc.lng)
      .then((v) => on && setToday(v))
      .catch(() => on && setToday(null));
    return () => { on = false; };
  }, [crop, loc]);

  useEffect(() => {
    let on = true;
    nearbyBuyers({ latitude: loc.lat, longitude: loc.lng, radius_km: 80 })
      .then((list) => on && setBuyers(Array.isArray(list) ? list : []))
      .catch(() => listBuyers().then((list) => on && setBuyers(Array.isArray(list) ? list : [])).catch(() => {}))
      .finally(() => on && setBuyersLoaded(true));
    return () => { on = false; };
  }, [loc]);

  useEffect(() => {
    let on = true;
    Promise.allSettled([getOfficerStats(), getClusters({ days: 30 }), getOutbreaks({ days: 30 })]).then(([st, cl, ob]) => {
      if (!on) return;
      if (st.status === 'fulfilled') setStats(st.value);
      setClusters(normalizeClusters(cl.status === 'fulfilled' ? cl.value : null, ob.status === 'fulfilled' ? ob.value : null));
    });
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
      .then((token) => token && listDiagnoses(token, { limit: 1 }))
      .then((list) => {
        if (!on) return;
        if (Array.isArray(list) && list.length) setLatest(list[0]);
      })
      .catch(() => {});
    return () => { on = false; };
  }, [user, getToken]);

  const dx = latest || SAMPLE_DX;
  const isSample = !latest;
  const summary = dxSummary(dx, lang) || '';
  const steps = dxSteps(dx, lang);
  const residueAdvice = dxResidueAdvice(dx, lang);
  const clean = dxClean(dx);

  function toggleSpeak() {
    if (speaking) {
      stopSpeak();
      setSpeaking(false);
      return;
    }
    const text = [summary, ...steps.map((s, i) => `${i + 1}. ${s}`), residueAdvice].filter(Boolean).join(' ');
    const ok = speak(text, lang, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  }

  const cur = weather?.current_weather;
  const risk = riskKey(today?.risk_level || preds[0]?.risk_level);
  const riskLabel = risk === 'high' ? t('risk_high') : risk === 'medium' ? t('risk_medium') : t('risk_low');

  // Irrigation planner (local rule + live forecast)
  const [irrForm, setIrrForm] = useState({ crop: 'wheat', soil: 'loam', days: 3, acres: 1 });
  const [irrPlan, setIrrPlan] = useState(null);
  function runIrrigation(e) {
    e.preventDefault();
    setIrrPlan(planIrrigation({ crop: irrForm.crop, soil: irrForm.soil, daysSince: Number(irrForm.days), acres: Number(irrForm.acres) }, weather?.forecast));
  }
  const tipKey = irrPlan ? ({ rain: 'tip_rain', dry: 'tip_dry', late: 'tip_late', normal: 'tip_normal' }[irrPlan.tip] || 'tip_normal') : null;

  const forecastDays = weather?.forecast
    ? weather.forecast.time.slice(0, 5).map((d, i) => ({
        date: d,
        max: weather.forecast.temperature_2m_max?.[i],
        min: weather.forecast.temperature_2m_min?.[i],
        rain: weather.forecast.precipitation_sum?.[i],
        hum: weather.forecast.relative_humidity_2m_mean?.[i],
      }))
    : [];

  const locale = lang === 'pa' ? 'pa-IN' : lang === 'hi' || lang === 'do' ? 'hi-IN' : 'en-IN';
  const dayName = (d) => {
    try {
      return new Date(`${d}T00:00:00`).toLocaleDateString(locale, { weekday: 'short' });
    } catch {
      return d;
    }
  };
  const dayDate = (d) => {
    try {
      return new Date(`${d}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
    } catch {
      return d;
    }
  };

  const topBuyers = buyers.slice(0, 3);
  const mapClusters = clusters.slice(0, 5);

  return (
    <>
      {/* ---------------- HERO ---------------- */}
      <section className="hero">
        <Scene variant="field" />
        <div className="hero-shade" />
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <div className="eyebrow eyebrow--light">{t('hero_eyebrow')}</div>
            <h1 className="display">{t('hero_title')}</h1>
            <p className="hero-sub">{t('hero_sub')}</p>
            <div className="hero-ctas">
              <Link to="/scan" className="btn btn-amber btn-lg">
                <Icon name="camera" size={19} /> {t('scan_cta')}
              </Link>
              <Link to="/market" className="btn btn-glass btn-lg">
                {t('hero_market_cta')} <Icon name="arrow" size={17} />
              </Link>
            </div>
          </div>

          <aside className="glass hero-weather">
            <div className="glass-eyebrow">{t('today_field')} · {loc.name}</div>
            {weatherLoading ? (
              <div className="hero-temp">…</div>
            ) : (
              <>
                <div className="hero-temp"><Icon name="sun" size={26} /> {num(cur?.temperature_2m, 1)}°C</div>
                <div className="hero-metrics">
                  <div><span>{t('humidity')}</span><strong>{num(cur?.relative_humidity_2m, 0)}%</strong></div>
                  <div><span>{t('wind')}</span><strong>{num(cur?.wind_speed_10m, 1)} km/h</strong></div>
                  <div><span>{t('rain')}</span><strong>{num(cur?.precipitation, 1)} mm</strong></div>
                </div>
              </>
            )}
            <div className={`risk-row risk-${risk}`}>
              <span className="risk-dot" />
              <span>{t('fungal_risk')}: <strong>{riskLabel}</strong></span>
            </div>
            {today?.disease ? <div className="hero-weather-note">{today.disease}</div> : null}
          </aside>
        </div>
      </section>

      {/* ---------------- LATEST SCAN ---------------- */}
      <section className="section section--cream" id="latest-scan">
        <div className="wrap">
          <div className="section-top">
            <div>
              <div className="eyebrow">01 · {t('sec_scan')}</div>
              <h2 className="h2">{t('sec_scan_title')}</h2>
            </div>
            <Link to="/scan" className="link-arrow">{t('scan_cta')} <Icon name="arrow" size={16} /></Link>
          </div>

          <div className="dx-layout card card--cream">
            <DxVisual dx={dx} t={t} lang={lang} />
            <div className="dx-copy">
              <div className="tag-row">
                <span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>
                  {isSample ? t('sample_preview') : t('disease_detected')}
                </span>
                {!isSample && latest?.created_at ? <span className="meta">{formatDateShort(latest.created_at, lang)}</span> : null}
              </div>
              <p className="dx-summary">{summary}</p>
              <h3 className="h3">{t('treatment_title')}</h3>
              <ol className="steps">
                {steps.map((s, i) => (
                  <li key={i}><span>{i + 1}</span><p>{s}</p></li>
                ))}
              </ol>
              <ResidueFate dx={dx} t={t} />
              <div className="btn-row">
                <button type="button" className={`btn ${speaking ? 'btn-amber' : 'btn-dark'}`} onClick={toggleSpeak}>
                  <Icon name={speaking ? 'stop' : 'mic'} size={17} /> {speaking ? t('stop') : t('listen')}
                </button>
                <Link to={latest ? `/scan/${latest.id}` : '/scan'} className="btn btn-outline-dark">
                  {t('open_full')} <Icon name="arrow" size={16} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- BUYERS + OUTBREAKS ---------------- */}
      <section className="section section--scene">
        <Scene variant="valley" />
        <div className="hero-shade" />
        <div className="wrap section-inner">
          <div className="section-top">
            <div>
              <div className="eyebrow eyebrow--light">02 · {t('sec_buyers')}</div>
              <h2 className="h2 h2--light">{t('sec_buyers_title')}</h2>
              <p className="section-sub section-sub--light">{t('sec_buyers_sub')}</p>
            </div>
            <Link to="/market" className="btn btn-amber btn-sm">{t('view_market')} <Icon name="arrow" size={15} /></Link>
          </div>

          {topBuyers.length ? (
            <div className="grid-3">
              {topBuyers.map((b) => (
                <article key={b.id} className="buyer-brief card card--cream">
                  <div className="buyer-brief-top">
                    <span className="pill pill--ghost">{buyerTypeLabel(b.buyer_type)}</span>
                    {b.distance_km != null ? <span className="meta">{num(b.distance_km, 1)} {t('km_away')}</span> : null}
                  </div>
                  <h3 className="h3">{b.name}</h3>
                  <div className="buyer-brief-meta">
                    {b.required_crop ? <span>{t('required')}: {CROP_NAME(b.required_crop, lang)}</span> : null}
                    {b.address ? <span>{b.address}</span> : null}
                  </div>
                  <div className="buyer-brief-price">
                    <strong>{inr((Number(b.price_per_kg) || 0) * 100)}<small>{t('per_qtl')}</small></strong>
                    <span className={`pill ${b.accepts_contaminated ? 'pill--amber' : 'pill--green'}`}>
                      {b.accepts_contaminated ? t('accepts_contam') : t('clean_only')}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="glass empty-card">
              <Icon name="market" size={26} />
              <p>{t('no_buyers')}</p>
              <Link to="/buyer?tab=profile" className="btn btn-amber btn-sm">{t('complete_profile')}</Link>
            </div>
          )}

          <div className="section-top section-top--spaced">
            <div>
              <div className="eyebrow eyebrow--light">03 · {t('sec_outbreaks')}</div>
              <h2 className="h2 h2--light">{t('sec_outbreaks_title')}</h2>
              <p className="section-sub section-sub--light">{t('sec_outbreaks_sub')}</p>
            </div>
            <Link to="/outbreak-map" className="btn btn-glass btn-sm">{t('open_officer')} <Icon name="arrow" size={15} /></Link>
          </div>

          <div className="outbreak-preview">
            <div className="map-card card card--cream">
              <div className="mini-map">
                <svg viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
                  <rect width="400" height="220" fill="#dfe6d8" />
                  <path d="M0 150 C 90 110, 170 170, 260 130 S 360 120, 400 140 L400 220 L0 220 Z" fill="#b9c9ad" />
                  <path d="M0 90 C 80 60, 160 110, 250 70 S 350 70, 400 90" stroke="#8ea7a0" strokeWidth="10" fill="none" opacity="0.7" />
                  <path d="M0 175 C 110 150, 190 195, 300 160 S 380 165, 400 172" stroke="#e7d9b8" strokeWidth="6" fill="none" />
                  {mapClusters.map((c, i) => {
                    const x = 40 + ((i * 83 + 31) % 320);
                    const y = 50 + ((i * 53 + 17) % 130);
                    const high = c.severity === 'high';
                    return (
                      <g key={c.id}>
                        <circle cx={x} cy={y} r={8 + Math.min(c.cases, 20)} fill={high ? '#e05a4a' : '#e3a43b'} opacity="0.28" />
                        <circle cx={x} cy={y} r={4 + Math.min(c.cases, 10) / 2} fill={high ? '#c0392b' : '#c58a24'} />
                      </g>
                    );
                  })}
                </svg>
                {!mapClusters.length && <div className="map-empty-note">{t('map_empty')}</div>}
                <div className="map-legend">
                  <span><i className="dot dot--high" /> {t('legend_high')}</span>
                  <span><i className="dot dot--medium" /> {t('legend_medium')}</span>
                  <span><i className="dot dot--low" /> {t('legend_low')}</span>
                </div>
              </div>
            </div>

            <div className="stat-grid">
              <div className="stat-tile">
                <span className="stat-label">{t('village_clusters')}</span>
                <strong className="stat-value">{stats?.affected_villages?.length ?? clusters.length ?? 0}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">{t('scans_total')}</span>
                <strong className="stat-value">{stats?.total_scans ?? 0}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">{t('farms_total')}</span>
                <strong className="stat-value">{stats?.total_farms ?? 0}</strong>
              </div>
              <div className="stat-tile">
                <span className="stat-label">{t('stat_invasive')}</span>
                <strong className="stat-value">{stats?.invasive_alerts ?? 0}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- WEATHER ---------------- */}
      <section className="section section--cream" id="weather">
        <div className="wrap">
          <div className="section-top">
            <div>
              <div className="eyebrow">04 · {t('sec_weather')}</div>
              <h2 className="h2">{t('sec_weather_title')}</h2>
              <p className="section-sub">{t('sec_weather_sub')}</p>
            </div>
          </div>

          <div className="chips filter-chips">
            {CROPS.filter((c) => c.id !== 'weed').map((c) => (
              <button key={c.id} type="button" className={`chip-btn ${crop === c.id ? 'is-active' : ''}`} onClick={() => setCrop(c.id)}>
                {c.name[lang] || c.name.en}
              </button>
            ))}
          </div>

          <div className={`risk-banner risk-${risk}`}>
            <span className="risk-banner-dot" />
            <div>
              <strong>{t('fungal_risk')}: {riskLabel}{today?.disease ? ` · ${today.disease}` : ''}</strong>
              <p>
                {today?.reasons?.length
                  ? today.reasons.join(' · ')
                  : risk === 'high'
                    ? 'High humidity and mild temperature. Check your leaves today.'
                    : 'Weather is not favourable for fungal spread today.'}
              </p>
            </div>
          </div>

          {weatherLoading ? (
            <div className="forecast-grid">
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="forecast-card skeleton" />)}
            </div>
          ) : forecastDays.length ? (
            <div className="forecast-grid">
              {forecastDays.map((d, i) => {
                const base = preds.find((x) => x.date === d.date);
                const p = i === 0 && today ? { ...base, risk_level: today.risk_level, risk_score: today.risk_score } : base;
                const lvl = riskKey(p?.risk_level);
                return (
                  <article key={d.date} className={`forecast-card forecast-card--${lvl}`}>
                    <div className="fc-top">
                      <div>
                        <div className="fc-day">{i === 0 ? t('today') : dayName(d.date)}</div>
                        <div className="fc-date">{dayDate(d.date)}</div>
                      </div>
                      <span className="fc-icon"><Icon name={forecastIcon(d)} size={24} /></span>
                    </div>
                    <div className="fc-temp">{num(d.max, 0)}° <small>/ {num(d.min, 0)}°</small></div>
                    <div className="fc-metrics">
                      <span><Icon name="drop" size={13} /> {num(d.hum, 0)}% {t('humidity')}</span>
                      <span><Icon name="rain" size={13} /> {num(d.rain, 1)} mm</span>
                    </div>
                    <div className="fc-risk">
                      <span className={`pill pill--${lvl === 'high' ? 'red' : lvl === 'medium' ? 'amber' : 'green'}`}>
                        {lvl === 'high' ? t('risk_high') : lvl === 'medium' ? t('risk_medium') : t('risk_low')}
                      </span>
                      {p?.risk_score != null ? <span className="meta">{p.risk_score}%</span> : null}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-box">{t('no_weather')}</div>
          )}
          <div className="source-note">{t('weather_source')}</div>
        </div>
      </section>

      {/* ---------------- IRRIGATION ---------------- */}
      <section className="section section--tint" id="irrigation">
        <div className="wrap">
          <div className="eyebrow">05 · {t('sec_irrigation')}</div>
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

      {/* ---------------- AUDIO ADVISORIES ---------------- */}
      <section className="section section--cream" id="advisories">
        <div className="wrap">
          <div className="section-top">
            <div>
              <div className="eyebrow">06 · {t('sec_audio')}</div>
              <h2 className="h2">{t('audio_title')}</h2>
              <p className="section-sub">{t('audio_sub')}</p>
            </div>
          </div>
          {advisories.length ? (
            <div className="grid-3">
              {advisories.slice(0, 6).map((a) => <AdvisoryCard key={a.id} adv={a} lang={lang} />)}
            </div>
          ) : (
            <div className="empty-box">{t('no_advisories')}</div>
          )}
        </div>
      </section>
    </>
  );
}
