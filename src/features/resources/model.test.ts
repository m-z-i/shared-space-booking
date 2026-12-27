import { describe, expect, it } from 'vitest';
import { capacityLabel, groupByCategory, localizedText, resourceIconName, type Resource } from './model';

const resource = (overrides: Partial<Resource>): Resource => ({
  id: crypto.randomUUID(),
  key: 'x',
  category: 'fitness',
  booking_mode: 'exclusive',
  capacity: 1,
  name: { hu: 'X' },
  description: {},
  min_minutes: 10,
  max_minutes: 60,
  advance_days: 30,
  lead_minutes: 0,
  season_start: null,
  season_end: null,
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

describe('capacityLabel', () => {
  it('[BR-014] describes exclusive, shared, exclusive-or-shared and unlimited resources', () => {
    expect(capacityLabel({ booking_mode: 'exclusive', capacity: 1 })).toEqual({
      key: 'bookingMode.exclusive',
      values: {},
    });
    expect(capacityLabel({ booking_mode: 'shared', capacity: 5 })).toEqual({ key: 'capacity', values: { count: 5 } });
    expect(capacityLabel({ booking_mode: 'shared', capacity: null })).toEqual({ key: 'capacityUnlimited', values: {} });
    expect(capacityLabel({ booking_mode: 'exclusive_or_shared', capacity: 4 })).toEqual({
      key: 'bookingMode.exclusiveOrShared',
      values: { places: 4 },
    });
  });
});

describe('resource icons', () => {
  it('[FR-BOOK-001] every resource type has its own icon, unknown keys use the category icon', () => {
    const icon = (key: string, category: Resource['category']) => resourceIconName({ key, category });
    expect(icon('bike-1', 'fitness')).toBe('bike');
    expect(icon('treadmill-2', 'fitness')).toBe('treadmill');
    expect(icon('elliptical-1', 'fitness')).toBe('elliptical');
    expect(icon('gym', 'space')).toBe('gym');
    expect(icon('relax-room', 'space')).toBe('relax');
    expect(icon('sauna', 'space')).toBe('sauna');
    expect(icon('bbq', 'outdoor')).toBe('bbq');
    expect(icon('pool', 'outdoor')).toBe('pool');
    expect(icon('tennis-court', 'outdoor')).toBe('outdoor');
  });
});
