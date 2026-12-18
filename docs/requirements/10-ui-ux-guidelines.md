# 10 – UI/UX Guidelines

> **Layout:** the owner will describe the screen layout later. Until then this document defines
> principles and design tokens only. Add the layout under "Screens" when available.

## Principles

1. **Thumb-first:** primary actions in the lower half of the screen on mobile; bottom navigation on
   phones, side navigation ≥ 1024 px.
2. **Three taps to book:** resource → start time → confirm. Sensible defaults (today, next free
   start on the 5-minute grid, default duration); end time and guests are adjustable.
3. **Calm, modern, clean:** generous whitespace, soft shadows, rounded corners (radius 12–16 px),
   subtle motion (150–250 ms, disabled with `prefers-reduced-motion`).
4. **Clarity over decoration:** status uses icon + text + colour; never colour alone.
5. **Forgiving:** confirmations for destructive actions, undo for cancellation within 5 s where possible.
6. **Same app everywhere:** fluid layout from 320 px to 2560 px; no horizontal scrolling.
7. **Localized by default:** layouts tolerate 30 % longer strings (German/French).

## Design system

- Components: [shadcn/ui](https://ui.shadcn.com) (Radix primitives) + Tailwind CSS v4.
- Icons: lucide-react.
- Font: system font stack (no web-font download → performance, privacy).
- Tokens are CSS variables in `src/index.css` (`--background`, `--foreground`, `--primary`, …) with
  light/dark variants.

| Token           | Light       | Dark        | Use                             |
| --------------- | ----------- | ----------- | ------------------------------- |
| `--primary`     | emerald-700 | emerald-400 | Primary actions, "free" accents |
| `--accent`      | sky-500     | sky-400     | Highlights, selected period     |
| `--destructive` | rose-600    | rose-400    | Cancel, errors                  |
| `--warning`     | amber-500   | amber-400   | Partially booked, check-in due  |
| `--radius`      | 0.875rem    | 0.875rem    | Cards, dialogs                  |

Resource categories get an icon and a soft tint: fitness (dumbbell), space (sofa/sauna), outdoor (flame).

## Breakpoints (Tailwind defaults)

`sm 640` · `md 768` · `lg 1024` · `xl 1280` · `2xl 1536`

## Screens (to be provided by owner)

| Screen                                                                | Status |
| --------------------------------------------------------------------- | ------ |
| Login                                                                 | TBD    |
| Home / today                                                          | TBD    |
| Resource availability                                                 | TBD    |
| Booking confirmation                                                  | TBD    |
| My reservations                                                       | TBD    |
| Check-in / check-out                                                  | TBD    |
| Profile & settings                                                    | TBD    |
| Admin: dashboard, resources, whitelist, reservations, settings, audit | TBD    |
