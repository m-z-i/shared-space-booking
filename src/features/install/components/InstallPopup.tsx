import { Share } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { installPromptEvent, recordDismissal, recordInstalled } from '../install-state';
import type { InstallKind } from '../model';

/**
 * "Add to home screen" bottom sheet on phones (FR-PWA-005, mockup sample-page). Android opens the
 * browser's install dialog; iPhone shows the Share → Add to Home Screen → Add steps.
 * Closing in any way counts as a dismissal (BR-025), unless it was opened from the profile page,
 * which passes its own `onClose`.
 */
export function InstallPopup({ kind, onClose = recordDismissal }: { kind: InstallKind; onClose?: () => void }) {
  const { t } = useTranslation();
  const notNow = useRef<HTMLButtonElement>(null);

  const install = async () => {
    const event = installPromptEvent();
    if (!event) {
      onClose();
      return;
    }
    await event.prompt();
    const { outcome } = await event.userChoice;
    if (outcome === 'accepted') recordInstalled();
    else onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          notNow.current?.focus();
        }}
      >
        <div className="flex items-center gap-4">
          <img src="/icons/icon-192.png" alt="" width={52} height={52} className="size-13 shrink-0 rounded-xl" />
          <div className="flex flex-col gap-1">
            <DialogTitle>{t('install.title')}</DialogTitle>
            <DialogDescription>{t('install.why')}</DialogDescription>
          </div>
        </div>
        {kind === 'ios' ? (
          <ol className="flex list-decimal flex-col gap-2 pl-6 text-sm">
            <li>
              {t('install.ios.step1.before')}{' '}
              <Share aria-hidden className="inline size-4 align-text-bottom text-primary" />{' '}
              <b>{t('install.ios.step1.button')}</b> {t('install.ios.step1.after')}
            </li>
            <li>
              {t('install.ios.step2.before')} <b>{t('install.ios.step2.button')}</b> {t('install.ios.step2.after')}
            </li>
            <li>
              {t('install.ios.step3.before')} <b>{t('install.ios.step3.button')}</b> {t('install.ios.step3.after')}
            </li>
          </ol>
        ) : null}
        <DialogFooter>
          <Button ref={notNow} type="button" variant="outline" onClick={() => onClose()}>
            {t('install.notNow')}
          </Button>
          {kind === 'ios' ? (
            <Button type="button" onClick={() => onClose()}>
              {t('install.gotIt')}
            </Button>
          ) : (
            <Button type="button" onClick={() => void install()}>
              {t('install.install')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
