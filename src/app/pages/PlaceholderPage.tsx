import { useTranslation } from 'react-i18next';

type Props = { titleKey: 'nav.myReservations' | 'nav.admin' };

/** Navigation target whose screen is built in a later MVP phase. */
export function PlaceholderPage({ titleKey }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t(titleKey)}</h1>
      <p className="text-muted-foreground">{t('states.comingSoon')}</p>
    </div>
  );
}
