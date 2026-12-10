// Configuration ESLint (format « flat »).
// Elle vérifie aussi le sens des dépendances entre les couches de la clean architecture.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Interdit d'importer certains dossiers ou bibliothèques depuis une couche. */
const interdire = (groupes, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: groupes, message }] }],
});

export default defineConfig([
  globalIgnores(['dist', 'dev-dist', 'coverage']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Les nombres dans les gabarits de texte sont courants et sans risque.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  // --- Règles des couches ---
  {
    files: ['src/domain/**'],
    rules: interdire(
      [
        '**/application/**',
        '**/infrastructure/**',
        '**/presentation/**',
        '**/composition-root*',
        'react',
        'react-dom',
        'dexie',
        'zod',
        'zustand',
      ],
      'Le domaine reste pur : aucune autre couche, aucune bibliothèque.',
    ),
  },
  {
    files: ['src/application/**'],
    rules: interdire(
      [
        '**/infrastructure/**',
        '**/presentation/**',
        '**/composition-root*',
        'react',
        'react-dom',
        'dexie',
        'zod',
        'zustand',
      ],
      "L'application ne dépend que du domaine ; elle décrit ses besoins par des ports.",
    ),
  },
  {
    files: ['src/infrastructure/**'],
    rules: interdire(
      ['**/presentation/**', '**/composition-root*', 'react', 'react-dom', 'zustand'],
      "L'infrastructure réalise les ports de l'application, sans connaître l'interface.",
    ),
  },
  {
    files: ['src/presentation/**'],
    rules: interdire(
      ['**/infrastructure/**', '**/composition-root*', 'dexie'],
      "La présentation passe par les cas d'usage, jamais par l'infrastructure.",
    ),
  },
]);
