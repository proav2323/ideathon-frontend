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

function statusOf(c) {
  const sev = sevClass(c.severity);
  if (sev === 'high') return 'active';
  if (sev === 'medium') return 'monitoring';
  return 'resolved';
}

function districtOf(user) {
  const v = user?.village ? villageByName(user.village) : null;
  if (v && v.region.includes('Kathua')) return 'Kathua';
  if (user?.village && /kathua|parole|barnoti|hiranagar|lakhanpur|marheen/i.test(user.village)) return 'Kathua';
  if (v) return v.region.split(',')[0];
  return 'Kathua';
}

function MapPanel({ clusters, selectedId, onSelect, t }) {
  const bounds = useMemo(() => {
    if (clusters.length) {
      const lats = clusters.map((c) => c.lat);
      const lngs = clusters.map((c) => c.lng);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const padLat = Math.max(0.03, (maxLat - minLat) * 0.4);
      const padLng = Math.max(0.04, (maxLng - minLng) * 0.4);
      return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLng: minLng - padLng, maxLng: maxLng + padLng };
    }
    const c = DEFAULT_LOCATION;
    return { minLat: c.lat - 0.14, maxLat: c.lat + 0.14, minLng: c.lng - 0.18, maxLng: c.lng + 0.18 };
  }, [clusters]);

  const pos = (c) => ({
    x: Math.min(92, Math.max(8, ((c.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100)),
    y: Math.min(88, Math.max(12, ((bounds.maxLat - c.lat) / (bounds.maxLat - bounds.minLat)) * 100)),
  });

  return (
    <div className="map-panel">
      <img src="/img/gis-kathua-aerial.webp" alt="District outbreak map" />
      {clusters.map((c, i) => {
        const p = pos(c);
        const sev = sevClass(c.severity);
        const size = 26 + Math.min(c.cases, 10) * 2;
        return (
          <button
            key={c.id}
            type="button"
            className={`map-pin map-pin--${sev} ${selectedId === c.id ? 'is-selected' : ''}`}
            style={{ left: `${Math.min(94, Math.max(6, p.x + (i ? (i % 2 ? 3.5 : -3.5) : 0)))}%`, top: `${p.y}%`, width: size, height: size }}
            onClick={() => onSelect(c.id)}
            title={`${c.village} · ${c.cases} ${t('cases')}`}
          >
            {c.cases}
          </button>
        );
      })}
      {!clusters.length && <div className="map-empty">{t('map_empty')}</div>}
      <div className="map-zoom" aria-hidden="true"><span>+</span><span>−</span></div>
      <div className="map-legend map-legend--officer">
        <span><i className="dot dot--high" /> {t('legend_high')}</span>
        <span><i className="dot dot--medium" /> {t('legend_medium')}</span>
        <span><i className="dot dot--low" /> {t('legend_low')}</span>
      </div>
      <div className="map-credit">CropCycle GIS · {clusters.length} clusters</div>
    </div>
  );
}

function BarChart({ groups, legend }) {
  const max = Math.max(1, ...groups.flatMap((g) => g.bars.map((b) => b.value)));
  const ticks = [max, Math.round(max * 0.66), Math.round(max * 0.33), 0];
  return (
    <div className="chart-wrap">
      <div className="chart-inner">
        <div className="bar-chart">
          <div className="chart-grid-lines">{[0, 1, 2, 3].map((i) => <i key={i} />)}</div>
          {groups.map((g) => (
            <div key={g.label} className="bar-group" style={{ flexDirection: 'column', justifyContent: 'flex-end', gap: 0 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 8, height: '100%', width: '100%' }}>
                {g.bars.map((b) => (
                  <div key={b.label} className="bar-col" title={`${b.label}: ${b.value}`}>
                    <div className={`bar ${b.amber ? 'bar--amber' : ''}`} style={{ height: `${Math.max(1, (b.value / max) * 100)}%` }} />
                  </div>
                ))}
              </div>
              <div className="bar-label" style={{ position: 'absolute', bottom: -22 }}>{g.label}</div>
            </div>
          ))}
        </div>
        <div style={{ height: 26 }} />
        {legend ? (
          <div className="chart-legend">
            <span><i /> {legend[0]}</span>
            <span><i className="amber" /> {legend[1]}</span>
          </div>
        ) : null}
      </div>
      <div className="chart-y" style={{ left: 30 }}>{ticks.map((v, i) => <span key={i}>{v}</span>)}</div>
    </div>
  );
}

export default function Officer({ publicView = false }) {
  const { user, lang, getToken, logout } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const isOfficer = user?.role === 'officer';
  const tab = publicView ? 'outbreaks' : (tabParam === 'outbreaks' || tabParam === 'subsidies' ? tabParam : (isOfficer ? (tabParam || 'hq') : tabParam === 'hq' ? 'hq' : (tabParam || 'hq')));
  const district = districtOf(user);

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
  const [advForm, setAdvForm] = useState({ title: '', issue: '', crop: 'wheat', severity: 'medium', village: '', radius: 10, message: '' });
  const [markForm, setMarkForm] = useState({ issue: 'Fall Armyworm', crop: 'maize', severity: 'medium', village: '', notes: '' });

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
    if (!isOfficer) {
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

  async function markOutbreak(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!isOfficer) {
      setError(t('officer_only'));
      return;
    }
    if (!markForm.issue.trim() || !markForm.village) {
      setError('Add the disease and the village.');
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      const v = villageByName(markForm.village) || DEFAULT_LOCATION;
      const note = markForm.notes.trim() || `${markForm.issue} reported in ${markForm.village}. Scout the cluster and follow containment guidance.`;
      await createAdvisory(token, {
        title: `Outbreak alert: ${markForm.issue.trim()}`,
        issue_name: markForm.issue.trim(),
        crop_type: markForm.crop,
        severity: markForm.severity,
        village: markForm.village,
        radius_km: 5,
        latitude: v.lat,
        longitude: v.lng,
        message: { en: note, hi: note, pa: note, do: note },
      });
      setNotice('Outbreak marked and alert sent.');
      setMarkForm({ ...markForm, notes: '' });
      loadCore();
    } catch (err) {
      setError(err?.message || 'Could not mark the outbreak.');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const rows = [['type', 'name', 'village', 'crop', 'status', 'quantity_qtl']];
    residues.forEach((r) => rows.push([
      'residue', r.id || '', r.village || '', r.crop_type || '', r.health_status || '',
      String(Math.round(((Number(r.quantity_kg) || 0) / 100) * 10) / 10),
    ]));
    clusters.forEach((c) => rows.push(['outbreak', c.issue || '', c.village || '', '', statusOf(c), String(c.cases || 0)]));
    const csv = rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cropcycle-${district.toLowerCase()}-office.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const statusQt = useMemo(() => {
    let clean = 0;
    let contam = 0;
    residues.forEach((r) => {
      const q = (Number(r.quantity_kg) || 0) / 100;
      if (String(r.health_status || '').toLowerCase().includes('clean')) clean += q; else contam += q;
    });
    return { clean: Math.round(clean), contam: Math.round(contam) };
  }, [residues]);

  const villageQt = useMemo(() => {
    const map = new Map();
    residues.forEach((r) => {
      const key = (r.village || villageLabel(r) || 'Other').split(',')[0].trim();
      const g = map.get(key) || { clean: 0, contam: 0 };
      const q = (Number(r.quantity_kg) || 0) / 100;
      if (String(r.health_status || '').toLowerCase().includes('clean')) g.clean += q; else g.contam += q;
      map.set(key, g);
    });
    return [...map.entries()].slice(0, 4).map(([label, g]) => ({
      label, bars: [{ label: 'Clean', value: Math.round(g.clean) }, { label: 'Contaminated', value: Math.round(g.contam), amber: true }],
    }));
  }, [residues]);

  function villageLabel(r) {
    const f = farms.find((x) => x.id === r.farm_id);
    return f?.village || f?.name || '';
  }

  const counts = useMemo(() => {
    const c = { active: 0, monitoring: 0, resolved: 0 };
    clusters.forEach((x) => { c[statusOf(x)] += 1; });
    if (!clusters.length) {
      advisories.forEach((a) => {
        const s = sevClass(a.severity);
        if (s === 'high') c.active += 1; else if (s === 'medium') c.monitoring += 1; else c.resolved += 1;
      });
    }
    return c;
  }, [clusters, advisories]);

  const activity = useMemo(() => {
    const list = [];
    clusters.forEach((c) => list.push({
      title: `${titleCase(c.severity)}-severity ${c.issue} alert marked`,
      sub: `${c.village} · ${c.cases} ${t('cases')}`,
      date: c.date ? String(c.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
    }));
    advisories.slice(0, 6).forEach((a) => list.push({
      title: `Advisory published: ${a.title || a.issue_name || 'Village advisory'}`,
      sub: `${a.village || district} · ${titleCase(a.severity || 'medium')}`,
      date: a.created_at ? String(a.created_at).slice(0, 10) : '',
    }));
    residues.slice(0, 4).forEach((r) => list.push({
      title: `Residue lot listed for ${CROP_NAME(r.crop_type, 'en')}`,
      sub: `${r.village || villageLabel(r) || district} · ${String(r.health_status || 'clean')}`,
      date: r.created_at ? String(r.created_at).slice(0, 10) : '',
    }));
    return list.slice(0, 6);
  }, [clusters, advisories, residues, farms, district, t]);

  const tabItems = publicView
    ? [{ id: 'outbreaks', label: t('office_outbreaks'), icon: 'alert' }]
    : [
        { id: 'hq', label: t('office_hq'), icon: 'grid' },
        { id: 'outbreaks', label: t('office_outbreaks'), icon: 'alert' },
        { id: 'subsidies', label: t('office_subsidies'), icon: 'megaphone' },
      ];

  const pageTitle = tab === 'hq' ? `${district} District Office HQ` : tab === 'outbreaks' ? `${district} ${t('office_outbreak_map')}` : `${district} ${t('office_subsidies')}`;
  const subName = user?.name || 'District Officer';

  return (
    <div className="officer-shell">
      <div className="officer-bg" />
      <header className="officer-topbar">
        <div className="officer-topbar-inner">
          <div className="officer-title-block">
            <span className="brand-name">CropCycle AI · Government Officer HQ</span>
            <small>{subName} · {t('office_assigned')}: {district}</small>
          </div>
          <div className="officer-top-actions">
            <LangPills />
            <Link to="/" className="btn btn-ghost-dark btn-sm">{t('main_site')}</Link>
            {user ? (
              <button type="button" className="btn btn-ghost-dark btn-sm" onClick={async () => { await logout(); navigate('/'); }}>
                {t('sign_out')}
              </button>
            ) : (
              <Link to="/login" className="btn btn-amber btn-sm">{t('sign_in')}</Link>
            )}
          </div>
        </div>
      </header>

      <div className="officer-main">
        <div className="officer-head-row">
          <div>
            <h1>{pageTitle}</h1>
            <p>{tab === 'hq' ? `Data scoped strictly to your assigned district (${district}).` : tab === 'outbreaks' ? 'Village-level clusters only.' : 'Publish advisories, subsidy notices and review district supply.'}</p>
          </div>
          {tab === 'hq' && (
            <button type="button" className="btn btn-amber" onClick={exportCsv}>
              <Icon name="download" size={16} /> {t('office_export')}
            </button>
          )}
        </div>

        {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
        {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

        {loading ? (
          <div className="empty-box empty-box--dark"><span className="spinner" /> {t('loading')}</div>
        ) : null}

        {/* ---------------- OFFICE HQ ---------------- */}
        {!loading && tab === 'hq' && (
          <>
            <div className="stat-row">
              <div className="stat-card stat-card--pink"><span>{t('office_active')}</span><strong>{counts.active}</strong></div>
              <div className="stat-card stat-card--cream"><span>{t('office_monitoring')}</span><strong>{counts.monitoring}</strong></div>
              <div className="stat-card stat-card--green"><span>{t('office_resolved')}</span><strong>{counts.resolved}</strong></div>
            </div>

            <div className="officer-two-col">
              <section className="chart-card">
                <h3>{t('office_supply_status')}</h3>
                <BarChart
                  groups={[
                    { label: 'Clean', bars: [{ label: 'Clean', value: statusQt.clean }] },
                    { label: 'Contaminated', bars: [{ label: 'Contaminated', value: statusQt.contam }] },
                  ]}
                />
              </section>
              <section className="chart-card">
                <h3>{t('office_supply_village')}</h3>
                {villageQt.length ? (
                  <BarChart groups={villageQt} legend={['Clean', 'Contaminated']} />
                ) : (
                  <p className="section-sub section-sub--dark">No residue supply listed yet.</p>
                )}
              </section>
            </div>

            <section className="activity-card">
              <h3>{t('office_recent')}</h3>
              {activity.length ? activity.map((a, i) => (
                <div key={i} className="activity-row">
                  <div>
                    <strong>{a.title}</strong>
                    <small>{a.sub}</small>
                  </div>
                  <time>{a.date}</time>
                </div>
              )) : (
                <p className="section-sub section-sub--dark">{t('no_advisory_yet')}</p>
              )}
            </section>
          </>
        )}

        {/* ---------------- OUTBREAKS ---------------- */}
        {!loading && tab === 'outbreaks' && (
          <div className="outbreak-grid">
            <div>
              <MapPanel clusters={clusters} selectedId={selectedId} onSelect={setSelectedId} t={t} />
              <div className="outbreak-list">
                {clusters.length ? clusters.map((c) => {
                  const st = statusOf(c);
                  const sev = sevClass(c.severity);
                  const cropLabel = CROP_NAME(c.crop_type || 'maize', lang);
                  return (
                    <article key={c.id} className={`outbreak-card ${selectedId === c.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(c.id)}>
                      <div className="outbreak-card-top">
                        <div>
                          <h3>{c.issue} · {cropLabel}</h3>
                          <div className="alert-meta">{c.village}, {district} · Severity: {sev} · Status: {st}</div>
                        </div>
                        <span className={`pill pill--${sev === 'high' ? 'red' : sev === 'medium' ? 'amber' : 'green'}`}>{st === 'active' ? t('office_active') : st === 'monitoring' ? t('office_monitoring') : t('office_resolved')}</span>
                      </div>
                      <p>Cluster spotted across {c.cases} plot{c.cases === 1 ? '' : 's'} near the village belt; field scouting and containment guidance advised.</p>
                      {isOfficer ? (
                        <div className="btn-row">
                          <button type="button" className="btn btn-outline-dark btn-sm" onClick={(e) => { e.stopPropagation(); setMarkForm({ ...markForm, issue: c.issue, crop: c.crop_type || 'maize', severity: sev, village: c.village }); }}>Edit</button>
                          <button type="button" className="btn btn-green btn-sm" onClick={(e) => { e.stopPropagation(); goTab('subsidies'); }}>{t('office_mark')}</button>
                        </div>
                      ) : null}
                    </article>
                  );
                }) : (
                  <div className="empty-box empty-box--dark">{t('no_clusters')}</div>
                )}
              </div>
            </div>

            <div className="outbreak-side">
              {!publicView && (
                <section className="panel-soft">
                  <h3>{t('office_mark_title')}</h3>
                  {!isOfficer && <div className="callout callout--amber callout--sm" style={{ marginTop: 8 }}><Icon name="alert" size={16} /><div>{t('officer_only')}</div></div>}
                  <form onSubmit={markOutbreak}>
                    <label className="field-label" htmlFor="mk-issue">{t('office_disease')}</label>
                    <input id="mk-issue" className="input" value={markForm.issue} onChange={(e) => setMarkForm({ ...markForm, issue: e.target.value })} placeholder="Fall Armyworm" />
                    <label className="field-label" htmlFor="mk-crop">{t('office_affected_crop')}</label>
                    <select id="mk-crop" className="input" value={markForm.crop} onChange={(e) => setMarkForm({ ...markForm, crop: e.target.value })}>
                      {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                    </select>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label" htmlFor="mk-sev">{t('office_severity')}</label>
                        <select id="mk-sev" className="input" value={markForm.severity} onChange={(e) => setMarkForm({ ...markForm, severity: e.target.value })}>
                          <option value="low">{t('legend_low')}</option>
                          <option value="medium">{t('legend_medium')}</option>
                          <option value="high">{t('legend_high')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="mk-village">{t('office_village_area')}</label>
                        <select id="mk-village" className="input" value={markForm.village} onChange={(e) => setMarkForm({ ...markForm, village: e.target.value })}>
                          <option value="">—</option>
                          {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                        </select>
                      </div>
                    </div>
                    <label className="field-label" htmlFor="mk-notes">{t('office_notes')}</label>
                    <textarea id="mk-notes" className="input textarea" rows={3} value={markForm.notes} onChange={(e) => setMarkForm({ ...markForm, notes: e.target.value })} placeholder={t('office_notes_ph')} />
                    <button type="submit" className="btn btn-amber btn-block" disabled={busy || !isOfficer}>
                      {busy ? t('broadcasting') : t('office_mark')}
                    </button>
                  </form>
                </section>
              )}

              {selected && (
                <section className="panel-soft">
                  <h3>{selected.village}</h3>
                  <div className="profile-grid">
                    <div><span className="mini-label">{t('cluster_issue')}</span><strong>{selected.issue}</strong></div>
                    <div><span className="mini-label">{t('cluster_cases')}</span><strong>{selected.cases}</strong></div>
                    <div><span className="mini-label">{t('adv_radius')}</span><strong>{num(selected.radiusKm, 0)} km</strong></div>
                    <div><span className="mini-label">GPS</span><strong>{selected.lat.toFixed(3)}, {selected.lng.toFixed(3)}</strong></div>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {/* ---------------- SUBSIDIES & ADVISORIES ---------------- */}
        {!loading && tab === 'subsidies' && (
          <>
            <div className="outbreak-grid">
              <div>
                {advisories.length ? (
                  <div className="grid-2">
                    {advisories.map((a) => <AdvisoryCard key={a.id} adv={a} lang={lang} />)}
                  </div>
                ) : (
                  <div className="empty-box empty-box--dark">{t('no_advisory_yet')}</div>
                )}

                <div className="panel-soft table-card">
                  <h3>{t('supply_title')} ({residues.length})</h3>
                  {residues.length ? (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead><tr><th>{t('crop_type')}</th><th>{t('village_label')}</th><th>{t('quantity')}</th><th>{t('rate')}</th><th>{t('health_status')}</th></tr></thead>
                        <tbody>
                          {residues.map((r) => {
                            const clean = String(r.health_status || '').toLowerCase().includes('clean');
                            return (
                              <tr key={r.id}>
                                <td>{CROP_NAME(r.crop_type, lang)}</td>
                                <td>{r.village || villageLabel(r) || '—'}</td>
                                <td>{num((Number(r.quantity_kg) || 0) / 100, 1)} qt</td>
                                <td>{inr((Number(r.estimated_price_per_kg) || 0) * 100)}{t('per_qtl')}</td>
                                <td><span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>{clean ? t('clean') : t('contaminated')}</span></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="section-sub section-sub--dark">{t('no_supply')}</p>
                  )}
                </div>
              </div>

              <div className="outbreak-side">
                <section className="panel-soft">
                  <h3>{t('broadcast_title')}</h3>
                  <p className="section-sub section-sub--dark" style={{ fontSize: 12.5 }}>{t('broadcast_sub')}</p>
                  {!isOfficer && <div className="callout callout--amber callout--sm"><Icon name="alert" size={16} /><div>{t('officer_only')}</div></div>}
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
                    </div>
                    <label className="field-label" htmlFor="adv-msg">{t('adv_message')}</label>
                    <textarea id="adv-msg" className="input textarea" rows={3} value={advForm.message} onChange={(e) => setAdvForm({ ...advForm, message: e.target.value })} />
                    <button type="submit" className="btn btn-amber btn-block" disabled={busy || !isOfficer}>
                      <Icon name="megaphone" size={16} /> {busy ? t('broadcasting') : t('broadcast_btn')}
                    </button>
                  </form>
                </section>
              </div>
            </div>

            <section className="panel-soft table-card">
              <h3>{t('directory_title')}</h3>
              <div className="outbreak-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 18 }}>
                <div>
                  <div className="mini-label">{t('my_farms')} ({farms.length})</div>
                  {farms.length ? (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead><tr><th>{t('farm')}</th><th>{t('village_label')}</th><th>{t('crops_label')}</th></tr></thead>
                        <tbody>
                          {farms.map((f) => (
                            <tr key={f.id}><td>{f.name || '—'}</td><td>{f.village || '—'}</td><td>{CROP_NAME(f.crop_type, lang)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="section-sub section-sub--dark">{t('no_directory')}</p>}
                </div>
                <div>
                  <div className="mini-label">{t('registered_buyers')} ({buyers.length})</div>
                  {buyers.length ? (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead><tr><th>{t('buyer_name')}</th><th>{t('buyer_type')}</th><th>{t('price_per_kg')}</th></tr></thead>
                        <tbody>
                          {buyers.map((b) => (
                            <tr key={b.id}><td>{b.name}</td><td>{buyerTypeLabel(b.buyer_type)}</td><td>{inr((Number(b.price_per_kg) || 0) * 100)}{t('per_qtl')}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="section-sub section-sub--dark">{t('no_buyers')}</p>}
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      <nav className="officer-tabs-bar" aria-label="Officer sections">
        {tabItems.map((it) => (
          <button key={it.id} type="button" className={`officer-tab ${tab === it.id ? 'is-active' : ''}`} onClick={() => goTab(it.id)}>
            <span className="officer-tab-ico">
              <Icon name={it.icon} size={19} />
              {it.id === 'outbreaks' && clusters.length ? <span className="bnav-badge">{clusters.length}</span> : null}
            </span>
            {it.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
