import { TableScroll } from '@/components/ui/table-scroll';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { useAdminResourcesQuery } from '@/features/resource-admin/api';
import { useResidentsQuery } from '@/features/residents/api';
import { localizedText } from '@/features/resources/model';
import { formatDateTime } from '@/lib/datetime';
import { useAuditLogQuery } from '../api';
import { auditKind, auditSubject, changedFields, type AuditEntry } from '../model';

const PAGE = 50;

/** Read-only change log, newest first, kept 12 months (FR-ADM-004). */
export function AuditLog() {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const lng = i18n.language;
  const [limit, setLimit] = useState(PAGE);
  const log = useAuditLogQuery(limit);
  const residents = useResidentsQuery();
  const resources = useAdminResourcesQuery();
  const entries = log.data ?? [];

  const actor = (id: string | null) =>
    id === null
      ? t('admin:audit.system')
      : (residents.data?.find((r) => r.userId === id)?.email ?? t('admin:audit.unknownUser'));
  const resourceName = (id: string | undefined) =>
    id ? localizedText(resources.data?.find((r) => r.id === id)?.name, lng) || id : undefined;

  const detail = (entry: AuditEntry) => {
    const subject = auditSubject(entry);
    const changes = entry.action === 'update' ? changedFields(entry) : [];
    return [
      subject.email,
      resourceName(subject.resourceId),
      subject.reason,
      ...changes.map((c) =>
        t('admin:audit.change', {
          field: t(`admin:audit.fields.${c.field}`, { defaultValue: c.field }),
          before: c.before,
          after: c.after,
        }),
      ),
    ]
      .filter(Boolean)
      .join(' · ');
  };

  return (
    <section aria-labelledby="audit-title" className="flex flex-col gap-3">
      <div>
        <h2 id="audit-title" className="text-xl font-semibold">
          {t('admin:audit.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('admin:audit.info')}</p>
      </div>
      {log.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      <TableScroll>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('admin:audit.title')}</caption>
          <thead className="border-b text-muted-foreground">
            <tr>
              {(['when', 'who', 'what', 'detail'] as const).map((column) => (
                <th key={column} scope="col" className="p-3 font-medium">
                  {t(`admin:audit.columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const kind = auditKind(entry);
              return (
                <tr key={entry.id} className="border-b align-top last:border-0">
                  <td className="p-3 whitespace-nowrap">{formatDateTime(entry.createdAt, lng)}</td>
                  <td className="p-3 break-all">{actor(entry.actorId)}</td>
                  <th scope="row" className="p-3 font-medium">
                    {kind === 'other'
                      ? t('admin:audit.kinds.other', { entity: entry.entity, action: entry.action })
                      : t(`admin:audit.kinds.${kind}`)}
                  </th>
                  <td className="p-3 break-words">{detail(entry)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {log.isSuccess && entries.length === 0 ? (
          <p className="p-4 text-muted-foreground">{t('admin:audit.empty')}</p>
        ) : null}
      </TableScroll>
      {entries.length === limit ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={log.isFetching}
          onClick={() => setLimit((n) => n + PAGE)}
        >
          {t('admin:audit.more')}
        </Button>
      ) : null}
    </section>
  );
}
