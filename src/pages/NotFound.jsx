import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth.jsx';
import { makeT } from '../i18n.js';

export default function NotFound() {
  const { lang } = useAuth();
  const t = makeT(lang);
  return (
    <div className="page-scene page-scene--notfound">
      <div className="wrap page-inner">
        <div className="card card--cream notfound-card">
          <div className="eyebrow">404</div>
          <h1 className="display display--md">Page not found</h1>
          <p className="section-sub section-sub--dark">{t('footer_note')}</p>
          <Link to="/" className="btn btn-amber"><Icon name="arrow" size={16} /> {t('nav_home')}</Link>
        </div>
      </div>
    </div>
  );
}
