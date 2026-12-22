import type { PostgrestError } from '@supabase/supabase-js';

export type RpcErrorKey = `errors:SSB${string}` | 'errors:generic';

const KNOWN_CODES = new Set([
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
]);

/**
 * Map a Postgres/PostgREST error raised by our RPC functions (`SSBnn`, see
 * supabase/migrations/*_booking_functions.sql) to an i18n key in the `errors` namespace.
 */
export function rpcErrorKey(error: Pick<PostgrestError, 'code'> | null | undefined): RpcErrorKey {
  const code = error?.code;
  if (code && KNOWN_CODES.has(code)) return `errors:${code}` as RpcErrorKey;
  return 'errors:generic';
}
