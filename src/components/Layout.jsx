import { Link, NavLink, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth, roleHome } from '../auth.jsx';
import { LANGS, makeT } from '../i18n.js';
import Icon from './Icon.jsx';

export function LangPills() {
  const { lang, setLang } = useAuth();
  return (
    <div className="lang-pills" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          className={`lang-pill ${lang === l.code ? 'is-active' : ''}`}
          onClick={() => setLang(l.code)}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

function Brand({ suffix }) {
  return (
    <Link to="/" className="brand">
      <span className="brand-name">CropCycle AI{suffix ? <span className="brand-suffix"> · {suffix}</span> : null}</span>
    </Link>
  );
}

export function Header() {
  const { user, lang, logout, pending } = useAuth();
  const t = makeT(lang);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const inFarmer = pathname.startsWith('/farmer');
  const inBuyer = pathname.startsWith('/buyer');
  const portal = inFarmer ? 'farmer' : inBuyer ? 'buyer' : null;

  if (portal) {
    const title = portal === 'farmer' ? t('hub_farmer') : t('hub_buyer');
    const sub = user ? `${user.name}${user.village ? ` · ${user.village}` : ''}` : '';
    return (
      <header className="topbar topbar--portal">
        <div className="topbar-inner">
          <div className="portal-brand">
            <Brand suffix={title} />
            <div className="portal-user">{sub}</div>
          </div>
          <div className="portal-actions">
            <LangPills />
            <Link to="/" className="btn btn-ghost-dark btn-sm">{t('main_site')}</Link>
            <button type="button" className="btn btn-ghost-dark btn-sm" onClick={() => { logout(); navigate('/'); }}>
              {t('sign_out')}
            </button>
          </div>
        </div>
      </header>
    );
  }

  const navItems = [
    { to: '/', label: t('nav_home'), end: true },
    { to: '/scan', label: t('nav_scan') },
    { to: '/market', label: t('nav_market') },
    { to: '/outbreak-map', label: t('nav_outbreak') },
    { to: '/officer', label: t('nav_officer'), end: true },
  ];

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="main-nav">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="topbar-right">
            <LangPills />
            {user ? (
              <>
                <Link to={roleHome(user.role)} className="btn btn-ghost-dark btn-sm" title={user.name || ''}>
                  <Icon name="user" size={15} />
                  <span className="user-name">{user.name?.split(' ')[0] || t('hub_farmer')}</span>
                </Link>
              </>
            ) : pending ? (
              <Link to="/register" className="btn btn-ghost-dark btn-sm">{t('register_title')}</Link>
            ) : (
              <Link to="/login" className="btn btn-ghost-dark btn-sm">
                <Icon name="user" size={15} /> <span className="user-name">{t('sign_in')}</span>
              </Link>
            )}
            <Link to="/scan" className="btn btn-amber btn-sm scan-cta">
              <Icon name="camera" size={16} /> <span>{t('brand_scan')}</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="statusbar">
        <span className={`status-dot ${online ? 'is-ok' : 'is-off'}`} />
        {online ? t('backend_live') : t('offline')}
      </div>
    </>
  );
}

export function BottomNav() {
  const { lang } = useAuth();
  const t = makeT(lang);
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const inFarmer = pathname.startsWith('/farmer');
  const inBuyer = pathname.startsWith('/buyer');
  const inOfficer = pathname.startsWith('/officer') || pathname.startsWith('/outbreak-map');
  if (inOfficer) return null;

  if (inFarmer) {
    const items = [
      { tab: 'scan', label: t('tab_scan'), icon: 'camera' },
      { tab: 'residue', label: t('tab_residue'), icon: 'wheat' },
      { tab: 'offers', label: t('tab_offers'), icon: 'truck' },
      { tab: 'alerts', label: t('tab_alerts'), icon: 'megaphone' },
    ];
    return (
      <nav className="bottom-nav">
        {items.map((it) => (
          <Link key={it.tab} to={`/farmer?tab=${it.tab}`} className={`bnav-item ${(tab || 'scan') === it.tab ? 'is-active' : ''}`}>
            <Icon name={it.icon} size={20} />
            <span>{it.label}</span>
          </Link>
        ))}
      </nav>
    );
  }
  if (inBuyer) {
    const items = [
      { tab: 'market', label: t('nav_market'), icon: 'market' },
      { tab: 'offers', label: t('my_offers'), icon: 'doc' },
      { tab: 'profile', label: t('profile'), icon: 'user' },
    ];
    return (
      <nav className="bottom-nav">
        {items.map((it) => (
          <Link key={it.tab} to={`/buyer?tab=${it.tab}`} className={`bnav-item ${(tab || 'market') === it.tab ? 'is-active' : ''}`}>
            <Icon name={it.icon} size={20} />
            <span>{it.label}</span>
          </Link>
        ))}
      </nav>
    );
  }

  const pub = [
    { to: '/', label: t('nav_home'), icon: 'home', end: true },
    { to: '/scan', label: t('tab_scan'), icon: 'camera' },
    { to: '/market', label: t('nav_market'), icon: 'market' },
    { to: '/outbreak-map', label: t('nav_map'), icon: 'map' },
    { to: '/officer', label: t('hub_officer'), icon: 'shield' },
  ];
  return (
    <nav className="bottom-nav bottom-nav--public">
      {pub.map((it) => {
        const active = it.end ? pathname === it.to : pathname.startsWith(it.to);
        return (
          <Link key={it.to} to={it.to} className={`bnav-item ${active ? 'is-active' : ''}`}>
            <Icon name={it.icon} size={20} />
            <span>{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Footer() {
  const { lang } = useAuth();
  const t = makeT(lang);
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <div className="brand-name footer-brand">CropCycle AI</div>
          <p className="footer-tag">{t('footer_tag')}</p>
        </div>
        <div className="footer-links">
          <Link to="/scan">{t('nav_scan')}</Link>
          <Link to="/market">{t('nav_market')}</Link>
          <Link to="/outbreak-map">{t('nav_outbreak')}</Link>
          <Link to="/officer">{t('nav_officer')}</Link>
        </div>
      </div>
      <div className="wrap footer-note">{t('footer_note')}</div>
    </footer>
  );
}

export function RequireAuth({ children }) {
  const { ready, user } = useAuth();
  const location = useLocation();
  if (!ready) {
    return (
      <div className="page-loader">
        <span className="spinner" /> Loading...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const ownShell = pathname.startsWith('/officer') || pathname.startsWith('/outbreak-map');
  const portal = pathname.startsWith('/farmer') || pathname.startsWith('/buyer');
  if (ownShell) return <>{children}</>;
  return (
    <div className={`app-shell ${portal ? 'app-shell--portal' : ''}`}>
      <Header />
      <main className="main">{children}</main>
      {!portal && <Footer />}
      <BottomNav />
    </div>
  );
}
