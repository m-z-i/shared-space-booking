---
description: 'Rules for editing requirement documents and ADRs: ID scheme, statuses, acceptance criteria, immutability. Use when editing files under docs/.'
applyTo: 'docs/**/*.md'
---

# Requirements & ADR documents

- Follow the ID scheme and status values in `docs/requirements/README.md`. **Never renumber or reuse IDs.**
- New functional requirement → `docs/templates/requirement-template.md`; acceptance criteria in Given/When/Then and testable.
- Business-rule values belong in `06-business-rules.md` only; other docs reference `BR-NNN`.
- Values not confirmed by the owner are marked `Proposed` and listed in `14-open-questions.md`.
- Accepted ADRs are immutable; to change a decision write a new ADR with "Supersedes ADR-NNNN" and set the old one to "Superseded by …". Update the index in `docs/adr/0001-…`.
- Keep the roadmap (`15-roadmap.md`) consistent with requirement `Release` fields.
- Mermaid diagrams: avoid edge labels that overlap; keep diagrams small.
- Write in English; concise, tables over prose.
