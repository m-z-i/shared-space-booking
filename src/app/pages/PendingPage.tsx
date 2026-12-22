import { useTranslation } from 'react-i18next';

/** Shown while a route is loading, e.g. while a provider sign-in finishes. */
export function PendingPage() {
  const { t } = useTranslation();
  return (
    <p role="status" className="py-8 text-center text-muted-foreground">
      {t('states.loading')}
    </p>
  );
}
