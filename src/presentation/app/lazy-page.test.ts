import { describe, expect, it, vi } from 'vitest';
import { lazyPage } from './lazy-page';

/** Stockage de session en mémoire. */
function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    values,
  };
}

const Page = () => null;

describe('lazyPage', () => {
  it('donne l’écran chargé à la route', async () => {
    const reload = vi.fn();
    const result = await lazyPage(() => Promise.resolve(Page), reload, memoryStorage())();
    expect(result.Component).toBe(Page);
    expect(reload).not.toHaveBeenCalled();
  });

  it('recharge l’appli une fois quand le code d’un écran manque, puis laisse l’erreur remonter', async () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const failing = lazyPage(() => Promise.reject(new TypeError('module absent')), reload, storage);

    // Premier échec : rechargement, et la route attend sans rien afficher.
    let settled = false;
    void failing().finally(() => {
      settled = true;
    });
    await vi.waitFor(() => {
      expect(reload).toHaveBeenCalledTimes(1);
    });
    expect(settled).toBe(false);

    // Échec juste après le rechargement : pas de boucle, l'écran d'erreur prend le relais.
    await expect(failing()).rejects.toThrow('module absent');
    expect(reload).toHaveBeenCalledTimes(1);

    // Un écran qui se charge efface la marque : un prochain échec rechargera de nouveau.
    await lazyPage(() => Promise.resolve(Page), reload, storage)();
    expect(storage.values.size).toBe(0);
  });

  it('laisse l’erreur remonter sans stockage de session', async () => {
    const reload = vi.fn();
    const failing = lazyPage(() => Promise.reject(new Error('hors ligne')), reload, null);
    await expect(failing()).rejects.toThrow('hors ligne');
    expect(reload).not.toHaveBeenCalled();
  });
});
