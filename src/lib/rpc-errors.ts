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
  'SSB12',
  'SSB13',
  'SSB14',
  'SSB20',
  'SSB21',
  'SSB22',
  'SSB23',
  'SSB24',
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

/** Interpolation values for error messages (e.g. distance for SSB23 from the error detail). */
export function rpcErrorValues(error: Pick<PostgrestError, 'code' | 'details'> | null | undefined) {
  if (error?.code === 'SSB23') return { distance: Number(error.details) || 0 };
  return {};
}
