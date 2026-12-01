import { describe, expect, it } from 'vitest';
import { buildResources, isSupportedLanguage } from './index';

describe('i18n', () => {
  it('[FR-PROF-002] builds resources keyed by language and namespace', () => {
    const resources = buildResources({
      '../locales/hu/common.json': { default: { a: 'A' } },
      '../locales/en/common.json': { default: { a: 'A' } },
      '../locales/en/booking.json': { default: { b: 'B' } },
      'unrelated.json': { default: {} },
    });
    expect(Object.keys(resources).sort()).toEqual(['en', 'hu']);
    expect(resources.en?.booking).toEqual({ b: 'B' });
  });

  it('[FR-PROF-002] supports exactly the five configured languages', () => {
    for (const lng of ['hu', 'en', 'de', 'fr', 'es']) expect(isSupportedLanguage(lng)).toBe(true);
    expect(isSupportedLanguage('it')).toBe(false);
    expect(isSupportedLanguage(undefined)).toBe(false);
  });
});
