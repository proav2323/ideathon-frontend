import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import AdvisoryCard from '../components/Advisory.jsx';
import { LangPills } from '../components/Layout.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, VILLAGES, villageByName, DEFAULT_LOCATION, ADVISORY_TEMPLATES, buyerTypeLabel } from '../data.js';
import {
  getOfficerStats, getClusters, getOutbreaks, normalizeClusters, getAdvisories, createAdvisory,
  listResidues, getAllFarms, listBuyers,
} from '../api.js';
import { inr, num, formatDate, formatDateShort, titleCase } from '../helpers.js';

function sevClass(s) {
  const v = String(s || '').toLowerCase();
  if (v === 'high' || v === 'severe' || v === 'critical') return 'high';
  if (v === 'medium' || v === 'moderate') return 'medium';
  return 'low';
}

function OutbreakMap({ clusters, selectedId, onSelect, t }) {
  const bounds = useMemo(() => {
    if (clusters.length) {
      const lats = clusters.map((c) => c.lat);
      const lngs = clusters.map((c) => c.lng);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const span = Math.max(maxLat - minLat, 0.08);
      const padLat = Math.max(0.04, span * 0.35);
      const padLng = Math.max(0.05, Math.max(maxLng - minLng, 0.08) * 0.3);
      return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
    }
    const c = DEFAULT_LOCATION;
    return { minLat: c.lat - 0.14, maxLat: c.lat + 0.14, minLng: c.lng - 0.18, maxLng: c.lng + 0.18 };
  }, [clusters]);

  const pos = (c) => ({
    x: Math.min(97, Math.max(3, ((c.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100)),
    y: Math.min(95, Math.max(5, ((bounds.maxLat - c.lat) / (bounds.maxLat - bounds.minLat)) * 100)),
  });

  return (
    <div className="officer-map">
      <svg className="map-svg" viewBox="0 0 800 480" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="om-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1b2a22" />
            <stop offset="55%" stopColor="#132019" />
            <stop offset="100%" stopColor="#0c1511" />
          </linearGradient>
          <radialGradient id="om-glow" cx="0.5" cy="0.45" r="0.6">
            <stop offset="0%" stopColor="#3c5a45" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#3c5a45" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="480" fill="url(#om-bg)" />
        <rect width="800" height="480" fill="url(#om-glow)" />
        <g stroke="#ffffff" strokeOpacity="0.05" strokeWidth="1">
          {Array.from({ length: 15 }).map((_, i) => <line key={`v${i}`} x1={i * 57} y1="0" x2={i * 57} y2="480" />)}
          {Array.from({ length: 9 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 60} x2="800" y2={i * 60} />)}
        </g>
        <g fill="#24392c" opacity="0.85">
          <path d="M0 360 L90 310 L170 335 L250 290 L340 330 L430 300 L520 350 L620 315 L720 355 L800 330 L800 480 L0 480 Z" />
          <path d="M0 400 L120 365 L240 390 L360 350 L470 395 L590 360 L700 400 L800 375 L800 480 L0 480 Z" fill="#1a2c22" />
        </g>
        <path d="M-10 110 C 140 80, 220 160, 360 120 S 600 90, 810 140" stroke="#5f8fa3" strokeWidth="12" fill="none" opacity="0.38" />
        <path d="M-10 260 C 120 230, 260 290, 400 250 S 640 230, 810 280" stroke="#d8c08a" strokeWidth="3" fill="none" opacity="0.28" strokeDasharray="10 8" />
        <polygon points="0,480 0,300 120,240 260,300 180,420" fill="#1f3a2a" opacity="0.35" />
        <polygon points="800,480 800,260 660,220 540,310 650,440" fill="#223f2e" opacity="0.35" />
      </svg>

      {clusters.map((c) => {
        const p = pos(c);
        const sev = sevClass(c.severity);
        const size = 20 + Math.min(c.cases, 24) * 2.2;
        return (
          <button
            key={c.id}
            type="button"
            className={`hotspot hotspot--${sev} ${selectedId === c.id ? 'is-selected' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: size, height: size }}
            onClick={() => onSelect(c.id)}
            title={`${c.village} · ${c.cases} ${t('cases')}`}
          >
            <span className="hotspot-ring" />
            <span className="hotspot-count">{c.cases}</span>
            <span className="hotspot-label">{c.village}</span>
          </button>
        );
      })}

      {!clusters.length && <div className="map-empty">{t('map_empty')}</div>}

      <div className="map-legend map-legend--officer">
        <span><i className="dot dot--high" /> {t('legend_high')}</span>
        <span><i className="dot dot--medium" /> {t('legend_medium')}</span>
        <span><i className="dot dot--low" /> {t('legend_low')}</span>
        <span className="map-hint">{t('map_hint')}</span>
      </div>
    </div>
  );
}

export default function Officer({ publicView = false }) {
  const { user, lang, getToken, logout } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab = publicView ? (tabParam === 'alerts' ? 'alerts' : 'map') : tabParam || 'map';

  const [stats, setStats] = useState(null);
  const [clusters, setClusters] = useState([]);
  const [advisories, setAdvisories] = useState([]);
  const [residues, setResidues] = useState([]);
  const [farms, setFarms] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [advForm, setAdvForm] = useState({
    title: '', issue: '', crop: 'wheat', severity: 'medium', village: '', radius: 10, message: '',
  });

  const loadCore = useCallback(() => {
    Promise.allSettled([
      getOfficerStats(),
      getClusters({ radius_km: 5, only_issues: false, days: 30 }),
      getOutbreaks({ days: 30 }),
      getAdvisories({}),
    ]).then(([st, cl, ob, ad]) => {
      if (st.status === 'fulfilled') setStats(st.value);
      setClusters(normalizeClusters(cl.status === 'fulfilled' ? cl.value : null, ob.status === 'fulfilled' ? ob.value : null));
      if (ad.status === 'fulfilled' && Array.isArray(ad.value)) setAdvisories(ad.value);
      setLoading(false);
    });
  }, []);

  const loadExtra = useCallback(() => {
    listResidues({ include_past: true }).then((l) => setResidues(Array.isArray(l) ? l : [])).catch(() => {});
    getAllFarms().then((l) => setFarms(Array.isArray(l) ? l : [])).catch(() => {});
    listBuyers().then((l) => setBuyers(Array.isArray(l) ? l : [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadCore();
    loadExtra();
  }, [loadCore, loadExtra]);

  const selected = useMemo(() => clusters.find((c) => c.id === selectedId) || null, [clusters, selectedId]);

  function goTab(next) {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p, { replace: true });
    setNotice('');
    setError('');
  }

  function pickTemplate(e) {
    const tpl = ADVISORY_TEMPLATES.find((x) => x.id === e.target.value);
    if (!tpl) return;
    const v = advForm.village || user?.village || '';
    setAdvForm({
      ...advForm,
      crop: tpl.crop,
      issue: tpl.issue,
      severity: tpl.severity,
      title: tpl.title,
      message: `${tpl.title}: ${tpl.issue} has been reported near ${v || 'your village'}. Check your ${CROP_NAME(tpl.crop, 'en').toLowerCase()} crop today and follow the treatment advice in CropCycle AI.`,
    });
  }

  async function broadcast(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!user || user.role !== 'officer') {
      setError(t('officer_only'));
      return;
    }
    if (!advForm.title.trim() || !advForm.issue.trim() || !advForm.village) {
      setError('Add a title, issue name and village.');
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      const v = villageByName(advForm.village) || DEFAULT_LOCATION;
      const message = advForm.message.trim() || `${advForm.title}. ${advForm.issue} reported near ${advForm.village}. Take action today.`;
      const msgObj = { en: message, hi: message, pa: message, do: message };
      const created = await createAdvisory(token, {
        title: advForm.title.trim(),
        issue_name: advForm.issue.trim(),
        crop_type: advForm.crop,
        severity: advForm.severity,
        village: advForm.village,
        radius_km: Number(advForm.radius) || 10,
        latitude: v.lat,
        longitude: v.lng,
        message: msgObj,
      });
      setAdvisories((list) => [created, ...list]);
      setNotice(t('adv_sent'));
      setAdvForm({ title: '', issue: '', crop: 'wheat', severity: 'medium', village: advForm.village, radius: 10, message: '' });
      loadCore();
    } catch (err) {
      setError(err?.message || 'Could not send the advisory.');
    } finally {
      setBusy(false);
    }
  }

  const allowedTabs = publicView ? ['map', 'alerts'] : ['map', 'alerts', 'supply', 'directory'];
  const tabItems = [
    { id: 'map', label: t('heatmap'), icon: 'map' },
    { id: 'alerts', label: t('village_alerts'), icon: 'alert' },
    { id: 'supply', label: t('supply_chain'), icon: 'truck' },
    { id: 'directory', label: t('directory'), icon: 'grid' },
  ].filter((x) => allowedTabs.includes(x.id));

  const canBroadcast = user?.role === 'officer';

  return (
    <div className="officer-shell">
      <aside className="officer-side">
        <div className="officer-brand">
          <span className="brand-name">CropCycle AI</span>
          <small>{t('hub_officer')} · District Command</small>
        </div>
        <nav className="officer-nav">
          {tabItems.map((it) => (
            <button key={it.id} type="button" className={`officer-nav-btn ${tab === it.id ? 'is-active' : ''}`} onClick={() => goTab(it.id)}>
              <Icon name={it.icon} size={17} /> {it.label}
            </button>
          ))}
        </nav>
        <div className="officer-side-foot">
          <Link to="/" className="side-link"><Icon name="arrow" size={15} /> {t('main_site')}</Link>
          {user ? (
            <div className="side-user">
              <span className="side-user-ico"><Icon name="user" size={16} /></span>
              <div>
                <strong>{user.name}</strong>
                <small>{titleCase(user.role)}</small>
              </div>
              <button type="button" className="icon-btn" title={t('sign_out')} onClick={async () => { await logout(); navigate('/'); }}>
                <Icon name="logout" size={16} />
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-amber btn-sm btn-block">{t('sign_in')}</Link>
          )}
        </div>
      </aside>

      <div className="officer-main">
        <div className="officer-top">
          <div className="officer-mobile-brand brand-name">CropCycle AI</div>
          <Link to="/" className="officer-home-link">{t('main_site')}</Link>
          <div className="officer-tabs">
            {tabItems.map((it) => (
              <button key={it.id} type="button" className={`chip-btn ${tab === it.id ? 'is-active' : ''}`} onClick={() => goTab(it.id)}>
                {it.label}
              </button>
            ))}
          </div>
          <LangPills />
        </div>

        {tab === 'map' && (
          <div className="officer-content">
            <div className="officer-head">
              <div>
                <div className="eyebrow eyebrow--light">{t('hub_officer')} · GIS</div>
                <h1 className="display display--md">{t('officer_title')}</h1>
                <p className="page-sub">{t('officer_sub')}</p>
              </div>
            </div>

            {loading ? (
              <div className="empty-box empty-box--dark"><span className="spinner" /> {t('loading')}</div>
            ) : (
              <div className="officer-grid">
                <div className="officer-map-col">
                  <OutbreakMap clusters={clusters} selectedId={selectedId} onSelect={setSelectedId} t={t} />
                  {selected && (
                    <div className="card card--cream cluster-detail">
                      <div className="card-head">
                        <div>
                          <div className="eyebrow">{t('cluster_table')}</div>
                          <h3 className="h3">{selected.village}</h3>
                        </div>
                        <span className={`pill pill--${sevClass(selected.severity) === 'high' ? 'red' : sevClass(selected.severity) === 'medium' ? 'amber' : 'green'}`}>
                          {titleCase(selected.severity)}
                        </span>
                      </div>
                      <div className="profile-grid">
                        <div><span className="mini-label">{t('cluster_issue')}</span><strong>{selected.issue}</strong></div>
                        <div><span className="mini-label">{t('cluster_cases')}</span><strong>{selected.cases}</strong></div>
                        <div><span className="mini-label">{t('adv_radius')}</span><strong>{num(selected.radiusKm, 0)} km</strong></div>
                        <div><span className="mini-label">GPS</span><strong>{selected.lat.toFixed(3)}, {selected.lng.toFixed(3)}</strong></div>
                      </div>
                    </div>
                  )}

                  <section className="card card--dark table-card">
                    <h3 className="h3 h3--light">{t('cluster_table')}</h3>
                    {clusters.length ? (
                      <div className="table-scroll">
                        <table className="data-table data-table--dark">
                          <thead>
                            <tr><th>{t('cluster_village')}</th><th>{t('cluster_issue')}</th><th>{t('cluster_cases')}</th><th>{t('adv_severity')}</th></tr>
                          </thead>
                          <tbody>
                            {clusters.map((c) => (
                              <tr key={c.id} onClick={() => setSelectedId(c.id)} className={selectedId === c.id ? 'is-selected' : ''}>
                                <td>{c.village}</td>
                                <td>{c.issue}</td>
                                <td>{c.cases}</td>
                                <td><span className={`pill pill--${sevClass(c.severity) === 'high' ? 'red' : sevClass(c.severity) === 'medium' ? 'amber' : 'green'}`}>{titleCase(c.severity)}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="section-sub section-sub--light">{t('no_clusters')}</p>
                    )}
                  </section>
                </div>

                <div className="officer-side-col">
                  <section className="card card--dark telemetry-card">
                    <div className="eyebrow eyebrow--light">{t('district_telemetry')}</div>
                    <div className="telemetry-grid">
                      <div className="telemetry-tile"><span>{t('stat_farms')}</span><strong>{stats?.total_farms ?? 0}</strong></div>
                      <div className="telemetry-tile"><span>{t('stat_scans')}</span><strong>{stats?.total_scans ?? 0}</strong></div>
                      <div className="telemetry-tile telemetry-tile--ok"><span>{t('stat_clean')}</span><strong>{stats?.clean_scans ?? 0}</strong></div>
                      <div className="telemetry-tile telemetry-tile--bad"><span>{t('stat_contaminated')}</span><strong>{stats?.contaminated_scans ?? 0}</strong></div>
                      <div className="telemetry-tile"><span>{t('stat_invasive')}</span><strong>{stats?.invasive_alerts ?? 0}</strong></div>
                      <div className="telemetry-tile"><span>{t('stat_advisories')}</span><strong>{stats?.active_advisories ?? 0}</strong></div>
                      <div className="telemetry-tile telemetry-tile--wide"><span>{t('stat_routed')}</span><strong>{num(stats?.residue_kg_routed?.total_kg ?? 0, 0)} kg</strong></div>
                      <div className="telemetry-tile telemetry-tile--wide"><span>{t('stat_co2')}</span><strong>{num(stats?.estimated_co2e_saved_kg ?? 0, 1)} kg</strong></div>
                    </div>
                  </section>

                  <section className="card card--cream advisory-form-card">
                    <div className="eyebrow">{t('broadcast_title')}</div>
                    <p className="section-sub section-sub--dark">{t('broadcast_sub')}</p>
                    {!canBroadcast && <div className="callout callout--amber callout--sm"><Icon name="alert" size={16} /><div>{t('officer_only')}</div></div>}
                    <form onSubmit={broadcast}>
                      <label className="field-label" htmlFor="adv-tpl">Template</label>
                      <select id="adv-tpl" className="input" defaultValue="" onChange={pickTemplate}>
                        <option value="">—</option>
                        {ADVISORY_TEMPLATES.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                      </select>
                      <label className="field-label" htmlFor="adv-title">{t('adv_title')}</label>
                      <input id="adv-title" className="input" value={advForm.title} onChange={(e) => setAdvForm({ ...advForm, title: e.target.value })} placeholder={t('adv_title')} />
                      <div className="form-grid-2">
                        <div>
                          <label className="field-label" htmlFor="adv-issue">{t('issue_name')}</label>
                          <input id="adv-issue" className="input" value={advForm.issue} onChange={(e) => setAdvForm({ ...advForm, issue: e.target.value })} placeholder={t('issue_name')} />
                        </div>
                        <div>
                          <label className="field-label" htmlFor="adv-crop">{t('adv_crop')}</label>
                          <select id="adv-crop" className="input" value={advForm.crop} onChange={(e) => setAdvForm({ ...advForm, crop: e.target.value })}>
                            {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="field-label" htmlFor="adv-village">{t('adv_village')}</label>
                          <select id="adv-village" className="input" value={advForm.village} onChange={(e) => setAdvForm({ ...advForm, village: e.target.value })}>
                            <option value="">—</option>
                            {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="field-label" htmlFor="adv-sev">{t('adv_severity')}</label>
                          <select id="adv-sev" className="input" value={advForm.severity} onChange={(e) => setAdvForm({ ...advForm, severity: e.target.value })}>
                            <option value="low">{t('legend_low')}</option>
                            <option value="medium">{t('legend_medium')}</option>
                            <option value="high">{t('legend_high')}</option>
                          </select>
                        </div>
                        <div>
                          <label className="field-label" htmlFor="adv-radius">{t('adv_radius')}</label>
                          <input id="adv-radius" className="input" type="number" min="1" max="100" value={advForm.radius} onChange={(e) => setAdvForm({ ...advForm, radius: e.target.value })} />
                        </div>
                      </div>
                      <label className="field-label" htmlFor="adv-msg">{t('adv_message')}</label>
                      <textarea id="adv-msg" className="input textarea" rows={3} value={advForm.message} onChange={(e) => setAdvForm({ ...advForm, message: e.target.value })} />
                      {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}
                      {notice && <div className="form-ok"><Icon name="check" size={15} /> {notice}</div>}
                      <button type="submit" className="btn btn-amber btn-block" disabled={busy || !canBroadcast}>
                        <Icon name="alert" size={16} /> {busy ? t('broadcasting') : t('broadcast_btn')}
                      </button>
                    </form>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="officer-content">
            <div className="officer-head">
              <div>
                <div className="eyebrow eyebrow--light">{t('hub_officer')} · {t('village_alerts')}</div>
                <h1 className="display display--md">{t('alerts_title')}</h1>
                <p className="page-sub">{t('audio_sub')}</p>
              </div>
            </div>
            {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
            {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}
            <div className="officer-grid">
              <div className="officer-map-col">
                {advisories.length ? (
                  <div className="grid-2">
                    {advisories.map((a) => <AdvisoryCard key={a.id} adv={a} lang={lang} />)}
                  </div>
                ) : (
                  <div className="empty-box empty-box--dark">{t('no_advisory_yet')}</div>
                )}
              </div>
              <div className="officer-side-col">
                <section className="card card--cream advisory-form-card">
                  <div className="eyebrow">{t('broadcast_title')}</div>
                  <p className="section-sub section-sub--dark">{t('broadcast_sub')}</p>
                  {!canBroadcast && <div className="callout callout--amber callout--sm"><Icon name="alert" size={16} /><div>{t('officer_only')}</div></div>}
                  <form onSubmit={broadcast}>
                    <label className="field-label" htmlFor="adv2-title">{t('adv_title')}</label>
                    <input id="adv2-title" className="input" value={advForm.title} onChange={(e) => setAdvForm({ ...advForm, title: e.target.value })} />
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label" htmlFor="adv2-issue">{t('issue_name')}</label>
                        <input id="adv2-issue" className="input" value={advForm.issue} onChange={(e) => setAdvForm({ ...advForm, issue: e.target.value })} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="adv2-crop">{t('adv_crop')}</label>
                        <select id="adv2-crop" className="input" value={advForm.crop} onChange={(e) => setAdvForm({ ...advForm, crop: e.target.value })}>
                          {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="adv2-village">{t('adv_village')}</label>
                        <select id="adv2-village" className="input" value={advForm.village} onChange={(e) => setAdvForm({ ...advForm, village: e.target.value })}>
                          <option value="">—</option>
                          {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="adv2-sev">{t('adv_severity')}</label>
                        <select id="adv2-sev" className="input" value={advForm.severity} onChange={(e) => setAdvForm({ ...advForm, severity: e.target.value })}>
                          <option value="low">{t('legend_low')}</option>
                          <option value="medium">{t('legend_medium')}</option>
                          <option value="high">{t('legend_high')}</option>
                        </select>
                      </div>
                    </div>
                    <label className="field-label" htmlFor="adv2-msg">{t('adv_message')}</label>
                    <textarea id="adv2-msg" className="input textarea" rows={3} value={advForm.message} onChange={(e) => setAdvForm({ ...advForm, message: e.target.value })} />
                    <button type="submit" className="btn btn-amber btn-block" disabled={busy || !canBroadcast}>
                      <Icon name="alert" size={16} /> {busy ? t('broadcasting') : t('broadcast_btn')}
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </div>
        )}

        {tab === 'supply' && (
          <div className="officer-content">
            <div className="officer-head">
              <div>
                <div className="eyebrow eyebrow--light">{t('hub_officer')} · {t('supply_chain')}</div>
                <h1 className="display display--md">{t('supply_title')}</h1>
                <p className="page-sub">{t('supply_sub')}</p>
              </div>
            </div>
            {residues.length ? (
              <div className="residue-grid">
                {residues.map((r) => {
                  const clean = String(r.health_status || '').toLowerCase().includes('clean');
                  return (
                    <article key={r.id} className="residue-card card card--cream">
                      <div className="residue-head">
                        <h3 className="h3">{CROP_NAME(r.crop_type, lang)}</h3>
                        <span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>{clean ? t('clean') : t('contaminated')}</span>
                      </div>
                      <div className="residue-sub">{r.village || '—'} · {titleCase(r.status || 'available')}</div>
                      <div className="residue-stats">
                        <div><span className="mini-label">{t('quantity')}</span><strong>{num((Number(r.quantity_kg) || 0) / 100, 1)} qt</strong></div>
                        <div><span className="mini-label">{t('rate')}</span><strong>{inr((Number(r.estimated_price_per_kg) || 0) * 100)}{t('per_qtl')}</strong></div>
                      </div>
                      <p className="residue-note">
                        {t('allowed_outlets')}: {(r.allowed_outlets || []).length ? r.allowed_outlets.map(titleCase).join(', ') : '—'}
                        {(r.blocked_outlets || []).length ? ` · ${t('blocked_outlets')}: ${r.blocked_outlets.map(titleCase).join(', ')}` : ''}
                      </p>
                      <div className="residue-sub">{formatDate(r.availability_date, lang)}</div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box empty-box--dark">{t('no_supply')}</div>
            )}
          </div>
        )}

        {tab === 'directory' && (
          <div className="officer-content">
            <div className="officer-head">
              <div>
                <div className="eyebrow eyebrow--light">{t('hub_officer')} · {t('directory')}</div>
                <h1 className="display display--md">{t('directory_title')}</h1>
                <p className="page-sub">{t('officer_sub')}</p>
              </div>
            </div>
            <div className="officer-grid">
              <div className="officer-map-col">
                <section className="card card--dark table-card">
                  <h3 className="h3 h3--light">{t('my_farms')} ({farms.length})</h3>
                  {farms.length ? (
                    <div className="table-scroll">
                      <table className="data-table data-table--dark">
                        <thead><tr><th>{t('farm')}</th><th>{t('village_label')}</th><th>{t('crops_label')}</th><th>{t('area')}</th></tr></thead>
                        <tbody>
                          {farms.map((f) => (
                            <tr key={f.id}>
                              <td>{f.name || '—'}</td>
                              <td>{f.village || '—'}</td>
                              <td>{CROP_NAME(f.crop_type, lang)}</td>
                              <td>{num(f.area, 1)} ac</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="section-sub section-sub--light">{t('no_directory')}</p>
                  )}
                </section>
              </div>
              <div className="officer-side-col">
                <section className="card card--dark table-card">
                  <h3 className="h3 h3--light">{t('registered_buyers')} ({buyers.length})</h3>
                  {buyers.length ? (
                    <ul className="dir-list">
                      {buyers.map((b) => (
                        <li key={b.id}>
                          <div>
                            <strong>{b.name}</strong>
                            <small>{buyerTypeLabel(b.buyer_type)} · {b.address || '—'}</small>
                          </div>
                          <span className="meta">{inr((Number(b.price_per_kg) || 0) * 100)}{t('per_qtl')}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="section-sub section-sub--light">{t('no_buyers')}</p>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
