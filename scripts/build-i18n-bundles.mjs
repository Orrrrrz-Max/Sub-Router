// Precompile every locale into one flat JSON (src/i18n/bundles/<lang>.json).
// Merge order mirrors what src/i18n/index.js used to do at runtime, so the
// output is identical — it just stops shipping all 14 languages in the entry.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'src/i18n');
const outDir = path.join(dir, 'bundles');
const load = async (n) => (await import(pathToFileURL(path.join(dir, n + '.js')).href)).default;

const M = {};
for (const n of ['siteTranslations','siteCoreTranslations','pageTranslations','highFrequencyTranslations','journeyGapTranslations','legalPageTranslations','appMarketTranslations','sharedSubscriptionTranslations','sourceLocaleTranslations','longTailTranslations','pageGapTranslations','subDistributorTranslations','affiliateTranslations','apiDocsTranslations','nodeStatusTranslations','baiThemeTranslations','chatConsoleTranslations','tokensGuideTranslations']) M[n] = await load(n);
const { APP_LANGUAGE_CODES } = await import(pathToFileURL(path.join(dir, 'languageUtils.js')).href);

const g = (n, l) => M[n][l] || {};
const ge = (n, l) => M[n][l] || M[n].en || {};
const base = (l) => JSON.parse(fs.readFileSync(path.join(dir, 'locales', l + '.json'), 'utf8')).translation;

function bundled(l) { // zh / en: the old eager `resources` block
  return {
    ...base(l), ...g('siteTranslations', l), ...g('siteCoreTranslations', l), ...g('pageTranslations', l),
    ...g('highFrequencyTranslations', l), ...g('journeyGapTranslations', l), ...g('legalPageTranslations', l),
    ...g('appMarketTranslations', l), ...g('sharedSubscriptionTranslations', l), ...g('sourceLocaleTranslations', l),
    ...g('longTailTranslations', l), ...g('pageGapTranslations', l), ...g('subDistributorTranslations', l),
    ...g('affiliateTranslations', l), ...g('apiDocsTranslations', l), ...g('nodeStatusTranslations', l),
    ...ge('baiThemeTranslations', l), ...ge('chatConsoleTranslations', l), ...ge('tokensGuideTranslations', l),
  };
}
function lazy(l) { // other locales: the old localeBackend.read merge
  return {
    ...(M.siteTranslations.en || {}), ...base(l), ...g('siteTranslations', l), ...g('siteCoreTranslations', l),
    ...g('pageTranslations', l), ...g('highFrequencyTranslations', l), ...g('journeyGapTranslations', l),
    ...g('legalPageTranslations', l), ...g('appMarketTranslations', l), ...ge('sharedSubscriptionTranslations', l),
    ...g('sourceLocaleTranslations', l), ...g('longTailTranslations', l), ...g('pageGapTranslations', l),
    ...g('subDistributorTranslations', l), ...ge('affiliateTranslations', l), ...ge('apiDocsTranslations', l),
    ...ge('nodeStatusTranslations', l), ...ge('baiThemeTranslations', l), ...ge('chatConsoleTranslations', l),
    ...ge('tokensGuideTranslations', l),
  };
}

fs.mkdirSync(outDir, { recursive: true });
for (const l of APP_LANGUAGE_CODES) {
  const data = l === 'zh' || l === 'en' ? bundled(l) : lazy(l);
  fs.writeFileSync(path.join(outDir, l + '.json'), JSON.stringify(data));
  console.log(l.padEnd(6), Object.keys(data).length, 'keys');
}
