import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import BuyerMarket, { isCleanStatus } from '../components/BuyerMarket.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, villageByName, DEFAULT_LOCATION, buyerTypeLabel } from '../data.js';
import {
  listResidues, getResidue, nearbyBuyers, listBuyers, getMyFarms, createResidue, requestPickup,
} from '../api.js';
import { inr, num } from '../helpers.js';

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function acceptsContaminated(b) {
  if (b?.accepts_contaminated) return true;
  const type = String(b?.buyer_type || '').toLowerCase();
  return type.includes('biogas') || type.includes('compost');
}

function loadPickups() {
  try {
    const list = JSON.parse(localStorage.getItem('cc_pickups') || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function buyerIcon(type) {
  const s = String(type || '').toLowerCase();
  if (s.includes('biogas') || s.includes('biomass')) return 'bolt';
  if (s.includes('compost')) return 'recycle';
  if (s.includes('paper') || s.includes('packaging')) return 'doc';
  return 'leaf';
}

export default function Market() {
  const { user, lang, getToken } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const modeParam = params.get('mode');
  const mode = modeParam || (user?.role === 'buyer' ? 'buy' : 'sell');

  const loc = useMemo(() => {
    const v = user?.village ? villageByName(user.village) : null;
    return v ? { lat: v.lat, lng: v.lng, name: v.name } : { ...DEFAULT_LOCATION };
  }, [user]);

  const [residues, setResidues] = useState([]);
  const [myFarms, setMyFarms] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedBuyerId, setSelectedBuyerId] = useState(null);
  const [selectedResidueId, setSelectedResidueId] = useState(params.get('residue') || null);
  const [pickups, setPickups] = useState(loadPickups);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    farm_id: '', crop_type: 'wheat', qty: 20, health_status: 'clean', availability_date: isoDate(7),
  });
  const [loaded, setLoaded] = useState(false);

  const refreshResidues = useCallback(() => {
    return listResidues({ include_past: false })
      .then((list) => setResidues(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshResidues();
  }, [refreshResidues]);

  useEffect(() => {
    if (!user) {
      setMyFarms([]);
      return;
    }
    let on = true;
    getToken()
      .then((token) => token && getMyFarms(token))
      .then((list) => {
        if (!on) return;
        const farms = Array.isArray(list) ? list : [];
        setMyFarms(farms);
        setAddForm((f) => ({ ...f, farm_id: f.farm_id || farms[0]?.id || '' }));
      })
      .catch(() => {});
    return () => { on = false; };
  }, [user, getToken]);

  const loadBuyers = useCallback(() => {
    const center = user ? loc : DEFAULT_LOCATION;
    nearbyBuyers({ latitude: center.lat, longitude: center.lng, radius_km: 80 })
      .then((list) => setBuyers(Array.isArray(list) ? list : []))
      .catch(() => listBuyers().then((list) => setBuyers(Array.isArray(list) ? list : [])).catch(() => {}))
      .finally(() => setLoaded(true));
  }, [user, loc]);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  const myFarmIds = useMemo(() => new Set(myFarms.map((f) => f.id)), [myFarms]);
  const myResidues = useMemo(() => residues.filter((r) => myFarmIds.has(r.farm_id)), [residues, myFarmIds]);

  const selectedResidue = useMemo(() => {
    if (!selectedResidueId) return null;
    return residues.find((r) => r.id === selectedResidueId) || null;
  }, [residues, selectedResidueId]);

  useEffect(() => {
    if (!selectedResidueId && myResidues.length) setSelectedResidueId(myResidues[0].id);
  }, [myResidues, selectedResidueId]);

  useEffect(() => {
    if (!selectedResidueId || !loaded) return;
    if (residues.some((r) => r.id === selectedResidueId)) return;
    let on = true;
    getResidue(selectedResidueId)
      .then((r) => { if (on && r?.id) setResidues((list) => (list.some((x) => x.id === r.id) ? list : [r, ...list])); })
      .catch(() => {});
    return () => { on = false; };
  }, [selectedResidueId, residues, loaded]);

  const dirty = selectedResidue ? !isCleanStatus(selectedResidue.health_status) : false;

  const types = useMemo(() => {
    const s = new Set();
    buyers.forEach((b) => b.buyer_type && s.add(String(b.buyer_type)));
    return [...s];
  }, [buyers]);

  const visibleBuyers = useMemo(() => {
    const list = buyers.filter((b) => typeFilter === 'all' || String(b.buyer_type) === typeFilter);
    return [...list].sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
  }, [buyers, typeFilter]);

  const selectedBuyer = useMemo(
    () => visibleBuyers.find((b) => b.id === selectedBuyerId) || null,
    [visibleBuyers, selectedBuyerId],
  );

  useEffect(() => {
    if (!visibleBuyers.length) {
      setSelectedBuyerId(null);
      return;
    }
    const cur = visibleBuyers.find((b) => b.id === selectedBuyerId);
    const usable = (b) => !dirty || acceptsContaminated(b);
    if (cur && usable(cur)) return;
    const first = visibleBuyers.find(usable) || null;
    setSelectedBuyerId(first ? first.id : null);
  }, [visibleBuyers, selectedBuyerId, dirty]);

  function setMode(next) {
    const p = new URLSearchParams(params);
    p.set('mode', next);
    setParams(p, { replace: true });
    setNotice('');
    setError('');
  }

  async function schedulePickup() {
    setError('');
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: '/market' } });
      return;
    }
    if (!selectedResidue) {
      setError(t('no_residue_sub'));
      return;
    }
    if (!selectedBuyer) {
      setError('Select a buyer first.');
      return;
    }
    setBusy(true);
    try {
      await requestPickup(selectedResidue.id, {
        buyer_id: selectedBuyer.id,
        offered_price_per_kg: Number(selectedBuyer.price_per_kg) || 0,
        notes: `Pickup for ${CROP_NAME(selectedResidue.crop_type, 'en')} residue`,
      });
      const qtyKg = Number(selectedResidue.quantity_kg) || 0;
      const entry = {
        id: `${Date.now()}`,
        userId: user.id,
        buyerName: selectedBuyer.name,
        crop: CROP_NAME(selectedResidue.crop_type, 'en'),
        qtyKg,
        amount: Math.round(qtyKg * (Number(selectedBuyer.price_per_kg) || 0)),
        at: new Date().toISOString(),
      };
      const next = [entry, ...loadPickups()].slice(0, 12);
      localStorage.setItem('cc_pickups', JSON.stringify(next));
      setPickups(next);
      setNotice(`${t('pickup_note')} ${selectedBuyer.name}`);
    } catch (err) {
      setError(err?.message || 'Could not schedule the pickup.');
    } finally {
      setBusy(false);
    }
  }

  async function addResidue(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!user) {
      navigate('/login', { state: { from: '/market' } });
      return;
    }
    if (!addForm.farm_id) {
      setError(t('no_farms_note'));
      return;
    }
    setBusy(true);
    try {
      const res = await createResidue({
        farm_id: addForm.farm_id,
        crop_type: addForm.crop_type,
        quantity_kg: Math.max(1, Number(addForm.qty) || 1) * 100,
        health_status: addForm.health_status,
        availability_date: addForm.availability_date || isoDate(7),
      });
      await refreshResidues();
      if (res?.id) setSelectedResidueId(res.id);
      setShowAdd(false);
      setNotice(t('residue_listed'));
    } catch (err) {
      setError(err?.message || 'Could not list the residue lot.');
    } finally {
      setBusy(false);
    }
  }

  const myPickups = pickups.filter((p) => !user || !p.userId || p.userId === user.id);

  if (mode === 'buy') {
    return (
      <div className="page-scene page-scene--market">
        <div className="page-bg page-bg--market" />
        <div className="page-bg-shade" />
        <div className="wrap page-inner">
          <div className="seg-wrap">
            <div className="seg">
              <button type="button" className={mode === 'sell' ? 'is-active' : ''} onClick={() => setMode('sell')}>
                <Icon name="leaf" size={15} /> {t('sell_tab')}
              </button>
              <button type="button" className={mode === 'buy' ? 'is-active' : ''} onClick={() => setMode('buy')}>
                <Icon name="market" size={15} /> {t('buy_tab')}
              </button>
            </div>
          </div>
          <BuyerMarket onNeedProfile={() => navigate(user ? '/buyer?tab=profile' : '/login')} />
        </div>
      </div>
    );
  }

  const qtyKg = Number(selectedResidue?.quantity_kg) || 0;
  const qtyQt = qtyKg / 100;
  const ratePerKg = Number(selectedBuyer?.price_per_kg) || 0;
  const canSell = selectedBuyer && !(dirty && !acceptsContaminated(selectedBuyer));

  return (
    <div className="page-scene page-scene--market">
      <div className="page-bg page-bg--market" />
      <div className="page-bg-shade" />
      <div className="wrap page-inner">
        <div className="page-head page-head--row market-head">
          <div>
            <div className="eyebrow eyebrow--light">{t('market_slot')} · {loc.name}</div>
            <h1 className="display display--md"><span className="bolt">⚡</span> {t('market_h1')}</h1>
          </div>
          <div className="seg">
            <button type="button" className={mode === 'sell' ? 'is-active' : ''} onClick={() => setMode('sell')}>
              <Icon name="leaf" size={15} /> {t('sell_tab')}
            </button>
            <button type="button" className={mode === 'buy' ? 'is-active' : ''} onClick={() => setMode('buy')}>
              <Icon name="market" size={15} /> {t('buy_tab')}
            </button>
          </div>
        </div>

        {dirty && (
          <div className="callout callout--amber">
            <Icon name="alert" size={20} />
            <div>
              <strong>{t('contaminated_active')}</strong>
              <p>{t('contaminated_active_sub')}</p>
            </div>
          </div>
        )}
        {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
        {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

        <div className="market-grid">
          <div className="market-main">
            <div className="lot-row on-dark">
              <div className="chips">
                {myResidues.map((r) => {
                  const clean = isCleanStatus(r.health_status);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={`chip-btn ${selectedResidueId === r.id ? 'is-active' : ''}`}
                      onClick={() => setSelectedResidueId(r.id)}
                    >
                      {CROP_NAME(r.crop_type, lang)} · {num((Number(r.quantity_kg) || 0) / 100, 1)} qt · {clean ? t('clean') : t('contaminated')}
                    </button>
                  );
                })}
                {user && (
                  <button type="button" className="chip-btn chip-btn--ghost" onClick={() => setShowAdd((v) => !v)}>
                    <Icon name="plus" size={14} /> {t('add_residue')}
                  </button>
                )}
              </div>
            </div>

            {showAdd && (
              <form className="card card--cream add-residue" onSubmit={addResidue}>
                <h3 className="h3">{t('add_residue')}</h3>
                {myFarms.length === 0 ? (
                  <p className="section-sub section-sub--dark">
                    {t('no_farms_note')} <Link to="/farmer?tab=residue" className="link-amber">{t('go_hub')}</Link>
                  </p>
                ) : (
                  <>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label" htmlFor="ar-farm">{t('my_farms')}</label>
                        <select id="ar-farm" className="input" value={addForm.farm_id} onChange={(e) => setAddForm({ ...addForm, farm_id: e.target.value })}>
                          {myFarms.map((f) => <option key={f.id} value={f.id}>{f.name || f.village || f.crop_type}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="ar-crop">{t('crop_type')}</label>
                        <select id="ar-crop" className="input" value={addForm.crop_type} onChange={(e) => setAddForm({ ...addForm, crop_type: e.target.value })}>
                          {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="ar-qty">{t('quantity')} (qt)</label>
                        <input id="ar-qty" className="input" type="number" min="1" value={addForm.qty} onChange={(e) => setAddForm({ ...addForm, qty: e.target.value })} />
                      </div>
                      <div>
                        <label className="field-label" htmlFor="ar-status">{t('health_status')}</label>
                        <select id="ar-status" className="input" value={addForm.health_status} onChange={(e) => setAddForm({ ...addForm, health_status: e.target.value })}>
                          <option value="clean">{t('clean')}</option>
                          <option value="contaminated">{t('contaminated')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="ar-date">{t('availability')}</label>
                        <input id="ar-date" className="input" type="date" value={addForm.availability_date} onChange={(e) => setAddForm({ ...addForm, availability_date: e.target.value })} />
                      </div>
                    </div>
                    <div className="btn-row">
                      <button type="submit" className="btn btn-amber" disabled={busy}>{t('list_residue')}</button>
                      <button type="button" className="btn btn-outline-dark" onClick={() => setShowAdd(false)}>{t('cancel')}</button>
                    </div>
                  </>
                )}
              </form>
            )}

            <div className="chips filter-chips on-dark">
              <button type="button" className={`chip-btn ${typeFilter === 'all' ? 'is-active' : ''}`} onClick={() => setTypeFilter('all')}>
                {t('all_buyers')}
              </button>
              {types.map((ty) => (
                <button key={ty} type="button" className={`chip-btn ${typeFilter === ty ? 'is-active' : ''}`} onClick={() => setTypeFilter(ty)}>
                  {buyerTypeLabel(ty)}
                </button>
              ))}
            </div>

            {!loaded ? (
              <div className="empty-box empty-box--dark"><span className="spinner" /> {t('loading')}</div>
            ) : visibleBuyers.length ? (
              <div className="buyer-grid">
                {visibleBuyers.map((b) => {
                  const blocked = dirty && !acceptsContaminated(b);
                  const selected = selectedBuyerId === b.id;
                  const km = b.distance_km != null ? num(b.distance_km, 1) : '3.2';
                  const mins = Math.max(5, Math.round((Number(km) || 3) * 14));
                  const cap = Math.round((Number(b.required_quantity_kg) || 40000) * 9 / 1000) || 420;
                  const typeLabel = buyerTypeLabel(b.buyer_type);
                  return (
                    <article key={b.id} className={`buyer-card card ${selected ? 'is-selected' : ''} ${blocked ? 'is-blocked' : ''}`}>
                      <div className="buyer-top">
                        <span className="buyer-ico"><Icon name={buyerIcon(b.buyer_type)} size={22} /></span>
                        <span className="buyer-top-right">
                          <b>{mins} min pickup</b>
                          <span>{km} {t('km_away')}</span>
                        </span>
                      </div>
                      <div className="buyer-sub">
                        <span className="buyer-type">{blocked ? t('buyer_blocked') : acceptsContaminated(b) ? `${typeLabel} · Safe` : typeLabel}</span>
                        <span className="buyer-cap">{cap} {t('capacity')}</span>
                      </div>
                      <h3 className="h3">{b.name}</h3>
                      <div className="buyer-addr">
                        {[b.address, CROP_NAME(b.required_crop, lang) || 'Mixed', typeLabel].filter(Boolean).join(' · ')}
                      </div>
                      <div className="buyer-foot">
                        <div className="buyer-price">
                          {inr((Number(b.price_per_kg) || 0) * 100)}<small>{t('per_qtl')}</small>
                        </div>
                        {blocked ? (
                          <button type="button" className="btn btn-outline-dark btn-sm" disabled>{t('buyer_blocked')}</button>
                        ) : selected ? (
                          <span className="buyer-stepper">
                            <button type="button" onClick={() => setSelectedBuyerId(null)} aria-label="minus">−</button>
                            <span>{num(qtyQt || 20, 0)}</span>
                            <button type="button" onClick={schedulePickup} aria-label="confirm">+</button>
                          </span>
                        ) : (
                          <button type="button" className="btn btn-outline-green btn-sm" onClick={() => setSelectedBuyerId(b.id)}>{t('sell_plus')}</button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box empty-box--dark">{t('no_buyers')}</div>
            )}
          </div>

          <aside className="side-stack market-side">
            <section className="pickup-panel">
              <div className="glass-eyebrow">{t('selected_pickup')}</div>
              {selectedResidue ? (
                <>
                  {selectedBuyer ? (
                    <>
                      <h3 className="h3 h3--light">{selectedBuyer.name}</h3>
                      <div className="pickup-meta">
                        {selectedBuyer.distance_km != null ? `${num(selectedBuyer.distance_km, 1)} ${t('km_away')} · ` : ''}
                        {selectedBuyer.address || buyerTypeLabel(selectedBuyer.buyer_type)} · {CROP_NAME(selectedResidue.crop_type, lang)}
                      </div>
                    </>
                  ) : (
                    <h3 className="h3 h3--light">{t('no_buyers')}</h3>
                  )}
                  <div className="kv"><span>{t('quantity')}</span><strong>{num(qtyQt, 1)} qtl</strong></div>
                  <div className="kv"><span>{t('rate')}</span><strong>{inr(ratePerKg * 100)} / qtl</strong></div>
                  <div className="kv kv--total"><span>{t('est_payout')}</span><strong>{inr(ratePerKg * qtyKg)}</strong></div>
                  <button type="button" className="btn btn-amber btn-block btn-lg" onClick={schedulePickup} disabled={busy || !canSell}>
                    <Icon name="truck" size={18} /> {busy ? t('scheduling') : t('schedule_pickup')}
                  </button>
                </>
              ) : (
                <div className="pickup-empty">
                  <h3 className="h3 h3--light">{t('no_residue_title')}</h3>
                  <p>{t('no_residue_sub')}</p>
                  {user ? (
                    <button type="button" className="btn btn-amber btn-sm" onClick={() => setShowAdd(true)}>
                      <Icon name="plus" size={15} /> {t('add_residue')}
                    </button>
                  ) : (
                    <Link to="/login" state={{ from: '/market' }} className="btn btn-amber btn-sm">{t('sign_in')}</Link>
                  )}
                </div>
              )}
            </section>

            <section className="card card--cream orders-card">
              <div className="card-head">
                <h3 className="h3">{t('active_orders')} ({myPickups.length})</h3>
                <span className="meta">Supply Chain</span>
              </div>
              {myPickups.length ? (
                <ul className="order-list">
                  {myPickups.slice(0, 4).map((p) => (
                    <li key={p.id}>
                      <div>
                        <strong>{p.buyerName}</strong>
                        <small>{num((p.qtyKg || 0) / 100, 0)} qtl · {p.crop}</small>
                      </div>
                      <span className="order-amt">{inr(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="section-sub section-sub--dark">{t('no_orders')}</p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
