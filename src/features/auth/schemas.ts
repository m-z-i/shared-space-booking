import { z } from 'zod';

// Form schemas, kept apart from model.ts so zod loads only with the lazily loaded form pages
// (NFR-PERF-002).

export const PASSWORD_MIN_LENGTH = 10;

/** Validation messages are i18n keys in the `auth` namespace. */
const emailField = z.string().trim().toLowerCase().pipe(z.email('validation.email'));

export const emailSchema = z.object({ email: emailField });
export const signInSchema = z.object({ email: emailField, password: z.string().min(1, 'validation.required') });
export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'validation.code'),
});
export const passwordSchema = z.object({ password: z.string().min(PASSWORD_MIN_LENGTH, 'validation.passwordLength') });

/** Same rules as the `profiles` check constraints (FR-PROF-001). */
export const PHONE_PATTERN = /^\+?[0-9][0-9 ()/-]{5,24}$/;

export const welcomeSchema = z.object({
  fullName: z.string().trim().min(1, 'validation.fullName').max(80, 'validation.fullName'),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || PHONE_PATTERN.test(value), 'validation.phone'),
});

export type WelcomeValues = z.infer<typeof welcomeSchema>;
