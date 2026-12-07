import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/SiteContext';
import { getSitePackages, subscribePackage, Q } from '../api';

const resetLabelKeys = {
  never: 'packages.resetNever',
  daily: 'packages.resetDaily',
  weekly: 'packages.resetWeekly',
  monthly: 'packages.resetMonthly',
};

/**
 * Subscribe-to-a-package block, sized for a page that already has a payment
 * form above it (the top-up page). It reuses the `packages.*` copy and the
 * same `subscribePackage` flow as `/packages`, but drops the marketing
 * extras (official-price equivalent banner, active-subscription list) so it
 * reads as "another way to pay" rather than a second landing page.
 *
 * `onSubscribed` lets the host refresh its own numbers (top-up balance) —
 * `refreshUser()` alone only updates the global auth snapshot.
 */
export default function PackagePlans({ className = '', onSubscribed }) {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { symbol, rate, fmtCNY, usdRate } = useCurrency();

  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [confirmPkg, setConfirmPkg] = useState(null);
  const [subscribing, setSubscribing] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getSitePackages()
      .then((r) => {
        if (!cancelled && r.data.success) setPackages(r.data.data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const enabled = useMemo(() => packages.filter((pkg) => pkg.enabled), [packages]);

  const getResetLabel = (period) => t(resetLabelKeys[period] || resetLabelKeys.never);

  const handleSubscribe = (pkg) => {
    if (!user) {
      navigate('/register');
      return;
    }
    setConfirmPkg(pkg);
  };

  const confirmSubscribe = async () => {
    if (!confirmPkg) return;
    const pkgId = confirmPkg.id;
    setSubscribing(pkgId);
    try {
      const res = await subscribePackage(pkgId);
      if (res.data.success) {
        toast.success(t('packages.subscribedSuccess'));
        setConfirmPkg(null);
        await refreshUser({ skipErrorHandler: true }).catch(() => null);
        await onSubscribed?.();
      } else {
        toast.error(res.data.message || t('common.requestFailed'));
      }
    } catch (e) {
      // Error already surfaced by the axios interceptor.
    }
    setSubscribing(null);
  };

  // Nothing to sell (or still loading): stay out of the page entirely rather
  // than leaving an empty card between the amount picker and the redeem box.
  if (loading || enabled.length === 0) return null;

  return (
    <section className={`glass rounded-2xl p-6 ${className}`} aria-labelledby="topup-packages-title">
      <div className="mb-5 min-w-0">
        <h2 id="topup-packages-title" className="text-lg font-semibold text-page">
          {t('nav.packages')}
        </h2>
        <p className="mt-1 text-sm text-page-secondary">{t('packages.subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {enabled.map((pkg) => {
          const resetPeriod = pkg.quota_reset_period || 'never';
          const isSubscription = resetPeriod !== 'never';
          const quotaAmount = (Number(pkg.quota_amount) > 0 ? pkg.quota_amount / Q * rate : 0).toFixed(2);
          const busy = subscribing === pkg.id;

          return (
            <div
              key={pkg.id}
              className="flex flex-col rounded-xl border border-page-divider bg-[var(--page-card-bg)] p-3.5 sm:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 text-sm font-semibold text-page">{pkg.name}</h3>
                {isSubscription && (
                  <span className="shrink-0 rounded-full border border-purple-500/20 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-page-info">
                    {getResetLabel(resetPeriod)}
                  </span>
                )}
              </div>

              {pkg.description && (
                <p className="mt-1 line-clamp-1 text-xs leading-5 text-page-muted sm:line-clamp-2">
                  {pkg.description}
                </p>
              )}

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight text-page">{fmtCNY(pkg.price)}</span>
                {pkg.original_price > 0 && pkg.original_price > pkg.price && (
                  <span className="text-xs text-page-muted line-through">{fmtCNY(pkg.original_price)}</span>
                )}
              </div>
              {pkg.duration > 0 && (
                <p className="mt-0.5 text-[11px] text-page-muted">
                  {t('packages.daysAccess', { count: pkg.duration })}
                </p>
              )}

              <ul className="mt-3 space-y-1.5">
                {Number(pkg.quota_amount) > 0 && (
                  <li className="flex items-start gap-1.5 text-xs leading-5 text-page-label">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-page-success" />
                    {isSubscription
                      ? t('packages.periodicQuota', {
                        symbol,
                        amount: quotaAmount,
                        period: getResetLabel(resetPeriod),
                      })
                      : t('packages.creditIncluded', { symbol, amount: quotaAmount })}
                  </li>
                )}
                <li className="flex items-start gap-1.5 text-xs leading-5 text-page-label">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-page-success" />
                  {t('packages.allModels')}
                </li>
              </ul>

              <button
                type="button"
                onClick={() => handleSubscribe(pkg)}
                disabled={busy}
                className="btn-primary mt-4 w-full justify-center"
              >
                {busy ? t('packages.processing') : user ? t('packages.subscribeNow') : t('packages.signUpToSubscribe')}
              </button>
            </div>
          );
        })}
      </div>

      {confirmPkg && (() => {
        const userQuota = Number(user?.quota || 0);
        const userBalance = userQuota / Q * rate;
        const pkgPrice = Number(confirmPkg.price);
        // Package prices are CNY while quota is USD-based; compare quota
        // integers so the display currency can't change eligibility.
        const pkgQuotaCost = Math.trunc((pkgPrice / usdRate) * Q);
        const insufficient = userQuota < pkgQuotaCost;
        const resetPeriod = confirmPkg.quota_reset_period || 'never';
        const isSubscription = resetPeriod !== 'never';

        return (
          <div
            className="modal-overlay fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => !subscribing && setConfirmPkg(null)}
          >
            <div
              className="glass max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="mb-3 text-lg font-semibold text-page">{t('packages.confirmTitle')}</h2>
              <p className="mb-2 text-sm text-page-secondary">
                {t('packages.confirmDesc', { name: confirmPkg.name, price: fmtCNY(pkgPrice) })}
              </p>
              {isSubscription && (
                <div className="mb-3 rounded-xl border border-purple-500/20 bg-purple-500/10 p-3">
                  <p className="text-xs text-page-info">
                    {t('packages.subscriptionInfo', {
                      symbol,
                      period: getResetLabel(resetPeriod),
                      days: confirmPkg.duration || 30,
                      amount: (confirmPkg.quota_amount / Q * rate).toFixed(2),
                    })}
                  </p>
                </div>
              )}
              <p className="mb-4 text-sm text-page-secondary">
                {t('packages.yourBalance')}{' '}
                <span className={`font-medium ${insufficient ? 'text-page-danger' : 'text-page-success'}`}>
                  {symbol}{userBalance.toFixed(2)}
                </span>
              </p>
              {insufficient && (
                <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3">
                  <p className="text-sm text-page-danger">{t('packages.insufficientBalance')}</p>
                </div>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmPkg(null)}
                  disabled={!!subscribing}
                  className="btn-secondary"
                >
                  {t('tokens.cancel')}
                </button>
                <button
                  type="button"
                  onClick={confirmSubscribe}
                  disabled={insufficient || !!subscribing}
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
