import { describe, expect, it } from 'vitest';
import { isAllowedDuringMaintenance, parseMaintenance } from './model';

describe('parseMaintenance', () => {
  it('[NFR-AVAIL-002] is off when the flag is unset, false or anything but true', () => {
    expect(parseMaintenance({})).toBeNull();
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: 'false' })).toBeNull();
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: '1' })).toBeNull();
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: '' })).toBeNull();
  });

  it('[NFR-AVAIL-002] is on for true, ignoring case and spaces', () => {
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: 'true' })).toEqual({});
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: ' TRUE ' })).toEqual({});
  });

  it('[NFR-AVAIL-002] reads an optional ISO 8601 end time and ignores invalid ones', () => {
    expect(
      parseMaintenance({ VITE_MAINTENANCE_MODE: 'true', VITE_MAINTENANCE_UNTIL: '2027-01-05T18:00:00+01:00' }),
    ).toEqual({ until: new Date('2027-01-05T17:00:00Z') });
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: 'true', VITE_MAINTENANCE_UNTIL: 'tomorrow' })).toEqual({});
    expect(parseMaintenance({ VITE_MAINTENANCE_MODE: 'true', VITE_MAINTENANCE_UNTIL: '2027-13-45T99:00' })).toEqual({});
    expect(parseMaintenance({ VITE_MAINTENANCE_UNTIL: '2027-01-05T18:00:00Z' })).toBeNull();
  });
});

describe('isAllowedDuringMaintenance', () => {
  it('[NFR-AVAIL-002] keeps the legal pages and the maintenance page reachable', () => {
    for (const path of ['/privacy', '/data-deletion', '/imprint', '/terms', '/maintenance', '/privacy/']) {
      expect(isAllowedDuringMaintenance(path)).toBe(true);
    }
    for (const path of ['/', '/login', '/admin', '/reservations', '/auth/callback', '/privacy-x']) {
      expect(isAllowedDuringMaintenance(path)).toBe(false);
    }
  });
});
