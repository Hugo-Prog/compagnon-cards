import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Configuration des tests : reprend celle de Vite et ajoute jsdom et la couverture.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      // Les tests de bout en bout (e2e/) tournent avec Playwright, pas avec Vitest.
      exclude: [...configDefaults.exclude, 'e2e/**'],
      setupFiles: ['./src/test/setup.ts'],
      restoreMocks: true,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
        reporter: ['text', 'html'],
        // Seuils exigés par le cahier des charges (≥ 80 %) sur le cœur de l'appli.
        thresholds: {
          'src/domain/**': { statements: 80, branches: 80, functions: 80, lines: 80 },
          'src/application/**': { statements: 80, branches: 80, functions: 80, lines: 80 },
          'src/infrastructure/**': {
            statements: 80,
            branches: 80,
            functions: 80,
            lines: 80,
          },
        },
      },
    },
  }),
);
