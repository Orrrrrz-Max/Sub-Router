import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { getUserUsage, redeemCode, Q } from '../api';
import { useCurrency, useSite } from '../context/SiteContext';
import CountUp from '../components/bits/CountUp';
import InvitePanel from '../components/chat/console/InvitePanel';
import toast from 'react-hot-toast';
import { Award, ChevronDown } from 'lucide-react';
import '../styles/dashboard.css';

export default function Dashboard() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const { symbol, rate } = useCurrency();
  const { site } = useSite();
  const [usage, setUsage] = useState(null);
  const [redeemInput, setRedeemInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  /* 邀请面板默认收起，保证概览一屏。面板本体与对话页左栏的「邀请」共用
     同一个组件（components/chat/console/InvitePanel），不再各写一套。 */
  const [showInvitePanel, setShowInvitePanel] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const usageRes = await getUserUsage();
      if (usageRes.data.success) setUsage(usageRes.data.data);
    } catch (e) {
      /* interceptor */
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 一屏概览：挂载期间隐藏站点页脚（1440 宽下 283px），否则 720/800 高度必有滚动
  useEffect(() => {
    document.documentElement.classList.add('wt-overview');
    return () => document.documentElement.classList.remove('wt-overview');
  }, []);

  const handleRedeem = async (e) => {
    e.preventDefault();
    if (!redeemInput.trim()) return;
    setRedeeming(true);
    try {
      const res = await redeemCode(redeemInput.trim());
      if (res.data.success) {
        toast.success(t('dashboard.redeemSuccess'));
        setRedeemInput('');
        await Promise.all([loadData(), refreshUser()]);
      }
    } catch (err) {
      /* interceptor */
    }
    setRedeeming(false);
  };

  // 快捷入口压成一行胶囊（原先是两行卡片，占 304px）
  const quickLinks = [
    { to: '/tokens', label: t('dashboard.apiKeys'), desc: t('dashboard.manageKeys') },
    { to: '/packages', label: t('dashboard.packages'), desc: t('dashboard.viewPlans') },
    { to: '/pricing', label: t('dashboard.pricing'), desc: t('dashboard.modelPrices') },
    { to: '/logs', label: t('dashboard.logs'), desc: t('dashboard.viewLogs') },
    { to: '/account', label: t('dashboard.account'), desc: t('dashboard.accountDesc') },
    ...(site?.enable_invoice
      ? [{ to: '/account#invoice', label: t('dashboard.invoice'), desc: t('dashboard.invoiceDesc') }]
      : []),
    ...(site?.allow_sub_dist
      ? [{ to: '/sub-site', label: t('subDist.nav'), desc: t('subDist.dashboardEntry') }]
      : []),
  ];

  const quota = usage?.quota ?? user?.quota ?? 0;
  const usedQuota = usage?.used_quota ?? user?.used_quota ?? 0;
  const packageUsedQuota = usage?.package_used_quota ?? user?.package_used_quota ?? 0;
  const requestCount = usage?.request_count ?? user?.request_count ?? 0;
  const balanceDollars = (quota / Q) * rate;
  const defaultCommissionRate = Number(user?.default_commission_rate ?? 0.05);
  const currentCommissionRate = Number(
    user?.commission_rate ?? defaultCommissionRate,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-4">
        <h1 className="text-xl font-heading font-bold text-page">
          {t('dashboard.welcome')} {user?.display_name || user?.username || 'User'}
        </h1>
        <p className="text-xs text-page-secondary">{t('dashboard.manageDesc')}</p>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass rounded-2xl px-4 py-3">
          <p className="text-xs text-page-secondary">{t('dashboard.balance')}</p>
          <div className="mt-1 text-2xl font-bold text-page">
            {symbol}
            <CountUp from={0} to={balanceDollars} duration={1.5} decimals={2} />
          </div>
          <p className="mt-0.5 text-[11px] text-page-muted">{t('dashboard.quotaUnits', { count: quota.toLocaleString() })}</p>
        </div>

        <div className="glass rounded-2xl px-4 py-3">
          <p className="text-xs text-page-secondary">{t('dashboard.used')}</p>
          <div className="mt-1 text-2xl font-bold text-page">
            {symbol}
            <CountUp from={0} to={(usedQuota / Q) * rate} duration={1.5} decimals={2} />
          </div>
          <p className="mt-0.5 text-[11px] text-page-muted">{t('dashboard.quotaUnits', { count: usedQuota.toLocaleString() })}</p>
        </div>

        <div className="glass rounded-2xl px-4 py-3">
          <p className="text-xs text-page-secondary">{t('dashboard.packageUsed')}</p>
          <div className="mt-1 text-2xl font-bold text-page">
            {symbol}
            <CountUp from={0} to={(packageUsedQuota / Q) * rate} duration={1.5} decimals={2} />
          </div>
          <p className="mt-0.5 text-[11px] text-page-muted">{t('dashboard.quotaUnits', { count: packageUsedQuota.toLocaleString() })}</p>
        </div>

        <div className="glass rounded-2xl px-4 py-3">
          <p className="text-xs text-page-secondary">{t('dashboard.totalRequests')}</p>
          <div className="mt-1 text-2xl font-bold text-page">
            <CountUp from={0} to={requestCount} duration={1.5} />
          </div>
          <p className="mt-0.5 text-[11px] text-page-muted">&nbsp;</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="glass flex flex-col rounded-2xl px-4 py-3">
          <h2 className="mb-2 text-sm font-semibold text-page">{t('dashboard.redeemCode')}</h2>
          <form onSubmit={handleRedeem} className="flex flex-1 items-center gap-2">
            <input
              type="text"
              value={redeemInput}
              onChange={(e) => setRedeemInput(e.target.value)}
              className="input flex-1 text-sm"
              placeholder={t('dashboard.enterCode')}
            />
            <button type="submit" disabled={redeeming} className="btn-primary whitespace-nowrap px-4 py-2 text-sm">
              {redeeming ? t('dashboard.redeeming') : t('dashboard.redeem')}
            </button>
          </form>
        </div>

        <div className="glass rounded-2xl px-4 py-3 lg:col-span-2">
          <h2 className="mb-2 text-sm font-semibold text-page">{t('dashboard.quickLinks')}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quickLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                title={item.desc}
                className="glass-sm flex items-center justify-center px-3 py-1.5 text-center text-xs font-medium text-page transition-colors hover:bg-page-surface-hover hover:text-page-link"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="glass mt-3 overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => setShowInvitePanel((open) => !open)}
          aria-expanded={showInvitePanel}
          aria-controls="wt-invite-panel"
          className="flex w-full items-center gap-3 px-4 py-3 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-page-link">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-page">{t('topup.inviteTitle')}</span>
            <span className="block truncate text-xs text-page-muted">
              {t('topup.affCount')} {Number(user?.aff_count || 0)} · {t('topup.affAvailable')} {symbol}
              {(((user?.aff_quota || 0) / Q) * rate).toFixed(2)}
            </span>
          </span>
          <span className="hidden shrink-0 items-center gap-2 rounded-full border border-brand-500/20 bg-brand-500/10 px-3 py-1 text-xs font-medium text-page sm:inline-flex">
            <span className="text-page-secondary">{t('topup.currentCommissionRateLabel')}</span>
            <span className="text-page-link">{(currentCommissionRate * 100).toFixed(1)}%</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-page-muted transition-transform ${showInvitePanel ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {showInvitePanel && (
          <div id="wt-invite-panel" className="border-t border-page-border px-4 py-4">
            <InvitePanel />
          </div>
        )}
      </div>
    </div>
  );
}
