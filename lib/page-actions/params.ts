import { LOCALE_NAMES, type AppLocale } from '@/lib/i18n-runtime';
import type { PageInteractionSettings } from '@/lib/persistence/storage';
import type { PageActionId } from './types';
import type { PageActionParams } from './actions';

/** Convert an arbitrary BCP-47 code into a stable English language name. */
function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Resolve prompt parameters for an inline page action.
 * A configured translation target takes precedence; every other implicit
 * language follows the application's effective manual preference.
 */
export function resolvePageActionParams(
  actionId: PageActionId,
  settings: PageInteractionSettings,
  locale: AppLocale,
): PageActionParams {
  const defaultLanguage = LOCALE_NAMES[locale];
  if (actionId === 'translate') {
    return {
      target: settings.translateTarget
        ? languageName(settings.translateTarget)
        : defaultLanguage,
    };
  }
  return { lang: defaultLanguage };
}
