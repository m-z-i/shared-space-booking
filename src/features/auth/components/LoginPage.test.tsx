import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  it('[FR-AUTH-001] offers Google, Facebook and Microsoft sign-in', () => {
    renderWithProviders(<LoginPage />);

    for (const provider of ['Google', 'Facebook', 'Microsoft']) {
      expect(screen.getByRole('button', { name: `Continue with ${provider}` })).toBeInTheDocument();
    }
  });

  it('[FR-AUTH-002] does not offer sign-in by e-mailed link or code', () => {
    renderWithProviders(<LoginPage />);

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
