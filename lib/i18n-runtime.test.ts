import { describe, expect, it } from 'vitest';
import {
  formatChromeMessage,
  getBrowserLanguage,
  isRtlLocale,
  resolveAppLocale,
  type ChromeMessages,
} from '@/lib/i18n-runtime';

describe('getBrowserLanguage', () => {
  it('returns a safe fallback when browser language detection is unavailable', () => {
    expect(
      getBrowserLanguage(() => {
        throw new Error('not implemented');
      }),
    ).toBe('en');
  });
});

const messages: ChromeMessages = {
  common_send: { message: 'Send' },
  common_count: { message: '$1 item | $1 items' },
  common_threeWay: { message: 'None | One | $1 total' },
  common_named: {
    message: 'Hello $NAME$',
    placeholders: {
      name: { content: '$1' },
    },
  },
};

describe('resolveAppLocale', () => {
  it('uses an explicit supported preference', () => {
    expect(resolveAppLocale('fr', 'zh-CN')).toBe('fr');
    expect(resolveAppLocale('ar', 'en-US')).toBe('ar');
  });

  it('maps browser language variants in system mode', () => {
    expect(resolveAppLocale('system', 'zh-CN')).toBe('zh_CN');
    expect(resolveAppLocale('system', 'zh-SG')).toBe('zh_CN');
    expect(resolveAppLocale('system', 'zh-TW')).toBe('zh_TW');
    expect(resolveAppLocale('system', 'zh-HK')).toBe('zh_TW');
    expect(resolveAppLocale('system', 'fr-CA')).toBe('fr');
    expect(resolveAppLocale('system', 'ru-RU')).toBe('ru');
    expect(resolveAppLocale('system', 'es-MX')).toBe('es');
    expect(resolveAppLocale('system', 'ar-EG')).toBe('ar');
  });

  it('falls back to English for unsupported browser languages', () => {
    expect(resolveAppLocale('system', 'de-DE')).toBe('en');
    expect(resolveAppLocale('system', '')).toBe('en');
  });
});

describe('formatChromeMessage', () => {
  it('formats positional substitutions', () => {
    expect(formatChromeMessage(messages, 'common.send')).toBe('Send');
    expect(formatChromeMessage(messages, 'common.named', ['Kim'])).toBe('Hello Kim');
  });

  it('selects two-way and three-way plurals', () => {
    expect(formatChromeMessage(messages, 'common.count', 1)).toBe('1 item');
    expect(formatChromeMessage(messages, 'common.count', 2)).toBe('2 items');
    expect(formatChromeMessage(messages, 'common.threeWay', 0)).toBe('None');
    expect(formatChromeMessage(messages, 'common.threeWay', 1)).toBe('One');
    expect(formatChromeMessage(messages, 'common.threeWay', 4)).toBe('4 total');
  });

  it('returns an empty string for missing keys', () => {
    expect(formatChromeMessage(messages, 'missing.key')).toBe('');
  });
});

describe('isRtlLocale', () => {
  it('uses RTL only for Arabic', () => {
    expect(isRtlLocale('ar')).toBe(true);
    expect(isRtlLocale('en')).toBe(false);
    expect(isRtlLocale('zh_TW')).toBe(false);
  });
});
