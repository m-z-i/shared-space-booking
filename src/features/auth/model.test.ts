import { describe, expect, it } from 'vitest';
import { emailLoginSchema, OAUTH_PROVIDERS, oauthScopes } from './model';

describe('emailLoginSchema', () => {
  it('[FR-AUTH-003] normalises e-mail addresses (trim + lower case)', () => {
    expect(emailLoginSchema.parse({ email: '  Anna@Example.COM ' })).toEqual({ email: 'anna@example.com' });
  });

  it('[FR-AUTH-002] rejects invalid addresses with an i18n key', () => {
    const result = emailLoginSchema.safeParse({ email: 'not-an-email' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('email.invalid');
  });
});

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
