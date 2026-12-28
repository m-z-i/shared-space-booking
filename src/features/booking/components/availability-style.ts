import type { SegmentState } from '../model';

export type LegendState = SegmentState | 'closed' | 'own';

/**
 * Fill per availability state. Every unavailable state has the same diagonal stripes in its own soft
 * colour; the legend and text name the state (FR-BOOK-001, NFR-A11Y-001). Free and closed are plain.
 */
export const STATE_CLASS: Record<LegendState, string> = {
  free: 'bg-avail-free',
  partial: 'bg-hatched-partial',
  full: 'bg-hatched-busy',
  cleaning: 'bg-hatched-cleaning',
  maintenance: 'bg-hatched-maintenance',
  closed: 'bg-avail-closed',
  own: 'bg-avail-own',
};
