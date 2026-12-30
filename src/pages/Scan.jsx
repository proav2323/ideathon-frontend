import { useParams } from 'react-router-dom';
import Scene from '../components/Scene.jsx';
import Scanner from '../components/Scanner.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';

export default function Scan() {
  const { id } = useParams();
  const { lang, user } = useAuth();
  const t = makeT(lang);
  return (
    <div className="page-scene page-scene--scan">
      <Scene variant="leaf" />
      <div className="hero-shade" />
      <div className="wrap page-inner">
        <div className="page-head">
          <div className="eyebrow eyebrow--light">
            <Icon name="bolt" size={14} /> {user?.village || 'Live'} · {t('scan_eyebrow')}
          </div>
          <h1 className="display display--md">{t('scan_title')}</h1>
          <p className="page-sub">{t('scan_sub')}</p>
        </div>
        <Scanner id={id} />
      </div>
    </div>
  );
}
