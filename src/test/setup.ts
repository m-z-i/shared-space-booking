import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import i18n from '@/i18n';
import { clearOfflineData } from '@/lib/offline-cache';
import { server } from './msw/server';

// jsdom has no scrolling; the router restores scroll positions on navigation.
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' });
  await i18n.changeLanguage('en');
  await i18n.loadNamespaces('legal');
});

afterEach(() => {
  cleanup();
  localStorage.removeItem('sb-localhost-auth-token');
  clearOfflineData();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
