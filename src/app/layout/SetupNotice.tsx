import { useTranslation } from 'react-i18next';

/** Shown when VITE_SUPABASE_* env vars are missing (local setup hint). */
export function SetupNotice() {
  const { t } = useTranslation();
  return (
    <p role="alert" className="rounded-lg border border-warning bg-warning/10 p-4 text-sm">
      {t('setup.missingConfig')}
    </p>
  );
}
