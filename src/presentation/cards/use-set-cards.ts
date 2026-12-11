import { useEffect, useMemo } from 'react';
import { selectCards } from '../../domain/cards/card-filters';
import { useCardsStore, useServices, useSetsStore } from '../app/services';
import { filtersOf } from './cards-store';

/** Charge les cartes d'une extension et renvoie l'état, les filtres et les cartes visibles. */
export function useSetCards(setCode: string) {
  const { cardsStore } = useServices();
  const entry = useCardsStore((s) => s.bySet[setCode]);
  const filters = useCardsStore((s) => filtersOf(s, setCode));
  const setStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const setInfo = useSetsStore((s) => s.sets.find((set) => set.code === setCode));

  useEffect(() => {
    void cardsStore.getState().load(setCode);
  }, [cardsStore, setCode]);

  // Le nom de l'extension vient de la liste ; on la charge si on arrive directement ici.
  useEffect(() => {
    if (setStatus === 'idle') void loadSets();
  }, [setStatus, loadSets]);

  const visible = useMemo(() => selectCards(entry?.cards ?? [], filters), [entry, filters]);

  return { entry, filters, visible, setInfo };
}
