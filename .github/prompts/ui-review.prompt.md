---
description: 'Visual and accessibility review of a page at phone, tablet and desktop sizes.'
argument-hint: 'Route, e.g. /book/sauna'
agent: ux-reviewer
---

Review the UI of route **${input:route:/}** on the local dev server (`npm run dev`).

Check against [UI/UX guidelines](../../docs/requirements/10-ui-ux-guidelines.md) at 360×780, 768×1024 and
1280×800, light and dark theme, Hungarian and German (longest strings). Include keyboard navigation and
an axe scan. Return a findings table with screenshots.
