// Préparation commune à tous les tests.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

// jsdom n'implémente pas le défilement ; la restauration de défilement du routeur l'appelle.
window.scrollTo = () => undefined;
