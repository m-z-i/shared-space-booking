# 10 – UI/UX Guidelines

> **Layout:** all screens are confirmed by the owner (OQ-011). Start with the
> [resident](../mockups/sample-page.html) and [admin](../mockups/admin-overview.html) sample pages.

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
8. **Minimal scrolling on phones:** a task that needs its own form opens as its own screen instead of
   being placed below a list, without the bottom navigation, so the main button stays visible.

## Branding

Confirmed by the owner (OQ-011).

| Item                         | Value                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| App name (hu, installed app) | Közösségi foglalás; home-screen label "Foglalás"                                                     |
| App name (en, de, fr, es)    | Translated per language (`appName` in `src/locales/`)                                                |
| Icon                         | White calendar with a check mark on a teal tile (`scripts/generate-icons.mjs`, `public/favicon.svg`) |
| Brand colour                 | Teal, see `--primary` below                                                                          |
| Hungarian wording            | The complex is called "lakópark", never "ház"                                                        |

## Design system

- Components: [shadcn/ui](https://ui.shadcn.com) (Radix primitives) + Tailwind CSS v4.
- Icons: lucide-react.
- Font: system font stack (no web-font download → performance, privacy).
- Tokens are CSS variables in `src/index.css` (`--background`, `--foreground`, `--primary`, …) with
  light/dark variants.

| Token           | Light              | Dark               | Use                            |
| --------------- | ------------------ | ------------------ | ------------------------------ |
| `--primary`     | teal-700 `#0f766e` | teal-400 `#2dd4bf` | Brand, primary actions         |
| `--accent`      | sky-500            | sky-400            | Highlights, selected period    |
| `--destructive` | rose-600           | rose-400           | Cancel, errors                 |
| `--warning`     | amber-500          | amber-400          | Partially booked, check-in due |
| `--radius`      | 0.875rem           | 0.875rem           | Cards, dialogs                 |

Availability colours: free = green, partially booked = amber, booked = hatched grey, cleaning = light
blue, closed = pale grey. "Free" green is separate from the teal brand colour. Reference values are in
the [sample page](../mockups/sample-page.html).

Resource categories get an icon and a soft tint: fitness (dumbbell), space (sofa/sauna), outdoor (flame).

## Breakpoints (Tailwind defaults)

`sm 640` · `md 768` · `lg 1024` · `xl 1280` · `2xl 1536`

## Screens

| Screen                                 | Status                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login                                  | Confirmed: [sample](../mockups/sign-in.html); provider buttons with logos, optional e-mail + password, name at first sign-in, "not on the list" message                                                                                                                                                                                                |
| Home / today                           | Confirmed: running or next booking, scrollable day picker covering the whole advance window (BR-005), all resources grouped by location with a day bar                                                                                                                                                                                                 |
| Resource availability and booking form | Confirmed: own screen below 1024 px, side panel from 1024 px                                                                                                                                                                                                                                                                                           |
| Booking confirmation                   | Confirmed: [sample](../mockups/booking-confirmation.html); details, calendar export, link to my reservations                                                                                                                                                                                                                                           |
| My reservations                        | Confirmed: [sample](../mockups/my-reservations.html); waitlist offer first, then upcoming, waitlist, past 30 days (collapsed by default)                                                                                                                                                                                                               |
| Check-in / check-out                   | Confirmed: no own screen; the running booking's card on home and my reservations has "Check in" and "End early" (asks first)                                                                                                                                                                                                                           |
| Profile & settings                     | Confirmed: [sample](../mockups/profile.html); theme = "follow device" toggle + dark mode toggle, changing dark mode turns "follow device" off                                                                                                                                                                                                          |
| Admin                                  | Confirmed: "Kezelés" menu item for admins; tabs [overview](../mockups/admin-overview.html), [reservations](../mockups/admin-reservations.html), [resources](../mockups/admin-resources.html) ("Terek"), [residents](../mockups/admin-residents.html), [settings + audit log](../mockups/admin-settings.html); tables become compact cards below 768 px |
