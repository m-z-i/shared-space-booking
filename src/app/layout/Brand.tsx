import { Link } from '@tanstack/react-router';
import { CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/** App name linking home; `compact` fits the thin header bar of the signed-in area. */
export function Brand({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  return (
    <Link to="/" className={cn('flex min-h-11 min-w-0 items-center gap-2 font-semibold', compact && 'text-sm')}>
      <CalendarCheck aria-hidden className={cn('shrink-0 text-primary', compact ? 'size-5' : 'size-6')} />
      <span className="truncate">{t('appName')}</span>
    </Link>
  );
}
