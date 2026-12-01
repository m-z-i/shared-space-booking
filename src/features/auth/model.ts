import { z } from 'zod';

/** OAuth providers offered on the login page (FR-AUTH-001). `azure` = Microsoft accounts. */
export const OAUTH_PROVIDERS = [
  { id: 'google', label: 'Google' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'azure', label: 'Microsoft' },
] as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]['id'];

/** E-mail login form (FR-AUTH-002). Messages are i18n keys in the `auth` namespace. */
export const emailLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'email.invalid' })),
});

export type EmailLoginInput = z.input<typeof emailLoginSchema>;
export type EmailLoginValues = z.output<typeof emailLoginSchema>;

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
