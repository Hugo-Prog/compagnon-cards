import { useEffect, useMemo } from 'react';
import type { Card } from '../../domain/cards/card';
import { NO_FILTERS, selectCards } from '../../domain/cards/card-filters';
import { hiddenVersions } from '../../domain/cards/card-versions';
import { ownedPools, type Pool } from '../../domain/collection/pool';
import { useCardsStore, useCollectionStore, useServices, useSetsStore } from '../app/services';
import { useAllVersions } from './all-versions';
import { filtersOf } from './cards-store';

/** Liste vide partagée : tant que les cartes d'une extension ne sont pas chargées. */
const NO_CARDS: readonly Card[] = [];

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

  // Calculée sur la liste des cartes, pas sur son état : quand les cartes de l'appareil sont
  // confirmées à jour (ou restent, le réseau en échec), l'état change et la liste reste la même.
  const cards = entry?.cards ?? NO_CARDS;
  // Tant que la liste n'est pas complète (premier chargement, ou arrêté en route), les
  // extensions restent dans l'ordre où Scryfall les envoie, celui de leurs codes : les cartes
  // d'une extension bonus dont le code passe avant (« clu » avant « mkm ») arrivent les
  // premières, et celles de l'extension se rangent à leur suite au lieu de les pousser sous le
  // doigt. La liste complète prend son ordre définitif, l'extension d'abord.
  const provisional = entry !== undefined && entry.status !== 'ready';
  const visible = useMemo(
    () => selectCards(cards, filters, provisional ? undefined : setCode),
    [cards, filters, setCode, provisional],
  );

  return { entry, filters, visible, setInfo };
}

/** Les impressions que la galerie masque : jamais une carte possédée, ni celle que `pinned` retient. */
function hiddenFromGallery(
  cards: readonly Card[],
  pools: readonly Pool[],
  pinned?: (card: Card) => boolean,
): Set<string> {
  const owned = new Set(ownedPools(pools).flatMap((pool) => pool.cards.map((e) => e.cardId)));
  return hiddenVersions(cards, (card) => owned.has(card.id) || pinned?.(card) === true);
}

/**
 * Les cartes que montre la galerie d'une extension. Par défaut, une seule impression par
 * version d'une carte : la française, sans ses doubles en anglais ou en finition brillante
 * (voir `hiddenVersions`) ; le réglage « Toutes les versions » de l'appareil les montre toutes.
 * Une carte possédée (dans un lot réel) n'est jamais masquée, ni celle que `pinned` retient
 * (à donner stable d'un rendu à l'autre : `useCallback`).
 *
 * Seul l'affichage de la galerie change : la saisie d'un lot et les boosters simulés
 * travaillent toujours sur toutes les impressions (`entry.cards`).
 */
export function useGalleryCards(setCode: string, pinned?: (card: Card) => boolean) {
  const base = useSetCards(setCode);
  const allVersions = useAllVersions();
  const pools = useCollectionStore((s) => s.pools);
  // Pendant un premier chargement, ou après son arrêt en route, ce sont les cartes déjà reçues.
  const cards = base.entry?.cards ?? NO_CARDS;

  const hidden = useMemo(() => hiddenFromGallery(cards, pools, pinned), [cards, pools, pinned]);
  const shown = useMemo(
    () => (allVersions ? base.visible : base.visible.filter((card) => !hidden.has(card.id))),
    [allVersions, base.visible, hidden],
  );

  return {
    ...base,
    /** Les cartes affichées : filtrées, triées, sans les versions masquées. */
    shown,
    /** Ce que la galerie peut afficher, sans filtre : le « sur N » de son compteur. */
    total: cards.length - (allVersions ? 0 : hidden.size),
    /** Les versions masquées par défaut : le « + N » de « Toutes les versions ». */
    hiddenCount: hidden.size,
    allVersions,
  };
}

/**
 * Ce que la galerie d'une extension montre quand on l'ouvre, sans recherche ni filtre : ses
 * cartes dans l'ordre de leurs numéros, une seule impression par version (toutes si « Toutes les
 * versions » est réglé), les cartes possédées toujours. C'est la page que l'aperçu de « Cadrer
 * mon image » reproduit : mêmes premières cartes, même compte.
 */
export function useOpeningGallery(
  setCode: string,
  cards: readonly Card[] | undefined,
): readonly Card[] | undefined {
  const allVersions = useAllVersions();
  const pools = useCollectionStore((s) => s.pools);
  return useMemo(() => {
    if (!cards) return undefined;
    const sorted = selectCards(cards, NO_FILTERS, setCode);
    if (allVersions) return sorted;
    const hidden = hiddenFromGallery(cards, pools);
    return sorted.filter((card) => !hidden.has(card.id));
  }, [cards, setCode, allVersions, pools]);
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
