import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ArrowUpRight, Menu, X, MonitorDown } from 'lucide-react';
import LanguageSwitch from '../../components/LanguageSwitch';
import UserMenu from '../../components/UserMenu';
import BrandMark from './BrandMark';
import {
  getSiteNavItems,
  getUserMenuNavItems,
  isSiteNavActive,
} from '../../utils/navigation';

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
  const [sheetOpen, setSheetOpen] = useState(false);
  const closeTimer = useRef(null);

  /* Transparent over the hero, opaque once the page moves — b.ai behaviour. */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpenKey(null);
    setSheetOpen(false);
  }, [location.pathname]);

  /* The sheet is the only nav surface on a phone, so it has to close on
     Escape and on a tap outside its own bounds. */
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setSheetOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [sheetOpen]);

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
  const ctaLabel = user ? t('nav.dashboard') : t('nav.signUp');

  /* Signed in, the header used to show only "控制台": /account existed but had
     no door of its own, so the whole profile surface was unreachable from the
     marketing pages. The avatar menu restores that door and carries the same
     destinations the generic header lists (keys, logs, top-up, account). */
  const accountItems = useMemo(() => {
    if (!user) return [];
    const all = getSiteNavItems({ t, site });
    return getUserMenuNavItems(all, user);
  }, [user, t, site]);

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

        {/*
          One nav for every width. Below xl there is no hover, so a group's
          children are laid out flat and the row scrolls sideways; at xl the
          same groups collapse back into dropdowns.
        */}
        <nav className="bai-nav" aria-label={t('nav.main')}>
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
              <React.Fragment key={group.key}>
                {group.items.map((item) => (
                  <Link
                    key={`flat-${item.to}`}
                    to={item.to}
                    className={`bai-nav__item bai-nav__item--flat ${isSiteNavActive(location.pathname, item.to) ? 'is-current' : ''}`}
                  >
                    {item.label}
                  </Link>
                ))}

                <div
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
              </React.Fragment>
            );
          })}
        </nav>

        <div className="bai-header__actions">
          {/* 客户端下载入口。
              bai 主题有自己独立的 Header，不走 shared/BrandLayout 那段通用顶栏，
              所以入口必须在这里单独加一份 —— 否则线上用的是 bai 主题时看不到。
              规格对齐 .bai-lang：34px 高、圆角胶囊、透明底，hover 才浮出浅灰底。
              文字在 1024px 以下隐藏，只留图标，避免和 CTA 抢位置。 */}
          <Link
            to="/download"
            className={`bai-nav__item bai-dl ${location.pathname === '/download' ? 'is-current' : ''}`}
            title={t('nav.download')}
            aria-label={t('nav.download')}
          >
            <MonitorDown className="h-[15px] w-[15px] shrink-0" />
            <span className="bai-dl__label">{t('nav.download')}</span>
          </Link>
          <LanguageSwitch className="bai-lang" />
          {user ? (
            <UserMenu
              user={user}
              items={accountItems}
              onLogout={onLogout}
              logoutLabel={t('nav.logout')}
              className="bai-user"
              buttonClassName="bai-user__btn"
              menuClassName="bai-user__menu"
              itemClassName="bai-user__item"
              logoutClassName="bai-user__item bai-user__item--danger"
            />
          ) : null}
          <Link to={ctaHref} className="bai-pill">
            {ctaLabel}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            className={`bai-burger ${sheetOpen ? 'is-open' : ''}`}
            onClick={() => setSheetOpen((v) => !v)}
            aria-label={t('nav.main')}
            aria-expanded={sheetOpen}
          >
            {sheetOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </header>

    {/*
      Both live outside <header>: once the bar turns solid it gets a
      backdrop-filter, which makes it a containing block for fixed children
      and would anchor the sheet to the bar instead of the viewport.

      Below 1024px the horizontal nav is gone — five links plus a language
      switch and a CTA do not fit 390px without clipping the last item, so
      they fold into a sheet instead of scrolling out of sight.
    */}
    <button
      type="button"
      className={`bai-sheet__scrim ${sheetOpen ? 'is-open' : ''}`}
      aria-hidden="true"
      tabIndex={-1}
      onClick={() => setSheetOpen(false)}
    />
    <div className={`bai-sheet ${sheetOpen ? 'is-open' : ''}`} aria-hidden={!sheetOpen}>
      <nav className="bai-sheet__nav" aria-label={t('nav.main')}>
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`bai-sheet__link ${isSiteNavActive(location.pathname, item.to) ? 'is-current' : ''}`}
            tabIndex={sheetOpen ? 0 : -1}
          >
            {item.label}
          </Link>
        ))}
        {/* 下载项单列：它不在 navItems 里（后端下发的导航没有这一项），
            但抽屉是窄屏唯一的完整导航面，必须给个入口。 */}
        <Link
          to="/download"
          className={`bai-sheet__link ${location.pathname === '/download' ? 'is-current' : ''}`}
          tabIndex={sheetOpen ? 0 : -1}
        >
          {t('nav.download')}
        </Link>
      </nav>
      {!user && (
        <div className="bai-sheet__auth">
          <Link to="/login" className="bai-sheet__ghost" tabIndex={sheetOpen ? 0 : -1}>
            {t('nav.login')}
          </Link>
          <Link to="/register" className="bai-sheet__primary" tabIndex={sheetOpen ? 0 : -1}>
            {t('nav.signUp')}
          </Link>
        </div>
      )}
    </div>
  </>
  );
}
