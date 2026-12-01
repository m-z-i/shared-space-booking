import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { requireSupabase, supabase } from '@/lib/supabase';
import { oauthScopes, type OAuthProviderId } from './model';

const redirectTo = () => `${window.location.origin}/`;

export async function signInWithProvider(provider: OAuthProviderId) {
  const scopes = oauthScopes(provider);
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: redirectTo(), ...(scopes ? { scopes } : {}) },
  });
  if (error) throw error;
}

/**
 * Request a one-time sign-in link/code. Always resolves the same way for unknown e-mails
 * (no user enumeration, FR-AUTH-002); the Send Email hook drops non-whitelisted recipients.
 */
export async function signInWithEmail(email: string, locale: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo(), data: { locale } },
  });
  // The Send Email hook silently drops non-whitelisted recipients, so the response is identical.
  if (error) throw error;
}

export async function signOut() {
  await requireSupabase().auth.signOut();
}

/** Current auth session; `undefined` while loading, `null` when signed out. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSession(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return session;
}
