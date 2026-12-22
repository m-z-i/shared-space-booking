import type { SegmentState } from '../model';

/** Fill per availability state; busy and maintenance are hatched so colour is never the only cue. */
export const STATE_CLASS: Record<SegmentState | 'closed', string> = {
  free: 'bg-avail-free',
  partial: 'bg-avail-partial',
  full: 'bg-hatched-busy',
  cleaning: 'bg-avail-cleaning',
  maintenance: 'bg-hatched-maintenance',
  closed: 'bg-avail-closed',
};
