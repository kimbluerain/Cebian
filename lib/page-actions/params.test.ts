import { describe, expect, it } from 'vitest';
import { resolvePageActionParams } from './params';
import {
  resolvePageInteractionSettings,
  type PageInteractionSettings,
} from '@/lib/persistence/storage';

describe('resolvePageActionParams', () => {
  it('uses the application locale for implicit translation and analysis languages', () => {
    const settings = {
      ...resolvePageInteractionSettings({}),
      translateTarget: '',
    } satisfies PageInteractionSettings;

    expect(resolvePageActionParams('translate', settings, 'fr')).toEqual({
      target: 'French',
    });
    expect(resolvePageActionParams('explain', settings, 'ar')).toEqual({
      lang: 'Arabic',
    });
    expect(resolvePageActionParams('summarize', settings, 'zh_TW')).toEqual({
      lang: 'Traditional Chinese',
    });
  });

  it('keeps an explicitly configured translation target', () => {
    const settings = {
      ...resolvePageInteractionSettings({}),
      translateTarget: 'de',
    } satisfies PageInteractionSettings;

    expect(resolvePageActionParams('translate', settings, 'es')).toEqual({
      target: 'German',
    });
  });
});
