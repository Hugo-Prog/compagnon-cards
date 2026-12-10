import { describe, expect, it, vi } from 'vitest';
import { createSymbolsStore } from './symbols-store';

describe('createSymbolsStore', () => {
  it('range les icônes par code et ne charge qu’une fois', async () => {
    const load = vi.fn(() =>
      Promise.resolve([{ code: 'R', svgUri: 'https://svgs.example.test/R.svg' }]),
    );
    const store = createSymbolsStore(load);
    await Promise.all([store.getState().load(), store.getState().load()]);
    await store.getState().load();

    expect(load).toHaveBeenCalledOnce();
    expect(store.getState().icons.R).toBe('https://svgs.example.test/R.svg');
  });

  it('passe en erreur sans rien bloquer', async () => {
    const store = createSymbolsStore(() => Promise.reject(new Error('hors ligne')));
    await store.getState().load();
    expect(store.getState()).toMatchObject({ status: 'error', icons: {} });
  });
});
