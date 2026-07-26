import { describe, expect, it } from 'vitest';
import { resolveDocsLang } from '@/lib/site-links';
import type { AppLocale } from '@/lib/i18n-runtime';

describe('resolveDocsLang', () => {
  it.each([
    ['zh_CN', 'zh'],
    ['zh_TW', 'zh-TW'],
    ['en', 'en'],
    ['fr', 'en'],
    ['ru', 'en'],
    ['es', 'en'],
    ['ar', 'en'],
  ] satisfies Array<[AppLocale, 'zh' | 'zh-TW' | 'en']>)(
    'maps %s to the %s documentation',
    (locale, expected) => {
      expect(resolveDocsLang(locale)).toBe(expected);
    },
  );
});
