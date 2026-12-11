import { createStore } from 'zustand/vanilla';
import type { LoadSymbols } from '../../application/symbols/load-symbols';

export interface SymbolsState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  /** Adresse de l'icône de chaque symbole, par code (« R », « W/U », « T »…). */
  icons: Partial<Record<string, string>>;
  load: () => Promise<void>;
}

/**
 * Store des icônes de mana. En cas d'échec, l'appli affiche les symboles en texte :
 * rien n'est bloqué.
 */
export function createSymbolsStore(loadSymbols: LoadSymbols) {
  return createStore<SymbolsState>()((set, get) => ({
    status: 'idle',
    icons: {},
    async load() {
      if (get().status === 'loading' || get().status === 'ready') return;
      set({ status: 'loading' });
      try {
        const symbols = await loadSymbols();
        set({ status: 'ready', icons: Object.fromEntries(symbols.map((s) => [s.code, s.svgUri])) });
      } catch {
        set({ status: 'error' });
      }
    },
  }));
}

export type SymbolsStore = ReturnType<typeof createSymbolsStore>;
