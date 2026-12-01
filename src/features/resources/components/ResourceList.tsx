import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useResourcesQuery } from '../api';
import { groupByCategory } from '../model';
import { ResourceCard } from './ResourceCard';

/** Amenities grouped by category. FR-BOOK-001 */
export function ResourceList() {
  const { t } = useTranslation(['booking', 'common']);
  const { data, isPending, isError, refetch } = useResourcesQuery();

  if (isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        {t('common:states.loading')}
      </p>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>{t('common:states.error')}</p>
        <Button variant="outline" onClick={() => void refetch()}>
          {t('common:actions.retry')}
        </Button>
      </div>
    );
  }

  const groups = groupByCategory(data);
  if (groups.length === 0) {
    return <p className="text-muted-foreground">{t('booking:resources.empty')}</p>;
  }

  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <section key={group.category} aria-labelledby={`category-${group.category}`}>
          <h2 id={`category-${group.category}`} className="mb-3 text-sm font-semibold text-muted-foreground uppercase">
            {t(`booking:category.${group.category}`)}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((resource) => (
              <li key={resource.id}>
                <ResourceCard resource={resource} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
