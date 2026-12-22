import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { ResourceList } from './ResourceList';

describe('ResourceList', () => {
  it('[FR-BOOK-001] shows amenities grouped by category in the user language', async () => {
    renderWithProviders(<ResourceList />);

    expect(await screen.findByRole('heading', { name: 'Fitness devices' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rooms' })).toBeInTheDocument();
    expect(screen.getByText('Treadmill 1')).toBeInTheDocument();
    expect(screen.getByText('Up to 5 people')).toBeInTheDocument();
    expect(screen.getByText('Private or shared, up to 4 people')).toBeInTheDocument();
    expect(screen.getByText('No capacity limit')).toBeInTheDocument();
  });

  it('[FR-BOOK-001] offers a retry when loading fails', async () => {
    server.use(http.get('*/rest/v1/resources', () => HttpResponse.json({ message: 'boom' }, { status: 500 })));

    renderWithProviders(<ResourceList />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
