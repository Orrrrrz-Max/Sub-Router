import {
  EN_CATEGORIES,
  EN_PERMISSIONS,
  EN_TITLES,
} from "./developmentCatalogTranslations";
import { localizeExample } from "./developmentExampleTranslations";

export function isEnglishLanguage(language) {
  return String(language || "").toLowerCase().startsWith("en");
}

function pick(dictionary, value, language) {
  if (!isEnglishLanguage(language)) return value;
  if (typeof value !== "string" || !value) return value;
  return dictionary[value] || value;
}

export function localizeCategory(value, language) {
  return pick(EN_CATEGORIES, value, language);
}

export function localizePermission(value, language) {
  return pick(EN_PERMISSIONS, value, language);
}

export function localizeTitle(value, language) {
  return pick(EN_TITLES, value, language);
}

export function localizeApiExample(example, language) {
  return localizeExample(example, language);
}

/**
 * Localize one catalog row. SITE_API_CATALOG rows are
 * [category, title, method, path, auth, deprecated?]; management rows are
 * [category, title, method, path].
 */
export function localizeCatalogRow(row, language, includeAuth) {
  if (!isEnglishLanguage(language) || !Array.isArray(row)) return row;
  const [category, title, method, path, auth, ...rest] = row;
  const localized = [
    localizeCategory(category, language),
    localizeTitle(title, language),
    method,
    path,
  ];
  if (includeAuth) {
    localized.push(localizePermission(auth, language));
    localized.push(...rest);
  }
  return localized;
}

/** Whether a catalog row is the deprecated variant. */
export function isDeprecatedRow(row) {
  return Array.isArray(row) && row[row.length - 1] === "deprecated";
}
