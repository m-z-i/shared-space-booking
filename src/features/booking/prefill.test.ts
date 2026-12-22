import { describe, expect, it } from 'vitest';
import { completePrefill, parseBookingPrefill } from './prefill';

describe('booking prefill', () => {
  it('[FR-BOOK-007] reads start, duration, guests and private use from the URL', () => {
    expect(parseBookingPrefill({ start: '1080', minutes: '60', guests: '1', private: 'true' })).toEqual({
      start: 1080,
      minutes: 60,
      guests: 1,
      private: true,
    });
    expect(parseBookingPrefill({ start: 540, minutes: 30, guests: 0 })).toEqual({
      start: 540,
      minutes: 30,
      guests: 0,
      private: false,
    });
  });

  it('[FR-BOOK-007] ignores a partial or invalid prefill', () => {
    expect(parseBookingPrefill({})).toEqual({});
    expect(parseBookingPrefill({ start: '1080', minutes: '60' })).toEqual({});
    expect(parseBookingPrefill({ start: '1440', minutes: '60', guests: '0' })).toEqual({});
    expect(parseBookingPrefill({ start: '-5', minutes: '60', guests: '0' })).toEqual({});
    expect(parseBookingPrefill({ start: '600', minutes: '0', guests: '0' })).toEqual({});
    expect(parseBookingPrefill({ start: '6e2', minutes: '60', guests: '0' })).toEqual({});
  });

  it('[FR-BOOK-007] a prefill is complete only with start, duration and guests', () => {
    expect(completePrefill({ start: 600, minutes: 60, guests: 0 })).toEqual({
      start: 600,
      minutes: 60,
      guests: 0,
      private: false,
    });
    expect(completePrefill({ start: 600 })).toBeNull();
  });
});
