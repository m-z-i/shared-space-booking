import { z } from 'zod';
import { SUPPORTED_LANGUAGES } from '@/i18n';
import { closesSortKey, daysInMonth } from './model';

// Kept apart from model.ts so zod loads only with the admin pages (NFR-PERF-002).
// Same rules as the `resources` check constraints (FR-RES-001, FR-RES-003, BR-002, BR-014, BR-020).
// Messages are i18n keys in the `admin` namespace.

const v = (key: string) => `resources.validation.${key}`;
const intIn = (min: number, max: number, key: string) =>
  z
    .string()
    .trim()
    .refine((s) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max, v(key));
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, v('time'));
const monthDay = z
  .object({ month: z.number().int().min(1).max(12), day: z.number().int().min(1) })
  .refine((d) => d.day <= daysInMonth(d.month), v('seasonDay'));
const perLanguage = (max: number) =>
  z.object(Object.fromEntries(SUPPORTED_LANGUAGES.map((lng) => [lng, z.string().trim().max(max, v('tooLong'))])));

export const resourceSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]{2,40}$/, v('key')),
    category: z.enum(['fitness', 'space', 'outdoor']),
    bookingMode: z.enum(['exclusive', 'shared', 'exclusive_or_shared']),
    capacity: z.string().trim(),
    names: perLanguage(80),
    descriptions: perLanguage(1000),
    minMinutes: intIn(5, 720, 'minutes'),
    maxMinutes: intIn(5, 720, 'minutes'),
    advanceDays: intIn(1, 365, 'advanceDays'),
    leadMinutes: intIn(0, 1440, 'leadMinutes'),
    active: z.boolean(),
    seasonOn: z.boolean(),
    seasonStart: monthDay,
    seasonEnd: monthDay,
    sameHours: z.boolean(),
    hours: z.array(z.object({ open: z.boolean(), opens: time, closes: time })).length(7),
  })
  .superRefine((values, ctx) => {
    if (!values.names.hu?.trim()) ctx.addIssue({ code: 'custom', path: ['names', 'hu'], message: v('nameHu') });

    // BR-014: exclusive = 1 place (fixed), shared ≥ 1 or unlimited, exclusive_or_shared ≥ 2.
    const capacity = values.capacity;
    if (
      values.bookingMode === 'shared' &&
      capacity !== '' &&
      !(/^\d+$/.test(capacity) && +capacity >= 1 && +capacity <= 1000)
    )
      ctx.addIssue({ code: 'custom', path: ['capacity'], message: v('capacityShared') });
    if (
      values.bookingMode === 'exclusive_or_shared' &&
      !(/^\d+$/.test(capacity) && +capacity >= 2 && +capacity <= 1000)
    )
      ctx.addIssue({ code: 'custom', path: ['capacity'], message: v('capacityBoth') });

    // BR-002: 5-minute steps, max ≥ min.
    for (const field of ['minMinutes', 'maxMinutes'] as const)
      if (Number(values[field]) % 5 !== 0) ctx.addIssue({ code: 'custom', path: [field], message: v('step') });
    if (Number(values.maxMinutes) < Number(values.minMinutes))
      ctx.addIssue({ code: 'custom', path: ['maxMinutes'], message: v('maxBelowMin') });

    // BR-004: closing after opening on open days; 00:00 closes at midnight.
    const days = values.sameHours ? values.hours.slice(0, 1) : values.hours;
    days.forEach((day, index) => {
      if (day.open && closesSortKey(day.closes) <= day.opens)
        ctx.addIssue({ code: 'custom', path: ['hours', index, 'closes'], message: v('closesBeforeOpens') });
    });
  });
