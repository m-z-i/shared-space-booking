import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, describe, expect, it } from 'vitest';
import { server } from '@/test/msw/server';
import { renderApp, signOutTestUser } from '@/test/render-app';

const enableEmailPassword = () =>
  server.use(http.post('*/rest/v1/rpc/email_password_enabled', () => HttpResponse.json(true)));

describe('LoginPage', () => {
  afterEach(signOutTestUser);

  it('[FR-AUTH-001] offers Google, Facebook and Microsoft sign-in', async () => {
    renderApp('/login');

    for (const provider of ['Google', 'Facebook', 'Microsoft']) {
      expect(await screen.findByRole('button', { name: `Continue with ${provider}` })).toBeInTheDocument();
    }
  });

  it('[FR-AUTH-007] shows only the providers while e-mail + password is off', async () => {
    renderApp('/login');

    await screen.findByRole('button', { name: 'Continue with Google' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Register' })).not.toBeInTheDocument();
  });

  it('[FR-AUTH-007] offers e-mail + password, registration and reset when switched on', async () => {
    enableEmailPassword();
    renderApp('/login');

    expect(await screen.findByLabelText('E-mail address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Forgot password' })).toHaveAttribute('href', '/register?mode=reset');
  });

  it('[FR-AUTH-007] a wrong e-mail or password shows one common message', async () => {
    enableEmailPassword();
    server.use(
      http.post('*/auth/v1/token', () =>
        HttpResponse.json({ code: 'invalid_credentials', message: 'Invalid login credentials' }, { status: 400 }),
      ),
    );
    renderApp('/login');

    await userEvent.type(await screen.findByLabelText('E-mail address'), 'tenant1@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The e-mail address or password is wrong.');
  });

  it('[FR-AUTH-003] explains that the address is not on the residents list', async () => {
    renderApp('/login?reason=not_resident');

    expect(
      await screen.findByRole('heading', { name: 'This address is not on the residents list' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in with another account' })).toHaveAttribute('href', '/login');
  });

  it('[FR-AUTH-003] says when access has ended', async () => {
    renderApp('/login?reason=revoked');

    expect(await screen.findByRole('alert')).toHaveTextContent('Your access has ended.');
  });

  it('[FR-AUTH-006] links the privacy policy, data deletion and imprint', async () => {
    renderApp('/login');

    const legal = await screen.findByRole('navigation', { name: 'Legal information' });
    expect(legal).toHaveTextContent('Privacy policy');
    expect(screen.getByRole('link', { name: 'Data deletion' })).toHaveAttribute('href', '/data-deletion');
    expect(screen.getByRole('link', { name: 'Imprint' })).toHaveAttribute('href', '/imprint');
  });
});
