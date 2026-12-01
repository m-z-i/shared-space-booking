import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';

type Fixtures = {
  /** Axe scanner configured for WCAG 2.2 AA (NFR-A11Y-001). */
  axe: AxeBuilder;
};

export const test = base.extend<Fixtures>({
  axe: async ({ page }, use) => {
    await use(new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']));
  },
});

export { expect };

/** Serious/critical axe violations only – minor issues are reported by the ux-reviewer agent. */
export async function seriousViolations(axe: AxeBuilder) {
  const { violations } = await axe.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}
