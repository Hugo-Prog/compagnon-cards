import { useEffect, useMemo } from 'react';
import type { Card } from '../../domain/cards/card';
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

  const visible = useMemo(
    () => selectCards(entry?.cards ?? [], filters, setCode),
    [entry, filters, setCode],
  );

  return { entry, filters, visible, setInfo };
}

/**
 * Cartes d'un lot : celles de son extension principale, puis celles de ses extensions
 * complémentaires (« Marvel Universe »…). Une extension complémentaire qui ne se charge
 * pas (hors ligne, jamais ouverte) n'empêche rien : ses cartes manquent, c'est tout.
 */
export function useCardsOfSets(setCode: string, extraSets: readonly string[]) {
  const main = useSetCards(setCode);
  const { cardsStore } = useServices();
  const key = extraSets.join(',');
  const bySet = useCardsStore((s) => s.bySet);

  useEffect(() => {
    for (const code of key.split(',')) {
      if (code !== '') void cardsStore.getState().load(code);
    }
  }, [cardsStore, key]);

  const extras = useMemo(
    () => key.split(',').flatMap((code) => (code === '' ? [] : [{ code, entry: bySet[code] }])),
    [bySet, key],
  );
  const mainCards = main.entry?.status === 'ready' ? main.entry.cards : undefined;
  const cards = useMemo<Card[] | undefined>(() => {
    if (!mainCards) return undefined;
    const seen = new Set(mainCards.map((c) => c.id));
    const added = extras
      .flatMap(({ entry }) => (entry?.status === 'ready' ? entry.cards : []))
      .filter((card) => !seen.has(card.id) && seen.add(card.id));
    return [...mainCards, ...added];
  }, [mainCards, extras]);
  const extrasLoading = extras.some(({ entry }) => !entry || entry.status === 'loading');
  const failedExtras = extras.filter(({ entry }) => entry?.status === 'error').map((e) => e.code);

  return { ...main, cards, extrasLoading, failedExtras };
}
