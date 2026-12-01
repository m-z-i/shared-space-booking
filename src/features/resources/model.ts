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
  | 'slot_minutes'
  | 'min_minutes'
  | 'max_minutes'
  | 'advance_days'
  | 'requires_checkin'
  | 'sort_order'
>;

export type ResourceCategory = Resource['category'];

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
