import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout : l'appli construite comme pour GitHub Pages (sous
 * /compagnon-cards/), servie par `vite preview`, avec Scryfall simulé.
 */
const PORT = 4174;
const BASE_PATH = '/compagnon-cards/';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}${BASE_PATH}`,
    // Téléphone : l'appli est d'abord pensée pour lui.
    ...devices['Pixel 7'],
    trace: 'off',
  },
  projects: [{ name: 'chromium-mobile' }],
  webServer: {
    command: `npm run build && npx vite preview --port ${String(PORT)} --strictPort`,
    env: { BASE_PATH },
    url: `http://localhost:${String(PORT)}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
