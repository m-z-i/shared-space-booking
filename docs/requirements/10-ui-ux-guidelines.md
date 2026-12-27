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

Availability colours: free = green (plain); every unavailable state has the same soft 45° diagonal
stripes in its own soft colour: partially booked = orange, booked = grey, cleaning = light blue,
maintenance = red; closed = pale grey (plain), own booking = solid teal rectangle (no rim or border). The day bar is 20 px high. "Free" green is separate from the teal brand colour. Reference values are in
the [sample page](../mockups/sample-page.html).

Every resource type has its own icon: bike, treadmill (footprints), elliptical (activity), gym
(dumbbell), relax room (sofa), sauna (thermometer-sun), BBQ (flame), pool (waves-ladder). A new type
falls back to its category icon: fitness (dumbbell), space (sofa), outdoor (flame).

## Breakpoints (Tailwind defaults)

`sm 640` · `md 768` · `lg 1024` · `xl 1280` · `2xl 1536`

## Screens

| Screen                                 | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Login                                  | Confirmed: [sample](../mockups/sign-in.html); provider buttons with logos, optional e-mail + password, name at first sign-in, "not on the list" message                                                                                                                                                                                                                                                                                                                                                                                                |
| Home / today                           | Confirmed: running or next booking, scrollable day picker covering the whole advance window (BR-005), all resources grouped by location with a day bar; [sample](../mockups/sample-page.html): "Book again" section between the running booking and the day picker, collapsed by default (like "Past 30 days"), with cards from the tenant's own frequent bookings (resource, time, guests, state on the selected day); tapping fills the booking form and says it was pre-filled, nothing is booked until confirmed (FR-BOOK-007)                     |
| Resource availability and booking form | Confirmed: own screen below 1024 px, side panel from 1024 px; [sample](../mockups/sample-page.html): switch "Start now" / "Pick a time"; "Start now" is preselected while the resource is open and has room now, asks only for duration (and guests), and when the period is not free names the busy time and offers the longest free duration (FR-BOOK-009)                                                                                                                                                                                           |
| Booking confirmation                   | Confirmed: [sample](../mockups/booking-confirmation.html); details, calendar export, link to my reservations                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| My reservations                        | Confirmed: [sample](../mockups/my-reservations.html); waitlist offer first, then upcoming, waitlist, past 30 days (collapsed by default); running cards have "Extend" (FR-BOOK-010, BR-023); upcoming cards have "Modify" (FR-BOOK-005), a dialog with day, start and end; "Save" stays disabled until the new period differs and is free, and the reason is shown; every card, at every width: details from the top-left (amenity icon before the name), actions stacked on the right, calendar icon button in the bottom-left corner (upcoming only) |
| Check-in / check-out                   | Confirmed: no own screen; the running booking's card on home and my reservations has "Check in" and "End early" (asks first), and "Extend" (FR-BOOK-010), a dialog listing +15/+30/… options; options that are not free or exceed the max duration are disabled with the reason; the home banner is compact: "Running now", resource and end time, one row of equal 44 px buttons (Check in · Extend · End); a status line appears only after check-in                                                                                                 |
| Profile & settings                     | Confirmed: [sample](../mockups/profile.html); theme = "follow device" toggle + dark mode toggle, changing dark mode turns "follow device" off                                                                                                                                                                                                                                                                                                                                                                                                          |
| Install popup (phones only)            | Confirmed: [sample](../mockups/sample-page.html) (preview on any device with `?install=android` or `?install=ios`); bottom sheet with app icon, "Add to home screen" and why (one tap, notifications); Android: "Not now" / "Install" opening the browser's dialog; iOS: numbered Share → "Add to Home Screen" → "Add" steps with the Share icon, and "Got it"; focus starts on "Not now" (FR-PWA-005, BR-025)                                                                                                                                         |
| Admin                                  | Confirmed: "Kezelés" menu item for admins; tabs [overview](../mockups/admin-overview.html), [reservations](../mockups/admin-reservations.html), [resources](../mockups/admin-resources.html) ("Terek"), [residents](../mockups/admin-residents.html), [settings + audit log](../mockups/admin-settings.html); tables become compact cards below 768 px                                                                                                                                                                                                 |
