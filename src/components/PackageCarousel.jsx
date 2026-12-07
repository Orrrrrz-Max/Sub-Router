import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/SiteContext';
import {
  getActiveSubscriptions,
  getSiteModels,
  getSitePackages,
  subscribePackage,
  Q,
} from '../api';
import { calcOfficialEquivList } from '../utils/officialEquiv';
import RotatingEquiv from './bits/RotatingEquiv';

const resetLabelKeys = {
  never: 'packages.resetNever',
  daily: 'packages.resetDaily',
  weekly: 'packages.resetWeekly',
  monthly: 'packages.resetMonthly',
};

const ACTIVE_SUBS_PAGE_SIZE = 5;

/* Muted tones that sit with the b.ai-style cream cards on the home page. */
const CARD_TONES = [
  'from-[#E9D9B4] to-[#D6C296]',
  'from-[#DEDBD5] to-[#C6C2B9]',
  'from-[#DFE5D6] to-[#C3CEB4]',
  'from-[#E5DCE8] to-[#CFC2D6]',
  'from-[#D9E2EC] to-[#BCCBD9]',
];

function formatDate(unix) {
  const timestamp = Number(unix || 0);
  if (!timestamp) return '';
  const date = new Date(timestamp * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return (
    [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-') +
    ` ${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export default function PackageCarousel({
  className = 'mb-14',
  showHeader = false,
  onSubscribed,
}) {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { symbol, rate, fmtCNY, usdRate } = useCurrency();

  const [packages, setPackages] = useState([]);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [subscribing, setSubscribing] = useState(null);
  const [confirmPkg, setConfirmPkg] = useState(null);
  const [activeSubs, setActiveSubs] = useState([]);
  const [activeSubsTotal, setActiveSubsTotal] = useState(0);
  const [activeSubsPage, setActiveSubsPage] = useState(1);

  const getResetLabel = (period) =>
    t(resetLabelKeys[period] || resetLabelKeys.never);

  useEffect(() => {
    Promise.all([
      getSitePackages()
        .then((r) => {
          if (r.data.success) setPackages(r.data.data || []);
        })
        .catch(() => {}),
      getSiteModels()
        .then((r) => {
          if (r.data.success) setModels(r.data.data || []);
        })
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setActiveSubsPage(1);
  }, [user?.id]);

  useEffect(() => {
    let cancelled = false;

    if (!user) {
      setActiveSubs([]);
      setActiveSubsTotal(0);
      return () => {
        cancelled = true;
      };
    }

    getActiveSubscriptions({
      params: { page: activeSubsPage, page_size: ACTIVE_SUBS_PAGE_SIZE },
    })
      .then((r) => {
        if (cancelled || !r.data.success) return;
        const total = Number(r.data.total ?? (r.data.data || []).length);
        const totalPages = Math.max(1, Math.ceil(total / ACTIVE_SUBS_PAGE_SIZE));
        if (total > 0 && activeSubsPage > totalPages) {
          setActiveSubsPage(totalPages);
          return;
        }
        setActiveSubs(r.data.data || []);
        setActiveSubsTotal(total);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user, activeSubsPage]);

  const enabled = useMemo(
    () => packages.filter((p) => p.enabled),
    [packages],
  );
  const enabledModels = useMemo(
    () => models.filter((m) => m.enabled !== false),
    [models],
  );

  // Keep the selection inside the list if the backend drops a package.
  useEffect(() => {
    if (activeIndex > enabled.length - 1) {
      setActiveIndex(Math.max(0, enabled.length - 1));
    }
  }, [enabled.length, activeIndex]);

  const active = enabled[activeIndex] || null;
  const activeSubsTotalPages = Math.max(
    1,
    Math.ceil(activeSubsTotal / ACTIVE_SUBS_PAGE_SIZE),
  );

  const handleSubscribe = useCallback(
    (pkg) => {
      if (!user) {
        navigate('/register');
        return;
      }
      setConfirmPkg(pkg);
    },
    [user, navigate],
  );

  const confirmSubscribe = async () => {
    if (!confirmPkg) return;
    const pkgId = confirmPkg.id;
    setSubscribing(pkgId);
    try {
      const res = await subscribePackage(pkgId);
      if (res.data.success) {
        toast.success(t('packages.subscribedSuccess'));
        setConfirmPkg(null);
        // Background refresh errors shouldn't override a successful purchase toast.
        await refreshUser({ skipErrorHandler: true }).catch(() => null);
        const subsRes = await getActiveSubscriptions({
          skipErrorHandler: true,
          params: { page: 1, page_size: ACTIVE_SUBS_PAGE_SIZE },
        }).catch(() => null);
        if (subsRes?.data?.success) {
          setActiveSubsPage(1);
          setActiveSubs(subsRes.data.data || []);
          setActiveSubsTotal(
            Number(subsRes.data.total ?? (subsRes.data.data || []).length),
          );
        }
        // Host pages (e.g. the topup view) keep their own balance snapshot.
        onSubscribed?.();
      } else {
        toast.error(res.data.message || t('common.requestFailed'));
      }
    } catch (e) {
      // Error already shown by axios interceptor
    }
    setSubscribing(null);
  };

  if (loading || enabled.length === 0) return null;

  const resetPeriod = active?.quota_reset_period || 'never';
  const isSubscription = resetPeriod !== 'never';

  // Total quota over the whole duration, so the "official equivalent" banner
  // compares like with like for periodic packages.
  const singleQuotaDollars = active?.quota_amount > 0 ? active.quota_amount / Q : 0;
  let totalQuotaDollars = singleQuotaDollars;
  if (isSubscription && active.duration > 0 && singleQuotaDollars > 0) {
    let resetCount = 1;
    if (resetPeriod === 'daily') resetCount = active.duration;
    else if (resetPeriod === 'weekly') resetCount = Math.floor(active.duration / 7);
    else if (resetPeriod === 'monthly') resetCount = Math.floor(active.duration / 30);
    if (resetCount < 1) resetCount = 1;
    totalQuotaDollars = singleQuotaDollars * resetCount;
  }
  const equivList = calcOfficialEquivList(enabledModels, totalQuotaDollars);

  const quotaDisplay = active?.quota_amount > 0
    ? `${symbol}${((active.quota_amount / Q) * rate).toFixed(2)}`
    : '—';

  const step = (delta) =>
    setActiveIndex((i) => (i + delta + enabled.length) % enabled.length);

  return (
    <section
      className={className}
      aria-label={showHeader ? undefined : t('packages.title')}
      aria-labelledby={showHeader ? 'package-carousel-title' : undefined}
    >
      {showHeader ? (
        <div className="mb-6">
          <h2 id="package-carousel-title" className="text-lg font-semibold text-page">
            {t('packages.title')}
          </h2>
          <p className="mt-1 text-sm text-page-secondary">{t('packages.subtitle')}</p>
        </div>
      ) : (
        <h2 className="sr-only">{t('packages.title')}</h2>
      )}

      {/* ── Carousel ───────────────────────────────────────────── */}
      <div className="relative mx-auto max-w-5xl">
        <div className="flex items-stretch justify-center gap-2 sm:gap-3">
          {enabled.map((pkg, i) => {
            const isActive = i === activeIndex;
            const tone = CARD_TONES[i % CARD_TONES.length];
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setActiveIndex(i)}
                aria-current={isActive ? 'true' : undefined}
                className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br ${tone} text-left transition-all duration-300 ${
                  isActive
                    ? 'z-10 h-40 flex-[1.65] opacity-100 shadow-[0_10px_40px_rgba(17,19,24,0.12)] sm:h-48'
                    : 'hidden h-32 flex-1 opacity-55 hover:opacity-80 sm:block'
                }`}
              >
                <span className="absolute left-4 top-4 text-[10px] font-medium uppercase tracking-[0.14em] text-[#111318]/55">
                  {fmtCNY(pkg.price)}
                </span>
                <span className="absolute bottom-4 left-4 right-4">
                  <span className="block text-[15px] font-semibold leading-tight text-[#111318] sm:text-[17px]">
                    {pkg.name}
                  </span>
                  {pkg.duration > 0 && (
                    <span className="mt-1 block text-[11.5px] text-[#111318]/60">
                      {t('packages.daysAccess', { count: pkg.duration })}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Pager: arrows flank the dots so nothing overlaps the cards ── */}
      {enabled.length > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={t('packages.prevPage')}
            className="grid h-8 w-8 place-items-center rounded-full border border-[var(--page-card-border)] text-[var(--page-text)] transition hover:border-[var(--page-text)]/30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1.5">
            {enabled.map((pkg, i) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setActiveIndex(i)}
                aria-label={pkg.name}
                className={`h-2 rounded-full transition-all ${
                  i === activeIndex
                    ? 'w-6 bg-[rgb(var(--page-text))]'
                    : 'w-2 bg-[rgb(var(--page-text)/0.25)] hover:bg-[rgb(var(--page-text)/0.45)]'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={t('packages.nextPage')}
            className="grid h-8 w-8 place-items-center rounded-full border border-[var(--page-card-border)] text-[var(--page-text)] transition hover:border-[var(--page-text)]/30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Detail of the selected package ─────────────────────── */}
      {active && (
        <div className="mx-auto mt-8 max-w-md text-center">
          {active.description && (
            <p className="text-[13px] text-[var(--page-text-secondary)]">
              {active.description}
            </p>
          )}

          <div className="mt-2 flex items-baseline justify-center gap-2">
            <span className="text-[44px] font-semibold leading-none tracking-[-0.03em] text-[var(--page-text)]">
              {fmtCNY(active.price)}
            </span>
            {active.original_price > 0 && active.original_price > active.price && (
              <span className="text-[15px] text-[var(--page-text-muted)] line-through">
                {fmtCNY(active.original_price)}
              </span>
            )}
          </div>

          <p className="mt-2 text-[12.5px] text-[var(--page-text-muted)]">
            {t('packages.creditIncluded', { symbol, amount: (active.quota_amount / Q * rate).toFixed(2) })}
            {active.duration > 0 ? ` · ${t('packages.daysAccess', { count: active.duration })}` : ''}
          </p>

          {equivList.length > 0 && (
            <p className="mx-auto mt-3 max-w-sm rounded-xl border border-[var(--page-card-border)] px-3 py-2 text-[12.5px] text-[var(--page-text-secondary)]">
              <RotatingEquiv
                items={equivList}
                text={(item) =>
                  t('packages.officialEquiv', {
                    model: item.label,
                    amount: item.equivDollars,
                  })
                }
              />
            </p>
          )}

          {/* Spec table */}
          <dl className="mt-6 divide-y divide-[var(--page-divider)] border-y border-[var(--page-divider)] text-left text-[13.5px]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[var(--page-text-secondary)]">
                {isSubscription
                  ? `${getResetLabel(resetPeriod)} · ${t('packages.labelQuota')}`
                  : t('packages.labelQuota')}
              </dt>
              <dd className="font-medium text-[var(--page-text)]">{quotaDisplay}</dd>
            </div>

            {active.duration > 0 && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--page-text-secondary)]">
                  {t('packages.labelDuration')}
                </dt>
                <dd className="font-medium text-[var(--page-text)]">
                  {t('packages.daysValue', { count: active.duration })}
                </dd>
              </div>
            )}

            {active.rate_limit > 0 && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--page-text-secondary)]">
                  {t('packages.labelRateLimit')}
                </dt>
                <dd className="font-medium text-[var(--page-text)]">
                  {t('packages.requestsMin', { count: active.rate_limit })}
                </dd>
              </div>
            )}

            {active.sales_count > 0 && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--page-text-secondary)]">
                  {t('packages.labelSales')}
                </dt>
                <dd className="font-medium text-[var(--page-text)]">
                  {active.sales_count}
                </dd>
              </div>
            )}
          </dl>

          <ul className="mt-5 space-y-2 text-left text-[13.5px] text-[var(--page-text-secondary)]">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[var(--page-text)]" />
              {t('packages.allModels')}
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-[var(--page-text)]" />
              {t('packages.openaiApi')}
            </li>
            {isSubscription && (
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[var(--page-text)]" />
                {t('packages.unusedQuotaExpires')}
              </li>
            )}
          </ul>

          <button
            type="button"
            onClick={() => handleSubscribe(active)}
            disabled={subscribing === active.id}
            className="btn-primary mt-6 flex w-full items-center justify-center gap-1.5"
          >
            {subscribing === active.id
              ? t('packages.processing')
              : user
                ? t('packages.subscribeNow')
                : t('packages.signUpToSubscribe')}
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Active subscriptions ───────────────────────────────── */}
      {activeSubs.length > 0 && (
        <div className="mx-auto mt-12 max-w-3xl">
          <h3 className="mb-4 text-[15px] font-semibold text-[var(--page-text)]">
            {t('packages.mySubscriptions')}
          </h3>
          <div className="space-y-3">
            {activeSubs.map((sub) => {
              const total = sub.amount_total || 0;
              const used = sub.amount_used || 0;
              const remain = Math.max(0, total - used);
              const pct = total > 0 ? Math.max(0, Math.min(100, (used / total) * 100)) : 0;
              return (
                <div
                  key={sub.id}
                  className="rounded-xl border border-[var(--page-divider)] bg-[color:var(--page-card-bg)] p-4"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[13.5px] font-medium text-[var(--page-text)]">
                      {t('packages.subscriptionId', { id: sub.id })}
                    </span>
                    <span className="rounded-full border border-[var(--page-card-border)] px-2 py-0.5 text-[11px] text-[var(--page-text-secondary)]">
                      {t('packages.active')}
                    </span>
                  </div>
                  <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--page-text-secondary)]">
                    <span>
                      {t('packages.expires')}: {formatDate(sub.end_time)}
                    </span>
                    {sub.next_reset_time > 0 && (
                      <span>
                        {t('packages.nextReset')}: {formatDate(sub.next_reset_time)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--page-divider)]">
                      <div
                        className="h-full rounded-full bg-[rgb(var(--page-text))] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="whitespace-nowrap text-[12px] text-[var(--page-text-secondary)]">
                      {symbol}
                      {((remain / Q) * rate).toFixed(2)} / {symbol}
                      {((total / Q) * rate).toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {activeSubsTotalPages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setActiveSubsPage((page) => Math.max(1, page - 1))}
                disabled={activeSubsPage <= 1}
                className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-30"
              >
                {t('packages.prevPage')}
              </button>
              <span className="rounded-lg border border-[var(--page-divider)] px-3 py-1.5 text-sm text-[var(--page-text-secondary)]">
                {t('packages.pageStatus', {
                  page: activeSubsPage,
                  total: activeSubsTotalPages,
                })}
              </span>
              <button
                type="button"
                onClick={() =>
                  setActiveSubsPage((page) => Math.min(activeSubsTotalPages, page + 1))
                }
                disabled={activeSubsPage >= activeSubsTotalPages}
                className="btn-secondary px-3 py-1.5 text-sm disabled:opacity-30"
              >
                {t('packages.nextPage')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Purchase confirmation ───────────────────────────────── */}
      {confirmPkg && (() => {
        const userQuota = Number(user?.quota || 0);
        const userBalance = (userQuota / Q) * rate;
        const pkgPrice = Number(confirmPkg.price);
        // Package prices are stored in CNY, while user quota is stored in USD units.
        // Compare quota integers so changing the display currency cannot affect eligibility.
        const pkgQuotaCost = Math.trunc((pkgPrice / usdRate) * Q);
        const insufficient = userQuota < pkgQuotaCost;
        const confirmReset = confirmPkg.quota_reset_period || 'never';
        const confirmIsSub = confirmReset !== 'never';
        return (
          <div
            className="modal-overlay fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => !subscribing && setConfirmPkg(null)}
          >
            <div
              className="glass max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="mb-3 text-lg font-semibold text-[var(--page-text)]">
                {t('packages.confirmTitle')}
              </h2>
              <p className="mb-2 text-sm text-[var(--page-text-secondary)]">
                {t('packages.confirmDesc', {
                  name: confirmPkg.name,
                  price: fmtCNY(pkgPrice),
                })}
              </p>
              {confirmIsSub && (
                <div className="mb-3 rounded-xl border border-[var(--page-divider)] p-3">
                  <p className="text-xs text-[var(--page-text-secondary)]">
                    {t('packages.subscriptionInfo', {
                      symbol,
                      period: getResetLabel(confirmReset),
                      days: confirmPkg.duration || 30,
                      amount: ((confirmPkg.quota_amount / Q) * rate).toFixed(2),
                    })}
                  </p>
                </div>
              )}
              <p className="mb-4 text-sm text-[var(--page-text-secondary)]">
                {t('packages.yourBalance')}{' '}
                <span
                  className={`font-medium ${
                    insufficient ? 'text-red-600' : 'text-[var(--page-text)]'
                  }`}
                >
                  {symbol}
                  {userBalance.toFixed(2)}
                </span>
              </p>
              {insufficient && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="text-sm text-red-700">
                    {t('packages.insufficientBalance')}
                  </p>
                </div>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmPkg(null)}
                  disabled={subscribing}
                  className="btn-secondary"
                >
                  {t('tokens.cancel')}
                </button>
                <button
                  type="button"
                  onClick={confirmSubscribe}
                  disabled={insufficient || subscribing}
                  className="btn-primary"
                >
                  {subscribing ? t('packages.processing') : t('packages.confirm')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
