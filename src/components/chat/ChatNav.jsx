import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { isSiteNavActive } from '../../utils/navigation';

/* The console fills the whole viewport, so the site's top navigation moves
   into the session rail. Groups mirror BaiHeader (services / developers) but
   start collapsed: on a 268px rail a second full sitemap would squeeze the
   transcript history, and the console is a place to switch context, not to
   browse the site. The group holding the current route opens by itself. */
const GROUPS = [
  { key: 'services', routes: ['/pricing', '/packages', '/apps'] },
  /* /dashboard is deliberately absent: it is the page the rail lives on. */
  { key: 'developers', routes: ['/docs', '/marketplace'] },
];

export default function ChatNav({ navItems = [] }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [openGroups, setOpenGroups] = useState(() => {
    const active = GROUPS.find((group) =>
      group.routes.some((route) => isSiteNavActive(location.pathname, route)),
    );
    return active ? { [active.key]: true } : {};
  });

  const entries = useMemo(() => {
    const routeGroup = {};
    GROUPS.forEach((group) =>
      group.routes.forEach((route) => {
        routeGroup[route] = group.key;
      }),
    );
    const groupsByKey = {};
    GROUPS.forEach((group) => {
      groupsByKey[group.key] = {
        ...group,
        items: group.routes
          .map((route) => navItems.find((item) => item.to === route))
          .filter(Boolean),
      };
    });

    /* Keep the site's own nav order: a group replaces the first of its routes,
       the same rule BaiHeader uses, so both surfaces list things alike. */
    const out = [];
    const emitted = new Set();
    navItems.forEach((item) => {
      const key = routeGroup[item.to];
      if (!key) {
        out.push({ type: 'link', item });
        return;
      }
      if (emitted.has(key)) return;
      emitted.add(key);
      const group = groupsByKey[key];
      if (!group || group.items.length === 0) return;
      if (group.items.length === 1) out.push({ type: 'link', item: group.items[0] });
      else out.push({ type: 'group', group });
    });

    /* A link back to the page you are already on is noise. */
    return out.filter((entry) => entry.type === 'group' || entry.item.to !== location.pathname);
  }, [navItems, location.pathname]);

  if (entries.length === 0) return null;

  const toggle = (key) => setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <nav className="chat-nav" aria-label={t('nav.main')}>
      {entries.map((entry) => {
        if (entry.type === 'link') {
          const current = isSiteNavActive(location.pathname, entry.item.to);
          return (
            <Link
              key={entry.item.to}
              to={entry.item.to}
              aria-current={current ? 'page' : undefined}
              className={`chat-nav__link ${current ? 'is-current' : ''}`}
            >
              {entry.item.label}
            </Link>
          );
        }

        const { group } = entry;
        const open = Boolean(openGroups[group.key]);
        return (
          <div key={group.key} className="chat-nav__group">
            <button
              type="button"
              className="chat-nav__toggle"
              aria-expanded={open}
              onClick={() => toggle(group.key)}
            >
              <span>{t(`bai.nav.${group.key}`)}</span>
              <ChevronDown className={`chat-nav__chev ${open ? 'is-open' : ''}`} />
            </button>
            {open && (
              <div className="chat-nav__sub">
                {group.items.map((item) => {
                  const current = isSiteNavActive(location.pathname, item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={current ? 'page' : undefined}
                      className={`chat-nav__link chat-nav__link--sub ${current ? 'is-current' : ''}`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
