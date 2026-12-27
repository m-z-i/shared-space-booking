import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { zonedDate } from '@/lib/datetime';
import type { OccupancyEntry, Segment } from '../model';
import { DayBar } from './DayBar';

const DAY = '2026-12-22';
const at = (minutes: number) => zonedDate(DAY, minutes);

const own: OccupancyEntry = {
  kind: 'reservation',
  resourceId: 'relax',
  start: at(10 * 60),
  end: at(11 * 60),
  reservationId: 'r1',
  isOwn: true,
  exclusive: true,
  partySize: 1,
  checkedIn: false,
  owner: { apartmentCode: null, fullName: null, phone: null, email: null },
  reason: null,
};

const segments: Segment[] = [
  { start: at(6 * 60), end: at(10 * 60), state: 'free', used: 0, free: 1, reservations: [], reason: null },
  { start: at(10 * 60), end: at(11 * 60), state: 'full', used: 1, free: 0, reservations: [own], reason: null },
  { start: at(11 * 60), end: at(24 * 60), state: 'free', used: 0, free: 1, reservations: [], reason: null },
];

describe('DayBar', () => {
  it('[FR-BOOK-001] draws the own booking as a rectangle', () => {
    const { container } = render(<DayBar segments={segments} day={DAY} axis={{ from: 360, to: 1440 }} />);
    const block = container.querySelector('[data-own]');
    expect(block).not.toBeNull();
    expect(block?.className).not.toMatch(/\brounded/);
  });
});
