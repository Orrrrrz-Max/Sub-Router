import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Menu, X, ArrowUpRight } from 'lucide-react';
import LanguageSwitch from '../../components/LanguageSwitch';
import BrandMark from './BrandMark';
import { isSiteNavActive } from '../../utils/navigation';

/* Groups are built from routes that actually exist, so no menu item dead-ends. */
const GROUP_ROUTES = [
  { key: 'services', routes: ['/pricing', '/packages', '/apps'] },
  { key: 'developers', routes: ['/docs', '/dashboard', '/marketplace'] },
];

export default function BaiHeader({ navItems = [], site, siteName = 'B.AI', user, onLogout }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [openKey, setOpenKey] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimer = useRef(null);

  /* Transparent over the hero, opaque once the page moves — b.ai behaviour. */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
    setOpenKey(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const groups = GROUP_ROUTES.map((g) => ({
    ...g,
    items: navItems.filter((n) => g.routes.includes(n.to)),
  })).filter((g) => g.items.length > 0);
  const grouped = new Set(groups.flatMap((g) => g.items.map((i) => i.to)));
  const flatItems = navItems.filter((n) => !grouped.has(n.to));

  /* Keep the site's own nav order: a group replaces the first of its routes. */
  const routeGroup = {};
  GROUP_ROUTES.forEach((g) => g.routes.forEach((r) => { routeGroup[r] = g.key; }));
  const entries = [];
  const emitted = new Set();
  navItems.forEach((item) => {
    const key = routeGroup[item.to];
    if (!key) {
      entries.push({ type: 'link', key: item.to, item });
      return;
    }
    if (emitted.has(key)) return;
    emitted.add(key);
    const group = groups.find((g) => g.key === key);
    if (!group) return;
    if (group.items.length > 1) {
      entries.push({ type: 'group', key: group.key, group });
    } else {
      entries.push({ type: 'link', key: item.to, item: group.items[0] });
    }
  });

  const openMenu = (key) => {
    clearTimeout(closeTimer.current);
    setOpenKey(key);
  };
  const scheduleClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpenKey(null), 130);
  };

  const ctaHref = user ? '/dashboard' : '/register';
  const ctaLabel = user ? t('nav.console') : t('nav.signUp');

  return (
    <>
      <header className={`bai-header ${scrolled ? 'is-solid' : ''}`}>
        <div className="bai-header__row">
          <Link to="/" className="bai-logo" aria-label={siteName}>
            {site?.logo ? (
              <img src={site.logo} alt={siteName} className="h-[26px] w-auto max-w-[120px] object-contain" />
            ) : (
              <BrandMark className="bai-mark" title={siteName} />
            )}
          </Link>

          <nav className="bai-nav hidden xl:flex" aria-label={t('nav.main')}>
            {entries.map((entry) => {
              if (entry.type === 'link') {
                return (
                  <Link
                    key={entry.key}
                    to={entry.item.to}
                    className={`bai-nav__item ${isSiteNavActive(location.pathname, entry.item.to) ? 'is-current' : ''}`}
                  >
                    {entry.item.label}
                  </Link>
                );
              }
              const { group } = entry;
              const open = openKey === group.key;
              return (
                <div
                  key={group.key}
                  className="bai-nav__slot"
                  onMouseEnter={() => openMenu(group.key)}
                  onMouseLeave={scheduleClose}
                >
                  <button
                    type="button"
                    className={`bai-nav__item ${open ? 'is-open' : ''}`}
                    aria-expanded={open}
                    aria-haspopup="true"
                    onClick={() => setOpenKey(open ? null : group.key)}
                    onKeyDown={(e) => e.key === 'Escape' && setOpenKey(null)}
                  >
                    {t(`bai.nav.${group.key}`)}
                    <ChevronDown className="bai-nav__chev" />
                  </button>
                  <div className={`bai-drop ${open ? 'is-open' : ''}`} role="menu">
                    {group.items.map((item) => (
                      <Link key={item.to} to={item.to} role="menuitem" className="bai-drop__item">
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="bai-header__actions">
            <LanguageSwitch className="bai-lang" />
            <Link to={ctaHref} className="bai-pill">
              {ctaLabel}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              className="bai-burger xl:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('common.toggleMenu')}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-screen drawer sliding in from the right, as on b.ai */}
      <div className={`bai-drawer ${drawerOpen ? 'is-open' : ''}`} aria-hidden={!drawerOpen}>
        <div className="bai-drawer__top">
          <Link to="/" className="bai-logo" onClick={() => setDrawerOpen(false)}>
            <BrandMark className="bai-mark" title={siteName} />
          </Link>
          <button type="button" className="bai-burger" onClick={() => setDrawerOpen(false)} aria-label={t('common.close')}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="bai-drawer__nav" aria-label={t('nav.main')}>
          {groups.map((group) => (
            <div key={group.key} className="bai-drawer__group">
              <p className="bai-drawer__label">{t(`bai.nav.${group.key}`)}</p>
              {group.items.map((item) => (
                <Link key={item.to} to={item.to} className="bai-drawer__link" onClick={() => setDrawerOpen(false)}>
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
          {flatItems.length > 0 && (
            <div className="bai-drawer__group">
              <p className="bai-drawer__label">{t('bai.nav.more')}</p>
              {flatItems.map((item) => (
                <Link key={item.to} to={item.to} className="bai-drawer__link" onClick={() => setDrawerOpen(false)}>
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </nav>

        <div className="bai-drawer__foot">
          <Link to={ctaHref} className="bai-pill bai-pill--wide" onClick={() => setDrawerOpen(false)}>
            {ctaLabel}
          </Link>
          <div className="bai-drawer__lang">
            <LanguageSwitch className="bai-lang" />
          </div>
          <div className="bai-drawer__lang">
            <LanguageSwitch className="bai-lang" />
          </div>
          {user ? (
            <button type="button" className="bai-drawer__ghost" onClick={() => { onLogout?.(); setDrawerOpen(false); }}>
              {t('nav.logout')}
            </button>
          ) : (
            <Link to="/login" className="bai-drawer__ghost" onClick={() => setDrawerOpen(false)}>
              {t('nav.login')}
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
