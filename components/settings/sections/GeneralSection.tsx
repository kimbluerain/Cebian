import { Languages } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useStorageItem } from '@/hooks/useStorageItem';
import {
  languagePreference,
  type LanguagePreference,
} from '@/lib/persistence/storage';
import { setLanguagePreference, t } from '@/lib/i18n';
import { APP_LOCALES, type AppLocale } from '@/lib/i18n-runtime';
import { cn } from '@/lib/utils';

const DISPLAY_TAGS: Record<AppLocale, string> = {
  en: 'en',
  zh_CN: 'zh-Hans',
  zh_TW: 'zh-Hant',
  fr: 'fr',
  ru: 'ru',
  es: 'es',
  ar: 'ar',
};

function localeEndonym(locale: AppLocale): string {
  const tag = DISPLAY_TAGS[locale];
  try {
    return new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

export function GeneralSection() {
  const [preference] = useStorageItem(languagePreference, 'system');

  const options: Array<{ value: LanguagePreference; label: string }> = [
    { value: 'system', label: t('settings.general.language.system') },
    ...APP_LOCALES.map((locale) => ({
      value: locale,
      label: localeEndonym(locale),
    })),
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{t('settings.general.title')}</h2>
        <p className="text-xs text-muted-foreground">
          {t('settings.general.description')}
        </p>
      </div>

      <section className="space-y-3" aria-labelledby="language-heading">
        <div className="flex items-center gap-2">
          <Languages className="size-4 text-muted-foreground" aria-hidden="true" />
          <h3 id="language-heading" className="text-sm font-medium">
            {t('settings.general.language.title')}
          </h3>
        </div>

        <RadioGroup
          value={preference}
          onValueChange={(value) => {
            void setLanguagePreference(value as LanguagePreference);
          }}
          className="grid gap-2 sm:grid-cols-2"
          aria-labelledby="language-heading"
        >
          {options.map((option) => {
            const active = preference === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  'flex items-center gap-3 rounded-md border px-3 py-2.5 cursor-pointer transition-colors',
                  active
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:bg-accent/50',
                )}
              >
                <RadioGroupItem value={option.value} />
                <span className="text-sm">{option.label}</span>
              </label>
            );
          })}
        </RadioGroup>
      </section>
    </div>
  );
}
