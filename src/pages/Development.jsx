import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Code2,
  CodeXml,
  Globe,
  Info,
  Link2,
  ListChecks,
  Loader2,
  Play,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  API_EXAMPLES,
  buildDeploymentTemplates,
  DEVELOPMENT_SOURCE_URL,
  DIAGNOSTIC_CHECKS,
  resolveOrigins,
} from '../constants/developmentCenter';
import { useSite } from '../context/SiteContext';
import {
  Callout,
  CopyButton,
  Section,
  TemplateBlock,
} from './development/DevelopmentPrimitives';
import {
  ApiAuthCards,
  ApiCatalogSection,
  ApiExamplesSection,
  filterExamples,
} from './development/ExamplesCatalogSections';

const SECTION_LINKS = [
  { id: 'integration', labelKey: 'development.nav.integration', icon: Link2 },
  { id: 'diagnostics', labelKey: 'development.nav.diagnostics', icon: Activity },
  { id: 'api-examples', labelKey: 'development.nav.examples', icon: Code2 },
  { id: 'api-catalog', labelKey: 'development.nav.catalog', icon: ListChecks },
  { id: 'deployment', labelKey: 'development.nav.deployment', icon: Server },
  { id: 'saas-token', labelKey: 'development.nav.saas', icon: ShieldCheck },
];

const TEMPLATE_LANGUAGES = {
  vite: 'javascript',
  vercel: 'json',
  nginx: 'nginx',
};

const DEPLOYMENT_COMMANDS = ['npm install', 'npm run dev', 'npm run build'];

export default function Development() {
  const { t, i18n } = useTranslation();
  const { site } = useSite();
  const language = i18n.resolvedLanguage || i18n.language || 'zh';

  const origins = useMemo(() => resolveOrigins(site), [site]);
  const deploymentTemplates = useMemo(
    () => buildDeploymentTemplates(origins),
    [origins],
  );

  const [activeSection, setActiveSection] = useState(SECTION_LINKS[0].id);
  const [query, setQuery] = useState('');
  const [activeExampleId, setActiveExampleId] = useState(API_EXAMPLES[0]?.id || '');
  const [diagnostics, setDiagnostics] = useState({ status: 'idle', results: [] });

  const sectionIds = useMemo(() => SECTION_LINKS.map((item) => item.id).join('|'), []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return undefined;

    const ids = sectionIds.split('|').filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) setActiveSection(visible[0].target.id);
      },
      { rootMargin: '-18% 0px -68% 0px', threshold: [0, 0.1, 0.5] },
    );

    ids.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [sectionIds]);

  const filteredExamples = useMemo(
    () => filterExamples(API_EXAMPLES, language, query),
    [language, query],
  );
  const activeExample =
    filteredExamples.find((item) => item.id === activeExampleId) ||
    filteredExamples[0] ||
    null;

  const runDiagnostics = useCallback(async () => {
    setDiagnostics({ status: 'running', results: [] });
    const results = await Promise.all(
      DIAGNOSTIC_CHECKS.map(async (check) => {
        const startedAt = performance.now();
        try {
          const response = await fetch(check.path, {
            credentials: 'omit',
            headers: { 'Accept-Language': language },
          });
          const data = await response.json().catch(() => null);
          return {
            id: check.id,
            name: check.name,
            path: check.path,
            ok: response.ok && data?.success === true,
            status: response.status,
            duration: Math.round(performance.now() - startedAt),
            message: data?.message || '',
          };
        } catch (error) {
          return {
            id: check.id,
            name: check.name,
            path: check.path,
            ok: false,
            status: 0,
            duration: Math.round(performance.now() - startedAt),
            message: error?.message || '',
          };
        }
      }),
    );
    setDiagnostics({
      status: results.every((item) => item.ok) ? 'success' : 'failed',
      results,
    });
  }, [language]);

  const integrationRows = [
    {
      key: 'siteOrigin',
      icon: Globe,
      label: t('development.integration.siteOrigin'),
      hint: t('development.integration.siteOriginHint'),
      value: origins.siteOrigin,
    },
    {
      key: 'managementOrigin',
      icon: Link2,
      label: t('development.integration.managementOrigin'),
      hint: t('development.integration.managementOriginHint'),
      value: origins.managementOrigin,
    },
    {
      key: 'proxyHost',
      icon: Server,
      label: t('development.integration.proxyHost'),
      hint: t('development.integration.proxyHostHint'),
      value: origins.proxyHost,
    },
  ];

  return (
    <div className="docs-page min-h-screen bg-[var(--page-bg)] text-page">
      <div className="docs-hero border-b border-page-divider">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="docs-kicker mb-4 inline-flex items-center gap-2 rounded-md border border-page-divider bg-page-surface px-2.5 py-1 text-xs font-semibold text-page-link">
                <CodeXml className="h-3.5 w-3.5" aria-hidden="true" />
                {t('development.eyebrow')}
              </div>
              <h1 className="docs-title text-3xl font-bold tracking-normal text-page sm:text-4xl">
                {t('development.title')}
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-page-secondary sm:text-base sm:leading-7">
                {t('development.subtitle')}
              </p>
            </div>
            <a
              href={DEVELOPMENT_SOURCE_URL}
              target="_blank"
              rel="noreferrer"
              className="docs-secondary-action inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-page-divider bg-page-surface px-4 py-2.5 text-sm font-semibold text-page transition-colors hover:bg-page-surface-hover"
            >
              <CodeXml className="h-4 w-4" aria-hidden="true" />
              {t('development.sourceLink')}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <nav aria-label={t('development.nav.label')} className="mt-6 flex gap-2 overflow-x-auto pb-1">
            {SECTION_LINKS.map(({ id, labelKey }) => (
              <a
                key={id}
                href={`#${id}`}
                className="whitespace-nowrap rounded-md border border-page-divider bg-page-surface px-3 py-2 text-xs font-semibold text-page-secondary transition-colors hover:bg-page-surface-hover hover:text-page"
              >
                {t(labelKey)}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <div className="docs-content mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-12">
        <aside className="docs-sidebar hidden lg:block">
          <nav
            aria-label={t('development.nav.label')}
            className="docs-sidebar-panel sticky top-24 my-10 rounded-xl border border-page-divider bg-page-surface p-3"
          >
            <p className="mb-3 px-3 text-[11px] font-bold uppercase text-page-muted">
              {t('development.sidebar.title')}
            </p>
            <div className="space-y-1">
              {SECTION_LINKS.map(({ id, labelKey, icon: Icon }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={activeSection === id ? 'page' : undefined}
                  className={`docs-sidebar-link flex items-center gap-2 rounded-md border border-transparent px-3 py-2 text-sm font-medium text-page-secondary transition-colors hover:bg-page-surface hover:text-page ${
                    activeSection === id ? 'bg-page-surface text-page-link' : ''
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t(labelKey)}
                </a>
              ))}
            </div>
          </nav>
        </aside>

        <main className="min-w-0">
          <div className="docs-mobile-nav -mx-4 overflow-x-auto border-b border-page-divider px-4 py-3 sm:-mx-6 sm:px-6 lg:hidden">
            <nav aria-label={t('development.nav.label')} className="flex min-w-max gap-2">
              {SECTION_LINKS.map(({ id, labelKey }) => (
                <a
                  key={id}
                  href={`#${id}`}
                  aria-current={activeSection === id ? 'page' : undefined}
                  className={`docs-mobile-link rounded-md border border-page-divider bg-page-surface px-3 py-2 text-xs font-semibold text-page-secondary ${
                    activeSection === id ? 'border-page-link text-page-link' : ''
                  }`}
                >
                  {t(labelKey)}
                </a>
              ))}
            </nav>
          </div>

          <Section
            id="integration"
            icon={Link2}
            eyebrow="01"
            title={t('development.integration.title')}
            description={t('development.integration.desc')}
          >
            <div className="border-y border-page-divider">
              {integrationRows.map(({ key, icon: Icon, label, hint, value }) => (
                <div
                  key={key}
                  className="min-w-0 border-b border-page-divider py-4 last:border-b-0 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-page">
                    <Icon className="h-4 w-4 shrink-0 text-page-link" aria-hidden="true" />
                    <span>{label}</span>
                  </div>
                  <div className="mt-2 min-w-0 md:mt-0">
                    <div className="flex min-w-0 items-center gap-1 rounded-lg border border-page-divider bg-page-inset px-3 py-1.5">
                      <code className="min-w-0 flex-1 break-all text-xs text-page">{value}</code>
                      <CopyButton value={value} label={t('development.integration.copyAddress')} />
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-page-secondary">{hint}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <Callout icon={AlertTriangle} tone="warning">
                {t('development.integration.caution')}
              </Callout>
            </div>
          </Section>

          <Section
            id="diagnostics"
            icon={Activity}
            eyebrow="02"
            title={t('development.diagnostics.title')}
            description={t('development.diagnostics.desc')}
            action={
              <div className="flex flex-wrap items-center gap-3">
                {diagnostics.status !== 'idle' && diagnostics.status !== 'running' && (
                  <span
                    className={`text-xs font-semibold ${
                      diagnostics.status === 'success' ? 'text-page-success' : 'text-page-warning'
                    }`}
                  >
                    {diagnostics.status === 'success'
                      ? t('development.diagnostics.passed')
                      : t('development.diagnostics.partial')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={runDiagnostics}
                  disabled={diagnostics.status === 'running' || !origins.ready}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {diagnostics.status === 'running' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  {diagnostics.status === 'running'
                    ? t('development.diagnostics.running')
                    : t('development.diagnostics.run')}
                </button>
              </div>
            }
          >
            <div className="overflow-hidden rounded-lg border border-page-divider bg-page-surface">
              {diagnostics.results.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-page-muted">
                  {t('development.diagnostics.empty')}
                </div>
              ) : (
                <div className="[&>*+*]:border-t [&>*+*]:border-page-divider">
                  {diagnostics.results.map((result) => (
                    <div
                      key={result.id}
                      className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[150px_minmax(0,1fr)_120px] sm:items-center"
                    >
                      <div className="flex items-center gap-2 font-semibold text-page">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            result.ok ? 'bg-page-success' : 'bg-page-danger'
                          }`}
                          aria-hidden="true"
                        />
                        {t(`development.diagnostics.check.${result.id}`, {
                          defaultValue: result.name,
                        })}
                      </div>
                      <code className="min-w-0 break-all font-mono text-xs text-page-secondary">
                        {result.path}
                      </code>
                      <div className="text-xs text-page-secondary sm:text-right">
                        {result.status
                          ? `HTTP ${result.status}`
                          : t('development.diagnostics.requestFailed')}
                        {' · '}
                        {result.duration} ms
                      </div>
                      {!result.ok && result.message && (
                        <p className="text-xs text-page-danger sm:col-span-3">{result.message}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Section>

          <ApiExamplesSection
            id="api-examples"
            eyebrow="03"
            title={t('development.examples.title')}
            description={t('development.examples.desc')}
            query={query}
            onQueryChange={setQuery}
            examples={filteredExamples}
            activeExample={activeExample}
            onSelect={setActiveExampleId}
            origins={origins}
            language={language}
            t={t}
          />

          <ApiAuthCards t={t} />

          <ApiCatalogSection
            id="api-catalog"
            eyebrow="04"
            title={t('development.catalog.title')}
            description={t('development.catalog.desc')}
            query={query}
            origins={origins}
            language={language}
            t={t}
          />

          <Section
            id="deployment"
            icon={Server}
            eyebrow="05"
            title={t('development.deployment.title')}
            description={t('development.deployment.desc')}
          >
            <div className="grid gap-4 xl:grid-cols-3">
              {deploymentTemplates.map((template) => (
                <TemplateBlock
                  key={template.id}
                  title={template.title}
                  code={template.code}
                  language={TEMPLATE_LANGUAGES[template.id] || ''}
                />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-page-muted">
                {t('development.deployment.commands')}
              </span>
              {DEPLOYMENT_COMMANDS.map((command) => (
                <code
                  key={command}
                  className="rounded-md border border-page-divider bg-page-surface px-2.5 py-1.5 font-mono text-xs text-page-secondary"
                >
                  {command}
                </code>
              ))}
            </div>
          </Section>

          <Section
            id="saas-token"
            icon={ShieldCheck}
            eyebrow="06"
            title={t('development.saas.title')}
            description={t('development.saas.desc')}
          >
            <div className="rounded-lg border border-page-divider bg-page-surface p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <div className="docs-section-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-page-divider bg-page-inset text-page-link">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-page">
                    {t('development.saas.manageTitle')}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-page-secondary">
                    {t('development.saas.manageDesc')}
                  </p>
                </div>
              </div>

              <div className="mt-4 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-page">
                  <Link2 className="h-4 w-4 shrink-0 text-page-link" aria-hidden="true" />
                  <span>{t('development.saas.consoleAddress')}</span>
                </div>
                <div className="mt-2 min-w-0 md:mt-0">
                  <div className="flex min-w-0 items-center gap-1 rounded-lg border border-page-divider bg-page-inset px-3 py-1.5">
                    <code className="min-w-0 flex-1 break-all text-xs text-page">
                      {origins.consoleUrl}
                    </code>
                    <CopyButton value={origins.consoleUrl} label={t('development.saas.copyConsole')} />
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={origins.saasConsoleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-500"
                >
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  {t('development.saas.openConsole')}
                </a>
                <span className="text-xs leading-5 text-page-muted">
                  {t('development.saas.exampleHint')}
                </span>
              </div>
            </div>

            <div className="mt-4">
              <Callout icon={Info} tone="warning">
                {t('development.saas.caution')}
              </Callout>
            </div>
          </Section>
        </main>
      </div>
    </div>
  );
}
