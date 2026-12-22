---
description: 'React/TypeScript frontend conventions: components, hooks, TanStack Query, forms, Tailwind/shadcn, accessibility, responsive design. Use when editing files in src/.'
applyTo: 'src/**/*.{ts,tsx}'
---

# Frontend conventions

## Structure

- Feature code lives in `src/features/<feature>/`:
  - `api.ts` – query keys + TanStack Query hooks (`useXxxQuery`, `useXxxMutation`) wrapping Supabase calls.
  - `model.ts` – pure functions and zod schemas (unit-tested, no React, no I/O).
  - `components/*.tsx` – presentational components.
  - `*.test.ts(x)` next to the code.
- Shared UI primitives: `src/components/ui/` (shadcn/ui). Compose them; do not re-implement buttons, dialogs, etc.
- Use `@/` imports. No relative imports climbing more than one level (`../../`).

## React

- Function components + hooks only. Props typed with `type Props = {…}`.
- No `any`; prefer `unknown` + zod parsing at boundaries (RPC results, URL params, storage).
- Server state → TanStack Query. Local UI state → `useState`/`useReducer`. No global store unless an ADR says so.
- Never call `supabase` inside a component – go through the feature's `api.ts`.
- Mutations invalidate the relevant query keys; show optimistic UI only where rollback is trivial.
- Map RPC errors (`error.code` `SSB01…`) to `t('errors.<code>')`; unknown errors → `errors.generic`.

## Forms

- `react-hook-form` + `zodResolver`; schema in `model.ts`; error messages are i18n keys.

## Styling & UI

- Tailwind utility classes; design tokens from `src/index.css` (`bg-background`, `text-primary`, …). No hex colours in components.
- Mobile-first: base styles for 360 px, then `sm:`/`md:`/`lg:`. Verify 360 px and 1280 px.
- Use `cn()` from `@/lib/utils` for conditional classes.
- Icons: `lucide-react`, decorative icons get `aria-hidden`.

## Accessibility (NFR-A11Y-*)

- Semantic elements (`button`, `nav`, `main`, headings in order). Every input has a label.
- Touch targets ≥ 44×44 px (`min-h-11 min-w-11`).
- Status = icon + text + colour. Respect `motion-safe:`/`motion-reduce:`.
- Dialogs/sheets from shadcn (focus trap built in). Return focus after close.

## i18n

- Every user-visible string via `useTranslation()` → `t('namespace:key')`. Includes `aria-label`, `title`, `alt`, toasts.
- Add keys to **all** locales in `src/locales/{hu,en,de,fr,es}/`; run `npm run i18n:check`.
- Dates/times: `formatDateTime()` helpers from `@/lib/datetime` (complex timezone from settings, default Europe/Budapest), never `toLocaleString()` ad hoc.

## Security

- Never use `dangerouslySetInnerHTML`. Never put tokens in `localStorage` manually (supabase-js handles session).
- Never log PII or coordinates.
