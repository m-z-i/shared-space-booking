import { z } from 'zod';
import { APARTMENT_CODE_PATTERN, EMAIL_PATTERN, LABEL_MAX, NOTE_MAX } from './model';

// Kept apart from model.ts so zod loads only with the admin pages (NFR-PERF-002).

/** Messages are i18n keys in the `admin` namespace. Same rules as `allowed_emails` (FR-WL-001). */
export const residentSchema = z
  .object({
    email: z.string().trim().toLowerCase().regex(EMAIL_PATTERN, 'residents.validation.email'),
    role: z.enum(['tenant', 'admin']),
    apartmentCode: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === '' || APARTMENT_CODE_PATTERN.test(v), 'residents.validation.apartmentCode'),
    label: z.string().trim().max(LABEL_MAX, 'residents.validation.label'),
    note: z.string().trim().max(NOTE_MAX, 'residents.validation.note'),
    active: z.boolean(),
  })
  .refine((v) => v.role === 'admin' || v.apartmentCode !== '', {
    path: ['apartmentCode'],
    error: 'residents.validation.apartmentCodeRequired',
  });

export type ResidentValues = z.input<typeof residentSchema>;
export type ResidentOutput = z.output<typeof residentSchema>;
