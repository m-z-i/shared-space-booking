import { z } from 'zod';
import { isValidTimezone } from '@/lib/datetime';

// Kept apart from model.ts so zod loads only with the admin pages (NFR-PERF-002).
// Same limits as the `settings` check constraints (FR-ADM-003). Messages: `admin` namespace keys.

const intIn = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((s) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max, 'settings.validation.range')
    .transform(Number);

export const settingsSchema = z.object({
  max_future_bookings: intIn(1, 50),
  max_per_resource_per_day: intIn(1, 20),
  waitlist_offer_minutes: intIn(5, 240),
  email_daily_budget: intIn(0, 10000),
  email_password_enabled: z.boolean(),
  whitelist_enabled: z.boolean(),
  timezone: z.string().refine(isValidTimezone, 'settings.validation.timezone'),
});

export type SettingsValues = z.input<typeof settingsSchema>;
export type SettingsOutput = z.output<typeof settingsSchema>;

/** min/max per field for the "between {{min}} and {{max}}" message. */
export const SETTINGS_LIMITS = {
  max_future_bookings: [1, 50],
  max_per_resource_per_day: [1, 20],
  waitlist_offer_minutes: [5, 240],
  email_daily_budget: [0, 10000],
} as const;
