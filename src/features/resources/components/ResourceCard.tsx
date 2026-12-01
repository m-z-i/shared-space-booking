import { Dumbbell, Flame, Sofa, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { localizedText, type Resource, type ResourceCategory } from '../model';

const CATEGORY_ICON: Record<ResourceCategory, typeof Dumbbell> = {
  fitness: Dumbbell,
  space: Sofa,
  outdoor: Flame,
};

type Props = {
  resource: Resource;
};

export function ResourceCard({ resource }: Props) {
  const { t, i18n } = useTranslation('booking');
  const Icon = CATEGORY_ICON[resource.category];

  return (
    <Card className="flex-row items-center gap-4">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon aria-hidden className="size-6" />
      </span>
      <CardHeader className="min-w-0">
        <CardTitle className="truncate">{localizedText(resource.name, i18n.language)}</CardTitle>
        <CardDescription className="flex items-center gap-1">
          <Users aria-hidden className="size-4" />
          <span>
            {resource.booking_mode === 'shared'
              ? t('capacity', { count: resource.capacity })
              : t('bookingMode.exclusive')}
          </span>
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
