import { describe, expect, it } from 'vitest';
import { distanceMeters, isInsideGeofence, roundDistance } from './model';

describe('distanceMeters', () => {
  it('[FR-CHK-002] matches the SQL haversine for ~50 m north', () => {
    expect(roundDistance(distanceMeters(47.0, 19.0, 47.00045, 19.0))).toBe(50);
  });

  it('[FR-CHK-002] is ~11 km for 0.1 degrees of latitude', () => {
    expect(distanceMeters(47.0, 19.0, 47.1, 19.0)).toBeCloseTo(11_120, -2);
  });

  it('is zero for identical points', () => {
    expect(distanceMeters(47.5, 19.05, 47.5, 19.05)).toBe(0);
  });
});

describe('isInsideGeofence', () => {
  it('[FR-CHK-002] accepts positions inside the radius', () => {
    expect(isInsideGeofence(120, 10, 150)).toBe(true);
  });

  it('[FR-CHK-002] credits GPS accuracy up to 100 m', () => {
    expect(isInsideGeofence(200, 60, 150)).toBe(true);
    expect(isInsideGeofence(300, 500, 150)).toBe(false);
  });

  it('ignores negative or missing accuracy', () => {
    expect(isInsideGeofence(160, -50, 150)).toBe(false);
    expect(isInsideGeofence(150, null, 150)).toBe(true);
  });
});
