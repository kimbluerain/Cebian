import { describe, expect, it } from 'vitest';
import { buildSystemPrompt } from '@/entrypoints/background/agent';
import type { AppLocale } from '@/lib/i18n-runtime';

const expectedNames: Record<AppLocale, string> = {
  en: 'English',
  zh_CN: 'Simplified Chinese',
  zh_TW: 'Traditional Chinese',
  fr: 'French',
  ru: 'Russian',
  es: 'Spanish',
  ar: 'Arabic',
};

describe('buildSystemPrompt language preference', () => {
  for (const [locale, language] of Object.entries(expectedNames) as [AppLocale, string][]) {
    it(`instructs the agent to respond in ${language}`, () => {
      const prompt = buildSystemPrompt('session-1', 'Be concise.', undefined, locale);

      expect(prompt).toContain('<language-preference>');
      expect(prompt).toContain(`Default response language: ${language}`);
      expect(prompt).toContain('page analysis');
      expect(prompt).toContain('translation');
      expect(prompt).toContain('tool results');
      expect(prompt).toContain('explicitly requests another language');
      expect(prompt).toContain('<user-instructions>\nBe concise.\n</user-instructions>');
    });
  }
});
