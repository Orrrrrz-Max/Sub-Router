import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Info,
  KeyRound,
  Search,
} from 'lucide-react';
import {
  applyOrigins,
  MANAGEMENT_API_CATALOG,
  SITE_API_CATALOG,
} from '../../constants/developmentCenter';
import {
  isDeprecatedRow,
  localizeApiExample,
  localizeCatalogRow,
} from '../../i18n/developmentData';
import {
  Callout,
  ExampleField,
  MethodBadge,
} from './DevelopmentPrimitives';

function includesQuery(query, parts) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return true;
  return parts
    .filter((part) => part !== undefined && part !== null && part !== false)
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

export function filterExamples(examples, language, query) {
  const needle = String(query || '').trim().toLowerCase();
  return examples
    .map((item) => localizeApiExample(item, language))
    .filter((item) =>
      includesQuery(query, [
        item.title,
        item.scope,
        item.method,
        item.path,
        item.summary,
        item.auth,
        ...(Array.isArray(item.notes) ? item.notes : []),
      ]),
    );
}

export function ApiExamplesSection({
  id,
  eyebrow,
  title,
  description,
  query,
  onQueryChange,
  examples,
  activeExample,
  onSelect,
  origins,
  language,
  t,
}) {
  const requestLabel = activeExample && activeExample.id === 'oauth-login' ? 'JavaScript' : 'cURL';
  const localized = activeExample ? localizeApiExample(activeExample, language) : null;

  return (
    <section id={id} className="docs-section scroll-mt-24 border-b border-page-divider py-10 sm:py-12">
      <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="docs-section-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-page-divider bg-page-surface text-page-link">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            {eyebrow && <p className="text-[11px] font-bold uppercase text-page-link">{eyebrow}</p>}
            <h2 className={`${eyebrow ? 'mt-1' : ''} text-xl font-bold text-page sm:text-2xl`}>{title}</h2>
            {description && (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-page-secondary">{description}</p>
            )}
          </div>
        </div>
        <label className="relative block w-full lg:w-80">
          <span className="sr-only">{t('development.examples.searchLabel')}</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-page-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t('development.examples.searchPlaceholder')}
            className="w-full rounded-lg border border-page-divider bg-page-surface py-2 pl-9 pr-3 text-sm text-page placeholder:text-page-muted focus:outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="flex gap-2 overflow-x-auto pb-1 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0">
          {examples.map((item) => {
            const isActive = localized && localized.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-pressed={isActive}
                className={`min-w-[210px] shrink-0 rounded-lg border px-3 py-2.5 text-left transition-colors lg:min-w-0 lg:w-full ${
                  isActive
                    ? 'border-page-link bg-page-surface text-page'
                    : 'border-transparent text-page-secondary hover:border-page-divider hover:bg-page-surface hover:text-page'
                }`}
              >
                <span className="flex items-center gap-2 text-xs">
                  <MethodBadge method={item.method} />
                  <span className="truncate">{item.scope}</span>
                </span>
                <span className="mt-1 block text-sm font-medium">{item.title}</span>
              </button>
            );
          })}
        </div>

        {localized ? (
          <article className="min-w-0 rounded-lg border border-page-divider bg-page-surface p-4 sm:p-5">
            <div className="flex flex-col gap-3 border-b border-page-divider pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <MethodBadge method={localized.method} large />
                  <code className="break-all text-sm font-semibold text-page">{localized.path}</code>
                </div>
                <p className="mt-3 text-sm leading-6 text-page-secondary">{localized.summary}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-page-inset px-2.5 py-1.5 text-xs text-page-secondary">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-page-link" aria-hidden="true" />
                {localized.auth}
              </span>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              <ExampleField label={t('development.examples.input')} value={localized.input} />
              <ExampleField label={t('development.examples.output')} value={localized.response} />
            </div>
            <div className="mt-4">
              <ExampleField
                label={requestLabel}
                value={applyOrigins(localized.request, origins)}
              />
            </div>
            {localized.errorResponse && (
              <div className="mt-4">
                <ExampleField
                  label={t('development.examples.errorOutput')}
                  value={localized.errorResponse}
                />
              </div>
            )}
            {Array.isArray(localized.notes) && localized.notes.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-xs leading-5 text-page-secondary">
                {localized.notes.map((note, index) => (
                  <li key={`${localized.id}-note-${index}`} className="flex items-start gap-2">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-page-link" aria-hidden="true" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ) : (
          <div className="flex min-h-56 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-page-divider px-4 text-center text-sm text-page-muted">
            <p>{t('development.examples.empty')}</p>
            <p className="text-xs">{t('development.examples.emptyHint')}</p>
          </div>
        )}
      </div>
    </section>
  );
}

const AUTH_CARDS = [
  ['public', 'development.auth.public.title', 'development.auth.public.desc'],
  ['user', 'development.auth.user.title', 'development.auth.user.desc'],
  ['admin', 'development.auth.admin.title', 'development.auth.admin.desc'],
  ['saas', 'development.auth.saas.title', 'development.auth.saas.desc'],
];

export function ApiAuthCards({ t }) {
  return (
    <div id="api-auth" className="scroll-mt-24 grid gap-3 border-b border-page-divider py-8 md:grid-cols-2 xl:grid-cols-4">
      {AUTH_CARDS.map(([key, titleKey, descKey]) => (
        <div key={key} className="min-w-0 rounded-lg border border-page-divider bg-page-surface p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-page">
            <KeyRound className="h-4 w-4 shrink-0 text-page-link" aria-hidden="true" />
            <h3>{t(titleKey)}</h3>
          </div>
          <p className="mt-2 text-xs leading-5 text-page-secondary">{t(descKey)}</p>
        </div>
      ))}
    </div>
  );
}

function CatalogTable({ rows, includeAuth, query, language, t }) {
  const filtered = rows
    .map((row) => localizeCatalogRow(row, language, includeAuth))
    .filter((row) => {
      const [category, title, method, path, auth, ...rest] = row;
      return includesQuery(query, [
        category,
        title,
        method,
        path,
        auth,
        ...rest,
        t(category),
        t(title),
        auth && t(auth),
      ]);
    });

  const columnCount = includeAuth ? 5 : 4;

  return (
    <div className="overflow-hidden rounded-lg border border-page-divider">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead>
            <tr className="border-b border-page-divider bg-page-surface text-page-muted">
              <th className="px-3 py-2.5 font-semibold">{t('development.catalog.col.category')}</th>
              <th className="px-3 py-2.5 font-semibold">{t('development.catalog.col.feature')}</th>
              <th className="px-3 py-2.5 font-semibold">{t('development.catalog.col.method')}</th>
              <th className="px-3 py-2.5 font-semibold">{t('development.catalog.col.endpoint')}</th>
              {includeAuth && (
                <th className="px-3 py-2.5 font-semibold">{t('development.catalog.col.auth')}</th>
              )}
            </tr>
          </thead>
          <tbody className="[&>*+*]:border-t [&>*+*]:border-page-divider">
            {filtered.map((row, index) => {
              const [category, title, method, path, auth] = row;
              const deprecated = isDeprecatedRow(row);
              return (
                <tr key={`${method}-${path}-${index}`} className="transition-colors hover:bg-page-surface">
                  <td className="whitespace-nowrap px-3 py-2 text-page-secondary">{category}</td>
                  <td className="px-3 py-2 text-page">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{title}</span>
                      {deprecated && (
                        <span className="rounded-sm bg-page-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-page-danger">
                          {t('development.catalog.deprecated')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <MethodBadge method={method} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-page-secondary">{path}</td>
                  {includeAuth && (
                    <td className="whitespace-nowrap px-3 py-2 text-page-secondary">{auth}</td>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={columnCount} className="px-3 py-10 text-center text-page-muted">
                  {t('development.catalog.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ApiCatalogSection({ id, eyebrow, title, description, query, origins, language, t }) {
  return (
    <section id={id} className="docs-section scroll-mt-24 border-b border-page-divider py-10 sm:py-12">
      <div className="mb-7 flex min-w-0 items-start gap-3">
        <div className="docs-section-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-page-divider bg-page-surface text-page-link">
          <Info className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          {eyebrow && <p className="text-[11px] font-bold uppercase text-page-link">{eyebrow}</p>}
          <h2 className={`${eyebrow ? 'mt-1' : ''} text-xl font-bold text-page sm:text-2xl`}>{title}</h2>
          {description && (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-page-secondary">{description}</p>
          )}
        </div>
      </div>

      <div className="space-y-6">
        <Callout icon={Info} tone="info">
          <p className="break-words">{t('development.catalog.reauth')}</p>
        </Callout>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-page">{t('development.catalog.siteTitle')}</h3>
            <code className="break-all text-[11px] text-page-muted">{origins.siteOrigin}</code>
          </div>
          <CatalogTable
            rows={SITE_API_CATALOG}
            includeAuth
            query={query}
            language={language}
            t={t}
          />
        </div>

        <Callout icon={AlertTriangle} tone="warning">
          <p className="break-words">
            {t('development.catalog.deprecatedNotice1')}{' '}
            <code className="rounded bg-page-inset px-1.5 py-0.5 font-mono text-[11px] text-page">
              POST /api/dist/token/create
            </code>
            {t('development.catalog.deprecatedNotice2')}
          </p>
        </Callout>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-page">{t('development.catalog.managementTitle')}</h3>
            <code className="break-all text-[11px] text-page-muted">{origins.managementOrigin}</code>
          </div>
          <CatalogTable
            rows={MANAGEMENT_API_CATALOG}
            includeAuth={false}
            query={query}
            language={language}
            t={t}
          />
        </div>

        <Callout icon={Info} tone="info">
          <p className="break-words">{t('development.catalog.successNotice')}</p>
        </Callout>
      </div>
    </section>
  );
}
