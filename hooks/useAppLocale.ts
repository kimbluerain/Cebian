import { useEffect, useState } from 'react';
import {
  getEffectiveLocale,
  initializeI18n,
  subscribeLocale,
} from '@/lib/i18n';
import type { AppLocale } from '@/lib/i18n-runtime';

/** Re-renders the owning application root whenever the global locale changes. */
export function useAppLocale(): AppLocale {
  const [locale, setLocale] = useState<AppLocale>(getEffectiveLocale);

  useEffect(() => {
    let mounted = true;
    void initializeI18n().then((initialized) => {
      if (mounted) setLocale(initialized);
    });
    const unsubscribe = subscribeLocale((next) => {
      if (mounted) setLocale(next);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  return locale;
}
