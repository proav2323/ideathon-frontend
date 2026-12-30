import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Scene from '../components/Scene.jsx';
import Icon from '../components/Icon.jsx';
import BuyerMarket from '../components/BuyerMarket.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME, VILLAGES, villageByName, DEFAULT_LOCATION, BUYER_TYPES, buyerTypeLabel } from '../data.js';
import { listBuyers, createBuyer, getBuyerRequests, updateMatchStatus } from '../api.js';
import { inr, num, formatDate, titleCase } from '../helpers.js';

function statusPill(status) {
  const s = String(status || 'pending').toLowerCase();
  const cls = s.includes('accept') || s.includes('confirm') || s.includes('complete')
    ? 'pill--green'
    : s.includes('reject') || s.includes('cancel') || s.includes('declin')
      ? 'pill--red'
      : 'pill--amber';
  return { cls, label: titleCase(s) };
}

export default function BuyerPortal() {
  const { user, lang, getToken, setLang, updateUser, logout } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'market';

  const loc = useMemo(() => {
    const v = user?.village ? villageByName(user.village) : null;
    return v ? { lat: v.lat, lng: v.lng, name: v.name } : { ...DEFAULT_LOCATION };
  }, [user]);

  const [buyer, setBuyer] = useState(null);
  const [buyerLoaded, setBuyerLoaded] = useState(false);
  const [requests, setRequests] = useState([]);
  const [reqLoading, setReqLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [profileForm, setProfileForm] = useState({
    name: '', buyer_type: 'paper_mill', required_crop: 'any', required_quantity_kg: 2000, price_per_kg: 3, address: '', village: user?.village || '',
  });
  const [userForm, setUserForm] = useState({ name: user?.name || '', village: user?.village || '' });

  const loadBuyer = useCallback(async () => {
    if (!user) return;
    try {
      const list = await listBuyers();
      const found = (Array.isArray(list) ? list : []).find((b) => b.user_id === user.id) || null;
      setBuyer(found);
      if (!found) {
        setProfileForm((f) => ({
          ...f,
          name: f.name || user.name || '',
          village: f.village || user.village || '',
          address: f.address || user.village || '',
        }));
      }
    } catch {
      // ignore
    } finally {
      setBuyerLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    loadBuyer();
  }, [loadBuyer]);

  const loadRequests = useCallback(async () => {
    if (!buyer?.id) return;
    setReqLoading(true);
    try {
      const list = await getBuyerRequests(buyer.id);
      setRequests(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err?.message || 'Could not load offers.');
    } finally {
      setReqLoading(false);
    }
  }, [buyer]);

  useEffect(() => {
    if (tab === 'offers') loadRequests();
  }, [tab, loadRequests]);

  function goTab(next) {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p);
    setNotice('');
    setError('');
  }

  async function submitBuyerProfile(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!profileForm.name.trim()) {
      setError('Enter the business name.');
      return;
    }
    setBusy(true);
    try {
      const v = villageByName(profileForm.village) || loc;
      const created = await createBuyer({
        name: profileForm.name.trim(),
        phone: user.phone || null,
        buyer_type: profileForm.buyer_type,
        required_crop: profileForm.required_crop || 'any',
        required_quantity_kg: Number(profileForm.required_quantity_kg) || 1000,
        price_per_kg: Number(profileForm.price_per_kg) || 0,
        address: profileForm.address || null,
        latitude: v.lat,
        longitude: v.lng,
        user_id: user.id,
      });
      setBuyer(created);
      setNotice(t('profile_saved'));
    } catch (err) {
      setError(err?.message || 'Could not save the buyer profile.');
    } finally {
      setBusy(false);
    }
  }

  async function saveUserProfile(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await updateUser({ name: userForm.name.trim() || user.name, village: userForm.village || null });
      setNotice(t('profile_saved'));
    } catch (err) {
      setError(err?.message || 'Could not save the profile.');
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(req, status) {
    setError('');
    setNotice('');
    const id = req.id ?? req.match_id ?? req._id;
    if (!id) return;
    try {
      await updateMatchStatus(id, status);
      // optimistic update + reload
      setRequests((list) => list.map((r) => ((r.id ?? r.match_id ?? r._id) === id ? { ...r, status } : r)));
      loadRequests();
    } catch (err) {
      setError(err?.message || 'Could not update the offer.');
    }
  }

  function requestKey(r, i) {
    return r.id ?? r.match_id ?? r._id ?? `req-${i}`;
  }

  return (
    <div className="page-scene page-scene--portal">
      <Scene variant="valley" />
      <div className="hero-shade" />
      <div className="wrap page-inner portal-inner">
        {tab === 'market' && (
          <BuyerMarket onNeedProfile={() => goTab('profile')} onChanged={() => { if (tab === 'offers') loadRequests(); }} />
        )}

        {tab === 'offers' && (
          <>
            <div className="page-head page-head--dark">
              <div className="eyebrow eyebrow--light">{t('hub_buyer')}</div>
              <h1 className="display display--md">{t('my_offers')}</h1>
              <p className="page-sub">{t('buyer_sub')}</p>
            </div>
            {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
            {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

            {!buyerLoaded ? (
              <div className="empty-box"><span className="spinner" /> {t('loading')}</div>
            ) : !buyer ? (
              <div className="callout callout--amber">
                <div><strong>{t('buyer_profile_needed')}</strong></div>
                <button type="button" className="btn btn-dark btn-sm" onClick={() => goTab('profile')}>{t('complete_profile')}</button>
              </div>
            ) : reqLoading && !requests.length ? (
              <div className="empty-box"><span className="spinner" /> {t('loading')}</div>
            ) : requests.length ? (
              <div className="offer-list">
                {requests.map((r, i) => {
                  const res = r.residue && typeof r.residue === 'object' ? r.residue : r;
                  const crop = res.crop_type ?? r.crop_type ?? '';
                  const qtyKg = Number(res.quantity_kg ?? r.quantity_kg ?? 0);
                  const price = r.offered_price_per_kg ?? r.offer_price_per_kg ?? r.price_per_kg;
                  const pill = statusPill(r.status);
                  const status = String(r.status || 'pending').toLowerCase();
                  const id = r.id ?? r.match_id ?? r._id;
                  const canAct = id && !status.includes('accept') && !status.includes('confirm') && !status.includes('complete') && !status.includes('reject') && !status.includes('cancel');
                  const canComplete = id && (status.includes('accept') || status.includes('confirm'));
                  return (
                    <article key={requestKey(r, i)} className="card card--cream offer-card">
                      <div className="card-head">
                        <div>
                          <h3 className="h3">{CROP_NAME(crop, lang)} · {num(qtyKg / 100, 1)} qt</h3>
                          <div className="residue-sub">
                            {res.village || r.village || '—'}
                            {r.created_at ? ` · ${formatDate(r.created_at, lang)}` : ''}
                          </div>
                        </div>
                        <span className={`pill ${pill.cls}`}>{pill.label}</span>
                      </div>
                      {r.notes ? <p className="residue-note">{r.notes}</p> : null}
                      <div className="offer-foot">
                        <div>
                          <span className="mini-label">{t('offer_price')}</span>
                          <strong>{price != null ? `${inr(Number(price) * 100)}${t('per_qtl')}` : '—'}</strong>
                        </div>
                        <div className="btn-row">
                          {canAct && (
                            <>
                              <button type="button" className="btn btn-dark btn-sm" onClick={() => changeStatus(r, 'accepted')}>{t('accepted')}</button>
                              <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => changeStatus(r, 'rejected')}>{t('rejected')}</button>
                            </>
                          )}
                          {canComplete && (
                            <button type="button" className="btn btn-amber btn-sm" onClick={() => changeStatus(r, 'completed')}>{t('completed')}</button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box">{t('no_offers')}</div>
            )}
          </>
        )}

        {tab === 'profile' && (
          <>
            <div className="page-head page-head--dark">
              <div className="eyebrow eyebrow--light">{t('hub_buyer')} · {loc.name}</div>
              <h1 className="display display--md">{t('buyer_profile')}</h1>
              <p className="page-sub">{t('buyer_profile_needed')}</p>
            </div>
            {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
            {error && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

            {!buyerLoaded ? (
              <div className="empty-box"><span className="spinner" /> {t('loading')}</div>
            ) : buyer ? (
              <section className="card card--cream profile-card">
                <div className="card-head">
                  <div>
                    <div className="eyebrow">{t('buyer_profile')}</div>
                    <h2 className="h2 h2--sm">{buyer.name}</h2>
                  </div>
                  <span className="pill pill--green">{buyerTypeLabel(buyer.buyer_type)}</span>
                </div>
                <div className="profile-grid">
                  <div><span className="mini-label">{t('required_crop')}</span><strong>{CROP_NAME(buyer.required_crop, lang)}</strong></div>
                  <div><span className="mini-label">{t('required_qty')}</span><strong>{num(buyer.required_quantity_kg, 0)} kg</strong></div>
                  <div><span className="mini-label">{t('price_per_kg')}</span><strong>{inr((Number(buyer.price_per_kg) || 0) * 100)}{t('per_qtl')}</strong></div>
                  <div><span className="mini-label">{t('address')}</span><strong>{buyer.address || '—'}</strong></div>
                  <div><span className="mini-label">{t('village_label')}</span><strong>{user.village || loc.name}</strong></div>
                </div>
              </section>
            ) : (
              <form className="card card--cream profile-card" onSubmit={submitBuyerProfile}>
                <h3 className="h3">{t('complete_profile')}</h3>
                <div className="form-grid-2">
                  <div>
                    <label className="field-label" htmlFor="bp-name">{t('buyer_name')}</label>
                    <input id="bp-name" className="input" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} required />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="bp-type">{t('buyer_type')}</label>
                    <select id="bp-type" className="input" value={profileForm.buyer_type} onChange={(e) => setProfileForm({ ...profileForm, buyer_type: e.target.value })}>
                      {BUYER_TYPES.filter((x) => x.id !== 'any').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="bp-crop">{t('required_crop')}</label>
                    <select id="bp-crop" className="input" value={profileForm.required_crop} onChange={(e) => setProfileForm({ ...profileForm, required_crop: e.target.value })}>
                      <option value="any">Any</option>
                      {CROPS.filter((c) => c.id !== 'weed').map((c) => <option key={c.id} value={c.id}>{c.name[lang] || c.name.en}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="bp-qty">{t('required_qty')}</label>
                    <input id="bp-qty" className="input" type="number" min="1" value={profileForm.required_quantity_kg} onChange={(e) => setProfileForm({ ...profileForm, required_quantity_kg: e.target.value })} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="bp-price">{t('price_per_kg')}</label>
                    <input id="bp-price" className="input" type="number" min="0" step="0.1" value={profileForm.price_per_kg} onChange={(e) => setProfileForm({ ...profileForm, price_per_kg: e.target.value })} />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="bp-village">{t('village_label')}</label>
                    <select id="bp-village" className="input" value={profileForm.village} onChange={(e) => setProfileForm({ ...profileForm, village: e.target.value })}>
                      <option value="">—</option>
                      {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                    </select>
                  </div>
                </div>
                <label className="field-label" htmlFor="bp-address">{t('address')}</label>
                <input id="bp-address" className="input" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} />
                <button type="submit" className="btn btn-amber btn-block btn-lg" disabled={busy}>
                  {busy ? t('saving') : t('save_profile')}
                </button>
              </form>
            )}

            <form className="card card--cream profile-card" onSubmit={saveUserProfile}>
              <h3 className="h3">{t('profile')}</h3>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="up-name">{t('full_name')}</label>
                  <input id="up-name" className="input" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
                </div>
                <div>
                  <label className="field-label" htmlFor="up-village">{t('village_label')}</label>
                  <select id="up-village" className="input" value={userForm.village} onChange={(e) => setUserForm({ ...userForm, village: e.target.value })}>
                    <option value="">—</option>
                    {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="field-label">{t('pref_lang')}</div>
              <div className="chips">
                {['en', 'hi', 'pa', 'do'].map((code) => (
                  <button key={code} type="button" className={`chip-btn ${lang === code ? 'is-active' : ''}`} onClick={() => setLang(code)}>
                    {code === 'en' ? 'English' : code === 'hi' ? 'हिंदी' : code === 'pa' ? 'ਪੰਜਾਬੀ' : 'डोगरी'}
                  </button>
                ))}
              </div>
              <div className="btn-row">
                <button type="submit" className="btn btn-amber" disabled={busy}>{busy ? t('saving') : t('save')}</button>
                <button type="button" className="btn btn-outline-dark" onClick={async () => { await logout(); navigate('/'); }}>
                  <Icon name="logout" size={16} /> {t('sign_out')}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
