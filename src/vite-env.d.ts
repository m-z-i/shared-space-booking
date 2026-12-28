/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_CONTROLLER_NAME?: string;
  /** Optional per-language controller names (FR-AUTH-006); fall back to VITE_CONTROLLER_NAME. */
  readonly VITE_CONTROLLER_NAME_HU?: string;
  readonly VITE_CONTROLLER_NAME_EN?: string;
  readonly VITE_CONTROLLER_NAME_DE?: string;
  readonly VITE_CONTROLLER_NAME_FR?: string;
  readonly VITE_CONTROLLER_NAME_ES?: string;
  readonly VITE_CONTROLLER_ADDRESS?: string;
  readonly VITE_CONTROLLER_EMAIL?: string;
  /** `true` shows the maintenance page on every route but the legal pages (NFR-AVAIL-002). */
  readonly VITE_MAINTENANCE_MODE?: string;
  /** Optional expected end of maintenance, ISO 8601 (NFR-AVAIL-002). */
  readonly VITE_MAINTENANCE_UNTIL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
