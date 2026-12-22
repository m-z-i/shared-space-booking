import { describe, expect, it } from 'vitest';
import {
  classifyEmailAuthError,
  classifyOAuthError,
  codeRequestOutcome,
  needsWelcome,
  OAUTH_PROVIDERS,
  oauthScopes,
  parseLoginReason,
  parseOAuthCallback,
} from './model';
import { codeSchema, emailSchema, passwordSchema, welcomeSchema } from './schemas';

describe('oauth providers', () => {
  it('[FR-AUTH-001] offers Google, Facebook and Microsoft', () => {
    expect(OAUTH_PROVIDERS.map((p) => p.label)).toEqual(['Google', 'Facebook', 'Microsoft']);
  });

  it('[FR-AUTH-003] requests the e-mail scope where providers need it', () => {
    expect(oauthScopes('azure')).toContain('email');
    expect(oauthScopes('facebook')).toContain('email');
    expect(oauthScopes('google')).toBeUndefined();
  });
});

describe('provider sign-in result', () => {
  it('[FR-AUTH-003] a token hook rejection means "not on the residents list"', () => {
    expect(classifyOAuthError({ status: 403, message: 'Access is limited to residents of the complex.' })).toBe(
      'not_resident',
    );
    expect(
      parseOAuthCallback(
        'https://app.test/auth/callback?error=access_denied&error_description=Access+is+limited+to+residents+of+the+complex.',
      ),
    ).toEqual({
      kind: 'error',
      reason: 'not_resident',
    });
  });

  it('[FR-AUTH-001] a provider without e-mail gets its own message', () => {
    expect(
      parseOAuthCallback(
        'https://app.test/auth/callback#error=server_error&error_description=Error+getting+user+email+from+external+provider',
      ),
    ).toEqual({ kind: 'error', reason: 'no_email' });
  });

  it('[FR-AUTH-001] returns the code to exchange, or a generic failure', () => {
    expect(parseOAuthCallback('https://app.test/auth/callback?code=abc')).toEqual({ kind: 'code', code: 'abc' });
    expect(parseOAuthCallback('https://app.test/auth/callback')).toEqual({ kind: 'error', reason: 'failed' });
    expect(classifyOAuthError({ status: 500, message: 'boom' })).toBe('failed');
  });

  it('[FR-AUTH-003] only known reasons are read from the login URL', () => {
    expect(parseLoginReason('revoked')).toBe('revoked');
    expect(parseLoginReason('<script>')).toBeUndefined();
  });
});

describe('e-mail + password errors', () => {
  it('[FR-AUTH-007] a wrong e-mail or password gives one common message', () => {
    expect(classifyEmailAuthError({ status: 400, code: 'invalid_credentials' }, 'sign_in')).toBe('invalid_credentials');
    expect(classifyEmailAuthError({ status: 403, code: 'email_not_confirmed' }, 'sign_in')).toBe('invalid_credentials');
    expect(classifyEmailAuthError({ status: 500 }, 'sign_in')).toBe('failed');
  });

  it('[FR-AUTH-007] a wrong or expired code asks for a new one', () => {
    expect(classifyEmailAuthError({ status: 403, code: 'otp_expired' }, 'code')).toBe('invalid_code');
    expect(classifyEmailAuthError({ status: 429 }, 'code')).toBe('rate_limited');
  });

  it('[FR-AUTH-007] requesting a code never reveals whether the address is known', () => {
    expect(codeRequestOutcome(null)).toBe('sent');
    expect(codeRequestOutcome({ status: 422, code: 'signup_disabled' })).toBe('sent');
    expect(codeRequestOutcome({ status: 400, code: 'validation_failed' })).toBe('sent');
    expect(codeRequestOutcome({ status: 429, code: 'over_email_send_rate_limit' })).toBe('rate_limited');
    expect(codeRequestOutcome({ status: 0 })).toBe('failed');
  });

  it('[FR-AUTH-007] weak passwords are named, other password errors are generic', () => {
    expect(classifyEmailAuthError({ status: 422, code: 'weak_password' }, 'password')).toBe('weak_password');
    expect(classifyEmailAuthError({ status: 422, code: 'same_password' }, 'password')).toBe('failed');
  });
});

describe('forms', () => {
  it('[FR-AUTH-007] passwords need at least 10 characters, codes 6 digits', () => {
    expect(passwordSchema.safeParse({ password: 'short' }).success).toBe(false);
    expect(passwordSchema.safeParse({ password: 'a long one!' }).success).toBe(true);
    expect(codeSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(codeSchema.safeParse({ code: ' 123456 ' }).success).toBe(true);
  });

  it('[FR-AUTH-003] e-mail addresses are trimmed and lower-cased', () => {
    expect(emailSchema.parse({ email: ' Anna@Example.COM ' })).toEqual({ email: 'anna@example.com' });
    expect(emailSchema.safeParse({ email: 'not-an-address' }).success).toBe(false);
  });

  it('[FR-PROF-001] the name is required at first sign-in, the phone is optional', () => {
    expect(welcomeSchema.safeParse({ fullName: '  ', phone: '' }).success).toBe(false);
    expect(welcomeSchema.safeParse({ fullName: 'Anna', phone: '' }).success).toBe(true);
    expect(welcomeSchema.safeParse({ fullName: 'Anna', phone: '+36 30 123 4567' }).success).toBe(true);
    expect(welcomeSchema.safeParse({ fullName: 'Anna', phone: 'call me' }).success).toBe(false);
    expect(needsWelcome({ fullName: null })).toBe(true);
    expect(needsWelcome({ fullName: 'Anna' })).toBe(false);
  });
});
