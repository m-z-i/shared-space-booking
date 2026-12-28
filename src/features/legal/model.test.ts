import { describe, expect, it } from 'vitest';
import { parseController } from './model';

describe('parseController', () => {
  it('[FR-AUTH-006] reads the data controller from build-time variables', () => {
    expect(
      parseController({
        VITE_CONTROLLER_NAME: ' Residents association ',
        VITE_CONTROLLER_ADDRESS: 'Example street 1',
        VITE_CONTROLLER_EMAIL: 'contact@example.com',
      }),
    ).toEqual({ name: 'Residents association', address: 'Example street 1', email: 'contact@example.com' });
  });

  it('[FR-AUTH-006] is empty without a name and drops blank optional fields', () => {
    expect(parseController({ VITE_CONTROLLER_EMAIL: 'contact@example.com' })).toBeNull();
    expect(parseController({ VITE_CONTROLLER_NAME: 'Association', VITE_CONTROLLER_EMAIL: ' ' })).toEqual({
      name: 'Association',
    });
  });

  it("[FR-AUTH-006] shows the controller name in the reader's language, else the default name", () => {
    const env = { VITE_CONTROLLER_NAME: 'Residents association', VITE_CONTROLLER_NAME_HU: 'Lakóegyesület' };
    expect(parseController(env, 'hu')?.name).toBe('Lakóegyesület');
    expect(parseController(env, 'de-AT')?.name).toBe('Residents association');
    expect(parseController({ VITE_CONTROLLER_NAME_HU: 'Lakóegyesület' }, 'en')).toBeNull();
  });
});
