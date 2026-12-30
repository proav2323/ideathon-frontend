import Scene from './Scene.jsx';
import Icon from './Icon.jsx';
import { mediaUrl, pickLang, toList } from '../api.js';
import { titleCase, severityKey } from '../helpers.js';
import { CROP_NAME } from '../data.js';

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
      'Remove and destroy badly damaged plants away from the field.',
      'Spray neem oil or emamectin benzoate on the leaf whorls in the evening.',
      'Check the field every 3 days. Look under the leaves for egg masses.',
      'Do not feed the damaged residue to cattle. Route it to compost or biogas.',
    ],
  },
  residue_advice: {
    en: 'Damaged maize residue is marked contaminated. Keep it away from cattle feed. Send it only to a compost unit or biogas plant.',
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

export function DxVisual({ dx, preview, t, lang }) {
  const img = preview || (dx?.image_url ? mediaUrl(dx.image_url) : '');
  const clean = dxClean(dx);
  const conf = Math.round((Number(dx?.confidence) || 0) * 100);
  const badge = dx?.is_invasive ? t('invasive_alert') : clean ? t('healthy_crop') : t('disease_detected');
  return (
    <div className="dx-visual">
      {img ? (
        <img src={img} alt={dx?.issue_name || 'Crop scan'} className="dx-img" />
      ) : (
        <Scene variant="leaf" className="scene--inside" />
      )}
      <span className={`dx-badge ${dx?.is_invasive ? 'is-red' : clean ? 'is-ok' : 'is-red'}`}>
        <Icon name={dx?.is_invasive ? 'alert' : clean ? 'check' : 'alert'} size={15} /> {badge}
      </span>
      <div className={`dx-box ${clean ? 'is-ok' : ''}`}>
        <div className="dx-box-title">
          {dx?.issue_name || '—'} · {conf}% {t('confidence')}
        </div>
        <div className="dx-box-sub">
          <span className="dx-box-pill">{t('severity')}: {titleCase(dx?.severity || 'low')}</span>
          <span className="dx-box-crop">{CROP_NAME(dx?.crop_type, lang)}</span>
        </div>
      </div>
    </div>
  );
}

export function ResidueFate({ dx, t }) {
  const clean = dxClean(dx);
  const { allowed, blocked } = dxOutlets(dx);
  return (
    <div className={`fate-card ${clean ? 'is-clean' : 'is-danger'}`}>
      <div className="fate-head">
        <span className={`pill ${clean ? 'pill--green' : 'pill--red'}`}>
          {clean ? t('residue_clean') : t('residue_contaminated')}
        </span>
        <span className="fate-sev">{t('severity')}: {titleCase(dx?.severity || 'low')}</span>
      </div>
      <p className="fate-note">{clean ? t('residue_clean_note') : t('residue_contaminated_note')}</p>
      <div className="fate-outlets">
        <div>
          <div className="mini-label ok">{t('allowed_outlets')}</div>
          <div className="chips">
            {allowed.map((o) => (
              <span key={o} className="chip chip--ok">{o}</span>
            ))}
          </div>
        </div>
        <div>
          <div className="mini-label bad">{t('blocked_outlets')}</div>
          <div className="chips">
            {blocked.map((o) => (
              <span key={o} className="chip chip--bad">{o}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function severityClass(s) {
  return `sev-${severityKey(s)}`;
}
