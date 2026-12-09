import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, ChevronDown, Download, KeyRound, Layers3 } from 'lucide-react';

/* Three steps that already existed as three tabs, with nothing on the page
   saying they are a sequence: pick a group → create a key → export a config.
   The guide names the steps, marks the ones already satisfied, and jumps to the
   tab that finishes the next one.

   Step state is derived from what the page actually has (`keyGroups`,
   `tokens`), not from a stored "onboarding done" flag — a user who deletes
   every key should see step 2 reopen, and a flag would lie about that.
   Collapsed by default once all three are done, so a returning user gets the
   page back without dismissing anything. */
const STEP_IDS = ['groups', 'keys', 'config'];

export default function TokensGuide({ tab, onStep, groupCount = 0, keyCount = 0 }) {
  const { t } = useTranslation();

  const done = {
    groups: groupCount > 0,
    keys: keyCount > 0,
    /* Export cannot be "done" on its own — it needs a key to export. Treated as
       satisfied once a key exists, since the tab is then usable. */
    config: keyCount > 0,
  };
  /* The step to act on is the first one that is not satisfied yet. */
  const nextStep = STEP_IDS.find((id) => !done[id]) || null;
  const allDone = !nextStep;

  const [open, setOpen] = useState(!allDone);

  /* If keys are deleted after the guide auto-collapsed, bring it back: the
     user is no longer in the "already set up" state the collapse assumed. */
  useEffect(() => {
    if (!allDone) setOpen(true);
  }, [allDone]);

  const steps = [
    {
      id: 'groups',
      icon: Layers3,
      title: t('tokens.guideStep1', { defaultValue: '选分组' }),
      desc: t('tokens.guideStep1Desc', {
        defaultValue: '分组决定这枚密钥能用哪些模型、按什么价格计费。',
      }),
    },
    {
      id: 'keys',
      icon: KeyRound,
      title: t('tokens.guideStep2', { defaultValue: '建密钥' }),
      desc: t('tokens.guideStep2Desc', {
        defaultValue: '密钥只在创建时显示一次，生成后请立刻复制保存。',
      }),
    },
    {
      id: 'config',
      icon: Download,
      title: t('tokens.guideStep3', { defaultValue: '导出配置' }),
      desc: t('tokens.guideStep3Desc', {
        defaultValue: '选一个客户端，生成可直接粘贴的配置文件。',
      }),
    },
  ];

  return (
    <section
      aria-label={t('tokens.guideTitle', { defaultValue: '快速开始' })}
      className="mb-6 overflow-hidden rounded-2xl border border-page-divider bg-[var(--page-surface)]"
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="tokens-guide-body"
        aria-label={
          open
            ? t('tokens.guideHide', { defaultValue: '收起引导' })
            : t('tokens.guideShow', { defaultValue: '展开引导' })
        }
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-page-surface-hover sm:px-5"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-500">
          <Layers3 className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-bold text-page">
              {t('tokens.guideTitle', { defaultValue: '快速开始' })}
            </span>
            <span className="rounded-full border border-page-divider px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-page-muted">
              {steps.filter((step) => done[step.id]).length}/{steps.length}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-page-secondary">
            {t('tokens.guideSubtitle', {
              defaultValue: '三步拿到一份能直接用的密钥配置',
            })}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-page-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div id="tokens-guide-body" className="border-t border-page-divider px-4 py-4 sm:px-5">
          <ol className="grid gap-2.5 sm:grid-cols-3">
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isDone = done[step.id];
              const isNext = nextStep === step.id;
              const isCurrent = tab === step.id;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => onStep?.(step.id)}
                    className={`group flex h-full w-full flex-col rounded-xl border p-3 text-left transition-colors ${
                      isNext
                        ? 'border-brand-500/40 bg-brand-500/[0.06] hover:border-brand-500/60'
                        : 'border-page-divider bg-[var(--page-card-bg)] hover:border-brand-500/30'
                    } ${isCurrent ? 'ring-1 ring-brand-500/30' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                  >
                    <span className="mb-2 flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          isDone
                            ? 'bg-emerald-500 text-white'
                            : isNext
                              ? 'bg-brand-500 text-white'
                              : 'bg-page-surface text-page-muted'
                        }`}
                      >
                        {isDone ? <Check className="h-3.5 w-3.5" /> : index + 1}
                      </span>
                      <span className="min-w-0 truncate text-xs font-bold text-page">
                        {step.title}
                      </span>
                      {isDone && (
                        <span className="ml-auto shrink-0 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {t('tokens.guideDone', { defaultValue: '已完成' })}
                        </span>
                      )}
                      {isNext && (
                        <span className="ml-auto shrink-0 text-[10px] font-bold text-brand-500">
                          {t('tokens.guideCurrent', { defaultValue: '进行中' })}
                        </span>
                      )}
                    </span>
                    <span className="mb-2 block text-[11px] leading-5 text-page-secondary">
                      {step.desc}
                    </span>
                    <span
                      className={`mt-auto inline-flex items-center gap-1 text-[11px] font-bold ${
                        isNext ? 'text-brand-500' : 'text-page-muted'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {t('tokens.guideGo', { defaultValue: '去完成' })}
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2.5 text-[11px] text-page-muted">
            {t('tokens.guideNote', {
              defaultValue: '引导只影响这一页的显示，不会改动任何密钥。',
            })}
          </p>
        </div>
      )}
    </section>
  );
}