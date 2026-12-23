import { describe, expect, it } from 'vitest';
import { canDownloadNow } from './browser-connection';

describe('canDownloadNow', () => {
  it('autorise le téléchargement quand l’appareil est connecté', () => {
    expect(canDownloadNow({ onLine: true })).toBe(true);
    expect(canDownloadNow({ onLine: true, connection: {} })).toBe(true);
    expect(canDownloadNow({ onLine: true, connection: { saveData: false } })).toBe(true);
    // Le vrai navigateur de test (jsdom) se dit connecté.
    expect(canDownloadNow(navigator)).toBe(true);
  });

  it('le refuse hors ligne', () => {
    expect(canDownloadNow({ onLine: false })).toBe(false);
  });

  it('le refuse quand le joueur économise ses données', () => {
    expect(canDownloadNow({ onLine: true, connection: { saveData: true } })).toBe(false);
  });
});
