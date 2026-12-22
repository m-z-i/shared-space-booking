import { describe, expect, it } from 'vitest';
import enErrors from '@/locales/en/errors.json';
import { rpcErrorKey } from './rpc-errors';

describe('rpcErrorKey', () => {
  it('[FR-BOOK-002] maps known business error codes to i18n keys', () => {
    expect(rpcErrorKey({ code: 'SSB10' })).toBe('errors:SSB10');
  });

  it('falls back to the generic message for unknown or missing codes', () => {
    expect(rpcErrorKey({ code: '42501' })).toBe('errors:generic');
    expect(rpcErrorKey(null)).toBe('errors:generic');
  });

  it('every mapped code has a translation', () => {
    for (let i = 0; i <= 30; i++) {
      const code = `SSB${String(i).padStart(2, '0')}`;
      const key = rpcErrorKey({ code });
      if (key !== 'errors:generic') expect(enErrors).toHaveProperty(code);
    }
  });
});
