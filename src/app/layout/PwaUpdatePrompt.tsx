import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

/** "New version available" prompt instead of silently mixing versions. FR-PWA-003 */
export function PwaUpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-lg lg:bottom-3"
    >
      <span className="text-sm">{t('pwa.updateAvailable')}</span>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => setNeedRefresh(false)}>
          {t('actions.close')}
        </Button>
        <Button size="sm" onClick={() => void updateServiceWorker(true)}>
          {t('actions.reload')}
        </Button>
      </div>
    </div>
  );
}
