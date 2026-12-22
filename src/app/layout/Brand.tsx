import { Link } from '@tanstack/react-router';
import { CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Brand() {
  const { t } = useTranslation();
  return (
    <Link to="/" className="flex min-h-11 min-w-0 items-center gap-2 font-semibold">
      <CalendarCheck aria-hidden className="size-6 shrink-0 text-primary" />
      <span className="truncate">{t('appName')}</span>
    </Link>
  );
}
