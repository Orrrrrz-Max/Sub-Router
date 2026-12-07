import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, Settings2, SquarePen } from 'lucide-react';
import { Q, getSiteModels, getTokens } from '../api';
import { getApiKey, saveApiKey, normalizeKey } from '../api/generation';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/SiteContext';
import { useAttachments } from '../components/chat/Attach';
import { toRequestMessage } from '../lib/attachments';
import Sidebar from '../components/agentapp/Sidebar';
import Composer from '../components/agentapp/Composer';
import ChatView from '../components/agentapp/ChatView';
import SettingsDialog from '../components/agentapp/SettingsDialog';
import CommandPalette from '../components/agentapp/CommandPalette';
import { pickStrings } from '../components/agentapp/strings';
import { streamChat } from '../components/agentapp/relay';
import {
  loadActiveId,
  loadModel,
  loadSendMode,
  loadSessions,
  loadTheme,
  newSession,
  saveActiveId,
  saveModel,
  saveSendMode,
  saveSessions,
  saveTheme,
  titleFrom,
  uid,
} from '../components/agentapp/store';
import '../styles/chat.css'; // attachment chips reuse the console's chip styling
import '../styles/chat.css'; // attachment chips reuse the console's chip styling
import '../styles/agentapp.css';

const SIDE_KEY = 'wa_side_hidden_v1';

/** The relay hands back the bare token; the Authorization header wants sk-. */
const withPrefix = (raw) => {
  const value = normalizeKey(raw);
  return /^sk-/i.test(value) ? value : `sk-${value}`;
};

const readSideHidden = () => {
  try {
    return localStorage.getItem(SIDE_KEY) === '1';
  } catch (e) {
    return false;
  }
};

export default function AgentApp() {
  const { t: tSite, i18n } = useTranslation();
  const s = pickStrings(i18n.language);
  const t = useCallback((key) => s[key] || key, [s]);

  const { user } = useAuth();
  const { symbol, rate } = useCurrency();

  const [sessions, setSessions] = useState(loadSessions);
  const [activeId, setActiveId] = useState(() => {
    const id = loadActiveId();
    const list = loadSessions();
    return list.some((x) => x.id === id) ? id : '';
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamingId, setStreamingId] = useState('');
  const [notice, setNotice] = useState(null);

  const [models, setModels] = useState([]);
  const [model, setModel] = useState(loadModel);

  const [theme, setTheme] = useState(loadTheme);
  const [sendMode, setSendMode] = useState(loadSendMode);
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches,
  );

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sideHidden, setSideHidden] = useState(readSideHidden);
  const [drawer, setDrawer] = useState(false);

  const threadRef = useRef(null);
  const stickRef = useRef(true);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const attach = useAttachments(tSite, (text) => setNotice({ kind: 'warn', text }));

  const active = sessions.find((x) => x.id === activeId) || null;
  const empty = !active || active.messages.length === 0;

  /* ── bootstrap ─────────────────────────────────────────────────────── */

  useEffect(() => {
    let alive = true;
    getSiteModels()
      .then((res) => {
        if (!alive) return;
        const list = Array.isArray(res?.data?.data) ? res.data.data : [];
        const chat = list
          .filter(
            (item) =>
              item?.enabled !== false && (!item.category || item.category === 'chat'),
          )
          .map((item) => ({
            id: item.model_name || item.id,
            label: item.display_name || item.model_name || item.id,
          }))
          .filter((item) => item.id);
        setModels(chat);
        setModel((current) =>
          current && chat.some((m) => m.id === current) ? current : chat[0]?.id || '',
        );
      })
      .catch(() => {
        if (alive) setModels([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    saveModel(model);
  }, [model]);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveSendMode(sendMode);
  }, [sendMode]);

  useEffect(() => {
    saveSendMode(sendMode);
  }, [sendMode]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SIDE_KEY, sideHidden ? '1' : '0');
    } catch (e) {
      /* ignore */
    }
  }, [sideHidden]);

  useEffect(() => {
    saveActiveId(activeId);
  }, [activeId]);

  useEffect(() => {
    const id = setTimeout(() => saveSessions(sessions), 400);
    return () => clearTimeout(id);
  }, [sessions]);

  useEffect(() => {
    if (!stickRef.current) return;
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [sessions, activeId]);

  useEffect(() => {
    /* SiteContext writes the site name into document.title once the site info
       lands, which is after this effect runs. Watch the <title> node instead of
       fighting it with a timer, and stop once the agent unmounts. */
    const apply = () => {
      if (document.title !== 'wetoken agent') document.title = 'wetoken agent';
    };
    apply();
    const node = document.querySelector('title');
    const observer = node ? new MutationObserver(apply) : null;
    observer?.observe(node, { childList: true, characterData: true, subtree: true });
    return () => observer?.disconnect();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  /* ── shortcuts ─────────────────────────────────────────────────────── */

  const startNew = useCallback(() => {
    setActiveId('');
    setInput('');
    attach.clearAll();
    setDrawer(false);
    setNotice(null);
  }, [attach]);

  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (key === 'n') {
        e.preventDefault();
        startNew();
      } else if (key === ',') {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [startNew]);

  /* ── credentials ───────────────────────────────────────────────────── */

  const ensureKey = useCallback(async () => {
    const direct = getApiKey();
    if (direct) return direct;
    try {
      const res = await getTokens();
      const list = res?.data?.data || [];
      const usable = list.find((tk) => tk.status === 1 && tk.key);
      if (usable) {
        saveApiKey(withPrefix(usable.key));
        return getApiKey();
      }
    } catch (e) {
      /* fall through */
    }
    return '';
  }, []);

  const describe = useCallback(
    (status) => {
      if (status === 401 || status === 403) return t('errAuth');
      if (status === 402 || status === 429) return status === 429 ? t('errRate') : t('errQuota');
      if (status === 404) return t('errModel');
      if (status && status >= 500) return t('errUpstream');
      return t('errNet');
    },
    [t],
  );

  /* ── sending ───────────────────────────────────────────────────────── */

  const patchMessage = useCallback((sessionId, messageId, patch) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              updatedAt: Date.now(),
              messages: session.messages.map((m) =>
                m.id === messageId ? { ...m, ...patch } : m,
              ),
            }
          : session,
      ),
    );
  }, []);

  const runStream = useCallback(
    async ({ sessionId, botId, history, targetModel }) => {
      const key = await ensureKey();
      if (!key) {
        setNotice({ kind: user ? 'key' : 'login' });
        return false;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setStreamingId(botId);

      let acc = '';
      let shown = 0;
      let timer = null;
      let ended = false;

      const paint = () => {
        timer = null;
        if (!mountedRef.current) return;
        if (shown < acc.length) {
          const rest = acc.length - shown;
          shown = Math.min(acc.length, shown + Math.min(60, Math.max(3, Math.ceil(rest / 20))));
          patchMessage(sessionId, botId, { content: acc.slice(0, shown) });
        }
        if (shown >= acc.length && ended) return;
        if (!timer) timer = setTimeout(paint, 36);
      };

      try {
        await streamChat({
          key,
          model: targetModel,
          messages: history,
          signal: controller.signal,
          onDelta: (delta) => {
            acc += delta;
            if (!timer) timer = setTimeout(paint, 36);
          },
        });
        ended = true;
        if (mountedRef.current) {
          patchMessage(sessionId, botId, { content: acc, stopped: false });
        }
      } catch (err) {
        ended = true;
        if (err?.name === 'AbortError') {
          if (mountedRef.current) {
            patchMessage(sessionId, botId, { content: acc, stopped: true });
          }
        } else {
          const message = describe(err?.status);
          if (mountedRef.current) {
            patchMessage(sessionId, botId, { content: acc, error: message });
            setNotice({ kind: 'error', text: message });
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
        abortRef.current = null;
        if (mountedRef.current) {
          setBusy(false);
          setStreamingId('');
        }
      }
      return true;
    },
    [describe, ensureKey, patchMessage, user],
  );

  const send = useCallback(async () => {
    const text = input.trim();
    const files = attach.items.filter((a) => a.status === 'ready');
    if ((!text && !files.length) || busy) return;
    if (attach.reading) {
      setNotice({ kind: 'warn', text: s.attachReading });
      return;
    }

    const key = await ensureKey();
    if (!key) {
      setNotice({ kind: user ? 'key' : 'login' });
      return;
    }

    stickRef.current = true;
    setNotice(null);
    setInput('');
    attach.clearAll();
    setDrawer(false);

    const now = Date.now();
    const userMsg = {
      id: uid('m'),
      role: 'user',
      content: text || t('askHint'),
      ts: now,
      ...(files.length ? { attachments: files } : {}),
    };
    const botId = uid('m');
    const botMsg = { id: botId, role: 'assistant', content: '', ts: now };

    let sessionId = activeId && active ? activeId : '';
    let history = [];

    if (!sessionId) {
      sessionId = uid('s');
      const fresh = newSession(model);
      fresh.id = sessionId;
      fresh.messages = [userMsg, botMsg];
      fresh.title = titleFrom(text, t);
      history = [toRequestMessage(userMsg)];
      setSessions((prev) => [fresh, ...prev]);
      setActiveId(sessionId);
    } else {
      const existing = active;
      history = [...existing.messages, userMsg].map(toRequestMessage);
      setSessions((prev) =>
        prev.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                title: session.title || titleFrom(text, t),
                model,
                updatedAt: now,
                messages: [...session.messages, userMsg, botMsg],
              }
            : session,
        ),
      );
    }

    await runStream({ sessionId, botId, history, targetModel: model });
  }, [active, activeId, attach, busy, ensureKey, input, model, runStream, s, t, user]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const regenerate = useCallback(async () => {
    if (!active || busy) return;
    const lastUser = [...active.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const cut = active.messages.findIndex((m) => m.id === lastUser.id);
    const kept = active.messages.slice(0, cut + 1);
    const botId = uid('m');
    const botMsg = { id: botId, role: 'assistant', content: '', ts: Date.now() };

    setSessions((prev) =>
      prev.map((session) =>
        session.id === active.id
          ? { ...session, messages: [...kept, botMsg], updatedAt: Date.now() }
          : session,
      ),
    );

    await runStream({
      sessionId: active.id,
      botId,
      history: kept.map(toRequestMessage),
      targetModel: model,
    });
  }, [active, busy, model, runStream]);

  const clearAllSessions = useCallback(() => {
    setSessions([]);
    setActiveId('');
    setNotice(null);
  }, []);

  const deleteSession = useCallback(
    (id) => {
      setSessions((prev) => prev.filter((x) => x.id !== id));
      if (id === activeId) setActiveId('');
    },
    [activeId],
  );

  /* ── derived ───────────────────────────────────────────────────────── */

  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  const balance = ((user?.quota ?? 0) / Q) * rate;
  const quotaText = `${symbol || '¥'}${balance.toFixed(2)}`;
  const usedText = `${symbol || '¥'}${(((user?.used_quota ?? 0) / Q) * rate).toFixed(2)}`;

  const showStrip = !user || notice;
  const strip = !user
    ? {
        text: t('loginHint'),
        cta: { to: `/login?redirect=${encodeURIComponent('/agent')}`, label: t('goLogin') },
      }
    : notice?.kind === 'key'
      ? { text: t('noKeyHint'), cta: { to: '/tokens', label: t('goTokens') } }
      : notice
        ? { text: notice.text }
        : null;

  const composerNode = (
    <Composer
      t={t}
      attachT={tSite}
      value={input}
      onChange={setInput}
      onSend={send}
      busy={busy}
      onStop={stop}
      model={model}
      models={models}
      onModel={setModel}
      attachments={attach}
      sendMode={sendMode}
      reading={attach.reading}
      disabled={!user}
      autoFocus={!active}
      onNotice={setNotice}
    />
  );

  return (
    <div className="wa-root" data-theme={resolvedTheme}>
      <Sidebar
        t={t}
        sessions={sessions}
        activeId={activeId}
        user={user}
        quotaText={user ? quotaText : ''}
        hidden={sideHidden}
        mobileOpen={drawer}
        onNew={startNew}
        onSearch={() => setPaletteOpen(true)}
        onPick={(id) => {
          setActiveId(id);
          setDrawer(false);
        }}
        onDelete={deleteSession}
        onSettings={() => setSettingsOpen(true)}
        onToggle={() => setSideHidden((v) => !v)}
        onCloseMobile={() => setDrawer(false)}
      />

      <main className="wa-main">
        <div className="wa-top">
          <button
            type="button"
            className="wa-btn wa-iconbtn wa-only-mobile"
            onClick={() => setDrawer(true)}
            aria-label={t('sessions')}
          >
            <Menu size={16} />
          </button>
          {sideHidden && (
            <button
              type="button"
              className="wa-btn wa-iconbtn wa-only-desktop"
              onClick={() => setSideHidden(false)}
              aria-label={t('expand')}
              title={t('expand')}
            >
              <Menu size={16} />
            </button>
          )}
          <span className="wa-top__title">
            {active?.title || t('newChat')}
          </span>
          <button
            type="button"
            className="wa-btn wa-iconbtn"
            onClick={startNew}
            title={t('newChat')}
            aria-label={t('newChat')}
          >
            <SquarePen size={15} />
          </button>
          <button
            type="button"
            className="wa-btn wa-iconbtn"
            onClick={() => setSettingsOpen(true)}
            title={t('settings')}
            aria-label={t('settings')}
          >
            <Settings2 size={15} />
          </button>
        </div>

        <div className="wa-body">
          {empty ? (
            <>
              <div className="wa-aurora" />
              <div className="wa-empty">
                <div className="wa-empty__inner">
                  <h1 className="wa-greeting">{t('greeting')}</h1>
                  <p className="wa-subgreet">{t('hint')}</p>
                  {strip && (
                    <div className="wa-strip" style={{ marginBottom: 14 }}>
                      <span className="wa-strip__text">{strip.text}</span>
                      {strip.cta && (
                        <Link className="wa-strip__cta wa-btn" to={strip.cta.to}>
                          {strip.cta.label}
                        </Link>
                      )}
                    </div>
                  )}
                  {composerNode}
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                className="wa-thread"
                ref={threadRef}
                onScroll={() => {
                  const el = threadRef.current;
                  if (!el) return;
                  stickRef.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 96;
                }}
              >
                <div className="wa-thread__inner">
                  <ChatView
                    t={t}
                    attachT={tSite}
                    messages={active.messages}
                    busy={busy}
                    streamingId={streamingId}
                    onRegenerate={regenerate}
                  />
                </div>
              </div>
              <div className="wa-thread__foot">
                {strip && (
                  <div className="wa-strip" style={{ marginBottom: 10 }}>
                    <span className="wa-strip__text">{strip.text}</span>
                    {strip.cta && (
                      <Link className="wa-strip__cta wa-btn" to={strip.cta.to}>
                        {strip.cta.label}
                      </Link>
                    )}
                  </div>
                )}
                {composerNode}
              </div>
            </>
          )}
        </div>
      </main>

      <SettingsDialog
        t={t}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onTheme={setTheme}
        model={model}
        models={models}
        onModel={setModel}
        user={user}
        quotaText={user ? quotaText : ''}
        usedText={user ? usedText : ''}
        symbol={symbol}
        sendMode={sendMode}
        onSendMode={setSendMode}
        onClear={clearAllSessions}
      />

      <CommandPalette
        t={t}
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        sessions={sessions}
        onPick={(id) => setActiveId(id)}
        onNew={startNew}
        onSettings={() => setSettingsOpen(true)}
      />
    </div>
  );
}
