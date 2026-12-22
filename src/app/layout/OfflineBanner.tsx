import { useTranslation } from 'react-i18next';
import { useOnline } from '@/lib/use-online';

/** Banner shown while the device is offline; explains the disabled actions. FR-PWA-002 */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useOnline();

  if (online) return null;
  return (
    <div role="status" className="bg-warning px-4 py-2 text-center text-sm text-warning-foreground">
      {t('offline.banner')}
    </div>
  );
}
