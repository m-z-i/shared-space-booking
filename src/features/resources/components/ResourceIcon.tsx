import {
  Activity,
  Bike,
  Dumbbell,
  Flame,
  Footprints,
  Sofa,
  ThermometerSun,
  WavesLadder,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { resourceIconName, type ResourceCategory, type ResourceIconName } from '../model';

const ICONS: Record<ResourceIconName, LucideIcon> = {
  bike: Bike,
  treadmill: Footprints,
  elliptical: Activity,
  gym: Dumbbell,
  relax: Sofa,
  sauna: ThermometerSun,
  bbq: Flame,
  pool: WavesLadder,
  fitness: Dumbbell,
  space: Sofa,
  outdoor: Flame,
};

type Props = LucideProps & { resource: { key: string; category: ResourceCategory } };

/** Decorative icon per resource type, falling back to the category icon (10-ui-ux-guidelines). */
export function ResourceIcon({ resource, ...props }: Props) {
  const Icon = ICONS[resourceIconName(resource)];
  return <Icon aria-hidden {...props} />;
}
