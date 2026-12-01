/** Earth radius used by the server-side check (public.distance_m). */
const EARTH_RADIUS_M = 6_371_008.8;
const MAX_ACCURACY_CREDIT_M = 100;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres – mirrors `public.distance_m` in SQL (ADR-0007). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

/**
 * Same inside-test as `public.check_in`: distance minus the reported accuracy (capped at 100 m)
 * must be within the radius. Used only for UX hints – the server decides (ADR-0006).
 */
export function isInsideGeofence(distanceM: number, accuracyM: number | null | undefined, radiusM: number): boolean {
  const credit = Math.min(Math.max(accuracyM ?? 0, 0), MAX_ACCURACY_CREDIT_M);
  return distanceM - credit <= radiusM;
}

/** Distances shown to users are rounded to 10 m (same as stored server-side, NFR-PRIV-002). */
export function roundDistance(distanceM: number): number {
  return Math.round(distanceM / 10) * 10;
}
