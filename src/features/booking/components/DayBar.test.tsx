import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { zonedDate } from '@/lib/datetime';
import type { OccupancyEntry, Segment } from '../model';
import { AvailabilityLegend, DayBar } from './DayBar';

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

const labels = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-axis-tick]')].map((tick) => tick.textContent);

describe('DayBar', () => {
  it('[FR-BOOK-001] draws the own booking as a rectangle', () => {
    const { container } = render(<DayBar segments={segments} day={DAY} axis={{ from: 360, to: 1440 }} />);
    const block = container.querySelector('[data-own]');
    expect(block).not.toBeNull();
    expect(block?.className).not.toMatch(/\brounded/);
  });

  it('[FR-BOOK-001] the legend swatch for the own booking uses the same plain fill as the bar', () => {
    const { container } = render(
      <>
        <DayBar segments={segments} day={DAY} axis={{ from: 360, to: 1440 }} />
        <AvailabilityLegend />
      </>,
    );
    const block = container.querySelector('[data-own]');
    const swatch = container.querySelector('ul i.bg-avail-own');
    expect(block).toHaveClass('bg-avail-own');
    expect(swatch).not.toBeNull();
  });

  it('[BR-004] labels a midnight end of the axis as 23:59, in the app time format', () => {
    const { container } = render(<DayBar segments={segments} day={DAY} axis={{ from: 360, to: 1440 }} />);
    expect(labels(container)).toEqual(['06:00 AM', '10:00 AM', '02:00 PM', '06:00 PM', '11:59 PM']);
  });

  it('[FR-BOOK-001] shows fewer hour labels on narrow screens', () => {
    const { container } = render(<DayBar segments={segments} day={DAY} axis={{ from: 360, to: 1320 }} />);
    const ticks = [...container.querySelectorAll<HTMLElement>('[data-axis-tick]')];
    expect(ticks.map((tick) => tick.textContent)).toEqual(['06:00 AM', '10:00 AM', '02:00 PM', '06:00 PM', '10:00 PM']);
    expect(ticks.filter((tick) => tick.className.includes('max-sm:hidden')).map((tick) => tick.textContent)).toEqual([
      '10:00 AM',
      '06:00 PM',
    ]);
  });
});
