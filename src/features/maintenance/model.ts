/**
 * Site-wide maintenance mode (NFR-AVAIL-002). Switched at build time in the Cloudflare Pages project:
 * `VITE_MAINTENANCE_MODE=true` turns it on (anything else is off), the optional
 * `VITE_MAINTENANCE_UNTIL` (ISO 8601 time) is shown as the expected end. Switching needs a redeploy.
 * Only the web UI is blocked; the backend keeps running.
 */
export type Maintenance = { until?: Date };

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** `null` when the site is in normal operation. */
export function parseMaintenance(source: Record<string, unknown>): Maintenance | null {
  const flag = source.VITE_MAINTENANCE_MODE;
  if (typeof flag !== 'string' || flag.trim().toLowerCase() !== 'true') return null;
  const raw = source.VITE_MAINTENANCE_UNTIL;
  if (typeof raw !== 'string' || !ISO_DATE_TIME.test(raw.trim())) return {};
  const until = new Date(raw.trim());
  return Number.isNaN(until.getTime()) ? {} : { until };
}

/** The maintenance state of this build. */
export function currentMaintenance(): Maintenance | null {
  return parseMaintenance(import.meta.env);
}

/** Legal pages stay public during maintenance (FR-AUTH-006, FR-AUTH-008). */
const ALLOWED_PATHS = new Set(['/maintenance', '/privacy', '/data-deletion', '/imprint', '/terms']);

export function isAllowedDuringMaintenance(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ALLOWED_PATHS.has(path);
}
