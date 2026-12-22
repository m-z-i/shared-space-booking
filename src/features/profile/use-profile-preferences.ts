import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Account } from '@/features/auth/model';
import { isSupportedLanguage } from '@/i18n';
import { applyTheme, isTheme } from '@/lib/theme';

/**
 * The language and theme stored in the profile follow the user to every device (FR-PROF-002,
 * FR-PROF-003). Applied when the account loads or the stored value changes.
 */
export function useProfilePreferences(account: Pick<Account, 'locale' | 'theme'> | null | undefined) {
  const { i18n } = useTranslation();
  const locale = account?.locale;
  const theme = account?.theme;

  useEffect(() => {
    if (isSupportedLanguage(locale) && locale !== i18n.resolvedLanguage) void i18n.changeLanguage(locale);
  }, [locale, i18n]);

  useEffect(() => {
    if (isTheme(theme)) applyTheme(theme);
  }, [theme]);
}
