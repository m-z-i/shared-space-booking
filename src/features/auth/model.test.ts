import { describe, expect, it } from 'vitest';
import { OAUTH_PROVIDERS, oauthScopes } from './model';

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
