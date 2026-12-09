import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Q, getUserLogs, getUserLogsStat, getUserUsage } from '../../../api';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/SiteContext';
import {
  countLogs,
  oldestLogTs,
  putLogs,
  readLogs,
  readStatCache,
  trimLogs,
  writeStatCache,
} from '../../../lib/usageStore';

/* Usage console: balance + month spend on top, a twelve-month curve, and the
   billing ledger underneath. The curve is twelve stat calls (one per month)
   rather than a single series endpoint, because the relay only aggregates a
   range — twelve small parallel reads beat adding a backend route.

   The ledger is the part that used to look like it "forgot yesterday": the
   relay answers `/user/logs` from a rolling window, so records quietly drop
   out of the response once the window slides past them. Nothing in the
   frontend deletes them. So every response is also written to IndexedDB
   (`lib/usageStore`) and the table reads that store first — history survives
   the window, and the panel paints from disk instead of waiting on the wire. */
const PAGE_SIZE = 8;
/* Twelve monthly numbers never change for a finished month, so the curve can
   come from cache for a day while a background refresh replaces it. */
const STAT_CACHE_TTL = 24 * 60 * 60 * 1000;
/* Upstream keeps a bounded window; reading a page or two ahead of what the
   user can see is enough to pick up new records without paging forever. */
const SYNC_PAGES = 2;
/* Hard cap on rows kept on disk. Both the routine sync and the explicit
   backfill trim to this same number — mismatched caps meant the next mount
   silently re-trimmed recovered history back down to the smaller value. */
const LOG_CEILING = 8000;

/* Why the ledger used to look like it "kept only one day": `/user/logs` with
   no timestamps answers with just "today 00:00 → now + 1h". Every read below
   therefore sends an explicit range. */
const SYNC_DAYS = 30;
/* A normal user may ask for at most ~365 days per request (an admin setting),
   and an out-of-range ask is *rejected*, not answered empty. The old backfill
   sent a ten-year span, got refused, and reported the refusal as "reached the
   earliest record" — so pressing it looked like it did nothing. Walk in short
   windows that always stay inside the cap instead. */
const BACKFILL_WINDOW_DAYS = 30;
const BACKFILL_WINDOWS_PER_CLICK = 6;
const MAX_LOOKBACK_DAYS = 730;
const DAY_SECONDS = 24 * 60 * 60;
const nowSeconds = () => Math.floor(Date.now() / 1000);

const startOfMonth = (year, monthIndex) =>
  Math.floor(new Date(year, monthIndex, 1, 0, 0, 0).getTime() / 1000);
const startOfNextMonth = (year, monthIndex) =>
  Math.floor(new Date(year, monthIndex + 1, 1, 0, 0, 0).getTime() / 1000);

const readOther = (log) => {
  if (!log?.other) return {};
  if (typeof log.other === 'object') return log.other;
  try {
    const parsed = JSON.parse(log.other);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
};

const searchCountOf = (log) => {
  const other = readOther(log);
  const raw =
    other.web_search ??
    other.web_search_count ??
    other.search_count ??
    other.web_search_calls;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const formatTokens = (value) => Number(value || 0).toLocaleString();

export default function UsagePanel({ onTopup }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { symbol, rate } = useCurrency();

  const [usage, setUsage] = useState(null);
  const [months, setMonths] = useState(() => readStatCache(new Date().getFullYear(), STAT_CACHE_TTL));
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(true);
  /* `total` counts the local store, so history past the relay window stays
     reachable through the pager. */
  const aliveRef = useRef(true);
  /* The sync effect is mount-only, so it cannot read the live page from state
     without becoming a dependency (and re-running on every page change). This
     mirror lets the repaint respect the page the user is actually on. */
  const pageRef = useRef(1);

  const now = useMemo(() => new Date(), []);
  const year = now.getFullYear();

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await getUserUsage();
        if (aliveRef.current && res.data?.success) setUsage(res.data.data || null);
      } catch (e) {
        /* interceptor */
      }
    })();
  }, []);

  /* Curve: cached numbers first (instant), then a refresh. A finished month
     can never change again, so only the current month is re-read — that is
     one round-trip instead of twelve on every visit, which is most of what
     made this panel feel slow. A cold visit still reads all twelve. */
  useEffect(() => {
    let alive = true;
    const cached = readStatCache(year, STAT_CACHE_TTL);
    if (cached) setMonths(cached);

    const thisMonth = now.getMonth();
    const monthsToRead = cached ? [thisMonth] : Array.from({ length: 12 }, (_, i) => i);

    (async () => {
      const results = await Promise.all(
        monthsToRead.map((index) =>
          getUserLogsStat({
            type: '0',
            start_timestamp: startOfMonth(year, index),
            end_timestamp: startOfNextMonth(year, index),
          })
            .then((res) => Number(res.data?.data?.quota || 0))
            .catch(() => null),
        ),
      );
      if (!alive) return;
      const next = cached ? [...cached] : Array.from({ length: 12 }, () => 0);
      let changed = false;
      monthsToRead.forEach((index, position) => {
        const value = results[position];
        if (value === null) return;
        if (next[index] !== value) changed = true;
        next[index] = value;
      });
      /* A failed refresh must not overwrite good numbers with zeros. */
      if (!changed && cached) return;
      setMonths(next);
      writeStatCache(year, next);
    })();
    return () => {
      alive = false;
    };
  }, [year, now]);

  /* One visit = one page from disk (instant), plus a short sync of the newest
     pages from the relay that runs once per mount. Paging afterwards only
     touches the store, so flipping pages never waits on the wire again. */
  const readPage = useCallback(async () => {
    pageRef.current = page;
    let rows = [];
    try {
      rows = await readLogs({ offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
    } catch (e) {
      rows = [];
    }
    if (!aliveRef.current) return;
    setLogs(rows);
    /* Disk answered in a millisecond, so paint it right away. The spinner is
       only honest when there is genuinely nothing on disk yet — that is the
       first visit, where the sync below is the only source. Previously this
       always dropped back to `false`, which meant a returning user stared at
       an empty table for the whole round-trip. */
    if (rows.length > 0) setLoadingLogs(false);
  }, [page]);

  useEffect(() => {
    readPage();
  }, [readPage]);

  /* Sync once. Pages are keyed by relay `id` and upserted, so a re-served row
     replaces itself instead of duplicating.

     Every read carries an explicit range: with none, the relay answers only
     "today", which is exactly the symptom users reported as "it keeps one
     day". The range is deliberately small (30 days) so the first paint is a
     couple of fast pages instead of a deep scan — older history is fetched on
     demand by the walk-back button below. */
  useEffect(() => {
    (async () => {
      const nowTs = nowSeconds();
      const range = {
        start_timestamp: nowTs - SYNC_DAYS * DAY_SECONDS,
        end_timestamp: nowTs + 60 * 60,
      };
      /* If a relay variant rejects the range, retry bare rather than showing
         an empty ledger: a today-only answer still beats no answer at all. */
      const fetchPage = (pageIndex) =>
        getUserLogs({ type: '0', p: pageIndex, page_size: 20, ...range })
          .then((res) => (res.data?.success ? res.data.data : null))
          .catch(() =>
            getUserLogs({ type: '0', p: pageIndex, page_size: 20 })
              .then((res) => (res.data?.success ? res.data.data : null))
              .catch(() => null),
          );
      let synced;
      try {
        synced = await Promise.all(
          Array.from({ length: SYNC_PAGES }, (_, index) => fetchPage(index + 1)),
        );
      } catch (e) {
        if (aliveRef.current) setLoadingLogs(false);
        return;
      }
      const items = synced.flatMap((data) => data?.items || []);
      if (!aliveRef.current) return;
      if (!items.length) {
        /* Store empty and the relay has nothing — show today's page and the
           relay's own total so the empty state is at least accurate. */
        const diskTotal = await countLogs().catch(() => 0);
        if (!aliveRef.current) return;
        setTotal(diskTotal || Number(synced?.[0]?.total || 0));
        /* Empty is a finished state, not a loading one — otherwise the table
           spins forever on an account that has never been used. */
        setLoadingLogs(false);
        return;
      }
      try {
        await putLogs(items);
        await trimLogs(LOG_CEILING);
      } catch (e) {
        /* Store unavailable (private mode): keep the relay rows on screen. */
        if (aliveRef.current) {
          setLogs(items.slice(0, PAGE_SIZE));
          setTotal(Number(synced?.[0]?.total || items.length));
          setLoadingLogs(false);
        }
        return;
      }
      const diskTotal = await countLogs().catch(() => 0);
      if (!aliveRef.current) return;
      setTotal(diskTotal);
      /* Repaint the page the user is on, not page 1: the sync usually lands
         after a fast reader has already paged, and forcing page 1 under them
         made the numbers jump. */
      try {
        const current = pageRef.current;
        const rows = await readLogs({
          offset: (current - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        });
        if (aliveRef.current) setLogs(rows);
      } catch (e) {
        /* keep what is on screen */
      }
      /* First visit: the sync is what filled the table, so it owns the spin. */
      if (aliveRef.current) setLoadingLogs(false);
    })();
    /* Deliberately once per mount: this is the "catch up" pass, not a pager. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quota = Number(usage?.quota ?? user?.quota ?? 0);
  const monthSpendQuota = months ? Number(months[now.getMonth()] || 0) : 0;

  /* ── Backfill: walk back past the newest-page window ──────────────────────
     Older rows are still on the server; the panel simply never asked for
     them outside "today". Each press walks a few 30-day windows backwards
     from the oldest row we hold. Two failure modes must stay distinct:
       • an empty window means genuinely no rows that month → keep walking;
       • a rejected request (range too wide, rate limit) means we do NOT know
         → say so instead of pretending the history is exhausted. */
  const [backfilling, setBackfilling] = useState(false);
  const [backfillDone, setBackfillDone] = useState(false);
  /* Set when the relay refused the range. Rendering a different line for it
     is the whole point: the previous version swallowed the refusal and the
     user was told "you have reached the first record". */
  const [backfillBlocked, setBackfillBlocked] = useState(false);
  const BACKFILL_SIZE = 100;

  const backfillOlder = useCallback(async () => {
    if (backfilling) return;
    setBackfilling(true);
    setBackfillBlocked(false);
    try {
      let cursor = await oldestLogTs().catch(() => 0);
      /* No anchor (empty store) means there is nothing to walk back from —
         the initial sync already grabbed the newest window. */
      if (!cursor) {
        setBackfillDone(true);
        return;
      }
      const before = await countLogs().catch(() => 0);
      const floor = nowSeconds() - MAX_LOOKBACK_DAYS * DAY_SECONDS;
      let added = 0;
      let rejected = false;

      for (let step = 0; step < BACKFILL_WINDOWS_PER_CLICK; step += 1) {
        if (cursor <= floor) break;
        const start = Math.max(floor, cursor - BACKFILL_WINDOW_DAYS * DAY_SECONDS);
        const res = await getUserLogs({
          type: '0',
          p: 1,
          page_size: BACKFILL_SIZE,
          start_timestamp: start,
          end_timestamp: cursor,
        }).catch(() => null);
        /* `.catch(() => null)` is a rejection, not an empty month. Stop right
           here and surface it — continuing would silently report "no more". */
        if (!res || res.data?.success === false) {
          rejected = true;
          break;
        }
        const items = res.data?.data?.items || [];
        if (items.length) {
          await putLogs(items);
          added += items.length;
        }
        /* Empty window: this month has nothing (or the walk already reached
           the account's first record). Either way the next window is older,
           so keep going rather than stopping at the first quiet month. */
        cursor = start;
      }

      await trimLogs(LOG_CEILING);
      const diskTotal = await countLogs().catch(() => 0);
      if (!aliveRef.current) return;
      setTotal(diskTotal);

      const lastPage = Math.max(1, Math.ceil(diskTotal / PAGE_SIZE));
      const current = Math.min(pageRef.current, lastPage);
      if (current !== pageRef.current) setPage(current);
      setLogs(
        await readLogs({
          offset: (current - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        }).catch(() => []),
      );

      /* Distinguish the three outcomes honestly. */
      if (rejected) {
        setBackfillBlocked(true);
      } else if (cursor <= floor) {
        setBackfillDone(true);
      } else if (added === 0 && diskTotal <= before) {
        /* Several quiet months in a row — nothing older to find. */
        setBackfillDone(true);
      }
    } catch (e) {
      /* Unexpected failure: keep the button so a retry is possible. */
      if (aliveRef.current) setBackfillBlocked(true);
    } finally {
      if (aliveRef.current) setBackfilling(false);
    }
  }, [backfilling]);

  /* Credits are integers, money is not: dividing by 500000 and multiplying by
     the rate leaves float dust (0.19000000000000005). Sub-cent amounts keep
     four decimals so a cheap request does not read as 0.00; the rest is money
     and shows cents. */
  const money = (value) => {
    const amount = ((Number(value) || 0) / Q) * rate;
    const digits = amount > 0 && amount < 0.01 ? 4 : 2;
    return `${symbol}${amount.toFixed(digits)}`;
  };
  const moneyFixed = (value) =>
    `${symbol}${(((Number(value) || 0) / Q) * rate).toFixed(2)}`;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  /* Curve geometry: five gridlines (0 / 25 / 50 / 75 / 100 %), a polyline
     through twelve points, and a baseline. The vertical band is inset so a peak
     month does not paint its dot on the viewBox edge, where it would be clipped
     in half. The tick gutter outside the SVG reuses padY so the labels sit on
     the gridlines. */
  const chart = useMemo(() => {
    const series = months || Array.from({ length: 12 }, () => 0);
    const peak = Math.max(...series, 0);
    const ceiling = peak > 0 ? peak : 1;
    const width = 600;
    const height = 168;
    const padX = 6;
    const padY = 9;
    const stepX = (width - padX * 2) / 11;
    const innerHeight = height - padY * 2;
    const points = series.map((value, index) => {
      const x = padX + stepX * index;
      const ratio = ceiling > 0 ? Math.min(1, value / ceiling) : 0;
      const y = height - padY - ratio * innerHeight;
      return { x, y, value };
    });
    return {
      series,
      peak,
      ceiling,
      points,
      width,
      height,
      stepX,
      padX,
      innerHeight,
      padY,
      /* Ticks are positioned against their gridline, not distributed by flex:
         equal spacing would drift half a line-height off at both ends. */
      ticks: [0, 0.25, 0.5, 0.75, 1].map((fromTop) => ({
        fromTop,
        value: ceiling * (1 - fromTop),
      })),
    };
  }, [months]);

  /* Axis tick text is a label, not an amount: every tick shares the precision
     of the top tick, so the gutter reads 1.40 / 1.05 / 0.70 / 0.35 / 0.00
     instead of mixing 1.4 with 0.714. */
  const tickDigits = (() => {
    const top = ((chart.ceiling || 0) / Q) * rate;
    if (top >= 100) return 0;
    if (top >= 10) return 1;
    if (top >= 1) return 2;
    return 3;
  })();
  const tickMoney = (value) =>
    `${symbol}${(((Number(value) || 0) / Q) * rate).toFixed(tickDigits)}`;

  const formatTime = (timestamp) => {
    if (!timestamp) return '-';
    return new Date(timestamp * 1000).toLocaleString(undefined, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  /* The relay's log `type` is the same enum the account log page renders:
     1 top-up, 2 consume, 3 manage, 4 system, 5 error, 6 refund. This panel
     used to carry its own, wrong numbering — `type === 2` was mapped to
     "退款" — and since nearly every row is a consumption record, the whole
     ledger read "退款". Reuse the account log's keys so the two views cannot
     disagree again, and so a new type shows as "未知" instead of silently
     falling through to "消耗". */
  const LOG_TYPE_KEYS = {
    1: 'logs.typeTopup',
    2: 'logs.typeConsume',
    3: 'logs.typeManage',
    4: 'logs.typeSystem',
    5: 'logs.typeError',
    6: 'logs.typeRefund',
  };
  const typeLabel = (type) =>
    t(LOG_TYPE_KEYS[Number(type)] || 'logs.typeUnknown');

  return (
    <div className="chat-usage">
      <div className="chat-usage__cards">
        <article className="chat-usage__card">
          <p className="chat-usage__label">
            {t('chat.usageBalance', { defaultValue: '余额' })}
          </p>
          <div className="chat-usage__value-row">
            <span className="chat-usage__value">{moneyFixed(quota)}</span>
            {onTopup ? (
              <button type="button" className="chat-usage__upgrade" onClick={onTopup}>
                {t('chat.usageUpgrade', { defaultValue: '充值' })}
              </button>
            ) : (
              <Link to="/topup" className="chat-usage__upgrade">
                {t('chat.usageUpgrade', { defaultValue: '充值' })}
              </Link>
            )}
          </div>
          <p className="chat-usage__hint">
            {t('chat.usageBalanceHint', { defaultValue: '全部模型通用余额' })}
          </p>
        </article>

        <article className="chat-usage__card">
          <p className="chat-usage__label">
            {t('chat.usageMonthCost', { defaultValue: '本月消费' })}
          </p>
          <div className="chat-usage__value-row">
            <span className="chat-usage__value">
              {months ? moneyFixed(monthSpendQuota) : '—'}
            </span>
          </div>
          <p className="chat-usage__hint">
            {t('chat.usageMonthHint', {
              defaultValue: '{{month}} 月累计',
              month: now.getMonth() + 1,
            })}
          </p>
        </article>
      </div>

      <section className="chat-usage__section" aria-labelledby="chat-usage-monthly">
        <h2 id="chat-usage-monthly" className="chat-usage__heading">
          {t('chat.usageMonthly', { defaultValue: '每月用量' })}
        </h2>
        <div className="chat-usage__chart">
          <div className="chat-usage__plot-wrap">
            <div className="chat-usage__yaxis" aria-hidden="true">
              {chart.ticks.map((tick) => (
                <span
                  key={tick.fromTop}
                  style={{
                    top: `calc(var(--usage-pad-y) + (100% - var(--usage-pad-y) * 2) * ${tick.fromTop})`,
                  }}
                >
                  {tickMoney(tick.value)}
                </span>
              ))}
            </div>
            <div className="chat-usage__plot-area">
              <svg
                viewBox={`0 0 ${chart.width} ${chart.height}`}
                className="chat-usage__plot"
                role="img"
                aria-label={t('chat.usageMonthly', { defaultValue: '每月用量' })}
                preserveAspectRatio="none"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = chart.height - chart.padY - ratio * chart.innerHeight;
                  return (
                    <line
                      key={ratio}
                      x1="0"
                      x2={chart.width}
                      y1={y}
                      y2={y}
                      className="chat-usage__grid"
                    />
                  );
                })}
                <polyline
                  className="chat-usage__line"
                  points={chart.points.map((p) => `${p.x},${p.y}`).join(' ')}
                />
                {chart.points.map((point, index) => (
                  <circle
                    key={index}
                    cx={point.x}
                    cy={point.y}
                    r={months && point.value > 0 ? 2.6 : 0}
                    className="chat-usage__dot"
                  />
                ))}
              </svg>
              <div className="chat-usage__axis">
                {Array.from({ length: 12 }, (_, index) => (
                  <span key={index}>
                    {t('chat.usageMonthShort', {
                      defaultValue: '{{month}}月',
                      month: index + 1,
                    })}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="chat-usage__section" aria-labelledby="chat-usage-detail">
        <h2 id="chat-usage-detail" className="chat-usage__heading">
          {t('chat.usageDetail', { defaultValue: '积分明细' })}
        </h2>

        <div className="chat-usage__table-wrap">
          {loadingLogs ? (
            <div className="chat-usage__loading">
              <div className="chat-usage__spinner" />
            </div>
          ) : logs.length === 0 ? (
            <p className="chat-usage__empty">
              {t('chat.usageEmpty', { defaultValue: '暂无数据' })}
            </p>
          ) : (
            <>
              <table className="chat-usage__table">
                <thead>
                  <tr>
                    <th>{t('chat.usageColTime', { defaultValue: '创建时间' })}</th>
                    <th>{t('chat.usageColType', { defaultValue: '类型' })}</th>
                    <th>{t('chat.usageColModel', { defaultValue: '模型' })}</th>
                    <th className="is-num">
                      {t('chat.usageColToken', { defaultValue: 'Token 用量' })}
                    </th>
                    <th className="is-num">
                      {t('chat.usageColSearch', { defaultValue: '网络搜索' })}
                    </th>
                    <th className="is-num">
                      {t('chat.usageColQuota', { defaultValue: '积分消耗' })}
                    </th>
                    <th className="is-num">
                      {t('chat.usageColDuration', { defaultValue: '用时' })}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const tokens =
                      Number(log.prompt_tokens || 0) + Number(log.completion_tokens || 0);
                    const searches = searchCountOf(log);
                    return (
                      <tr key={log.id || `${log.created_at}-${log.model_name}`}>
                        <td>{formatTime(log.created_at)}</td>
                        <td>
                          <span className="chat-usage__tag">{typeLabel(log.type)}</span>
                        </td>
                        <td className="chat-usage__model">{log.model_name || '-'}</td>
                        <td className="is-num">{formatTokens(tokens)}</td>
                        <td className="is-num">{searches || '-'}</td>
                        <td className="is-num">{money(log.quota)}</td>
                        <td className="is-num">
                          {log.use_time > 0 ? `${log.use_time}s` : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {totalPages > 1 && (
                <div className="chat-usage__pager">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    aria-label={t('chat.usagePrev', { defaultValue: '上一页' })}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span>
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    aria-label={t('chat.usageNext', { defaultValue: '下一页' })}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Walking back is an explicit action, not automatic: it costs a
            request per press, and an account with months of history would
            otherwise stall the panel's first paint. The relay keeps older rows
            reachable by date range, so this genuinely recovers history the
            newest-page sync never saw. */}
        {!loadingLogs && !backfillDone && (
          <div className="chat-usage__backfill">
            <button
              type="button"
              onClick={backfillOlder}
              disabled={backfilling}
              className="chat-usage__backfill-btn"
            >
              {backfilling
                ? t('chat.usageBackfilling', { defaultValue: '正在读取更早记录…' })
                : t('chat.usageBackfill', { defaultValue: '加载更早的记录' })}
            </button>
            <span className="chat-usage__backfill-hint">
              {t('chat.usageBackfillHint', {
                defaultValue: '按时间段向服务端查询，能取回窗口之外的旧账单',
              })}
            </span>
          </div>
        )}
        {!loadingLogs && backfillBlocked && logs.length > 0 && (
          <p className="chat-usage__backfill-hint chat-usage__backfill-end">
            {t('chat.usageBackfillBlocked', {
              defaultValue: '服务端拒绝了这次时间范围查询，旧记录暂时取不回（可稍后重试）',
            })}
          </p>
        )}
        {!loadingLogs && backfillDone && !backfillBlocked && logs.length > 0 && (
          <p className="chat-usage__backfill-hint chat-usage__backfill-end">
            {t('chat.usageBackfillDone', { defaultValue: '已回溯到最早可查的记录' })}
          </p>
        )}
        {!loadingLogs && backfillBlocked && (
          <div className="chat-usage__backfill">
            <button
              type="button"
              onClick={backfillOlder}
              disabled={backfilling}
              className="chat-usage__backfill-btn"
            >
              {backfilling
                ? t('chat.usageBackfilling', { defaultValue: '正在读取更早记录…' })
                : t('chat.usageBackfill', { defaultValue: '加载更早的记录' })}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
