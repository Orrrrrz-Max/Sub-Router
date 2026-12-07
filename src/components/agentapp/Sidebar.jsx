import React from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronsUpDown,
  MessageSquarePlus,
  PanelLeftClose,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import { groupSessions } from './store';

/**
 * Left rail: the same three beats as the reference desktop agent — create,
 * find, and the transcript list — plus the account row pinned to the bottom.
 * On narrow screens it slides in over the transcript.
 */
export default function Sidebar({
  t,
  sessions,
  activeId,
  user,
  quotaText,
  hidden,
  mobileOpen,
  onNew,
  onSearch,
  onPick,
  onDelete,
  onSettings,
  onToggle,
  onCloseMobile,
}) {
  const groups = groupSessions(sessions, t);
  const initial = (user?.display_name || user?.username || 'W').trim().charAt(0).toUpperCase();

  return (
    <>
      {mobileOpen && <div className="wa-side__scrim" onClick={onCloseMobile} />}
      <aside
        className={`wa-side${hidden ? ' is-hidden' : ''}${mobileOpen ? ' is-open' : ''}`}
        aria-label={t('appName')}
      >
        <div className="wa-side__head">
          <Link to="/" className="wa-brand" title={t('appName')}>
            <img className="wa-brand__mark" src="/wetoken-mark.svg" alt="" />
            <span className="wa-brand__text">wetoken</span>
            <span className="wa-brand__tag">agent</span>
          </Link>
          <div className="wa-side__tools">
            <button
              type="button"
              className="wa-btn wa-iconbtn"
              onClick={onToggle}
              title={t('collapse')}
              aria-label={t('collapse')}
            >
              <PanelLeftClose size={15} />
            </button>
          </div>
        </div>

        <div className="wa-side__body">
          <button type="button" className="wa-btn wa-navitem is-accent" onClick={onNew}>
            <MessageSquarePlus size={15} />
            <span>{t('newChat')}</span>
          </button>
          <button type="button" className="wa-btn wa-navitem" onClick={onSearch}>
            <Search size={15} />
            <span>{t('search')}</span>
            <span className="wa-navitem__kbd">Ctrl K</span>
          </button>

          <div className="wa-side__section">
            <span>{t('sessions')}</span>
          </div>

          {groups.length === 0 && <p className="wa-side__empty">{t('emptyTitle')}</p>}

          {groups.map((group) => (
            <div key={group.key}>
              {groups.length > 1 && (
                <div className="wa-side__section">
                  <span style={{ fontWeight: 400, color: 'var(--wa-text-3)' }}>{group.label}</span>
                </div>
              )}
              {group.items.map((session) => (
                <div
                  key={session.id}
                  className={`wa-session${session.id === activeId ? ' is-active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPick(session.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onPick(session.id);
                    }
                  }}
                >
                  <span className="wa-session__title">{session.title || t('untitled')}</span>
                  <button
                    type="button"
                    className="wa-btn wa-session__x"
                    title={t('delete')}
                    aria-label={t('delete')}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(session.id);
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="wa-side__foot">
          <button type="button" className="wa-btn wa-user" onClick={onSettings}>
            <span className="wa-user__avatar">{initial}</span>
            <span className="wa-user__name">
              {user ? user.display_name || user.username : t('login')}
            </span>
            {quotaText ? <span className="wa-user__balance">{quotaText}</span> : null}
            <Settings size={14} style={{ color: 'var(--wa-text-3)' }} />
          </button>
        </div>
      </aside>
    </>
  );
}
