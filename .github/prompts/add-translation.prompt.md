---
description: 'Add or update translation keys in all 5 locales (hu, en, de, fr, es).'
argument-hint: 'namespace.key = English text (one per line)'
agent: agent
---

Add these translation keys: **${input:keys:namespace.key = English text}**

Follow the `i18n-translation` skill and [locale rules](../instructions/i18n.instructions.md):

- Add natural, idiomatic translations to `src/locales/{hu,en,de,fr,es}/<namespace>.json`.
- Use plural suffixes where counts are involved.
- Run `npm run i18n:check` and report the result.
