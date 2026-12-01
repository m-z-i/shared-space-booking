import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
      env: {
        TZ: 'Europe/Budapest',
        // Fake local endpoint – all HTTP is intercepted by MSW (src/test/msw).
        VITE_SUPABASE_URL: 'http://localhost:54321',
        VITE_SUPABASE_ANON_KEY: 'test-anon-key-not-a-secret-0000000000',
      },
      coverage: {
        provider: 'v8',
        include: ['src/lib/**', 'src/features/*/model.ts'],
        exclude: ['src/lib/database.types.ts'],
        thresholds: {
          lines: 80,
          functions: 80,
          branches: 75,
          statements: 80,
        },
      },
    },
  }),
);
