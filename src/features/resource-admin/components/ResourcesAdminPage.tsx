import { Link } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, CircleSlash, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { ResourceIcon } from '@/features/resources/components/ResourceIcon';
import { capacityLabel, localizedText } from '@/features/resources/model';
import { rpcErrorKey } from '@/lib/rpc-errors';
import { reorderResources, useAdminResourcesQuery, useResourceAdminMutation } from '../api';
import { hoursSummary, moveInOrder } from '../model';

/** All resources, also inactive ones, with order controls (FR-RES-001, FR-RES-002). */
export function ResourcesAdminPage() {
  const { t, i18n } = useTranslation(['admin', 'booking', 'common', 'errors']);
  const resources = useAdminResourcesQuery();
  const reorder = useResourceAdminMutation(reorderResources);
  const list = resources.data ?? [];
  const ids = list.map((r) => r.id);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('admin:resources.title')}</h1>
        <Button asChild>
          <Link to="/admin/resources/$resourceId" params={{ resourceId: 'new' }}>
            <Plus aria-hidden />
            {t('admin:resources.new')}
          </Link>
        </Button>
      </div>

      {resources.isError ? <FormAlert>{t('common:states.error')}</FormAlert> : null}
      {reorder.isError ? <FormAlert>{t(rpcErrorKey(reorder.error))}</FormAlert> : null}
      {resources.isPending ? <p className="text-muted-foreground">{t('common:states.loading')}</p> : null}

      <ul className="flex flex-col gap-2">
        {list.map((resource, index) => {
          const name = localizedText(resource.name, i18n.language);
          const capacity = capacityLabel(resource);
          const hours = hoursSummary(resource.hours);
          return (
            <li key={resource.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
              <ResourceIcon category={resource.category} className="size-6 shrink-0 text-primary" />
              <div className="flex min-w-0 flex-1 flex-col">
                <Link
                  to="/admin/resources/$resourceId"
                  params={{ resourceId: resource.id }}
                  className="flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
                >
                  {name}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {[
                    t(`booking:${capacity.key}`, capacity.values),
                    resource.hours.length === 0
                      ? t('admin:resources.closedAllWeek')
                      : (hours ?? t('admin:resources.hoursVary')),
                    resource.season_start ? t('admin:resources.seasonal') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {resource.active ? null : (
                  <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                    <CircleSlash aria-hidden className="size-4" />
                    {t('admin:resources.inactive')}
                  </span>
                )}
              </div>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={index === 0 || reorder.isPending}
                  aria-label={t('admin:resources.moveUp', { name })}
                  onClick={() => reorder.mutate(moveInOrder(ids, resource.id, -1))}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={index === list.length - 1 || reorder.isPending}
                  aria-label={t('admin:resources.moveDown', { name })}
                  onClick={() => reorder.mutate(moveInOrder(ids, resource.id, 1))}
                >
                  <ArrowDown aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
