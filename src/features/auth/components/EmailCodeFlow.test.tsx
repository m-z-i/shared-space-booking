import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';

describe('EmailCodeFlow', () => {
  beforeEach(() => {
    server.use(http.post('*/rest/v1/rpc/email_password_enabled', () => HttpResponse.json(true)));
  });

  async function requestCode() {
    await userEvent.type(await screen.findByLabelText('E-mail address'), 'Someone@Example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
  }

  it('[FR-AUTH-007] answers the same for any address and moves to the code step', async () => {
    let requested: unknown;
    server.use(
      http.post('*/auth/v1/otp', async ({ request }) => {
        requested = await request.json();
        return HttpResponse.json({});
      }),
    );
    renderApp('/register');

    await requestCode();

    expect(await screen.findByRole('heading', { name: 'Enter the code' })).toHaveFocus();
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText(/If the address is on the residents list/)).toBeInTheDocument();
    expect(requested).toMatchObject({ email: 'someone@example.com', create_user: true });
  });

  it('[FR-AUTH-007] a wrong or expired code sets no password and offers a new code', async () => {
    server.use(
      http.post('*/auth/v1/otp', () => HttpResponse.json({})),
      http.post('*/auth/v1/verify', () =>
        HttpResponse.json({ code: 'otp_expired', message: 'Token has expired or is invalid' }, { status: 403 }),
      ),
    );
    renderApp('/register');
    await requestCode();

    await userEvent.type(await screen.findByLabelText('Confirmation code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The code is wrong or has expired.');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send me a new code' }));
    expect(await screen.findByRole('status')).toHaveTextContent('A new code is on its way.');
  });

  it('[FR-AUTH-007] shows a rate limit instead of moving on', async () => {
    server.use(
      http.post('*/auth/v1/otp', () =>
        HttpResponse.json({ code: 'over_email_send_rate_limit', message: 'rate limit' }, { status: 429 }),
      ),
    );
    renderApp('/register?mode=reset');

    expect(await screen.findByRole('heading', { name: 'Set a new password' })).toBeInTheDocument();
    await requestCode();

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts.');
  });

  it('[FR-AUTH-007] is not offered while the switch is off', async () => {
    server.use(http.post('*/rest/v1/rpc/email_password_enabled', () => HttpResponse.json(false)));
    renderApp('/register');

    expect(await screen.findByRole('alert')).toHaveTextContent('is not available');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
