import { useTranslation } from 'react-i18next';
import { ResourceList } from '@/features/resources/components/ResourceList';
import { supabase } from '@/lib/supabase';
import { SetupNotice } from '../layout/SetupNotice';

export function HomePage() {
  const { t } = useTranslation('booking');

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('home.title')}</h1>
        <p className="text-muted-foreground">{t('home.subtitle')}</p>
      </header>
      {supabase ? <ResourceList /> : <SetupNotice />}
    </div>
  );
}
