import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import Forecast from './Forecast.jsx';
import {
  SAMPLE_DX, DxVisual, ResidueFate, dxSummary, dxSteps, dxResidueAdvice, dxClean, dxOutlets,
} from './Diagnosis.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, VILLAGES, villageByName, DEFAULT_LOCATION } from '../data.js';
import {
  uploadDiagnosis, getDiagnosis, listMyDiagnoses, getMyFarms, addFarm, createResidue, mediaUrl,
} from '../api.js';
import { shrinkPhoto, speak, stopSpeak, formatDateShort, num } from '../helpers.js';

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
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [dx, setDx] = useState(null);
  const [dxPreview, setDxPreview] = useState(location.state?.preview || null);
  const [history, setHistory] = useState([]);
  const [farms, setFarms] = useState([]);
  const [farmId, setFarmId] = useState('');
  const [showFarmForm, setShowFarmForm] = useState(false);
  const [savingFarm, setSavingFarm] = useState(false);
  const [farmForm, setFarmForm] = useState({
    name: '', village: user?.village || '', crop_type: 'wheat', area: 1,
  });
  const [busy, setBusy] = useState(false);
  const [loadingDx, setLoadingDx] = useState(false);
  const [error, setError] = useState('');
  const [qty, setQty] = useState(20);
  const [availDate, setAvailDate] = useState(isoDate(7));
  const [routing, setRouting] = useState(false);
  const [notice, setNotice] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [loc, setLoc] = useState(() => {
    const v = user?.village ? villageByName(user.village) : null;
    return v ? { lat: v.lat, lng: v.lng, name: v.name } : { ...DEFAULT_LOCATION };
  });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopSpeak();
    };
  }, []);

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
        if (d?.farm_id) setFarmId(d.farm_id);
      })
      .catch((e) => on && setError(e.message || 'Could not load the scan.'))
      .finally(() => on && setLoadingDx(false));
    return () => { on = false; };
  }, [id]);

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
        return Promise.allSettled([listMyDiagnoses(token, user.id, { limit: 8 }), getMyFarms(token)]);
      })
      .then((res) => {
        if (!on || !res || ticket !== loadUserData.current) return;
        if (res[0].status === 'fulfilled' && Array.isArray(res[0].value)) setHistory(res[0].value);
        if (res[1].status === 'fulfilled' && Array.isArray(res[1].value)) {
          const list = res[1].value;
          setFarms(list);
          setFarmId((cur) => (cur && list.some((f) => f.id === cur) ? cur : list[0]?.id || ''));
        }
      });
    return () => { on = false; };
  }, [user, getToken]);

  const coords = useMemo(() => {
    const v = village ? villageByName(village) : null;
    if (v) return { lat: v.lat, lng: v.lng };
    return { lat: loc.lat, lng: loc.lng };
  }, [village, loc]);

  async function onPick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await shrinkPhoto(f, 1024, 0.86);
      setFile(res.file);
      setPreview(res.preview);
    } catch {
      setError('Could not read that image. Try another photo.');
    }
  }

  const selectedFarm = useMemo(() => farms.find((f) => f.id === farmId) || null, [farms, farmId]);

  function pickFarm(id) {
    setFarmId(id);
    const farm = farms.find((f) => f.id === id);
    if (!farm) return;
    if (farm.village) setVillage(farm.village);
    if (farm.crop_type && CROPS.some((c) => c.id === String(farm.crop_type).toLowerCase())) {
      setCrop(String(farm.crop_type).toLowerCase());
    }
  }

  async function submitFarm(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!user) return;
    setSavingFarm(true);
    try {
      const token = await getToken();
      const v = villageByName(farmForm.village) || coords;
      const farm = await addFarm(token, {
        name: (farmForm.name || '').trim() || `${farmForm.village || 'My farm'} plot`,
        village: farmForm.village || null,
        crop_type: farmForm.crop_type,
        area: Number(farmForm.area) || 1,
        latitude: v.lat,
        longitude: v.lng,
        crop_stage: 'vegetative',
      });
      if (farm?.id) {
        setFarms((list) => [...list, farm]);
        pickFarm(farm.id);
        setFarmId(farm.id);
        if (farm.village) setVillage(farm.village);
        if (farm.crop_type) setCrop(String(farm.crop_type).toLowerCase());
      }
      setShowFarmForm(false);
      setFarmForm({ name: '', village: user?.village || '', crop_type: 'wheat', area: 1 });
      setNotice(t('farm_saved_scan'));
    } catch (err) {
      setError(err?.message || 'Could not save the farm.');
    } finally {
      setSavingFarm(false);
    }
  }

  async function runScan() {
    setError('');
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    const farm = selectedFarm || farms.find((f) => f.id === farmId) || null;
    if (!farm) {
      setError(t('farm_required'));
      setShowFarmForm(true);
      return;
    }
    if (!file) {
      setError('Add a photo of the leaf or weed first.');
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      const res = await uploadDiagnosis(token, {
        file,
        farm_id: farm.id,
        crop_type: crop || undefined,
        latitude: coords.lat,
        longitude: coords.lng,
        village: village || loc.name || undefined,
        language: lang,
      });
      if (!alive.current) return;
      setDx(res);
      setDxPreview(preview);
      setQty(20);
      setAvailDate(isoDate(7));
      setFile(null);
      setPreview(null);
      if (!embedded && res?.id) navigate(`/scan/${res.id}`, { replace: false, state: { preview } });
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
    const farm = selectedFarm || farms.find((f) => f.id === farmId) || null;
    if (!farm) {
      setError(t('farm_required'));
      return;
    }
    try {
      const token = await getToken();
      const clean = dxClean(dx);
      const payload = {
        farm_id: farm.id,
        diagnosis_id: dx.id || null,
        crop_type: dx.crop_type || crop || 'wheat',
        quantity_kg: Math.max(1, Number(qty) || 1) * 100,
        health_status: clean ? 'clean' : 'contaminated',
        availability_date: availDate || isoDate(7),
        requested_outlets: (dx.allowed_outlets || []).map((o) => String(o).toLowerCase()),
      };
      const residue = await createResidue(payload);
      setNotice(t('residue_listed'));
      const rid = residue?.id;
      if (embedded) navigate(`/farmer?tab=residue${rid ? `&residue=${rid}` : ''}`);
      else navigate(`/market${rid ? `?residue=${rid}` : ''}`);
    } catch (err) {
      setError(err?.message || 'Could not create the residue lot.');
    } finally {
      setRouting(false);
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

  function toggleSpeak(text) {
    if (speaking) {
      stopSpeak();
      setSpeaking(false);
      return;
    }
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

  const shown = dx || SAMPLE_DX;
  const clean = dxClean(shown);
  const summary = dxSummary(shown, lang);
  const steps = dxSteps(shown, lang);
  const advice = dxResidueAdvice(shown, lang);
  const { allowed, blocked } = dxOutlets(shown);
  const conf = Math.round((Number(shown.confidence) || 0) * 100);
  const locName = dx?.village || village || loc.name;
  const farmName = farms.find((f) => f.id === (dx?.farm_id || farmId))?.name || '';

  const farmPicker = user ? (
    <div className="scan-farm">
      <div className="scan-farm-head">
        <label className="field-label" htmlFor="scan-farm">{t('scan_farm_label')}</label>
        {farms.length ? (
          <button type="button" className="scan-farm-add" onClick={() => setShowFarmForm((v) => !v)}>
            <Icon name="plus" size={13} /> {t('add_farm')}
          </button>
        ) : null}
      </div>
      {farms.length ? (
        <select id="scan-farm" className="input" value={farmId} onChange={(e) => pickFarm(e.target.value)}>
          {farms.map((f) => (
            <option key={f.id} value={f.id}>
              {(f.name || f.village || 'Farm')} · {CROP_NAME(f.crop_type, lang)}{f.village ? ` · ${f.village}` : ''}
            </option>
          ))}
        </select>
      ) : (
        <p className="scan-farm-note">{t('farm_required')}</p>
      )}
      {showFarmForm || !farms.length ? (
        <form className="scan-farm-form" onSubmit={submitFarm}>
          {!farms.length ? <div className="scan-farm-title">{t('add_farm_first')}</div> : null}
          <div className="scan-farm-grid">
            <div>
              <label className="field-label" htmlFor="sf-name">{t('farm_name')}</label>
              <input id="sf-name" className="input" value={farmForm.name} onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })} placeholder={t('farm_name')} />
            </div>
            <div>
              <label className="field-label" htmlFor="sf-village">{t('village_label')}</label>
              <select id="sf-village" className="input" value={farmForm.village} onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}>
                <option value="">—</option>
                {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="sf-crop">{t('crop_type')}</label>
              <select id="sf-crop" className="input" value={farmForm.crop_type} onChange={(e) => setFarmForm({ ...farmForm, crop_type: e.target.value })}>
                {CROPS.map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="sf-area">{t('area')}</label>
              <input id="sf-area" className="input" type="number" min="0.1" step="0.1" value={farmForm.area} onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })} />
            </div>
          </div>
          <div className="scan-farm-actions">
            <button type="submit" className="btn btn-amber btn-sm" disabled={savingFarm}>
              <Icon name="leaf" size={14} /> {savingFarm ? t('saving') : t('create_farm')}
            </button>
            {farms.length ? (
              <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setShowFarmForm(false)}>{t('cancel')}</button>
            ) : null}
          </div>
        </form>
      ) : null}
      {farms.length ? <p className="scan-farm-note">{t('farm_scan_note')}</p> : null}
    </div>
  ) : null;

  const uploadStrip = (
    <div className="dx-upload-strip">
      <span className="dx-upload-ico"><Icon name={preview ? 'check' : 'camera'} size={20} /></span>
      <span className="dx-upload-text">
        <strong>{preview ? t('change_photo') : (dx ? t('upload_scan_title') : t('upload_title'))}</strong>
        <small>{t('upload_scan_sub')}</small>
      </span>
      {preview ? (
        <button type="button" className="btn btn-amber" onClick={runScan} disabled={busy}>
          <Icon name="bolt" size={16} /> {busy ? t('analyzing') : t('run_diagnosis')}
        </button>
      ) : (
        <label className="btn btn-green">
          {t('upload_photo')}
          <input type="file" accept="image/*" hidden onChange={onPick} />
        </label>
      )}
      {(preview || dx) ? (
        <label className="btn btn-outline-dark">
          <Icon name="camera" size={16} /> {t('take_photo')}
          <input type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
        </label>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="scan-head">
        <div className="eyebrow eyebrow--light">
          {locName}{farmName ? ` · ${farmName}` : ''} · {CROP_NAME(shown.crop_type || crop, lang)} · {t('scan_time_now')}
          {dx?.created_at ? ` · ${formatDateShort(dx.created_at, lang)}` : ''}
        </div>
        <h1 className="display display--md">{t('scan_title')}</h1>
      </div>

      {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}
      {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}

      {dx ? (
        <div className="scan-result-grid">
          <div className="scan-left">
            <div className="scan-visual">
              <DxVisual dx={dx} preview={dxPreview} t={t} lang={lang} />
            </div>
            {uploadStrip}
            <p className="dx-upload-text" style={{ margin: '12px 2px 0', fontSize: 13.5, lineHeight: 1.6, color: '#e3e4d8' }}>
              {summary}
              {advice ? ` ${advice}` : ''}
            </p>
          </div>

          <div className="scan-right">
            <section className="card card--cream treatment-card">
              <div className="treatment-head">
                <div>
                  <h3>{t('step_treatment')}</h3>
                  <small>{locName} Advisory · Hindi / Dogri / EN</small>
                </div>
                <button
                  type="button"
                  className="btn btn-green"
                  onClick={() => toggleSpeak([summary, ...steps.map((s, i) => `${i + 1}. ${s}`), advice].filter(Boolean).join(' '))}
                >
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
              <div className="route-form" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px', marginBottom: 12 }}>
                <div>
                  <label className="field-label" htmlFor="qty">{t('quantity_qtl')}</label>
                  <input id="qty" className="input" type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
                <div>
                  <label className="field-label" htmlFor="avail">{t('available_from')}</label>
                  <input id="avail" className="input" type="date" value={availDate} onChange={(e) => setAvailDate(e.target.value)} />
                </div>
              </div>
              <button type="button" className="btn btn-green" onClick={routeResidue} disabled={routing}>
                <Icon name={clean ? 'market' : 'truck'} size={17} />
                {routing ? t('routing') : clean ? t('sell_this_residue') : t('route_buyer_btn')}
              </button>
            </ResidueFate>
            <div className="scan-preview-bar">
              <button type="button" className="btn btn-outline-light btn-sm" onClick={resetScan}>
                <Icon name="camera" size={15} /> {t('scan_another')}
              </button>
              <button type="button" className="btn btn-outline-light btn-sm" onClick={() => window.print()}>
                <Icon name="printer" size={15} /> {t('save_pdf')}
              </button>
              {!user ? (
                <Link to="/login" state={{ from: '/scan' }} className="btn btn-amber btn-sm">{t('sign_in')}</Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div className="scan-idle">
          <div className="scan-left">
            <div className="scan-visual">
              <DxVisual dx={shown} preview={preview} t={t} lang={lang} />
            </div>
            {uploadStrip}
          </div>

          <div className="scan-right">
            <section className="card card--cream scan-upload">
              <h2>{t('upload_title')}</h2>
              <p className="section-sub section-sub--dark" style={{ marginBottom: 10 }}>{t('upload_sub')}</p>
              {farmPicker}
              <div className="field-label" style={{ marginTop: 10 }}>{t('crop_q')}</div>
              <div className="chips">
                {CROPS.map((c) => (
                  <button key={c.id} type="button" className={`chip-btn ${crop === c.id ? 'is-active' : ''}`} onClick={() => setCrop(c.id)}>
                    {c.name[lang] || c.name.en}
                  </button>
                ))}
              </div>
              {preview ? (
                <button type="button" className="btn btn-amber btn-block btn-lg" onClick={runScan} disabled={busy || (Boolean(user) && !farmId)} style={{ marginTop: 14 }}>
                  <Icon name="bolt" size={18} /> {busy ? t('analyzing') : user ? t('run_diagnosis') : t('scan_login_btn')}
                </button>
              ) : null}
              {user && selectedFarm ? (
                <p className="scan-farm-note">{t('scan_farm_eyebrow')}: <strong>{selectedFarm.name || selectedFarm.village || 'Farm'}</strong></p>
              ) : null}
              {!user ? <p className="source-note source-note--dark">{t('scan_login_note')}</p> : null}
              {history.length ? (
                <>
                  <div className="field-label" style={{ marginTop: 18 }}>{t('scan_history')}</div>
                  <ul className="history-list">
                    {history.slice(0, 4).map((h) => (
                      <li key={h.id}>
                        <Link to={`/scan/${h.id}`} className="history-item">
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
                </>
              ) : null}
            </section>

            <div className="fate-card" style={{ marginTop: 16 }}>
              <div className="fate-head"><Icon name="eye" size={19} /> {t('residue_title')}</div>
              <p className="fate-note" style={{ marginBottom: 0 }}>{t('residue_clean_note')} {t('residue_contaminated_note')}</p>
            </div>
          </div>
        </div>
      )}

      <div className="scan-foot">
        <Forecast loc={loc} onLocChange={setLoc} crop={shown.crop_type || crop} lang={lang} />
      </div>

      {/* Printable report */}
      {dx ? (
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
      ) : null}
      {num(0, 0) ? null : null}
    </>
  );
}
