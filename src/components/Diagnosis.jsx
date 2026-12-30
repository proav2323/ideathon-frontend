import Icon from './Icon.jsx';
import { mediaUrl, pickLang, toList } from '../api.js';
import { titleCase, severityKey } from '../helpers.js';
import { CROP_NAME } from '../data.js';

export const SPECIMEN_IMG = '/img/specimen-maize-leaf.webp';

// Shown to guests on the Home page when no account scan exists yet.
export const SAMPLE_DX = {
  id: null,
  sample: true,
  crop_type: 'maize',
  issue_name: 'Fall Armyworm',
  diagnosis_type: 'pest',
  confidence: 0.94,
  severity: 'high',
  health_status: 'contaminated',
  is_invasive: true,
  allowed_outlets: ['compost', 'biogas'],
  blocked_outlets: ['cattle_feed', 'market'],
  summary: {
    en: 'Fall Armyworm damage is seen on the young maize leaves. This invasive pest spreads fast and can cut the yield badly if it is not stopped in the first week.',
  },
  treatment_steps: {
    en: [
      'Isolate affected whorl rows. Hand-crush visible larvae and mark infected plants with a cloth flag.',
      'Apply Neem Oil or Emamectin. Spray 5 ml neem oil per liter directly into leaf whorls before 9 AM.',
      'Do not feed stover to livestock. Post-spray residue is unsafe for cattle fodder; route to biogas below.',
    ],
  },
  residue_advice: {
    en: 'This crop residue cannot be sold for cattle feed due to Fall Armyworm infestation and pesticide treatment.',
  },
};

export function dxClean(dx) {
  const s = String(dx?.health_status || '').toLowerCase();
  return s === 'clean' || s === 'safe';
}

export function dxSummary(dx, lang) {
  return pickLang(dx?.summary, lang) || '';
}

export function dxSteps(dx, lang) {
  return toList(dx?.treatment_steps, lang);
}

export function dxResidueAdvice(dx, lang) {
  return pickLang(dx?.residue_advice, lang) || '';
}

export function dxOutlets(dx) {
  const allowed = (dx?.allowed_outlets || []).map((o) => titleCase(o));
  const blocked = (dx?.blocked_outlets || []).map((o) => titleCase(o));
  if (!allowed.length && dxClean(dx)) allowed.push('Cattle feed', 'Market');
  if (!blocked.length && !dxClean(dx)) blocked.push('Cattle feed', 'Market');
  return { allowed, blocked };
}

// The photo with the detection badge and bounding box.
export function DxVisual({ dx, preview, t, lang }) {
  const clean = dxClean(dx);
  const img = preview || (dx?.image_url ? mediaUrl(dx.image_url) : SPECIMEN_IMG);
  const conf = Math.round((Number(dx?.confidence) || 0) * 100);
  const badge = dx?.is_invasive ? t('pest_alert') : clean ? t('healthy_crop') : t('disease_detected');
  return (
    <div className="dx-visual">
      <img src={img} alt={dx?.issue_name || 'Crop scan'} className="dx-img" />
      <span className={`dx-badge ${clean ? 'is-ok' : 'is-red'}`}>
        <Icon name={clean ? 'check' : 'alert'} size={15} /> {badge}
      </span>
      {!clean && (
        <div className="dx-box">
          <span className="dx-box-label">
            {dx?.issue_name || 'Issue'} · {conf}% {t('confidence')}
          </span>
        </div>
      )}
    </div>
  );
}

export function ResidueFate({ dx, t, children }) {
  const clean = dxClean(dx);
  const { allowed, blocked } = dxOutlets(dx);
  const note = dxResidueAdvice(dx, t?.lang || 'en') || (clean ? t('residue_clean_note') : t('residue_contaminated_note'));
  return (
    <div className={`fate-card ${clean ? 'is-clean' : ''}`}>
      <div className="fate-head">
        <Icon name={clean ? 'check' : 'alert'} size={20} />
        {t('residue_fate_tag')}: {clean ? t('residue_clean') : t('residue_contaminated')}
      </div>
      <p className="fate-note">{note}</p>
      <div className="fate-outlets">
        <div>
          <div className="mini-label ok">{t('allowed_outlets')}</div>
          <div className="chips">
            {allowed.map((o) => <span key={o} className="chip chip--ok">{o}</span>)}
          </div>
        </div>
        <div>
          <div className="mini-label bad">{t('blocked_outlets')}</div>
          <div className="chips">
            {blocked.map((o) => <span key={o} className="chip chip--bad">{o}</span>)}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

export function severityClass(s) {
  return `sev-${severityKey(s)}`;
}

export { CROP_NAME };
