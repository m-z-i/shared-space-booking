const CODES = [
  'SSB00',
  'SSB01',
  'SSB02',
  'SSB03',
  'SSB04',
  'SSB05',
  'SSB06',
  'SSB07',
  'SSB08',
  'SSB09',
  'SSB10',
  'SSB11',
  'SSB13',
  'SSB14',
  'SSB15',
  'SSB16',
  'SSB17',
  'SSB18',
  'SSB19',
  'SSB20',
  'SSB21',
  'SSB22',
  'SSB24',
  'SSB25',
  'SSB26',
  'SSB27',
  'SSB28',
  'SSB29',
  'SSB30',
  'SSB31',
  'SSB32',
  'SSB33',
] as const;

type KnownCode = (typeof CODES)[number];
export type RpcErrorKey = `errors:${KnownCode}` | 'errors:generic';

const KNOWN_CODES: ReadonlySet<string> = new Set(CODES);

/**
 * Map a Postgres/PostgREST error raised by our RPC functions (`SSBnn`, see
 * supabase/migrations/*_booking_functions.sql) to an i18n key in the `errors` namespace.
 */
export function rpcErrorKey(error: unknown): RpcErrorKey {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (typeof code !== 'string') return 'errors:generic';
  if (KNOWN_CODES.has(code)) return `errors:${code as KnownCode}`;
  return 'errors:generic';
}
