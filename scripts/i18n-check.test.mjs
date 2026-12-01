import { describe, expect, it } from 'vitest';
import { compareLocales, flatten, normaliseKeys, placeholders } from './i18n-check.mjs';

describe('i18n-check', () => {
  it('[NFR-I18N-001] flattens nested keys', () => {
    expect(flatten({ a: { b: 'x' }, c: 'y' })).toEqual({ 'a.b': 'x', c: 'y' });
  });

  it('[NFR-I18N-001] treats plural variants as one key', () => {
    expect([...normaliseKeys(['n_one', 'n_other', 'n_many'])]).toEqual(['n_#plural']);
  });

  it('[NFR-I18N-001] extracts interpolation placeholders', () => {
    expect(placeholders('Hi {{name}}, {{ count }} left')).toEqual(['count', 'name']);
  });

  it('[NFR-I18N-001] reports missing keys, extra keys and placeholder mismatches', () => {
    const problems = compareLocales({
      en: { common: { a: 'A {{x}}', b: 'B' } },
      hu: { common: { a: 'A', c: 'C' } },
    });
    expect(problems).toEqual([
      'hu/common: missing key "b"',
      'hu/common: extra key "c"',
      'hu/common: "a" placeholders differ from en',
    ]);
  });

  it('[NFR-I18N-001] reports missing namespace files', () => {
    expect(compareLocales({ en: { common: { a: 'A' } }, de: {} })).toEqual(['de/common.json is missing']);
  });
});
