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
