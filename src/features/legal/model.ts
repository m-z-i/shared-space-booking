/**
 * The data controller is configured at build time (VITE_CONTROLLER_*), never committed to the public
 * repository (FR-AUTH-006, OQ-007). The name may be given per language (VITE_CONTROLLER_NAME_HU, _EN,
 * _DE, _FR, _ES); a language without its own name shows VITE_CONTROLLER_NAME.
 */
export type Controller = { name: string; address?: string; email?: string };

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

export function parseController(source: Record<string, unknown>, lng = ''): Controller | null {
  const language = lng.split('-')[0]?.toUpperCase() ?? '';
  const name =
    (/^[A-Z]{2}$/.test(language) ? text(source[`VITE_CONTROLLER_NAME_${language}`]) : undefined) ??
    text(source.VITE_CONTROLLER_NAME);
  if (!name) return null;
  const address = text(source.VITE_CONTROLLER_ADDRESS);
  const email = text(source.VITE_CONTROLLER_EMAIL);
  return { name, ...(address ? { address } : {}), ...(email ? { email } : {}) };
}
