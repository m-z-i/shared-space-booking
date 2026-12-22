import { Dumbbell, Flame, Sofa, type LucideProps } from 'lucide-react';
import type { ResourceCategory } from '../model';

const CATEGORY_ICON = { fitness: Dumbbell, space: Sofa, outdoor: Flame } as const;

type Props = LucideProps & { category: ResourceCategory };

/** Decorative category icon (10-ui-ux-guidelines: fitness dumbbell, space sofa, outdoor flame). */
export function ResourceIcon({ category, ...props }: Props) {
  const Icon = CATEGORY_ICON[category];
  return <Icon aria-hidden {...props} />;
}
