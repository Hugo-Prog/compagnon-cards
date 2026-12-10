import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { SetsState, SetsStore } from './sets-store';

const SetsStoreContext = createContext<SetsStore | null>(null);

/** Met le store des extensions à disposition des composants enfants. */
export function SetsStoreProvider({ store, children }: { store: SetsStore; children: ReactNode }) {
  return <SetsStoreContext value={store}>{children}</SetsStoreContext>;
}

/** Lit une partie de l'état des extensions ; le composant se met à jour quand elle change. */
export function useSetsStore<T>(selector: (state: SetsState) => T): T {
  const store = useContext(SetsStoreContext);
  if (!store) {
    throw new Error('useSetsStore doit être utilisé dans un SetsStoreProvider');
  }
  return useStore(store, selector);
}
