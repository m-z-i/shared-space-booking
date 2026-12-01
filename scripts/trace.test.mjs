import { describe, expect, it } from 'vitest';
import { parseRequirements, referencedIds } from './trace.mjs';

describe('trace', () => {
  it('[NFR-MAINT-003] parses functional requirement headings with status and release', () => {
    const md = [
      '### FR-BOOK-002 – Create reservation',
      '| Status | Priority | Release |',
      '| ------ | -------- | ------- |',
      '| Approved | Must | MVP |',
    ].join('\n');
    expect(parseRequirements(md).get('FR-BOOK-002')).toEqual({ status: 'Approved', release: 'MVP' });
  });

  it('[NFR-MAINT-003] tolerates a blank line between heading and table (Prettier style)', () => {
    const md = '### FR-AUTH-001 – Login\n\n| Status | Priority | Release |\n| --- | --- | --- |\n| Draft | Must | v1 |';
    expect(parseRequirements(md).get('FR-AUTH-001')).toEqual({ status: 'Draft', release: 'v1' });
  });

  it('[NFR-MAINT-003] parses NFR and BR table rows', () => {
    const md = [
      '| NFR-SEC-001 | Security | OWASP | Must | Approved |',
      '| BR-006 | Max future bookings | N = 3 | Proposed |',
    ].join('\n');
    const reqs = parseRequirements(md);
    expect(reqs.get('NFR-SEC-001')?.status).toBe('Approved');
    expect(reqs.get('BR-006')?.status).toBe('Proposed');
  });

  it('[NFR-MAINT-003] finds requirement IDs in test sources', () => {
    expect([...referencedIds("it('[FR-BOOK-002] x'); -- [BR-014] y; NFR-SEC-002")]).toEqual([
      'FR-BOOK-002',
      'BR-014',
      'NFR-SEC-002',
    ]);
  });
});
