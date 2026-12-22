import type { Resource } from '@/features/resources/model';

/** Mirrors supabase/seed.sql (subset). Fake data only. */
export const resourcesFixture: Resource[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    key: 'treadmill-1',
    category: 'fitness',
    booking_mode: 'exclusive',
    capacity: 1,
    name: { hu: 'Futópad 1', en: 'Treadmill 1' },
    description: {},
    min_minutes: 10,
    max_minutes: 60,
    advance_days: 30,
    sort_order: 20,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    key: 'gym',
    category: 'space',
    booking_mode: 'shared',
    capacity: 5,
    name: { hu: 'Edzőterem', en: 'Gym space' },
    description: {},
    min_minutes: 10,
    max_minutes: 90,
    advance_days: 30,
    sort_order: 40,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    key: 'sauna',
    category: 'space',
    booking_mode: 'exclusive',
    capacity: 1,
    name: { hu: 'Szauna', en: 'Sauna' },
    description: {},
    min_minutes: 10,
    max_minutes: 120,
    advance_days: 30,
    sort_order: 60,
  },
];
