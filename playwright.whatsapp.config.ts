import { defineConfig } from '@playwright/test';
import live from './playwright.live.config';
export default defineConfig({
  ...live,
  use: { ...live.use, serviceWorkers: 'block' },
  testMatch: 'whatsapp-live.e2e.ts',
  outputDir: 'test-results/whatsapp',
  timeout: 45000,
});
