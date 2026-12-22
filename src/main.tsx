import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/i18n';
import '@/index.css';
import { App } from '@/app/App';
import { captureInstallPrompt } from '@/features/install/install-state';
import { applyTheme, storedTheme } from '@/lib/theme';

// Before the first render, so a dark theme does not flash light (FR-PROF-003).
applyTheme(storedTheme());
// Early, because the browser's install event fires before the app has rendered (FR-PWA-005).
captureInstallPrompt();

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
