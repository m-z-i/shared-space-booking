import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Spinner } from './spinner';

describe('Spinner', () => {
  it('[NFR-A11Y-002] announces loading to screen readers and calms down with reduced motion', () => {
    render(<Spinner />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading…');
    const ring = status.querySelector('[data-spinner]');
    expect(ring).toHaveAttribute('aria-hidden', 'true');
    expect(ring?.getAttribute('class')).toMatch(/motion-safe:animate-spin/);
    expect(ring?.getAttribute('class')).toMatch(/motion-reduce:animate-pulse/);
  });
});
