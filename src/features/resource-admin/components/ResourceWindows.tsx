import { Plus, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { SelectField } from '@/components/ui/select-field';
import { SwitchRow } from '@/components/ui/switch-row';
import { TextField } from '@/components/ui/text-field';
import { formatPeriod, formatWeekday } from '@/lib/datetime';
import { rpcErrorKey } from '@/lib/rpc-errors';
import {
  addCleaningWindow,
  addMaintenanceWindow,
  cancelReservations,
  deleteCleaningWindow,
  deleteMaintenanceWindow,
  useResourceAdminMutation,
} from '../api';
import {
  fromLocalInput,
  hitByCleaning,
  overlaps,
  WEEKDAYS,
  type CleaningWindow,
  type MaintenanceWindow,
  type UpcomingReservation,
} from '../model';

const hhmm = (value: string) => value.slice(0, 5);

/** Reservations a new window collides with, and whether to cancel them (FR-RES-004, FR-RES-006). */
function Affected({
  reservations,
  cancel,
  onCancelChange,
}: {
  reservations: readonly UpcomingReservation[];
  cancel: boolean;
  onCancelChange: (value: boolean) => void;
}) {
  const { t, i18n } = useTranslation(['admin', 'errors']);
  if (reservations.length === 0) return <p className="text-sm text-muted-foreground">{t('windows.noneAffected')}</p>;
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3">
      <p className="font-medium">{t('windows.affected', { count: reservations.length })}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {reservations.map((r) => (
          <li key={r.id}>
            {formatPeriod(r.start, r.end, i18n.language)}
            {r.ownerName || r.ownerEmail ? ` – ${r.ownerName ?? r.ownerEmail}` : ''}
          </li>
        ))}
      </ul>
      <SwitchRow
        label={t('windows.cancelAffected')}
        hint={t('windows.cancelAffectedHint')}
        checked={cancel}
        onCheckedChange={onCancelChange}
      />
    </div>
  );
}

type SectionProps<W> = { resourceId: string; windows: readonly W[]; upcoming: readonly UpcomingReservation[] };

/** Weekly cleaning windows (FR-RES-006). */
export function CleaningSection({ resourceId, windows, upcoming }: SectionProps<CleaningWindow>) {
  const { t, i18n } = useTranslation(['admin', 'errors']);
  const [adding, setAdding] = useState(false);
  const remove = useResourceAdminMutation(deleteCleaningWindow);

  return (
    <Card>
      <section aria-labelledby="cleaning-title" className="flex flex-col gap-3">
        <h2 id="cleaning-title" className="text-lg font-semibold">
          {t('windows.cleaningTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('windows.cleaningInfo')}</p>
        {windows.length === 0 ? <p>{t('windows.noCleaning')}</p> : null}
        <ul className="flex flex-col gap-1">
          {windows.map((w) => {
            const text = `${formatWeekday(w.iso_weekday, i18n.language)} ${hhmm(w.starts_at)}–${hhmm(w.ends_at)}`;
            return (
              <li key={w.id} className="flex items-center justify-between gap-3">
                <span>{text}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={remove.isPending}
                  aria-label={t('windows.removeCleaning', { window: text })}
                  onClick={() => remove.mutate(w.id)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
        {remove.isError ? <FormAlert>{t(rpcErrorKey(remove.error))}</FormAlert> : null}
        <Button type="button" variant="outline" className="self-start" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t('windows.addCleaning')}
        </Button>
      </section>
      {adding ? <CleaningDialog resourceId={resourceId} upcoming={upcoming} onClose={() => setAdding(false)} /> : null}
    </Card>
  );
}

function CleaningDialog({
  resourceId,
  upcoming,
  onClose,
}: {
  resourceId: string;
  upcoming: readonly UpcomingReservation[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(['admin', 'errors']);
  const [weekday, setWeekday] = useState(1);
  const [starts, setStarts] = useState('08:00');
  const [ends, setEnds] = useState('09:00');
  const [cancel, setCancel] = useState(true);
  const valid = /^\d{2}:\d{2}$/.test(starts) && /^\d{2}:\d{2}$/.test(ends) && ends > starts;
  const window = { iso_weekday: weekday, starts_at: starts, ends_at: ends };
  const affected = valid ? hitByCleaning(upcoming, window) : [];
  const save = useResourceAdminMutation(async () => {
    await addCleaningWindow({ resource_id: resourceId, ...window });
    if (cancel)
      await cancelReservations(
        affected.map((r) => r.id),
        'cleaning',
      );
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (valid) save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{t('admin:windows.addCleaning')}</DialogTitle>
        <DialogDescription>{t('admin:windows.cleaningRepeats')}</DialogDescription>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <SelectField
            label={t('admin:windows.weekday')}
            value={weekday}
            onChange={(event) => setWeekday(Number(event.target.value))}
          >
            {WEEKDAYS.map((d) => (
              <option key={d} value={d}>
                {formatWeekday(d, i18n.language)}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label={t('admin:windows.starts')}
              type="time"
              step={300}
              value={starts}
              onChange={(event) => setStarts(event.target.value)}
            />
            <TextField
              label={t('admin:windows.ends')}
              type="time"
              step={300}
              value={ends}
              error={valid ? undefined : t('admin:windows.endBeforeStart')}
              onChange={(event) => setEnds(event.target.value)}
            />
          </div>
          {valid ? <Affected reservations={affected} cancel={cancel} onCancelChange={setCancel} /> : null}
          {save.isError ? <FormAlert>{t(rpcErrorKey(save.error))}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('admin:actions.cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={!valid || save.isPending}>
              {t('admin:actions.add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Planned maintenance with optional reason shown to residents (FR-RES-004). */
export function MaintenanceSection({ resourceId, windows, upcoming }: SectionProps<MaintenanceWindow>) {
  const { t, i18n } = useTranslation(['admin', 'errors']);
  const [adding, setAdding] = useState(false);
  const remove = useResourceAdminMutation(deleteMaintenanceWindow);

  return (
    <Card>
      <section aria-labelledby="maintenance-title" className="flex flex-col gap-3">
        <h2 id="maintenance-title" className="text-lg font-semibold">
          {t('windows.maintenanceTitle')}
        </h2>
        {windows.length === 0 ? <p>{t('windows.noMaintenance')}</p> : null}
        <ul className="flex flex-col gap-1">
          {windows.map((w) => {
            const text = formatPeriod(w.start, w.end, i18n.language);
            return (
              <li key={w.id} className="flex items-center justify-between gap-3">
                <span>
                  {text}
                  {w.reason ? <span className="block text-sm text-muted-foreground">{w.reason}</span> : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={remove.isPending}
                  aria-label={t('windows.removeMaintenance', { window: text })}
                  onClick={() => remove.mutate(w.id)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
        {remove.isError ? <FormAlert>{t(rpcErrorKey(remove.error))}</FormAlert> : null}
        <Button type="button" variant="outline" className="self-start" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t('windows.addMaintenance')}
        </Button>
      </section>
      {adding ? (
        <MaintenanceDialog resourceId={resourceId} upcoming={upcoming} onClose={() => setAdding(false)} />
      ) : null}
    </Card>
  );
}

function MaintenanceDialog({
  resourceId,
  upcoming,
  onClose,
}: {
  resourceId: string;
  upcoming: readonly UpcomingReservation[];
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'errors']);
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [reason, setReason] = useState('');
  const [cancel, setCancel] = useState(true);
  const [tried, setTried] = useState(false);
  const start = fromLocalInput(starts);
  const end = fromLocalInput(ends);
  const period = start && end && end > start ? { start, end } : null;
  const affected = period ? upcoming.filter((r) => overlaps(r, period)) : [];
  const save = useResourceAdminMutation(async () => {
    if (!period) return;
    await addMaintenanceWindow({ resource_id: resourceId, ...period, reason });
    if (cancel)
      await cancelReservations(
        affected.map((r) => r.id),
        reason.trim() || 'maintenance',
      );
  });

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    setTried(true);
    if (period) save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{t('admin:windows.addMaintenance')}</DialogTitle>
        <DialogDescription>{t('admin:windows.maintenanceInfo')}</DialogDescription>
        <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
          <TextField
            label={t('admin:windows.starts')}
            type="datetime-local"
            step={300}
            value={starts}
            error={tried && !start ? t('admin:windows.required') : undefined}
            onChange={(event) => setStarts(event.target.value)}
          />
          <TextField
            label={t('admin:windows.ends')}
            type="datetime-local"
            step={300}
            value={ends}
            error={tried && !period ? t('admin:windows.endBeforeStart') : undefined}
            onChange={(event) => setEnds(event.target.value)}
          />
          <TextField
            label={t('admin:windows.reason')}
            hint={t('admin:windows.reasonHint')}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {period ? <Affected reservations={affected} cancel={cancel} onCancelChange={setCancel} /> : null}
          {save.isError ? <FormAlert>{t(rpcErrorKey(save.error))}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('admin:actions.cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={save.isPending}>
              {t('admin:actions.add')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
