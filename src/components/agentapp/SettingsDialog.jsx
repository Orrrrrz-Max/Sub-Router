import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Cpu, Info, SlidersHorizontal, X } from 'lucide-react';

const SECTIONS = [
  { id: 'general', icon: SlidersHorizontal, label: 'general' },
  { id: 'model', icon: Cpu, label: 'model' },
  { id: 'account', icon: Coins, label: 'account' },
  { id: 'about', icon: Info, label: 'about' },
];

/**
 * Settings, shaped like the reference app: a left nav inside one modal, each
 * section a stack of hairline cards. Only settings this client can honour are
 * listed — a switch that changes nothing would be worse than no switch.
 */
export default function SettingsDialog({
  t,
  open,
  onClose,
  theme,
  onTheme,
  model,
  models,
  onModel,
  user,
  quotaText,
  usedText,
  symbol,
  sendMode,
  onSendMode,
  onClear,
}) {
  const [section, setSection] = useState('general');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const themes = [
    ['system', t('system')],
    ['light', t('light')],
    ['dark', t('dark')],
  ];

  return (
    <div
      className="wa-scrim"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wa-dialog" role="dialog" aria-modal="true" aria-label={t('settings')}>
        <div className="wa-dialog__head">
          <span className="wa-dialog__title">{t('settings')}</span>
          <button
            type="button"
            className="wa-btn wa-iconbtn"
            onClick={onClose}
            aria-label={t('close')}
          >
            <X size={15} />
          </button>
        </div>

        <div className="wa-dialog__body">
          <nav className="wa-settings__nav">
            {SECTIONS.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                className={`wa-btn wa-settings__navitem${section === id ? ' is-on' : ''}`}
                onClick={() => setSection(id)}
              >
                <Icon size={14} />
                {t(label)}
              </button>
            ))}
          </nav>

          <div className="wa-settings__pane">
            {section === 'general' && (
              <>
                <h2 className="wa-pane__title">{t('general')}</h2>
                <p className="wa-pane__desc">{t('appearanceHint')}</p>

                <div className="wa-card">
                  <div className="wa-card__head">
                    <div className="wa-card__title">{t('appearance')}</div>
                    <div className="wa-card__note">{t('appearanceHint')}</div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-row__label">{t('theme')}</div>
                      <div className="wa-row__note">{t('themeHint')}</div>
                    </div>
                    <div className="wa-seg" role="group" aria-label={t('theme')}>
                      {themes.map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className={theme === value ? 'is-on' : ''}
                          onClick={() => onTheme(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="wa-card">
                  <div className="wa-card__head">
                    <div className="wa-card__title">{t('chatCard')}</div>
                    <div className="wa-card__note">{t('sendMethodHint')}</div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-row__label">{t('sendMethod')}</div>
                    </div>
                    <div className="wa-seg" role="group" aria-label={t('sendMethod')}>
                      {[
                        ['enter', t('sendEnter')],
                        ['mod', t('sendMod')],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className={sendMode === value ? 'is-on' : ''}
                          onClick={() => onSendMode(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-row__label">{t('dataCard')}</div>
                      <div className="wa-row__note">{t('clearHint')}</div>
                    </div>
                    <button type="button" className="wa-linkbtn" onClick={onClear}>
                      {t('clearAll')}
                    </button>
                  </div>
                </div>
              </>
            )}

            {section === 'model' && (
              <>
                <h2 className="wa-pane__title">{t('model')}</h2>
                <p className="wa-pane__desc">{t('defaultModelHint')}</p>

                <div className="wa-card">
                  <div className="wa-card__head">
                    <div className="wa-card__title">{t('model')}</div>
                    <div className="wa-card__note">{t('defaultModelHint')}</div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-row__label">{t('defaultModel')}</div>
                    </div>
                    <select
                      className="wa-select"
                      value={model}
                      onChange={(e) => onModel(e.target.value)}
                    >
                      {models.length === 0 && <option value="">{t('emptyModels')}</option>}
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label || m.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-row__label">{t('aboutModels')}</div>
                    </div>
                    <Link className="wa-linkbtn" to="/pricing">
                      {t('modelsLink')}
                    </Link>
                  </div>
                </div>
              </>
            )}

            {section === 'account' && (
              <>
                <h2 className="wa-pane__title">{t('account')}</h2>
                <p className="wa-pane__desc">{t('balanceHint')}</p>

                <div className="wa-card">
                  <div className="wa-card__head">
                    <div className="wa-card__title">
                      {user ? user.display_name || user.username : t('login')}
                    </div>
                    <div className="wa-card__note">
                      {user ? user.email || user.username || '' : t('loginHint')}
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('balance')}</span>
                        <b>
                          {quotaText || `${symbol || '¥'}0.00`}
                        </b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('used')}</span>
                        <b>{usedText || `${symbol || '¥'}0.00`}</b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('used')}</span>
                        <b>{usedText || `${symbol || '¥'}0.00`}</b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-linkrow" style={{ marginTop: 0 }}>
                      <Link className="wa-linkbtn" to="/tokens">
                        {t('tokensLink')}
                      </Link>
                      <Link className="wa-linkbtn" to="/logs">
                        {t('usageLink')}
                      </Link>
                      <Link className="wa-linkbtn" to="/topup">
                        {t('topup')}
                      </Link>
                    </div>
                  </div>
                </div>
              </>
            )}

            {section === 'about' && (
              <>
                <h2 className="wa-pane__title">{t('about')}</h2>
                <p className="wa-pane__desc">{t('aboutHint')}</p>

                <div className="wa-card">
                  <div className="wa-card__head">
                    <div className="wa-card__title">{t('appName')}</div>
                    <div className="wa-card__note">{t('aboutModels')}</div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('version')}</span>
                        <b>0.1.0</b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('used')}</span>
                        <b>{usedText || `${symbol || '¥'}0.00`}</b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-row__text">
                      <div className="wa-kv">
                        <span>{t('used')}</span>
                        <b>{usedText || `${symbol || '¥'}0.00`}</b>
                      </div>
                    </div>
                  </div>
                  <div className="wa-row">
                    <div className="wa-linkrow" style={{ marginTop: 0 }}>
                      <Link className="wa-linkbtn" to="/docs">
                        Docs
                      </Link>
                      <Link className="wa-linkbtn" to="/pricing">
                        {t('pickModel')}
                      </Link>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
