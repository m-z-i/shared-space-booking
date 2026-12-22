import { describe, expect, it } from 'vitest';
import {
  EMPTY_FILTER,
  filterResidents,
  isLastActiveAdmin,
  parseResidentCsv,
  transferTargets,
  type Resident,
} from './model';

const resident = (over: Partial<Resident>): Resident => ({
  email: 'anna@example.com',
  apartmentCode: 'D12',
  label: null,
  note: null,
  role: 'tenant',
  active: true,
  userId: 'u-anna',
  fullName: 'Anna',
  ...over,
});

const list = [
  resident({}),
  resident({ email: 'new@example.com', apartmentCode: 'C15', userId: null, fullName: null, note: 'Moves in June' }),
  resident({ email: 'gone@example.com', apartmentCode: 'B22', active: false, userId: 'u-gone' }),
  resident({ email: 'boss@example.com', apartmentCode: null, role: 'admin', userId: 'u-boss', fullName: 'Boss' }),
];

describe('residents model', () => {
  it('[FR-WL-003] searches e-mail, apartment code, name and note, case-insensitively', () => {
    expect(filterResidents(list, { ...EMPTY_FILTER, query: 'c15' }).map((r) => r.email)).toEqual(['new@example.com']);
    expect(filterResidents(list, { ...EMPTY_FILTER, query: 'JUNE' }).map((r) => r.email)).toEqual(['new@example.com']);
    expect(filterResidents(list, { ...EMPTY_FILTER, query: 'boss' })).toHaveLength(1);
  });

  it('[FR-WL-003] filters by role, active state and first sign-in', () => {
    expect(filterResidents(list, { ...EMPTY_FILTER, role: 'admin' }).map((r) => r.email)).toEqual(['boss@example.com']);
    expect(filterResidents(list, { ...EMPTY_FILTER, state: 'inactive' }).map((r) => r.email)).toEqual([
      'gone@example.com',
    ]);
    expect(filterResidents(list, { ...EMPTY_FILTER, signedIn: 'no' }).map((r) => r.email)).toEqual(['new@example.com']);
  });

  it('[FR-WL-006] only other active residents who signed in can receive reservations', () => {
    expect(transferTargets(list, 'anna@example.com').map((r) => r.email)).toEqual(['boss@example.com']);
  });

  it('[FR-WL-004] recognises the last active admin', () => {
    expect(isLastActiveAdmin(list, 'boss@example.com')).toBe(true);
    expect(isLastActiveAdmin([...list, resident({ email: 'b2@example.com', role: 'admin' })], 'boss@example.com')).toBe(
      false,
    );
    expect(isLastActiveAdmin(list, 'anna@example.com')).toBe(false);
  });

  it('[FR-WL-002] previews new, duplicate and invalid CSV rows', () => {
    const rows = parseResidentCsv(
      [
        'email,apartment_code,label,role',
        'First@Example.com,a11,,tenant',
        'second@example.com,B205,2nd floor,',
        'anna@example.com,D12,,tenant',
        'first@example.com,A11,,tenant',
        'broken-address,C33,,tenant',
        'nocode@example.com,,,tenant',
        'boss2@example.com,,,admin',
        'odd@example.com,A12,,owner',
        '',
      ].join('\n'),
      new Set(['anna@example.com']),
    );

    expect(rows.map((r) => [r.line, r.email, r.status])).toEqual([
      [2, 'first@example.com', 'new'],
      [3, 'second@example.com', 'new'],
      [4, 'anna@example.com', 'duplicate'],
      [5, 'first@example.com', 'duplicate'],
      [6, 'broken-address', 'invalid'],
      [7, 'nocode@example.com', 'invalid'],
      [8, 'boss2@example.com', 'new'],
      [9, 'odd@example.com', 'invalid'],
    ]);
    expect(rows[0]).toMatchObject({ apartmentCode: 'A11', role: 'tenant' });
    expect(rows[1]).toMatchObject({ label: '2nd floor', role: 'tenant' });
    expect(rows[6]).toMatchObject({ role: 'admin', apartmentCode: null });
    expect(rows.flatMap((r) => (r.status === 'invalid' ? [r.problem] : []))).toEqual([
      'email',
      'apartmentCode',
      'role',
    ]);
  });
});
