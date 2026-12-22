/** OAuth providers offered on the login page (FR-AUTH-001). `azure` = Microsoft accounts. */
export const OAUTH_PROVIDERS = [
  { id: 'google', label: 'Google' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'azure', label: 'Microsoft' },
] as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]['id'];

/** Scopes needed so every provider returns the e-mail address used for the whitelist check. */
export function oauthScopes(provider: OAuthProviderId): string | undefined {
  switch (provider) {
    case 'azure':
      return 'email openid profile';
    case 'facebook':
      return 'email public_profile';
    case 'google':
      return undefined;
  }
}

/** Why the user landed on the login page; shown as a message there. */
export const LOGIN_REASONS = ['not_resident', 'no_email', 'failed', 'revoked', 'deleted'] as const;
export type LoginReason = (typeof LOGIN_REASONS)[number];

export function parseLoginReason(value: unknown): LoginReason | undefined {
  return LOGIN_REASONS.includes(value as LoginReason) ? (value as LoginReason) : undefined;
}

type AuthErrorLike = { status?: number | undefined; code?: string | undefined; message?: string | undefined };

/**
 * Classify a failed provider sign-in (redirect error or failed code exchange).
 * The token hook answers 403 for e-mails that are not on the whitelist (FR-AUTH-003);
 * Supabase reports a provider without e-mail as "Error getting user email from external provider".
 */
export function classifyOAuthError(error: AuthErrorLike): LoginReason {
  const message = error.message ?? '';
  if (error.status === 403 || /limited to residents|not confirmed/i.test(message)) return 'not_resident';
  if (/user email from external provider/i.test(message)) return 'no_email';
  return 'failed';
}

/** Result of reading the OAuth callback URL. */
export type OAuthCallback = { kind: 'code'; code: string } | { kind: 'error'; reason: LoginReason };

export function parseOAuthCallback(href: string): OAuthCallback {
  const url = new URL(href);
  const params = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : '');
  url.searchParams.forEach((value, key) => params.set(key, value));

  const description = params.get('error_description') ?? params.get('error');
  if (description) return { kind: 'error', reason: classifyOAuthError({ message: description }) };
  const code = params.get('code');
  if (code) return { kind: 'code', code };
  return { kind: 'error', reason: 'failed' };
}

/** E-mail + password errors never reveal which input was wrong (FR-AUTH-007). */
export type EmailAuthError = 'invalid_credentials' | 'invalid_code' | 'weak_password' | 'rate_limited' | 'failed';

export function classifyEmailAuthError(error: AuthErrorLike, step: 'sign_in' | 'code' | 'password'): EmailAuthError {
  if (error.status === 429 || error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit')
    return 'rate_limited';
  if (step === 'password') return error.code === 'weak_password' ? 'weak_password' : 'failed';
  if (!error.status || error.status >= 500) return 'failed';
  return step === 'sign_in' ? 'invalid_credentials' : 'invalid_code';
}

/**
 * Requesting a code answers the same whether or not the address is whitelisted or registered
 * (FR-AUTH-007): only rate limits and outages are shown, every other answer counts as "sent".
 */
export function codeRequestOutcome(error: AuthErrorLike | null): 'sent' | 'rate_limited' | 'failed' {
  if (!error) return 'sent';
  const kind = classifyEmailAuthError(error, 'code');
  return kind === 'rate_limited' || kind === 'failed' ? kind : 'sent';
}

/** The signed-in user's account from `get_my_account()`. */
export type Account = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  apartmentCode: string | null;
  role: 'tenant' | 'admin';
  /** Others see name, phone and e-mail only when public (FR-PROF-005). */
  profilePublic: boolean;
  /** Stored language and theme, applied on every device (FR-PROF-002, FR-PROF-003). */
  locale: string;
  theme: string;
};

/** First sign-in is complete once the user entered a name (FR-PROF-001). */
export function needsWelcome(account: Pick<Account, 'fullName'>): boolean {
  return !account.fullName?.trim();
}
