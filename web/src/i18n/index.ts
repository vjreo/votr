/**
 * English and Spanish for the app's own words.
 *
 * Candidate statements, office explainers and official ballot wording stay in
 * the language their source used (English today): VOTR quotes, it does not
 * paraphrase in another language. The app says so on screen in Spanish.
 *
 * The language is read once at startup (saved choice, else the browser's
 * language). Switching saves the choice and reloads, so every screen and
 * every module-level label is in one language.
 */
import { en, es, type StringKey } from './strings';

export type Lang = 'en' | 'es';
export const LANG_KEY = 'votr_lang';

export function detectLang(saved: string | null, browser: readonly string[] | undefined): Lang {
  if (saved === 'en' || saved === 'es') return saved;
  return browser?.[0]?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

function readLang(): Lang {
  try {
    return detectLang(localStorage.getItem(LANG_KEY), typeof navigator === 'undefined' ? undefined : navigator.languages);
  } catch {
    return 'en';
  }
}

export const LANG: Lang = readLang();
export const LOCALE = LANG === 'es' ? 'es-US' : 'en-US';

const DICTS: Record<Lang, Record<StringKey, string>> = { en, es };

/** The string for `key` in the current language. `{name}` placeholders take `vars`. */
export function t(key: StringKey, vars?: Record<string, string | number>, lang: Lang = LANG): string {
  const text = DICTS[lang][key] ?? en[key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Private mode: the switch lasts for this page only.
  }
  window.location.reload();
}

export type { StringKey };
