import { Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Brand } from './Brand';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Sign-in, first sign-in and legal pages: no app navigation, legal links in the footer (FR-AUTH-006). */
export function PublicLayout() {
  const { t } = useTranslation();

  return (
    <>
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Brand />
          <LanguageSwitcher />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t">
        <nav
          aria-label={t('legal.nav')}
          className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-6 px-4 py-2 text-sm"
        >
          <Link to="/privacy" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">
            {t('legal.privacy')}
          </Link>
          <Link
            to="/data-deletion"
            className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground"
          >
            {t('legal.dataDeletion')}
          </Link>
          <Link to="/terms" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">
            {t('legal.terms')}
          </Link>
          <Link to="/imprint" className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground">
            {t('legal.imprint')}
          </Link>
        </nav>
      </footer>
    </>
  );
}
