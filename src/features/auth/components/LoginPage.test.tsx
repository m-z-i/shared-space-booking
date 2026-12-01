import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  it('[FR-AUTH-001] offers Google, Facebook and Microsoft sign-in', () => {
    renderWithProviders(<LoginPage />);

    for (const provider of ['Google', 'Facebook', 'Microsoft']) {
      expect(screen.getByRole('button', { name: `Continue with ${provider}` })).toBeInTheDocument();
    }
  });

  it('[FR-AUTH-002] validates the e-mail address before sending', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText('E-mail address'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));

    expect(await screen.findByText('Enter a valid e-mail address.')).toBeInTheDocument();
    expect(screen.getByLabelText('E-mail address')).toHaveAttribute('aria-invalid', 'true');
  });

  it('[FR-AUTH-002] shows the same neutral confirmation for any e-mail (no enumeration)', async () => {
    let requestedEmail: unknown;
    server.use(
      http.post('*/auth/v1/otp', async ({ request }) => {
        requestedEmail = ((await request.json()) as { email?: string }).email;
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText('E-mail address'), ' Anna@Example.com ');
    await user.click(screen.getByRole('button', { name: 'Send sign-in link' }));

    expect(await screen.findByRole('status')).toHaveTextContent('If this e-mail belongs to a resident');
    expect(requestedEmail).toBe('anna@example.com');
  });
});
