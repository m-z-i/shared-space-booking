import type { Session } from '@supabase/supabase-js';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { requireSupabase, supabase } from '@/lib/supabase';
import {
  classifyEmailAuthError,
  classifyOAuthError,
  codeRequestOutcome,
  oauthScopes,
  parseOAuthCallback,
  type Account,
  type EmailAuthError,
  type LoginReason,
  type OAuthProviderId,
} from './model';
import type { WelcomeValues } from './schemas';

export const authKeys = {
  all: ['auth'] as const,
  account: () => [...authKeys.all, 'account'] as const,
  emailPasswordEnabled: () => [...authKeys.all, 'email-password-enabled'] as const,
  timezone: () => [...authKeys.all, 'timezone'] as const,
};

/** OAuth always returns to this route, which finishes the sign-in (FR-AUTH-001). */
export const OAUTH_CALLBACK_PATH = '/auth/callback';

export async function signInWithProvider(provider: OAuthProviderId) {
  const scopes = oauthScopes(provider);
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}${OAUTH_CALLBACK_PATH}`, ...(scopes ? { scopes } : {}) },
  });
  if (error) throw error;
}

let pendingExchange: { code: string; result: Promise<LoginReason | null> } | undefined;

/**
 * Finish a provider sign-in from the callback URL. Returns `null` when signed in, otherwise why not
 * (e.g. `not_resident` when the token hook rejected the e-mail, FR-AUTH-003).
 * The code is exchanged once even if the route loads twice.
 */
export function completeOAuthSignIn(href: string): Promise<LoginReason | null> {
  const callback = parseOAuthCallback(href);
  if (callback.kind === 'error') return Promise.resolve(callback.reason);
  if (pendingExchange?.code === callback.code) return pendingExchange.result;

  const result = requireSupabase()
    .auth.exchangeCodeForSession(callback.code)
    .then(({ error }) => (error ? classifyOAuthError(error) : null))
    .catch((error: unknown) => classifyOAuthError(error instanceof Error ? error : {}));
  pendingExchange = { code: callback.code, result };
  return result;
}

/** Is e-mail + password offered? Read without a session; off when unknown (FR-AUTH-007). */
export const emailPasswordEnabledQuery = queryOptions({
  queryKey: authKeys.emailPasswordEnabled(),
  queryFn: async () => {
    const { data, error } = await requireSupabase().rpc('email_password_enabled');
    if (error) throw error;
    return data;
  },
  staleTime: 60 * 1000,
});

export function useEmailPasswordEnabled() {
  const query = useQuery({ ...emailPasswordEnabledQuery, enabled: supabase !== null });
  return query.data === true;
}

export async function signInWithPassword(email: string, password: string): Promise<EmailAuthError | null> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
  return error ? classifyEmailAuthError(error, 'sign_in') : null;
}

/** Registration and "forgot password" both start by e-mailing a 6-digit code (ADR-0014). */
export async function requestEmailCode(email: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  return codeRequestOutcome(error);
}

export async function verifyEmailCode(email: string, token: string): Promise<EmailAuthError | null> {
  const { error } = await requireSupabase().auth.verifyOtp({ email, token, type: 'email' });
  return error ? classifyEmailAuthError(error, 'code') : null;
}

export async function setPassword(password: string): Promise<EmailAuthError | null> {
  const { error } = await requireSupabase().auth.updateUser({ password });
  return error ? classifyEmailAuthError(error, 'password') : null;
}

/** This device's push subscription is removed on sign-out (FR-AUTH-004). */
async function removeDevicePushSubscription() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await requireSupabase().from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  await subscription.unsubscribe();
}

export async function signOut() {
  try {
    await removeDevicePushSubscription();
  } catch {
    // Signing out must work offline or when push is unavailable.
  }
  await requireSupabase().auth.signOut();
}

let signOutReason: LoginReason | undefined;

/** Why the last session ended, read once by the sign-out handler. */
export function takeSignOutReason(): LoginReason | undefined {
  const reason = signOutReason;
  signOutReason = undefined;
  return reason;
}

/** Access was revoked (FR-AUTH-003): end the local session; the server already denies all data. */
export async function signOutRevoked() {
  signOutReason = 'revoked';
  await requireSupabase().auth.signOut({ scope: 'local' });
}

/** The account was deleted (FR-PROF-004): the user no longer exists, so end only the local session. */
export async function signOutDeleted() {
  signOutReason = 'deleted';
  await requireSupabase().auth.signOut({ scope: 'local' });
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/** Own account; `null` when the whitelist entry is gone or inactive (FR-AUTH-003). */
export async function fetchAccount(): Promise<Account | null> {
  const { data, error } = await requireSupabase().rpc('get_my_account');
  if (error) throw error;
  const row = data[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    apartmentCode: row.apartment_code,
    role: row.role,
    profilePublic: row.profile_public,
    locale: row.locale,
    theme: row.theme,
  };
}

export const accountQuery = queryOptions({
  queryKey: authKeys.account(),
  queryFn: fetchAccount,
  staleTime: 5 * 60 * 1000,
});

/** Signed-in account; re-checked every few minutes and on focus so revoked access ends quickly. */
export function useAccount() {
  return useQuery({ ...accountQuery, enabled: supabase !== null, refetchInterval: 5 * 60 * 1000 });
}

/** First sign-in: name and optional phone (FR-PROF-001). */
/** First sign-in: name, phone, and the language detected so far becomes the stored one (FR-PROF-002). */
export async function completeWelcome(userId: string, values: WelcomeValues, locale: string) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ full_name: values.fullName, phone: values.phone === '' ? null : values.phone, locale })
    .eq('id', userId);
  if (error) throw error;
}

/** Calls `onSignedOut` whenever the session ends (sign-out, failed refresh after revoked access). */
export function onSignedOut(onSignedOutCallback: () => void) {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') onSignedOutCallback();
  });
  return () => data.subscription.unsubscribe();
}

/** The complex timezone from settings (FR-ADM-003). Lives here, not in booking, to keep zod out of the shell. */
export async function fetchComplexTimezone(): Promise<string> {
  const { data, error } = await requireSupabase().from('settings').select('timezone').single();
  if (error) throw error;
  return data.timezone;
}

export function useComplexTimezoneQuery() {
  return useQuery({ queryKey: authKeys.timezone(), queryFn: fetchComplexTimezone, staleTime: 5 * 60 * 1000 });
}
