import { Bell } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';

type Props = { onTurnOn: () => void; onNotNow: () => void };

/**
 * One-time prompt on the first launch of the installed app (FR-NOTIF-005). "Turn on" is the
 * user's tap that the browser needs before it asks for permission; closing in any way is "Not now".
 */
export function PushOptInDialog({ onTurnOn, onNotNow }: Props) {
  const { t } = useTranslation();
  const notNow = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onNotNow()}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          notNow.current?.focus();
        }}
      >
        <div className="flex items-center gap-4">
          <Bell aria-hidden className="size-8 shrink-0 text-primary" />
          <div className="flex flex-col gap-1">
            <DialogTitle>{t('pushPrompt.title')}</DialogTitle>
            <DialogDescription>{t('pushPrompt.why')}</DialogDescription>
          </div>
        </div>
        <DialogFooter>
          <Button ref={notNow} type="button" variant="outline" onClick={onNotNow}>
            {t('pushPrompt.notNow')}
          </Button>
          <Button type="button" onClick={onTurnOn}>
            {t('pushPrompt.turnOn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
