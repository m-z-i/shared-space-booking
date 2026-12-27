/// <reference types="node" />
// Reads the stylesheet from disk: Vitest does not process CSS, so `?raw` would come back empty.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STATE_CLASS } from './availability-style';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

/** Body of `@utility <name> { … }` (no nested braces in these utilities). */
function utility(name: string): string {
  const match = new RegExp(String.raw`@utility ${name} \{([^}]*)\}`).exec(css);
  if (!match?.[1]) throw new Error(`@utility ${name} not found`);
  return match[1];
}

describe('availability fills', () => {
  const unavailable = ['partial', 'full', 'cleaning', 'maintenance'] as const;

  it.each(unavailable)('[FR-BOOK-001] %s is drawn with 45° diagonal stripes only', (state) => {
    const body = utility(STATE_CLASS[state]);
    const gradients = body.match(/repeating-linear-gradient\(\s*([^,\s]+)/g) ?? [];
    expect(gradients).toHaveLength(1);
    expect(gradients[0]).toMatch(/45deg$/);
  });

  it('[FR-BOOK-001] the own booking is plain solid teal without a rim, on the bar and in the legend', () => {
    expect(STATE_CLASS.own).toBe('bg-avail-own');
    const body = utility(STATE_CLASS.own);
    expect(body).toMatch(/background:\s*var\(--primary\);/);
    expect(body).not.toMatch(/box-shadow|border|outline/);
  });

  it('[FR-BOOK-001] free and closed stay plain', () => {
    expect(STATE_CLASS.free).toBe('bg-avail-free');
    expect(STATE_CLASS.closed).toBe('bg-avail-closed');
  });
});
