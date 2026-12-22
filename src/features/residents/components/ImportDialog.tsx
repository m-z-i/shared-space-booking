import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { TextareaField } from '@/components/ui/textarea-field';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { DuplicateEmailError, importResidents, useResidentMutation } from '../api';
import { parseResidentCsv, type Resident } from '../model';

type Props = { residents: readonly Resident[]; onClose: (added?: number) => void };

/** Paste CSV, preview new / duplicate / invalid rows, then add the new ones (FR-WL-002). */
export function ImportDialog({ residents, onClose }: Props) {
  const { t } = useTranslation(['admin', 'errors']);
  const [text, setText] = useState('');
  const rows = useMemo(() => parseResidentCsv(text, new Set(residents.map((r) => r.email))), [text, residents]);
  const counts = {
    fresh: rows.filter((r) => r.status === 'new').length,
    duplicate: rows.filter((r) => r.status === 'duplicate').length,
    invalid: rows.filter((r) => r.status === 'invalid').length,
  };
  const skipped = rows.filter((r) => r.status !== 'new');
  const save = useResidentMutation(importResidents);
  const saveError =
    save.error instanceof DuplicateEmailError
      ? t('errors:duplicateEmail')
      : save.error
        ? t(rpcErrorKey(save.error))
        : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{t('admin:residents.import.title')}</DialogTitle>
        <DialogDescription>{t('admin:residents.import.info')}</DialogDescription>
        <TextareaField
          label={t('admin:residents.import.label')}
          rows={6}
          spellCheck={false}
          className="font-mono text-sm"
          placeholder="anna@example.com,E23,,tenant"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {rows.length > 0 ? (
          <div role="status" className="flex flex-col gap-2 text-sm">
            <p className="font-medium">{t('admin:residents.import.summary', counts)}</p>
            {skipped.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {skipped.map((row) => (
                  <li key={row.line} className="text-muted-foreground">
                    {t('admin:residents.import.line', { line: row.line, email: row.email || '–' })}{' '}
                    {row.status === 'duplicate'
                      ? t('admin:residents.import.duplicate')
                      : t(`admin:residents.import.problems.${row.problem}`)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {saveError ? <FormAlert>{saveError}</FormAlert> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {t('admin:actions.cancel')}
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={counts.fresh === 0 || save.isPending}
            onClick={() => save.mutate(rows, { onSuccess: (added) => onClose(added) })}
          >
            {t('admin:residents.import.submit', { count: counts.fresh })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
