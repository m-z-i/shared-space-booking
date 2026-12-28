import { Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { OfflineBanner } from './OfflineBanner';
import { PwaUpdatePrompt } from './PwaUpdatePrompt';
import { useNotificationClickRefresh } from './use-notification-click-refresh';
import { useSignOutRedirect } from './use-sign-out-redirect';

/**
 * Shared by every page: skip link, offline banner, PWA prompts, the sign-out redirect and the
 * refresh after a tapped notification.
 */
export function RootFrame() {
  const { t } = useTranslation();
  useSignOutRedirect();
  useNotificationClickRefresh();

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:p-3"
      >
        {t('skipToContent')}
      </a>
      <OfflineBanner />
      <Outlet />
      <PwaUpdatePrompt />
    </div>
  );
}
