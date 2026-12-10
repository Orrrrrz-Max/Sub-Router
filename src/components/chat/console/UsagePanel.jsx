import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Q, getUserLogsStat, getUserUsage } from '../../../api';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/SiteContext';
import Logs from '../../../pages/Logs';

/* Usage console.
 *
 * Two blocks: the wallet summary on top, and the call ledger underneath.
 *
 * The ledger is `pages/Logs` mounted with `bare`, not a second table. The
 * panel used to carry its own copy — a 7-column summary fed from IndexedDB
 * with its own pager and its own "load older" walk — while /logs carried the
 * full 11-column ledger with date-range, model, token, request-id and
 * upstream-request-id filters plus a CSV export. The two drifted: the panel
 * could not filter at all, and its "forgot yesterday" bug had to be patched
 * separately in a store the other page never read.
 *
 * Mounting the real page fixes both. `bare` only drops the page's own h1 and
 * the 调用日志/任务记录 subnav — the panel already renders a title — so the
 * filters, stat strip, expandable rows and export are the exact same code on
 * both surfaces and cannot diverge again.
 */

const startOfMonth = (year, monthIndex) =>
  Math.floor(new Date(year, monthIndex, 1, 0, 0, 0).getTime() / 1000);

export default function UsagePanel({ onTopup }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { symbol, rate } = useCurrency();

  const [usage, setUsage] = useState(null);
  const [monthCost, setMonthCost] = useState(null);
  const [loadingMonth, setLoadingMonth] = useState(true);

  const now = useMemo(() => new Date(), []);
  const year = now.getFullYear();
  const month = now.getMonth();

  useEffect(() => {
    let alive = true;
    getUserUsage()
      .then((res) => {
        if (alive && res?.data?.success) setUsage(res.data.data || {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  /* The month figure is one stat call over [month start, next month start).
     The old panel fired twelve of them to draw a curve this layout no longer
     has, so the summary asks for the single window it actually prints. */
  useEffect(() => {
    let alive = true;
    setLoadingMonth(true);
    getUserLogsStat({
      type: '2',
      start_timestamp: startOfMonth(year, month),
      end_timestamp: startOfMonth(year, month + 1) + 3600,
    })
      .then((res) => {
        if (!alive) return;
        if (res?.data?.success) setMonthCost(Number(res.data.data?.quota || 0));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingMonth(false);
      });
    return () => {
      alive = false;
    };
  }, [year, month]);

  /* Credits are integers: dividing by Q and multiplying by the rate leaves
     float dust, so money is formatted once here for both cards. */
  const money = (value) =>
    `${symbol}${(((Number(value) || 0) / Q) * rate).toFixed(2)}`;

  /* `user.quota` is the balance the header shows; `usage.quota` is the same
     figure from /user/usage. Prefer the fresh one so the panel and the top
     bar never disagree after a top-up. */
  const quota = Number(usage?.quota ?? user?.quota ?? 0);

  return (
    <div className="chat-usage">
      <div className="chat-usage__cards">
        <article className="chat-usage__card">
          <p className="chat-usage__label">
            {t('chat.usageBalance', { defaultValue: '余额' })}
          </p>
          <div className="chat-usage__value-row">
            <span className="chat-usage__value">{money(quota)}</span>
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
              {loadingMonth && monthCost === null ? '—' : money(monthCost)}
            </span>
          </div>
          <p className="chat-usage__hint">
            {t('chat.usageMonthHint', {
              defaultValue: '{{month}} 月累计',
              month: month + 1,
            })}
          </p>
        </article>
      </div>

      {/* The real /logs ledger, minus its page chrome. */}
      <Logs bare />
    </div>
  );
}
