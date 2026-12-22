/**
 * The data controller is configured at build time (VITE_CONTROLLER_*), never committed to the public
 * repository (FR-AUTH-006, OQ-007).
 */
export type Controller = { name: string; address?: string; email?: string };

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

export function parseController(source: Record<string, unknown>): Controller | null {
  const name = text(source.VITE_CONTROLLER_NAME);
  if (!name) return null;
  const address = text(source.VITE_CONTROLLER_ADDRESS);
  const email = text(source.VITE_CONTROLLER_EMAIL);
  return { name, ...(address ? { address } : {}), ...(email ? { email } : {}) };
}
