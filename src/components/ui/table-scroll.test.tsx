import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TableScroll } from './table-scroll';

describe('TableScroll', () => {
  it('[NFR-RESP-001] scrolls a wide table inside its box and keeps sr-only texts from widening the page', () => {
    render(
      <TableScroll>
        <table>
          <caption className="sr-only">Reservations</caption>
          <tbody>
            <tr>
              <td>x</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    const box = screen.getByRole('table').parentElement;
    // `relative`: absolutely positioned sr-only texts are placed (and clipped) inside the box,
    // not at their place in the wide table relative to the page.
    expect(box?.getAttribute('class')).toMatch(/(^| )relative( |$)/);
    expect(box?.getAttribute('class')).toMatch(/(^| )overflow-x-auto( |$)/);
  });
});
