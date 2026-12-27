import type { SegmentState } from '../model';

export type LegendState = SegmentState | 'closed' | 'own';

/**
 * Fill per availability state. Every unavailable state is striped with its own colour and stripe
 * direction, so colour is never the only cue (FR-BOOK-001, NFR-A11Y-001); free and closed are plain.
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
