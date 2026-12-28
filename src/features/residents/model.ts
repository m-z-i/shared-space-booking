// Residents list (whitelist) for admins: filtering and CSV import preview (FR-WL-001…003).

export type ResidentRole = 'tenant' | 'admin';

export type Resident = {
  email: string;
  apartmentCode: string | null;
  label: string | null;
  note: string | null;
  role: ResidentRole;
  active: boolean;
  /** Profile id once the person has signed in at least once. */
  userId: string | null;
  fullName: string | null;
};

/** A signed-up account without a whitelist entry (FR-WL-008). */
export type UnlistedAccount = { userId: string; email: string; fullName: string | null };

/** Same rules as the `allowed_emails` check constraints. */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const APARTMENT_CODE_PATTERN = /^[A-Z][0-9]{2,4}$/;
export const LABEL_MAX = 120;
export const NOTE_MAX = 500;

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

export type ResidentFilter = {
  query: string;
  role: ResidentRole | 'all';
  state: 'all' | 'active' | 'inactive';
  signedIn: 'all' | 'yes' | 'no';
};

export const EMPTY_FILTER: ResidentFilter = { query: '', role: 'all', state: 'all', signedIn: 'all' };

/** Search by e-mail, apartment code, label or note; filter by role, state and first sign-in (FR-WL-003). */
export function filterResidents(list: readonly Resident[], filter: ResidentFilter): Resident[] {
  const query = filter.query.trim().toLowerCase();
  return list.filter(
    (r) =>
      (filter.role === 'all' || r.role === filter.role) &&
      (filter.state === 'all' || r.active === (filter.state === 'active')) &&
      (filter.signedIn === 'all' || (r.userId !== null) === (filter.signedIn === 'yes')) &&
      (!query || [r.email, r.apartmentCode, r.label, r.note, r.fullName].some((v) => v?.toLowerCase().includes(query))),
  );
}

/** Active, signed-in residents other than `email`: possible new owners of transferred reservations (OQ-018). */
export function transferTargets(list: readonly Resident[], email: string): Resident[] {
  return list
    .filter((r) => r.active && r.userId !== null && r.email !== email)
    .sort(
      (a, b) =>
        // By apartment code, entries without one (e.g. the committee) last.
        Number(a.apartmentCode === null) - Number(b.apartmentCode === null) ||
        (a.apartmentCode ?? '').localeCompare(b.apartmentCode ?? '') ||
        a.email.localeCompare(b.email),
    );
}

/** True when `email` is the only active admin, so their role and access cannot change (FR-WL-004). */
export function isLastActiveAdmin(list: readonly Resident[], email: string): boolean {
  const admins = list.filter((r) => r.role === 'admin' && r.active);
  return admins.length === 1 && admins[0]?.email === email;
}

export type ImportProblem = 'email' | 'apartmentCode' | 'role' | 'label';

export type ImportRow = {
  line: number;
  email: string;
  apartmentCode: string | null;
  label: string | null;
  role: ResidentRole;
} & ({ status: 'new' } | { status: 'duplicate' } | { status: 'invalid'; problem: ImportProblem });

/**
 * Parse pasted CSV `email,apartment_code,label,role` (FR-WL-002). Empty lines and a header line are
 * skipped; e-mails already on the list or repeated in the paste are duplicates (case-insensitive).
 */
export function parseResidentCsv(text: string, existing: ReadonlySet<string>): ImportRow[] {
  const seen = new Set(existing);
  const rows: ImportRow[] = [];
  text.split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return;
    const [emailRaw = '', codeRaw = '', labelRaw = '', roleRaw = ''] = raw.split(/[,;\t]/).map((v) => v.trim());
    if (index === 0 && /^e-?mail$/i.test(emailRaw)) return;

    const email = normalizeEmail(emailRaw);
    const apartmentCode = codeRaw ? codeRaw.toUpperCase() : null;
    const label = labelRaw || null;
    const roleText = roleRaw.toLowerCase() || 'tenant';
    const role: ResidentRole = roleText === 'admin' ? 'admin' : 'tenant';
    const base = { line: index + 1, email, apartmentCode, label, role };

    let problem: ImportProblem | null = null;
    if (!EMAIL_PATTERN.test(email)) problem = 'email';
    else if (roleText !== 'tenant' && roleText !== 'admin') problem = 'role';
    else if (apartmentCode ? !APARTMENT_CODE_PATTERN.test(apartmentCode) : role === 'tenant') problem = 'apartmentCode';
    else if (label && label.length > LABEL_MAX) problem = 'label';

    if (problem) rows.push({ ...base, status: 'invalid', problem });
    else if (seen.has(email)) rows.push({ ...base, status: 'duplicate' });
    else {
      seen.add(email);
      rows.push({ ...base, status: 'new' });
    }
  });
  return rows;
}
