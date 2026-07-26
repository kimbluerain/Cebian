import { i18n as browserI18n } from '#i18n';
import { browser } from 'wxt/browser';
import {
  formatChromeMessage,
  getBrowserLanguage,
  isRtlLocale,
  resolveAppLocale,
  type AppLocale,
  type ChromeMessages,
  type LanguagePreference,
  type TranslationArgument,
} from '@/lib/i18n-runtime';
import { languagePreference } from '@/lib/persistence/storage';

type LocaleListener = (locale: AppLocale) => void;

let effectiveLocale: AppLocale = resolveAppLocale(
  'system',
  getBrowserLanguage(() => browser.i18n.getUILanguage()),
);
let activeMessages: ChromeMessages | null = null;
let englishMessages: ChromeMessages | null = null;
let initializePromise: Promise<AppLocale> | null = null;
let unwatchPreference: (() => void) | null = null;
let syncDocumentLocale = true;
let applySequence = 0;
const listeners = new Set<LocaleListener>();
const messageCache = new Map<AppLocale, Promise<ChromeMessages>>();

async function loadMessages(locale: AppLocale): Promise<ChromeMessages> {
  let pending = messageCache.get(locale);
  if (!pending) {
    const messagesUrl = browser.runtime.getURL(
      `/_locales/${locale}/messages.json` as never,
    );
    pending = fetch(messagesUrl).then(
      async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load locale ${locale}: ${response.status}`);
        }
        return response.json() as Promise<ChromeMessages>;
      },
    );
    messageCache.set(locale, pending);
  }
  return pending;
}

function applyDocumentLocale(locale: AppLocale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale.replace('_', '-');
  document.documentElement.dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
}

async function applyPreference(preference: LanguagePreference): Promise<AppLocale> {
  const sequence = ++applySequence;
  const locale = resolveAppLocale(
    preference,
    getBrowserLanguage(() => browser.i18n.getUILanguage()),
  );
  const [fallback, selected] = await Promise.all([
    loadMessages('en'),
    locale === 'en' ? loadMessages('en') : loadMessages(locale),
  ]);

  if (sequence !== applySequence) return effectiveLocale;
  englishMessages = fallback;
  activeMessages = selected;
  effectiveLocale = locale;
  if (syncDocumentLocale) applyDocumentLocale(locale);
  for (const listener of listeners) listener(locale);
  return locale;
}

/**
 * Initializes the runtime dictionary and keeps it synchronized with extension
 * storage. Every extension document and the background service worker call
 * this once at startup.
 */
export function initializeI18n(
  options: { syncDocument?: boolean } = {},
): Promise<AppLocale> {
  if (!initializePromise) {
    syncDocumentLocale = options.syncDocument ?? true;
    initializePromise = languagePreference
      .getValue()
      .then((preference) => applyPreference(preference ?? 'system'));

    unwatchPreference = languagePreference.watch((preference) => {
      void applyPreference(preference ?? 'system').catch((error) => {
        console.error('[i18n] Failed to apply language preference:', error);
      });
    });
  }
  return initializePromise;
}

export async function setLanguagePreference(
  preference: LanguagePreference,
): Promise<AppLocale> {
  await languagePreference.setValue(preference);
  return applyPreference(preference);
}

export function getEffectiveLocale(): AppLocale {
  return effectiveLocale;
}

export function subscribeLocale(listener: LocaleListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function disposeI18n(): void {
  unwatchPreference?.();
  unwatchPreference = null;
  initializePromise = null;
  listeners.clear();
}

const runtimeTranslate = (
  key: string,
  ...args: TranslationArgument[]
): string => {
  const translated = activeMessages
    ? formatChromeMessage(activeMessages, key, ...args)
    : '';
  if (translated) return translated;

  const fallback = englishMessages
    ? formatChromeMessage(englishMessages, key, ...args)
    : '';
  if (fallback) return fallback;

  // Before async initialization completes, retain the previous browser-locale
  // behavior so module-load-time labels never render as empty strings.
  return (browserI18n.t as (...params: unknown[]) => string)(key, ...args);
};

export const t = runtimeTranslate as typeof browserI18n.t;
