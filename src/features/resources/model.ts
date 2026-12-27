import type { Json, Tables } from '@/lib/database.types';
import { DEFAULT_LANGUAGE } from '@/i18n';

export type Resource = Pick<
  Tables<'resources'>,
  | 'id'
  | 'key'
  | 'category'
  | 'booking_mode'
  | 'capacity'
  | 'name'
  | 'description'
  | 'min_minutes'
  | 'max_minutes'
  | 'advance_days'
  | 'lead_minutes'
  | 'season_start'
  | 'season_end'
  | 'sort_order'
>;

export type ResourceCategory = Resource['category'];

/** i18n key (booking namespace) + values describing how a resource is shared (BR-014). */
export function capacityLabel(resource: Pick<Resource, 'booking_mode' | 'capacity'>): {
  key: 'bookingMode.exclusive' | 'bookingMode.exclusiveOrShared' | 'capacity' | 'capacityUnlimited';
  values: Record<string, number>;
} {
  switch (resource.booking_mode) {
    case 'exclusive':
      return { key: 'bookingMode.exclusive', values: {} };
    case 'exclusive_or_shared':
      return { key: 'bookingMode.exclusiveOrShared', values: { places: resource.capacity ?? 0 } };
    case 'shared':
      return resource.capacity === null
        ? { key: 'capacityUnlimited', values: {} }
        : { key: 'capacity', values: { count: resource.capacity } };
  }
}

export const CATEGORY_ORDER: readonly ResourceCategory[] = ['fitness', 'space', 'outdoor'];

/**
 * Pick the text for `lng` from a `{ "hu": "...", "en": "..." }` JSON object.
 * Fallback order: requested language → hu (default) → en → first available → ''.
 */
export function localizedText(value: Json | undefined, lng: string): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const candidates = [lng, DEFAULT_LANGUAGE, 'en'];
  for (const key of candidates) {
    const text = value[key];
    if (typeof text === 'string' && text.trim()) return text;
  }
  const first = Object.values(value).find((v): v is string => typeof v === 'string' && v.trim() !== '');
  return first ?? '';
}

/** Group resources by category in a stable UI order, each group sorted by `sort_order`. */
export function groupByCategory(resources: readonly Resource[]) {
  return CATEGORY_ORDER.map((category) => ({
    category,
    items: resources.filter((r) => r.category === category).sort((a, b) => a.sort_order - b.sort_order),
  })).filter((group) => group.items.length > 0);
}

const TYPE_ICONS = ['bike', 'treadmill', 'elliptical', 'gym', 'relax', 'sauna', 'bbq', 'pool'] as const;
export type ResourceIconName = (typeof TYPE_ICONS)[number] | ResourceCategory;

/**
 * Icon for a resource: by the type part of its key (`bike-1` → bike, `relax-room` → relax), so every
 * resource type has its own icon; unknown keys fall back to the category icon.
 */
export function resourceIconName(resource: { key: string; category: ResourceCategory }): ResourceIconName {
  const type = resource.key.toLowerCase().split('-')[0];
  return TYPE_ICONS.find((name) => name === type) ?? resource.category;
}
