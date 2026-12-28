import { Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '@/lib/datetime';
import { currentMaintenance, type Maintenance } from '../model';

type Props = {
  /** Defaults to this build's maintenance state; tests pass their own. */
  maintenance?: Maintenance | null;
  now?: Date;
};

/** Shown on every route except the legal pages while the site is in maintenance (NFR-AVAIL-002). */
export function MaintenancePage({ maintenance = currentMaintenance(), now = new Date() }: Props) {
  const { t, i18n } = useTranslation();
  const until = maintenance?.until && maintenance.until > now ? maintenance.until : undefined;

  return (
    <section aria-labelledby="maintenance-title" className="flex flex-col items-center gap-4 py-8 text-center">
      <Wrench aria-hidden="true" className="size-12 text-muted-foreground" />
      <h1 id="maintenance-title" className="text-2xl font-semibold">
        {t('siteMaintenance.title')}
      </h1>
      <p>{t('siteMaintenance.body')}</p>
      {until && (
        <p className="font-medium">{t('siteMaintenance.until', { time: formatDateTime(until, i18n.language) })}</p>
      )}
      <p className="text-sm text-muted-foreground">{t('siteMaintenance.later')}</p>
    </section>
  );
}
