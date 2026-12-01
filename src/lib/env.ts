export type Env = {
  VITE_SUPABASE_URL: string;
  VITE_SUPABASE_ANON_KEY: string;
  VITE_VAPID_PUBLIC_KEY?: string;
  VITE_SENTRY_DSN?: string;
};

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

const optional = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/**
 * Validate build-time environment variables; returns `null` with the issues when misconfigured.
 * Hand-written (no zod) to keep the initial bundle small (NFR-PERF-002).
 */
export function parseEnv(source: Record<string, unknown>): { env: Env | null; issues: string[] } {
  const url = source.VITE_SUPABASE_URL;
  const key = source.VITE_SUPABASE_ANON_KEY;
  const issues: string[] = [];
  if (!isHttpUrl(url)) issues.push('VITE_SUPABASE_URL: must be an http(s) URL');
  if (typeof key !== 'string' || key.length < 20) issues.push('VITE_SUPABASE_ANON_KEY: missing or too short');
  if (!isHttpUrl(url) || typeof key !== 'string' || issues.length > 0) return { env: null, issues };

  const vapid = optional(source.VITE_VAPID_PUBLIC_KEY);
  const sentry = optional(source.VITE_SENTRY_DSN);
  return {
    env: {
      VITE_SUPABASE_URL: url,
      VITE_SUPABASE_ANON_KEY: key,
      ...(vapid ? { VITE_VAPID_PUBLIC_KEY: vapid } : {}),
      ...(sentry ? { VITE_SENTRY_DSN: sentry } : {}),
    },
    issues: [],
  };
}

export const { env, issues: envIssues } = parseEnv(import.meta.env);
