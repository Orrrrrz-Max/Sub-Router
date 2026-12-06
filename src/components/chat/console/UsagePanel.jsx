import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Q, getUserLogs, getUserLogsStat, getUserUsage } from '../../../api';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/SiteContext';

/* Usage console: balance + month spend on top, a twelve-month curve, and the
   billing ledger underneath. The curve is twelve stat calls (one per month)
   rather than a single series endpoint, because the relay only aggregates a
   range — twelve small parallel reads beat adding a backend route. */
const PAGE_SIZE = 8;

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
  const [months, setMonths] = useState(null);
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const now = useMemo(() => new Date(), []);
  const year = now.getFullYear();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await getUserUsage();
        if (alive && res.data?.success) setUsage(res.data.data || null);
      } catch (e) {
        /* interceptor */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* Twelve parallel range aggregations. A failure keeps the month at zero
     instead of breaking the whole chart. */
  useEffect(() => {
    let alive = true;
    (async () => {
      const ranges = Array.from({ length: 12 }, (_, index) => ({
        start: startOfMonth(year, index),
        end: startOfNextMonth(year, index),
      }));
      const results = await Promise.all(
        ranges.map((range) =>
          getUserLogsStat({
            type: '0',
            start_timestamp: range.start,
            end_timestamp: range.end,
          })
            .then((res) => Number(res.data?.data?.quota || 0))
            .catch(() => 0),
        ),
      );
      if (alive) setMonths(results);
    })();
    return () => {
      alive = false;
    };
  }, [year]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await getUserLogs({ type: '0', p: page, page_size: PAGE_SIZE });
      if (res.data?.success) {
        setLogs(res.data.data?.items || []);
        setTotal(Number(res.data.data?.total || 0));
      }
    } catch (e) {
      /* interceptor */
    }
    setLoadingLogs(false);
  }, [page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const quota = Number(usage?.quota ?? user?.quota ?? 0);
  const monthSpendQuota = months ? Number(months[now.getMonth()] || 0) : 0;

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

  const typeLabel = (type) => {
    if (type === 1) return t('chat.usageTypeTopup', { defaultValue: '充值' });
    if (type === 2) return t('chat.usageTypeRefund', { defaultValue: '退款' });
    if (type === 3) return t('chat.usageTypeTransfer', { defaultValue: '划转' });
    if (type === 4) return t('chat.usageTypeInvite', { defaultValue: '邀请奖励' });
    return t('chat.usageTypeConsume', { defaultValue: '消耗' });
  };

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
      </section>
    </div>
  );
}
