export const APP_LOCALES = ['en', 'zh_CN', 'zh_TW', 'fr', 'ru', 'es', 'ar'] as const;

export type AppLocale = (typeof APP_LOCALES)[number];
export type LanguagePreference = 'system' | AppLocale;

export interface ChromeMessage {
  message: string;
  description?: string;
  placeholders?: Record<string, { content: string; example?: string }>;
}

export type ChromeMessages = Record<string, ChromeMessage>;
export type TranslationArgument =
  | number
  | Array<string | number>
  | Record<string, string | number>
  | null
  | undefined;

export const LOCALE_NAMES: Record<AppLocale, string> = {
  en: 'English',
  zh_CN: 'Simplified Chinese',
  zh_TW: 'Traditional Chinese',
  fr: 'French',
  ru: 'Russian',
  es: 'Spanish',
  ar: 'Arabic',
};

export function getBrowserLanguage(
  getUiLanguage: () => string,
  fallback = 'en',
): string {
  try {
    return getUiLanguage() || fallback;
  } catch {
    return fallback;
  }
}

export function resolveAppLocale(
  preference: LanguagePreference,
  browserLanguage: string,
): AppLocale {
  if (preference !== 'system') return preference;

  const normalized = browserLanguage.trim().replaceAll('-', '_').toLowerCase();
  if (!normalized) return 'en';
  if (normalized === 'zh_tw' || normalized === 'zh_hk' || normalized === 'zh_mo') {
    return 'zh_TW';
  }
  if (normalized === 'zh' || normalized.startsWith('zh_')) return 'zh_CN';
  if (normalized === 'fr' || normalized.startsWith('fr_')) return 'fr';
  if (normalized === 'ru' || normalized.startsWith('ru_')) return 'ru';
  if (normalized === 'es' || normalized.startsWith('es_')) return 'es';
  if (normalized === 'ar' || normalized.startsWith('ar_')) return 'ar';
  if (normalized === 'en' || normalized.startsWith('en_')) return 'en';
  return 'en';
}

export function isRtlLocale(locale: AppLocale): boolean {
  return locale === 'ar';
}

function replacePositional(message: string, substitutions: Array<string | number>): string {
  return message.replace(/\$(\d)/g, (token, index: string) => {
    const value = substitutions[Number(index) - 1];
    return value == null ? token : String(value);
  });
}

function replaceNamed(
  message: string,
  named: Record<string, string | number>,
): string {
  return message.replace(/\$([A-Za-z0-9_]+)\$/g, (token, name: string) => {
    const direct = named[name];
    const lower = named[name.toLowerCase()];
    const value = direct ?? lower;
    return value == null ? token : String(value);
  });
}

export function formatChromeMessage(
  messages: ChromeMessages,
  dottedKey: string,
  ...args: TranslationArgument[]
): string {
  const entry = messages[dottedKey.replaceAll('.', '_')];
  if (!entry) return '';

  let count: number | undefined;
  let substitutions: Array<string | number> | undefined;
  let named: Record<string, string | number> | undefined;

  for (const arg of args) {
    if (arg == null) continue;
    if (typeof arg === 'number') count = arg;
    else if (Array.isArray(arg)) substitutions = arg;
    else named = arg;
  }

  if (count != null && substitutions == null) substitutions = [count];

  let message = entry.message;
  if (entry.placeholders && substitutions) {
    for (const [name, placeholder] of Object.entries(entry.placeholders)) {
      const content = replacePositional(placeholder.content, substitutions);
      message = message.replaceAll(`$${name.toUpperCase()}$`, content);
      message = message.replaceAll(`$${name}$`, content);
    }
  }
  if (substitutions) message = replacePositional(message, substitutions);

  if (count != null) {
    const plural = message.split(' | ');
    if (plural.length === 2) message = plural[count === 1 ? 0 : 1];
    else if (plural.length === 3) message = plural[count === 0 ? 0 : count === 1 ? 1 : 2];
    else if (plural.length > 3) throw new Error('Unknown plural formatting');
  }

  return named ? replaceNamed(message, named) : message;
}
