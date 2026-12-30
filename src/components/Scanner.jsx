import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import Scene from './Scene.jsx';
import {
  SAMPLE_DX, DxVisual, ResidueFate, dxSummary, dxSteps, dxResidueAdvice, dxClean, dxOutlets,
} from './Diagnosis.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, VILLAGES, villageByName, DEFAULT_LOCATION } from '../data.js';
import {
  uploadDiagnosis, getDiagnosis, listDiagnoses, getMyFarms, addFarm, createResidue,
  getPredictions, mediaUrl, riskLevel,
} from '../api.js';
import { shrinkPhoto, speak, stopSpeak, formatDateShort, num, severityKey } from '../helpers.js';

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export default function Scanner({ id, embedded = false }) {
  const { user, lang, getToken } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const location = useLocation();

  const [crop, setCrop] = useState('wheat');
  const [village, setVillage] = useState(user?.village || '');
  const [gps, setGps] = useState(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [dx, setDx] = useState(null);
  const [dxPreview, setDxPreview] = useState(location.state?.preview || null);
  const [history, setHistory] = useState([]);
  const [farms, setFarms] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadingDx, setLoadingDx] = useState(false);
  const [error, setError] = useState('');
  const [qty, setQty] = useState(20);
  const [availDate, setAvailDate] = useState(isoDate(7));
  const [routing, setRouting] = useState(false);
  const [notice, setNotice] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [preds, setPreds] = useState([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopSpeak();
    };
  }, []);

  // Load a diagnosis from the route (/scan/:id)
  useEffect(() => {
    setError('');
    if (!id) {
      setDx(null);
      return;
    }
    let on = true;
    setLoadingDx(true);
    getDiagnosis(id)
      .then((d) => {
        if (!on) return;
        setDx(d);
        if (d?.crop_type) {
          const match = CROPS.find((c) => c.id === String(d.crop_type).toLowerCase());
          if (match) setCrop(match.id);
        }
        if (d?.village) setVillage(d.village);
      })
      .catch((e) => on && setError(e.message || 'Could not load the scan.'))
      .finally(() => on && setLoadingDx(false));
    return () => { on = false; };
  }, [id]);

  // Load recent scans + farms for signed-in users
  const loadUserData = useRef(0);
  useEffect(() => {
    if (!user) {
      setHistory([]);
      setFarms([]);
      return;
    }
    let on = true;
    const ticket = ++loadUserData.current;
    getToken()
      .then((token) => {
        if (!token) return null;
        return Promise.allSettled([listDiagnoses(token, { limit: 8 }), getMyFarms(token)]);
      })
      .then((res) => {
        if (!on || !res || ticket !== loadUserData.current) return;
        if (res[0].status === 'fulfilled' && Array.isArray(res[0].value)) setHistory(res[0].value);
        if (res[1].status === 'fulfilled' && Array.isArray(res[1].value)) setFarms(res[1].value);
      });
    return () => { on = false; };
  }, [user, getToken]);

  const coords = useMemo(() => {
    if (gps) return gps;
    const v = village ? villageByName(village) : null;
    if (v) return { lat: v.lat, lng: v.lng };
    return { lat: DEFAULT_LOCATION.lat, lng: DEFAULT_LOCATION.lng };
  }, [gps, village]);

  // Short 5-day spore forecast for the current crop
  useEffect(() => {
    let on = true;
    const pc = crop === 'weed' ? 'maize' : crop;
    getPredictions(pc, coords.lat, coords.lng)
      .then((list) => on && setPreds(Array.isArray(list) ? list.slice(0, 5) : []))
      .catch(() => on && setPreds([]));
    return () => { on = false; };
  }, [crop, coords.lat, coords.lng]);

  async function onPick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    setError('');
    try {
      const res = await shrinkPhoto(f, 1024, 0.86);
      setFile(res.file);
      setPreview(res.preview);
    } catch {
      setError('Could not read that image. Try another photo.');
    }
  }

  function useGps() {
    if (!navigator.geolocation) {
      setError(t('gps_fail'));
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({ lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) });
        setGpsBusy(false);
      },
      () => {
        setGpsBusy(false);
        setError(t('gps_fail'));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function ensureFarm(token) {
    if (farms[0]?.id) return farms[0].id;
    const farm = await addFarm(token, {
      name: `${village || 'My farm'} plot 1`,
      village: village || null,
      crop_type: crop === 'weed' ? 'maize' : crop,
      area: 1,
      latitude: coords.lat,
      longitude: coords.lng,
      crop_stage: 'vegetative',
    });
    if (farm?.id) setFarms([farm, ...farms]);
    return farm?.id || null;
  }

  async function runScan() {
    setError('');
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    if (!file) {
      setError('Add a photo of the leaf or weed first.');
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      let farmId = farms[0]?.id || null;
      if (!farmId) {
        try {
          farmId = await ensureFarm(token);
        } catch {
          farmId = null;
        }
      }
      const res = await uploadDiagnosis(token, {
        file,
        farm_id: farmId || undefined,
        crop_type: crop,
        latitude: coords.lat,
        longitude: coords.lng,
        village: village || undefined,
        language: lang,
      });
      if (!alive.current) return;
      setDx(res);
      setDxPreview(preview);
      setQty(20);
      setAvailDate(isoDate(7));
      setFile(null);
      if (!embedded && res?.id) {
        navigate(`/scan/${res.id}`, { replace: false, state: { preview } });
      }
    } catch (err) {
      setError(err?.message || 'The scan failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function routeResidue() {
    setError('');
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    if (!dx) return;
    setRouting(true);
    try {
      const token = await getToken();
      const farmId = await ensureFarm(token);
      if (!farmId) throw new Error('Could not create a farm. Add a farm in the Farmer Hub first.');
      const clean = dxClean(dx);
      const { allowed } = dxOutlets(dx);
      const payload = {
        farm_id: farmId,
        diagnosis_id: dx.id || null,
        crop_type: dx.crop_type || (crop === 'weed' ? 'weed' : crop),
        quantity_kg: Math.max(1, Number(qty) || 1) * 100,
        health_status: clean ? 'clean' : 'contaminated',
        availability_date: availDate || isoDate(7),
        requested_outlets: (dx.allowed_outlets || []).map((o) => String(o).toLowerCase()),
      };
      const residue = await createResidue(payload);
      setNotice(t('residue_listed'));
      const rid = residue?.id;
      if (embedded) {
        navigate(`/farmer?tab=residue${rid ? `&residue=${rid}` : ''}`);
      } else {
        navigate(`/market${rid ? `?residue=${rid}` : ''}`);
      }
    } catch (err) {
      setError(err?.message || 'Could not create the residue lot.');
    } finally {
      setRouting(false);
    }
  }

  async function createFarmOnly() {
    if (!user) return;
    setError('');
    setNotice('');
    try {
      const token = await getToken();
      const farmId = await ensureFarm(token);
      if (farmId) setNotice(t('farm_saved'));
    } catch (err) {
      setError(err?.message || 'Could not save the farm.');
    }
  }

  function resetScan() {
    stopSpeak();
    setSpeaking(false);
    setDx(null);
    setDxPreview(null);
    setFile(null);
    setPreview(null);
    setError('');
    setNotice('');
    if (id && !embedded) navigate('/scan');
  }

  function toggleSpeak() {
    if (speaking) {
      stopSpeak();
      setSpeaking(false);
      return;
    }
    const text = [dxSummary(dx, lang), ...dxSteps(dx, lang).map((s, i) => `${i + 1}. ${s}`), dxResidueAdvice(dx, lang)]
      .filter(Boolean)
      .join(' ');
    const ok = speak(text, lang, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  }

  if (loadingDx) {
    return (
      <div className="card card--cream loader-card">
        <span className="spinner spinner--dark" /> {t('loading')}
      </div>
    );
  }

  if (dx) {
    const clean = dxClean(dx);
    const summary = dxSummary(dx, lang);
    const steps = dxSteps(dx, lang);
    const advice = dxResidueAdvice(dx, lang);
    const { allowed, blocked } = dxOutlets(dx);
    const conf = Math.round((Number(dx.confidence) || 0) * 100);
    return (
      <div className="scanner-result">
        <div className="dx-layout dx-layout--result">
          <div className="dx-media">
            <DxVisual dx={dx} preview={dxPreview} t={t} lang={lang} />
            <div className="dx-under">
              <div className="meta-row">
                {dx.created_at ? <span className="meta">{formatDateShort(dx.created_at, lang)}</span> : null}
                {dx.village ? <span className="meta"><Icon name="pin" size={13} /> {dx.village}</span> : null}
                {dx.latitude != null ? <span className="meta">{Number(dx.latitude).toFixed(3)}, {Number(dx.longitude).toFixed(3)}</span> : null}
              </div>
              <p className="dx-summary">{summary}</p>
              {advice ? (
                <>
                  <h3 className="h3">{t('residue_advice')}</h3>
                  <p className="dx-summary">{advice}</p>
                </>
              ) : null}
              <div className="btn-row">
                <button type="button" className={`btn ${speaking ? 'btn-amber' : 'btn-glass'}`} onClick={toggleSpeak}>
                  <Icon name={speaking ? 'stop' : 'mic'} size={17} /> {speaking ? t('stop') : t('listen')}
                </button>
                <button type="button" className="btn btn-glass" onClick={() => window.print()}>
                  <Icon name="printer" size={17} /> {t('save_pdf')}
                </button>
                <button type="button" className="btn btn-glass" onClick={resetScan}>
                  <Icon name="camera" size={17} /> {t('scan_another')}
                </button>
              </div>
            </div>
          </div>

          <div className="side-stack">
            <section className="card card--cream treatment-card">
              <div className="card-head">
                <h2 className="h3">{t('treatment_title')}</h2>
                <span className={`pill pill--${severityKey(dx.severity) === 'high' ? 'red' : severityKey(dx.severity) === 'medium' ? 'amber' : 'green'}`}>
                  {t('severity')}: {String(dx.severity || 'low')}
                </span>
              </div>
              <ol className="steps steps--dark">
                {steps.length ? steps.map((s, i) => <li key={i}><span>{i + 1}</span><p>{s}</p></li>) : <li><span>1</span><p>{summary}</p></li>}
              </ol>
            </section>

            <section className="card card--cream route-card">
              <ResidueFate dx={dx} t={t} />
              {notice && <div className="form-ok"><Icon name="check" size={15} /> {notice}</div>}
              {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}
              <div className="route-form">
                <div>
                  <label className="field-label" htmlFor="qty">{t('quantity_qtl')}</label>
                  <div className="stepper stepper--light">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, Number(q) - 1))} aria-label="minus"><Icon name="minus" size={15} /></button>
                    <input id="qty" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
                    <button type="button" onClick={() => setQty((q) => Number(q) + 1)} aria-label="plus"><Icon name="plus" size={15} /></button>
                  </div>
                </div>
                <div>
                  <label className="field-label" htmlFor="avail">{t('available_from')}</label>
                  <input id="avail" className="input" type="date" value={availDate} onChange={(e) => setAvailDate(e.target.value)} />
                </div>
              </div>
              <button type="button" className="btn btn-amber btn-block btn-lg" onClick={routeResidue} disabled={routing}>
                <Icon name={clean ? 'market' : 'truck'} size={18} />
                {routing ? t('routing') : clean ? t('sell_residue') : t('route_disposal')}
              </button>
              {!user && <p className="source-note source-note--dark">{t('scan_login_note')}</p>}
            </section>
          </div>
        </div>

        {preds.length ? (
          <div className="card card--cream spore-strip">
            <div className="eyebrow">{t('sec_weather')}</div>
            <div className="spore-grid">
              {preds.map((p) => {
                const lvl = riskLevel(p.risk_score);
                return (
                  <div key={p.date} className="spore-day">
                    <span className="meta">{formatDateShort(p.date, lang)}</span>
                    <strong>{num(p.humidity_pct, 0)}% {t('humidity')}</strong>
                    <span className={`pill pill--${lvl === 'high' ? 'red' : lvl === 'medium' ? 'amber' : 'green'}`}>{p.risk_level || lvl}</span>
                  </div>
                );
              })}
            </div>
            <div className="source-note source-note--dark">{p?.disease || ''}</div>
          </div>
        ) : null}

        {/* Printable report */}
        <div className="print-sheet">
          <div className="print-head">
            <strong>CropCycle AI</strong>
            <span>{t('sec_scan')}</span>
          </div>
          <h1>{dx.issue_name}</h1>
          <p className="print-meta">
            {t('crop_q')} {CROP_NAME(dx.crop_type, lang)} · {t('confidence')} {conf}% · {t('severity')} {dx.severity} · {clean ? t('clean') : t('contaminated')}
            {dx.village ? ` · ${dx.village}` : ''}
          </p>
          <h2>{t('summary_title')}</h2>
          <p>{summary}</p>
          <h2>{t('treatment_title')}</h2>
          <ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <h2>{t('residue_title')}</h2>
          <p>{advice || (clean ? t('residue_clean_note') : t('residue_contaminated_note'))}</p>
          <p>{t('allowed_outlets')}: {allowed.join(', ')}</p>
          <p>{t('blocked_outlets')}: {blocked.join(', ')}</p>
          <p className="print-foot">{t('print_footer')}</p>
        </div>
      </div>
    );
  }

  // Upload state
  return (
    <div className="scan-grid">
      <div className="card card--cream scan-upload">
        <h2 className="h3">{t('upload_title')}</h2>
        <p className="section-sub section-sub--dark">{t('upload_sub')}</p>

        <div className={`dropzone ${preview ? 'has-preview' : ''}`}>
          {preview ? (
            <img src={preview} alt="Selected crop leaf" />
          ) : (
            <Scene variant="leaf" className="scene--inside" />
          )}
          {preview ? (
            <span className="dz-tag"><Icon name="check" size={14} /> {crop ? CROP_NAME(crop, lang) : ''}</span>
          ) : (
            <div className="dz-empty">
              <Icon name="camera" size={34} />
              <span>JPG · PNG</span>
            </div>
          )}
        </div>

        <div className="btn-row">
          <label className="btn btn-amber">
            <Icon name="camera" size={17} /> {preview ? t('change_photo') : t('take_photo')}
            <input type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
          </label>
          <label className="btn btn-outline-dark">
            <Icon name="grid" size={17} /> {t('choose_photo')}
            <input type="file" accept="image/*" hidden onChange={onPick} />
          </label>
        </div>

        <div className="field-label">{t('crop_q')}</div>
        <div className="chips">
          {CROPS.map((c) => (
            <button key={c.id} type="button" className={`chip-btn ${crop === c.id ? 'is-active' : ''}`} onClick={() => setCrop(c.id)}>
              {c.name[lang] || c.name.en}
            </button>
          ))}
        </div>

        <div className="form-grid-2">
          <div>
            <label className="field-label" htmlFor="scan-village">{t('village_label')}</label>
            <select id="scan-village" className="input" value={village} onChange={(e) => setVillage(e.target.value)}>
              <option value="">—</option>
              {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
            </select>
          </div>
          <div>
            <div className="field-label">{t('use_gps')}</div>
            <button type="button" className={`btn btn-outline-dark btn-block ${gps ? 'is-ok' : ''}`} onClick={useGps} disabled={gpsBusy}>
              <Icon name="pin" size={16} /> {gpsBusy ? t('locating') : gps ? t('gps_ok') : t('use_gps')}
            </button>
          </div>
        </div>

        {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}
        {notice && <div className="form-ok"><Icon name="check" size={15} /> {notice}</div>}

        {user ? (
          <button type="button" className="btn btn-amber btn-block btn-lg" onClick={runScan} disabled={busy || !file}>
            <Icon name="bolt" size={18} /> {busy ? t('analyzing') : t('run_diagnosis')}
          </button>
        ) : (
          <div className="login-callout">
            <p>{t('scan_login_note')}</p>
            <Link to="/login" state={{ from: '/scan' }} className="btn btn-amber">
              <Icon name="user" size={16} /> {t('scan_login_btn')}
            </Link>
          </div>
        )}
        {!user && !error && (
          <button type="button" className="link-btn" onClick={() => setError(t('login_for_scan'))} style={{ display: 'none' }}>.</button>
        )}
        {user && farms.length === 0 && (
          <button type="button" className="link-btn" onClick={createFarmOnly}>{t('add_farm')}</button>
        )}
        <div className="source-note source-note--dark">{t('logged_out_note')}</div>
      </div>

      <aside className="side-stack">
        <div className="card card--cream history-card">
          <h3 className="h3">{t('scan_history')}</h3>
          {history.length ? (
            <ul className="history-list">
              {history.map((h) => (
                <li key={h.id}>
                  <Link to={embedded ? `/scan/${h.id}` : `/scan/${h.id}`} className="history-item">
                    {h.image_url ? <img src={mediaUrl(h.image_url)} alt="" className="history-thumb" /> : <span className="history-thumb history-thumb--empty"><Icon name="leaf" size={18} /></span>}
                    <span className="history-text">
                      <strong>{h.issue_name || 'Scan'}</strong>
                      <small>{CROP_NAME(h.crop_type, lang)}{h.created_at ? ` · ${formatDateShort(h.created_at, lang)}` : ''}</small>
                    </span>
                    <span className={`pill ${String(h.health_status).toLowerCase().includes('clean') ? 'pill--green' : 'pill--red'}`}>
                      {String(h.health_status).toLowerCase().includes('clean') ? t('clean') : t('contaminated')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="section-sub section-sub--dark">{user ? t('no_history') : t('scan_login_note')}</p>
          )}
        </div>

        <div className="card card--cream info-card">
          <div className="eyebrow">{t('residue_title')}</div>
          <p className="section-sub section-sub--dark">{t('residue_clean_note')}</p>
          <p className="section-sub section-sub--danger">{t('residue_contaminated_note')}</p>
        </div>
      </aside>
    </div>
  );
}
