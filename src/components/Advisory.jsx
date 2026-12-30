import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { pickLang } from '../api.js';
import { makeT } from '../i18n.js';
import { speak, stopSpeak, formatDate } from '../helpers.js';

export function advisoryText(adv, lang) {
  const msg = pickLang(adv?.message, lang) || pickLang(adv?.message, 'en');
  if (msg) return msg;
  return `${adv?.title || ''}. ${adv?.issue_name || ''}`.trim();
}

function validUntil(adv) {
  const raw = adv?.valid_until || adv?.expires_at || adv?.valid_to;
  if (raw) return String(raw).slice(0, 10);
  const base = adv?.created_at ? new Date(adv.created_at) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  base.setDate(base.getDate() + 30);
  return base.toISOString().slice(0, 10);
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
  const until = validUntil(adv);
  return (
    <article className="advisory-card">
      <div className="advisory-top">
        <span className="advisory-kicker">
          {t('advisory_kicker')}{showVillage && adv?.village ? ` · ${adv.village}` : ''}
        </span>
        <span className="advisory-valid">
          {sev === 'high' || sev === 'medium' ? <span className={`pill pill--${sev === 'high' ? 'red' : 'amber'}`} style={{ marginRight: 8 }}>{sev}</span> : null}
          {until ? `${t('valid_until')} ${until}` : ''}
        </span>
      </div>
      <h3 className="advisory-title">{adv?.title || adv?.issue_name || t('latest_advisory')}</h3>
      <p className="advisory-body">{advisoryText(adv, lang)}</p>
      <div className="advisory-foot">
        <span className="advisory-meta">
          {t('audience')}{adv?.officer_name ? ` · By ${adv.officer_name}` : ''}{adv?.created_at ? ` · ${formatDate(adv.created_at, lang)}` : ''}
        </span>
        <button type="button" className={`btn btn-sm ${speaking ? 'btn-amber' : 'btn-green'}`} onClick={toggle}>
          <Icon name={speaking ? 'stop' : 'speaker'} size={14} /> {speaking ? t('stop') : t('listen')}
        </button>
      </div>
    </article>
  );
}
