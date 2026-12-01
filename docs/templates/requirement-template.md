# Requirement template

Copy the block below into the matching file in `docs/requirements/04-functional/` (or the NFR table)
and assign the next free ID. Do not renumber existing IDs.

```markdown
### FR-<AREA>-NNN – <Short title>

| Status | Priority          | Release      |
| ------ | ----------------- | ------------ |
| Draft  | Must/Should/Could | MVP/v1/Later |

<One or two sentences: who needs what, and why.>

**Acceptance criteria**

- Given <context>, when <action>, then <observable outcome>.
- Given …

**Notes / links:** BR-…, ADR-…, OQ-…
```

Checklist:

- [ ] ID is unique and in the right area
- [ ] Acceptance criteria are testable (an automated test can reference the ID)
- [ ] Business-rule values live in `06-business-rules.md`, not inline
- [ ] Open points added to `14-open-questions.md`
- [ ] Roadmap updated if the release changes
