import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Scanner from '../components/Scanner.jsx';
import AdvisoryCard from '../components/Advisory.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, VILLAGES, villageByName, DEFAULT_LOCATION, buyerTypeLabel } from '../data.js';
import {
  getMyFarms, addFarm, listResidues, listMyDiagnoses, createResidue, matchBuyers,
  getAdvisories, getTodayPrediction, getClusters, getOutbreaks, normalizeClusters,
} from '../api.js';
import { inr, num, formatDate, formatDateShort, titleCase } from '../helpers.js';

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function isClean(s) {
  return String(s || '').toLowerCase().includes('clean');
}

export default function FarmerPortal() {
  const { user, lang, getToken } = useAuth();
  const t = makeT(lang);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'scan';

  const loc = useMemo(() => {
    const v = user?.village ? villageByName(user.village) : null;
    return v ? { lat: v.lat, lng: v.lng, name: v.name } : { ...DEFAULT_LOCATION };
  }, [user]);

  const [farms, setFarms] = useState([]);
  const [residues, setResidues] = useState([]);
  const [diagnoses, setDiagnoses] = useState([]);
  const [advisories, setAdvisories] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [today, setToday] = useState(null);
  const [matches, setMatches] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showFarm, setShowFarm] = useState(false);
  const [showResidue, setShowResidue] = useState(false);
  const [farmForm, setFarmForm] = useState({
    name: '', village: user?.village || '', crop_type: 'wheat', area: 1,
  });
  const [resForm, setResForm] = useState({
    farm_id: '', crop_type: 'wheat', qty: 20, health_status: 'clean', availability_date: isoDate(7),
  });
  const [loaded, setLoaded] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    try {
      const token = await getToken();
      if (!token) return;
      const [farmsRes, residuesRes, diagRes] = await Promise.allSettled([
        getMyFarms(token),
        listResidues({ include_past: true }),
        listMyDiagnoses(token, user.id, { limit: 10 }),
      ]);
      const fl = farmsRes.status === 'fulfilled' && Array.isArray(farmsRes.value) ? farmsRes.value : [];
      setFarms(fl);
      setFarmForm((f) => ({ ...f, village: f.village || user.village || '' }));
      setResForm((f) => ({ ...f, farm_id: f.farm_id || fl[0]?.id || '' }));
      setResidues(residuesRes.status === 'fulfilled' && Array.isArray(residuesRes.value) ? residuesRes.value : []);
      setDiagnoses(diagRes.status === 'fulfilled' && Array.isArray(diagRes.value) ? diagRes.value : []);
    } finally {
      setLoaded(true);
    }
  }, [user, getToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    let on = true;
    getAdvisories({ latitude: loc.lat, longitude: loc.lng, radius_km: 100 })
      .then((list) => on && setAdvisories(Array.isArray(list) ? list : []))
      .catch(() => {});
    getTodayPrediction('wheat', loc.lat, loc.lng)
      .then((d) => on && setToday(d))
      .catch(() => {});
    Promise.allSettled([getClusters({ days: 30 }), getOutbreaks({ days: 30 })]).then(([cl, ob]) => {
      if (!on) return;
      setClusters(normalizeClusters(cl.status === 'fulfilled' ? cl.value : null, ob.status === 'fulfilled' ? ob.value : null));
    });
    return () => { on = false; };
  }, [loc]);

  const myFarmIds = useMemo(() => new Set(farms.map((f) => f.id)), [farms]);
  const myResidues = useMemo(() => residues.filter((r) => myFarmIds.has(r.farm_id)), [residues, myFarmIds]);

  // Pre-load buyer matches for the offers tab
  useEffect(() => {
    if (tab !== 'offers' || !myResidues.length) return;
    let on = true;
    const ids = myResidues.slice(0, 5).map((r) => r.id).filter((id) => !matches[id]);
    ids.forEach((id) => {
      matchBuyers(id, 50)
        .then((list) => on && setMatches((m) => ({ ...m, [id]: Array.isArray(list) ? list : [] })))
        .catch(() => on && setMatches((m) => ({ ...m, [id]: [] })));
    });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, myResidues.length]);

  function goTab(next) {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p);
    setNotice('');
    setError('');
  }

  async function submitFarm(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const token = await getToken();
      const v = villageByName(farmForm.village) || loc;
      const farm = await addFarm(token, {
        name: farmForm.name || `${farmForm.village || 'My farm'} plot`,
        village: farmForm.village || null,
        crop_type: farmForm.crop_type,
        area: Number(farmForm.area) || 1,
        latitude: v.lat,
        longitude: v.lng,
        crop_stage: 'vegetative',
      });
      setFarms((list) => [...list, farm]);
      setResForm((f) => ({ ...f, farm_id: f.farm_id || farm.id, crop_type: farmForm.crop_type }));
      setShowFarm(false);
      setNotice(t('farm_saved'));
    } catch (err) {
      setError(err?.message || 'Could not save the farm.');
    } finally {
      setBusy(false);
    }
  }

  async function submitResidue(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!resForm.farm_id) {
      setError(t('no_farms_note'));
      return;
    }
    setBusy(true);
    try {
      await createResidue({
        farm_id: resForm.farm_id,
        crop_type: resForm.crop_type,
        quantity_kg: Math.max(1, Number(resForm.qty) || 1) * 100,
        health_status: resForm.health_status,
        availability_date: resForm.availability_date || isoDate(7),
      });
      await loadAll();
      setShowResidue(false);
      setNotice(t('residue_listed'));
    } catch (err) {
      setError(err?.message || 'Could not list the residue lot.');
    } finally {
      setBusy(false);
    }
  }

  const riskCls = String(today?.risk_level || 'LOW').toLowerCase();

  return (
    <div className="page-scene page-scene--portal">
      <div className="page-bg page-bg--wheat" />
      <div className="page-bg-shade" />
      <div className="wrap page-inner portal-inner">
        {tab === 'scan' && (
          <>
            <div className="page-head">
              <div className="eyebrow eyebrow--light">
                <Icon name="bolt" size={14} /> {loc.name} · {t('scan_eyebrow')}
              </div>
              <h1 className="display display--md">{t('scan_title')}</h1>
              <p className="page-sub">{t('scan_sub')}</p>
            </div>
            <Scanner embedded />
          </>
        )}

        {tab === 'residue' && (
          <>
            <div className="page-head">
              <div className="eyebrow eyebrow--light">{t('hub_farmer')}</div>
              <h1 className="display display--md">{t('my_residues')}</h1>
              <p className="page-sub">{t('no_residue_sub')}</p>
            </div>

            {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
            {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

            <div className="portal-toolbar">
              <button type="button" className="btn btn-amber" onClick={() => { setShowResidue((v) => !v); setShowFarm(false); }}>
                <Icon name="plus" size={16} /> {t('add_residue')}
              </button>
              <button type="button" className="btn btn-glass" onClick={() => { setShowFarm((v) => !v); setShowResidue(false); }}>
                <Icon name="leaf" size={16} /> {t('add_farm')}
              </button>
              <Link to="/scan" className="btn btn-glass"><Icon name="camera" size={16} /> {t('scan_cta')}</Link>
            </div>

            {showFarm && (
              <form className="card card--cream add-residue" onSubmit={submitFarm}>
                <h3 className="h3">{t('add_farm')}</h3>
                <div className="form-grid-2">
                  <div>
                    <label className="field-label" htmlFor="farm-name">{t('farm_name')}</label>
                    <input id="farm-name" className="input" value={farmForm.name} onChange={(e) => setFarmForm({ ...farmForm, name: e.target.value })} placeholder={t('farm_name')} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="farm-village">{t('village_label')}</label>
                    <select id="farm-village" className="input" value={farmForm.village} onChange={(e) => setFarmForm({ ...farmForm, village: e.target.value })}>
                      <option value="">—</option>
                      {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="farm-crop">{t('crop_type')}</label>
                    <select id="farm-crop" className="input" value={farmForm.crop_type} onChange={(e) => setFarmForm({ ...farmForm, crop_type: e.target.value })}>
                      {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="farm-area">{t('area')}</label>
                    <input id="farm-area" className="input" type="number" min="0.1" step="0.1" value={farmForm.area} onChange={(e) => setFarmForm({ ...farmForm, area: e.target.value })} />
                  </div>
                </div>
                <div className="btn-row">
                  <button type="submit" className="btn btn-amber" disabled={busy}>{t('create_farm')}</button>
                  <button type="button" className="btn btn-outline-dark" onClick={() => setShowFarm(false)}>{t('cancel')}</button>
                </div>
              </form>
            )}

            {showResidue && (
              <form className="card card--cream add-residue" onSubmit={submitResidue}>
                <h3 className="h3">{t('add_residue')}</h3>
                {farms.length === 0 ? (
                  <p className="section-sub section-sub--dark">{t('no_farms')}</p>
                ) : (
                  <>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label" htmlFor="res-farm">{t('my_farms')}</label>
                        <select id="res-farm" className="input" value={resForm.farm_id} onChange={(e) => setResForm({ ...resForm, farm_id: e.target.value })}>
                          {farms.map((f) => <option key={f.id} value={f.id}>{f.name || f.village || f.crop_type}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="res-crop">{t('crop_type')}</label>
                        <select id="res-crop" className="input" value={resForm.crop_type} onChange={(e) => setResForm({ ...resForm, crop_type: e.target.value })}>
                          {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="res-qty">{t('quantity')} (qt)</label>
                        <input id="res-qty" className="input" type="number" min="1" value={resForm.qty} onChange={(e) => setResForm({ ...resForm, qty: e.target.value })} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="res-status">{t('health_status')}</label>
                        <select id="res-status" className="input" value={resForm.health_status} onChange={(e) => setResForm({ ...resForm, health_status: e.target.value })}>
                          <option value="clean">{t('clean')}</option>
                          <option value="contaminated">{t('contaminated')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="res-date">{t('availability')}</label>
                        <input id="res-date" className="input" type="date" value={resForm.availability_date} onChange={(e) => setResForm({ ...resForm, availability_date: e.target.value })} />
                      </div>
                    </div>
                    <div className="btn-row">
                      <button type="submit" className="btn btn-amber" disabled={busy}>{t('list_residue')}</button>
                      <button type="button" className="btn btn-outline-dark" onClick={() => setShowResidue(false)}>{t('cancel')}</button>
                    </div>
                  </>
                )}
              </form>
            )}

            {farms.length > 0 && (
              <div className="farm-chip-row">
                <span className="glass-eyebrow">{t('my_farms')}</span>
                {farms.map((f) => (
                  <span key={f.id} className="glass-chip">
                    <Icon name="pin" size={13} /> {f.name || f.village || 'Farm'} · {CROP_NAME(f.crop_type, lang)} · {num(f.area, 1)} ac
                  </span>
                ))}
              </div>
            )}

            {!loaded ? (
              <div className="empty-box"><span className="spinner" /> {t('loading')}</div>
            ) : myResidues.length ? (
              <div className="residue-grid">
                {myResidues.map((r) => {
                  const clean = isClean(r.health_status);
                  return (
                    <article key={r.id} className="residue-card card card--cream">
                      <div className="residue-head">
                        <h3 className="h3">{CROP_NAME(r.crop_type, lang)}</h3>
                        <span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>{clean ? t('clean') : t('contaminated')}</span>
                      </div>
                      <div className="residue-sub">{r.village || user?.village || '—'} · {titleCase(r.status || 'available')}</div>
                      <div className="residue-stats">
                        <div>
                          <span className="mini-label">{t('quantity')}</span>
                          <strong>{num((Number(r.quantity_kg) || 0) / 100, 1)} qt</strong>
                        </div>
                        <div>
                          <span className="mini-label">{('available')}</span>
                          <strong>{formatDate(r.availability_date, lang)}</strong>
                        </div>
                      </div>
                      {(r.safety_note || r.allowed_outlets?.length) ? (
                        <p className="residue-note">
                          {r.safety_note || `${t('allowed_outlets')}: ${(r.allowed_outlets || []).map(titleCase).join(', ')}`}
                        </p>
                      ) : null}
                      <div className="btn-row">
                        {r.diagnosis_id ? (
                          <Link to={`/scan/${r.diagnosis_id}`} className="btn btn-outline-dark btn-sm">{t('view_diagnosis')}</Link>
                        ) : null}
                        <Link to={`/market?residue=${r.id}`} className="btn btn-amber btn-sm">{t('find_buyers')} <Icon name="arrow" size={14} /></Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box">{t('no_residues_yet')}</div>
            )}

            {diagnoses.length > 0 && (
              <div className="card card--cream history-card">
                <h3 className="h3">{t('my_scans')}</h3>
                <ul className="history-list">
                  {diagnoses.map((h) => (
                    <li key={h.id}>
                      <Link to={`/scan/${h.id}`} className="history-item">
                        <span className="history-text">
                          <strong>{h.issue_name || 'Scan'}</strong>
                          <small>{CROP_NAME(h.crop_type, lang)} · {formatDateShort(h.created_at, lang)}</small>
                        </span>
                        <span className={`pill ${isClean(h.health_status) ? 'pill--green' : 'pill--red'}`}>
                          {isClean(h.health_status) ? t('clean') : t('contaminated')}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {tab === 'offers' && (
          <>
            <div className="page-head">
              <div className="eyebrow eyebrow--light">{t('tab_offers')}</div>
              <h1 className="display display--md">{t('buyer_matches')}</h1>
              <p className="page-sub">{t('sec_buyers_sub')}</p>
            </div>
            {myResidues.length ? (
              <div className="match-list">
                {myResidues.map((r) => {
                  const list = matches[r.id];
                  return (
                    <section key={r.id} className="card card--cream match-card">
                      <div className="card-head">
                        <div>
                          <h3 className="h3">{CROP_NAME(r.crop_type, lang)} · {num((Number(r.quantity_kg) || 0) / 100, 1)} qt</h3>
                          <div className="residue-sub">{r.village || '—'} · {isClean(r.health_status) ? t('clean') : t('contaminated')}</div>
                        </div>
                        <Link to={`/market?residue=${r.id}`} className="btn btn-amber btn-sm">{t('find_buyers')}</Link>
                      </div>
                      {list === undefined ? (
                        <p className="section-sub section-sub--dark"><span className="spinner spinner--dark" /> {t('loading')}</p>
                      ) : list.length ? (
                        <div className="match-grid">
                          {list.map((b) => (
                            <Link key={b.id} to={`/market?residue=${r.id}`} className="match-buyer">
                              <div>
                                <strong>{b.name}</strong>
                                <small>{buyerTypeLabel(b.buyer_type)}{b.distance_km != null ? ` · ${num(b.distance_km, 1)} ${t('km_away')}` : ''}</small>
                              </div>
                              <span className="match-price">{inr((Number(b.price_per_kg) || 0) * 100)}{t('per_qtl')}</span>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <p className="section-sub section-sub--dark">{t('no_matches')}</p>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box">{t('no_residues_yet')}</div>
            )}
          </>
        )}

        {tab === 'alerts' && (
          <>
            <div className="page-head">
              <div className="eyebrow eyebrow--light">{t('hub_farmer')} · {loc.name}</div>
              <h1 className="display display--md">{t('alerts_title')}</h1>
              <p className="page-sub">{t('audio_sub')}</p>
            </div>
            {today ? (
              <div className={`callout callout--${riskCls === 'high' ? 'red' : riskCls === 'medium' ? 'amber' : 'green'}`}>
                <Icon name={riskCls === 'high' ? 'alert' : 'sun'} size={20} />
                <div>
                  <strong>{t('fungal_risk')}: {today.disease || '—'} · {String(today.risk_level || 'LOW').toLowerCase()}</strong>
                  <p>{today.reasons?.length ? today.reasons.join(' · ') : today.risk_score != null ? `Risk score ${today.risk_score}%` : ''}</p>
                </div>
              </div>
            ) : null}
            {clusters.length ? (
              <div className="alert-list">
                {clusters.map((c) => {
                  const sev = String(c.severity || 'medium').toLowerCase();
                  const pillCls = sev === 'high' ? 'pill--red' : sev === 'medium' ? 'pill--amber' : 'pill--green';
                  const pillLabel = sev === 'high' ? 'High' : sev === 'medium' ? 'Medium' : 'Low';
                  const status = sev === 'high' ? 'active' : sev === 'medium' ? 'monitoring' : 'resolved';
                  return (
                    <article key={c.id} className="alert-card">
                      <div>
                        <h3>{c.issue} · {CROP_NAME(c.crop_type || 'maize', lang)}</h3>
                        <div className="alert-meta">{c.village} · Status: {status}</div>
                        <p>Cluster spotted across {c.cases} plot{c.cases === 1 ? '' : 's'} near the village belt; field scouting and containment guidance advised.</p>
                      </div>
                      <span className={`pill ${pillCls}`}>{pillLabel}</span>
                    </article>
                  );
                })}
              </div>
            ) : null}
            <h2 className="portal-section-title">{t('official_advisories')}</h2>
            {advisories.length ? (
              <div className="grid-2">
                {advisories.map((a) => <AdvisoryCard key={a.id} adv={a} lang={lang} showVillage={false} />)}
              </div>
            ) : (
              <div className="empty-box empty-box--dark">{t('alerts_none')}</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
