import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { pickLang } from '../api.js';
import { makeT } from '../i18n.js';
import { speak, stopSpeak, formatDate } from '../helpers.js';

export function advisoryText(adv, lang) {
  const msg = pickLang(adv?.message, lang);
  if (msg) return msg;
  return `${adv?.title || ''}. ${adv?.issue_name || ''}`.trim();
}

export default function AdvisoryCard({ adv, lang, tone = 'cream', showVillage = true }) {
  const t = makeT(lang);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => stopSpeak(), []);

  function toggle() {
    if (speaking) {
      stopSpeak();
      setSpeaking(false);
      return;
    }
    const ok = speak(advisoryText(adv, lang), lang, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  }

  const sev = String(adv?.severity || 'medium').toLowerCase();
  return (
    <article className={`advisory-card advisory-card--${tone}`}>
      <div className="advisory-head">
        <div>
          {showVillage && adv?.village ? <div className="advisory-village">{adv.village}{adv?.distance_km != null ? ` · ${adv.distance_km} km` : ''}</div> : null}
          <h3 className="advisory-title">{adv?.title || adv?.issue_name || t('latest_advisory')}</h3>
        </div>
        <span className={`pill pill--${sev === 'high' ? 'red' : sev === 'medium' ? 'amber' : 'green'}`}>{sev}</span>
      </div>
      <p className="advisory-body">{advisoryText(adv, lang)}</p>
      <div className="advisory-foot">
        <span className="advisory-meta">{(adv?.issue_name || '')}{adv?.crop_type ? ` · ${adv.crop_type}` : ''}</span>
        <button type="button" className={`btn btn-sm ${speaking ? 'btn-amber' : 'btn-dark'}`} onClick={toggle}>
          <Icon name={speaking ? 'stop' : 'play'} size={14} /> {speaking ? t('stop') : t('listen')}
        </button>
      </div>
      {adv?.created_at ? <div className="advisory-date">{formatDate(adv.created_at, lang)}</div> : null}
    </article>
  );
}
