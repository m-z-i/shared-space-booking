import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('accepts a valid configuration', () => {
    const { env, issues } = parseEnv({
      VITE_SUPABASE_URL: 'https://abc.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'x'.repeat(40),
    });
    expect(issues).toEqual([]);
    expect(env?.VITE_SUPABASE_URL).toBe('https://abc.supabase.co');
  });

  it('reports missing variables instead of throwing', () => {
    const { env, issues } = parseEnv({});
    expect(env).toBeNull();
    expect(issues.join('\n')).toContain('VITE_SUPABASE_URL');
  });

  it('rejects non-http URLs and keeps optional keys only when set', () => {
    expect(parseEnv({ VITE_SUPABASE_URL: 'ftp://x', VITE_SUPABASE_ANON_KEY: 'x'.repeat(40) }).env).toBeNull();
    const { env } = parseEnv({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'x'.repeat(40),
      VITE_VAPID_PUBLIC_KEY: 'BPub',
      VITE_SENTRY_DSN: '',
    });
    expect(env).toEqual({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'x'.repeat(40),
      VITE_VAPID_PUBLIC_KEY: 'BPub',
    });
  });
});
