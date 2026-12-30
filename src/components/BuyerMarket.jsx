import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';
import { CROPS, CROP_NAME } from '../data.js';
import { listResidues, listBuyers, requestPickup, haversineKm } from '../api.js';
import { num, formatDate, titleCase } from '../helpers.js';

export function isCleanStatus(s) {
  return String(s || '').toLowerCase().includes('clean');
}

function isoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export default function BuyerMarket({ onNeedProfile, onChanged }) {
  const { user, lang } = useAuth();
  const t = makeT(lang);
  const [residues, setResidues] = useState([]);
  const [myBuyer, setMyBuyer] = useState(null);
  const [buyerChecked, setBuyerChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ crop: '', status: '', minQty: '', maxDist: '' });
  const [pitch, setPitch] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  function load() {
    setLoading(true);
    listResidues({ include_past: false })
      .then((list) => setResidues(Array.isArray(list) ? list : []))
      .catch((e) => setError(e.message || 'Could not load residue lots.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!user) {
      setMyBuyer(null);
      setBuyerChecked(true);
      return;
    }
    let on = true;
    listBuyers()
      .then((list) => {
        if (!on) return;
        const found = (Array.isArray(list) ? list : []).find((b) => b.user_id === user.id) || null;
        setMyBuyer(found);
      })
      .catch(() => {})
      .finally(() => on && setBuyerChecked(true));
    return () => { on = false; };
  }, [user]);

  const cropOptions = useMemo(() => {
    const ids = new Set(CROPS.map((c) => c.id));
    residues.forEach((r) => r.crop_type && ids.add(String(r.crop_type).toLowerCase()));
    return [...ids];
  }, [residues]);

  const items = useMemo(() => {
    const minKg = filters.minQty !== '' ? Number(filters.minQty) * 100 : 0;
    const maxKm = filters.maxDist !== '' ? Number(filters.maxDist) : null;
    return residues
      .map((r) => ({
        ...r,
        dist:
          myBuyer && r.latitude != null && r.longitude != null
            ? haversineKm({ lat: myBuyer.latitude, lng: myBuyer.longitude }, { lat: r.latitude, lng: r.longitude })
            : null,
      }))
      .filter((r) => {
        if (filters.crop && String(r.crop_type).toLowerCase() !== filters.crop) return false;
        if (filters.status === 'clean' && !isCleanStatus(r.health_status)) return false;
        if (filters.status === 'contaminated' && isCleanStatus(r.health_status)) return false;
        if (minKg && Number(r.quantity_kg) < minKg) return false;
        if (maxKm != null && r.dist != null && r.dist > maxKm) return false;
        return true;
      });
  }, [residues, filters, myBuyer]);

  function openPitch(r) {
    setNotice('');
    setError('');
    if (!user) {
      onNeedProfile?.();
      return;
    }
    if (!myBuyer) {
      onNeedProfile?.();
      return;
    }
    const qtyQt = Math.max(1, Math.round((Number(r.quantity_kg) || 0) / 100));
    setPitch({
      residue: r,
      price: String(Math.round((Number(r.estimated_price_per_kg ?? myBuyer.price_per_kg ?? 1) || 1) * 100)),
      qty: String(qtyQt),
      date: isoDate(3),
      notes: '',
    });
  }

  async function sendOffer(e) {
    e.preventDefault();
    if (!pitch || !myBuyer) return;
    setBusy(true);
    setError('');
    try {
      const priceQtl = Number(pitch.price) || 0;
      await requestPickup(pitch.residue.id, {
        buyer_id: myBuyer.id,
        offered_price_per_kg: Math.round((priceQtl / 100) * 100) / 100,
        notes: [pitch.notes, pitch.date ? `Pickup: ${pitch.date}` : '', pitch.qty ? `Qty: ${pitch.qty} qtl` : ''].filter(Boolean).join(' · ') || null,
      });
      setPitch(null);
      setNotice(t('offer_sent'));
      load();
      onChanged?.();
    } catch (err) {
      setError(err?.message || 'Could not send the offer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="buyer-market">
      <div className="page-head page-head--dark">
        <div className="eyebrow eyebrow--light">{t('market_eyebrow')}</div>
        <h1 className="display display--md">{t('buyer_title')}</h1>
        <p className="page-sub">{t('buyer_sub')}</p>
      </div>

      {user && buyerChecked && !myBuyer && (
        <div className="callout callout--amber">
          <div><strong>{t('buyer_profile_needed')}</strong></div>
          <button type="button" className="btn btn-amber btn-sm" onClick={() => onNeedProfile?.()}>
            <Icon name="user" size={15} /> {t('complete_profile')}
          </button>
        </div>
      )}

      <form className="filter-bar card card--cream" onSubmit={(e) => e.preventDefault()}>
        <div>
          <label className="field-label" htmlFor="bm-crop">{t('crop_type')}</label>
          <select id="bm-crop" className="input" value={filters.crop} onChange={(e) => setFilters({ ...filters, crop: e.target.value })}>
            <option value="">{t('all_crops')}</option>
            {cropOptions.map((c) => <option key={c} value={c}>{CROP_NAME(c, lang)}</option>)}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="bm-status">{t('filter_status')}</label>
          <select id="bm-status" className="input" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">{t('all_status')}</option>
            <option value="clean">{t('clean_only_f')}</option>
            <option value="contaminated">{t('contaminated_only')}</option>
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="bm-min">{t('filter_minqty')}</label>
          <input id="bm-min" className="input" type="number" min="0" placeholder="0" value={filters.minQty} onChange={(e) => setFilters({ ...filters, minQty: e.target.value })} />
        </div>
        <div>
          <label className="field-label" htmlFor="bm-dist">{t('filter_maxdist')}</label>
          <input id="bm-dist" className="input" type="number" min="0" placeholder="Any" value={filters.maxDist} onChange={(e) => setFilters({ ...filters, maxDist: e.target.value })} />
        </div>
      </form>

      {filters.status === 'contaminated' && (
        <div className="callout callout--amber">
          <Icon name="alert" size={18} />
          <div>{t('contaminated_active_sub')}</div>
        </div>
      )}
      {notice && <div className="form-ok form-ok--wide"><Icon name="check" size={15} /> {notice}</div>}
      {error && !pitch && <div className="form-error form-error--wide"><Icon name="alert" size={15} /> {error}</div>}

      {loading ? (
        <div className="empty-box empty-box--dark"><span className="spinner" /> {t('loading')}</div>
      ) : items.length ? (
        <div className="residue-grid">
          {items.map((r) => {
            const clean = isCleanStatus(r.health_status);
            const qtl = (Number(r.quantity_kg) || 0) / 100;
            return (
              <article key={r.id} className="residue-card card card--cream">
                <div className="residue-head">
                  <h3 className="h3">{CROP_NAME(r.crop_type, lang)}</h3>
                  <span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>{clean ? t('clean') : t('contaminated')}</span>
                </div>
                <div className="residue-sub">
                  {r.village || '—'}{r.dist != null ? ` · ${num(r.dist, 1)} km` : ''}{r.created_at ? ` · ${formatDate(r.created_at, lang)}` : ''}
                </div>
                <div className="residue-stats">
                  <div>
                    <span className="mini-label">{t('quantity')}</span>
                    <strong>{num(qtl, 1)} qt</strong>
                  </div>
                  <div>
                    <span className="mini-label">Available</span>
                    <strong>{formatDate(r.availability_date, lang)}</strong>
                  </div>
                </div>
                {(r.safety_note || r.allowed_outlets?.length) ? (
                  <p className="residue-note">
                    {r.safety_note || `${t('allowed_outlets')}: ${(r.allowed_outlets || []).map(titleCase).join(', ')}`}
                  </p>
                ) : null}
                <button type="button" className="btn btn-amber btn-block" onClick={() => openPitch(r)}>
                  {t('pitch_price')}
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-box empty-box--dark">{t('no_residues')}</div>
      )}

      {pitch && (
        <div className="modal-backdrop" onClick={() => !busy && setPitch(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={sendOffer}>
            <div className="modal-head">
              <h3 className="h3">Pitch a Price · {CROP_NAME(pitch.residue.crop_type, lang)}</h3>
            </div>
            <p className="modal-sub">
              {[pitch.residue.village, `${num((Number(pitch.residue.quantity_kg) || 0) / 100, 0)} qt`].filter(Boolean).join(' · ')}
            </p>
            <div className="form-grid-2">
              <div>
                <label className="field-label" htmlFor="pitch-price">Price / quintal (₹)</label>
                <input id="pitch-price" className="input" type="number" min="0" step="1" value={pitch.price} onChange={(e) => setPitch({ ...pitch, price: e.target.value })} required />
              </div>
              <div>
                <label className="field-label" htmlFor="pitch-qty">Quantity (qtl)</label>
                <input id="pitch-qty" className="input" type="number" min="1" value={pitch.qty} onChange={(e) => setPitch({ ...pitch, qty: e.target.value })} />
              </div>
            </div>
            <label className="field-label" htmlFor="pitch-date">Pickup date</label>
            <input id="pitch-date" className="input" type="date" value={pitch.date} onChange={(e) => setPitch({ ...pitch, date: e.target.value })} />
            <label className="field-label" htmlFor="pitch-notes">Message (optional)</label>
            <textarea id="pitch-notes" className="input textarea" rows={2} value={pitch.notes} onChange={(e) => setPitch({ ...pitch, notes: e.target.value })} placeholder="Loader details or moisture terms" />
            {error && <div className="form-error"><Icon name="alert" size={15} /> {error}</div>}
            <div className="btn-row">
              <button type="button" className="btn btn-outline-dark" onClick={() => setPitch(null)}>{t('cancel')}</button>
              <button type="submit" className="btn btn-amber" disabled={busy}>{busy ? t('sending') : t('pitch_price')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
