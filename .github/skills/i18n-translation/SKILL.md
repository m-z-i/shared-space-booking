---
name: i18n-translation
description: 'Add, rename or translate i18next keys consistently across hu, en, de, fr, es locale files, with plurals, interpolation and the i18n check script. Use when adding UI text, error messages, notification texts or fixing missing translations.'
---

# i18n translation workflow

## Files

`src/locales/<lng>/<namespace>.json` for `lng ∈ {hu, en, de, fr, es}`; namespaces registered in `src/i18n/index.ts`.

## Procedure

1. Choose a namespace registered in `NAMESPACES` in `src/i18n/index.ts` (currently `common`, `auth`, `booking`, `errors`).
   A new namespace needs: files in all 5 locales, an entry in `NAMESPACES` and in the `CustomTypeOptions` resources type.
2. Add the key to **all five** files in the same position (keep keys sorted alphabetically within objects).
3. Translate naturally (see tone rules in `.github/instructions/i18n.instructions.md`); keep placeholders `{{x}}` identical.
4. Plurals: `key_one` / `key_other` (Hungarian also uses `_one`/`_other`; i18next handles CLDR rules).
5. Use in code: `const { t } = useTranslation('booking'); t('confirm.title')`.
6. Run `npm run i18n:check` – fails on missing/extra keys or mismatched placeholders.

## Renaming keys

Search usages (`t('old.key'`, `i18nKey="old.key"`) and rename in all locales in the same change.

## Server-side texts

E-mail and push texts are rendered in Edge Functions from `supabase/functions/_shared/i18n/<lng>/notifications.json`
(kept in sync manually; the check script also validates these files).
