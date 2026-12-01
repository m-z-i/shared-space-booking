import { describe, expect, it } from 'vitest';
import { groupByCategory, localizedText, type Resource } from './model';

const resource = (overrides: Partial<Resource>): Resource => ({
  id: crypto.randomUUID(),
  key: 'x',
  category: 'fitness',
  booking_mode: 'exclusive',
  capacity: 1,
  name: { hu: 'X' },
  description: {},
  slot_minutes: 30,
  min_minutes: 30,
  max_minutes: 60,
  advance_days: 7,
  requires_checkin: true,
  sort_order: 0,
  ...overrides,
});

describe('localizedText', () => {
  const name = { hu: 'Szauna', en: 'Sauna', de: '' };

  it('[FR-PROF-002] returns the requested language', () => {
    expect(localizedText(name, 'en')).toBe('Sauna');
  });

  it('[FR-RES-001] falls back to Hungarian, then English, for missing translations', () => {
    expect(localizedText(name, 'de')).toBe('Szauna');
    expect(localizedText({ en: 'Sauna' }, 'fr')).toBe('Sauna');
    expect(localizedText({ es: 'Sauna' }, 'fr')).toBe('Sauna');
  });

  it('returns an empty string for non-object values', () => {
    expect(localizedText(null, 'hu')).toBe('');
    expect(localizedText(['a'], 'hu')).toBe('');
    expect(localizedText('text', 'hu')).toBe('');
  });
});

describe('groupByCategory', () => {
  it('[FR-BOOK-001] groups by category in fixed order and sorts by sort_order', () => {
    const groups = groupByCategory([
      resource({ key: 'bbq', category: 'outdoor', sort_order: 70 }),
      resource({ key: 'bike-2', category: 'fitness', sort_order: 11 }),
      resource({ key: 'bike-1', category: 'fitness', sort_order: 10 }),
    ]);
    expect(groups.map((g) => g.category)).toEqual(['fitness', 'outdoor']);
    expect(groups[0]?.items.map((r) => r.key)).toEqual(['bike-1', 'bike-2']);
  });
});
