import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { ReadDeviceCards } from '../../application/cards/read-device-cards';

import type { Card } from '../../domain/cards/card';
import type { SetInfo } from '../../domain/sets/set-info';
import { useCardsStore, useServices } from '../app/services';
import { blockIllustration, type SetLookContext, type ShownIllustration } from '../banner/set-look';
import { readNearScreen } from './near-screen';

/*
 * L'illustration du bloc d'une extension, tirée des cartes déjà sur l'appareil. L'écran
 * Extensions ne demande jamais rien à l'API de Scryfall pour illustrer sa liste : une extension
 * jamais ouverte garde son bloc sans illustration (CLAUDE.md, débit de l'API).
 */

export type BlockIllustration =
  /** On ne sait pas encore : le bloc est loin de l'écran, ou ses cartes sont en lecture. */
  | { state: 'unknown' }
  /** Aucune carte de cette extension sur l'appareil : elle n'a jamais été ouverte. */
  | { state: 'no-cards' }
  /**
   * Ses cartes ont été gardées avant les images WebP : leurs adresses ne sont plus servies après
   * le 1er janvier 2027. Ouvrir l'extension les renouvelle ; d'ici là, rien n'est demandé.
   */
  | { state: 'outdated' }
  /** Ses cartes sont là, mais aucune n'a d'illustration seule (ou d'artiste connu). */
  | { state: 'none' }
  | { state: 'found'; shown: ShownIllustration };

const UNKNOWN: BlockIllustration = { state: 'unknown' };

/** L'adresse d'une image d'aujourd'hui : « …/art/….webp?1700000000 ». */
const WEBP = /\.webp(?:\?|$)/;

/** Ouvrir l'extension y changerait quelque chose : ce résultat n'est pas gardé pour la visite. */
const mayImprove = ({ state }: BlockIllustration) => state === 'no-cards' || state === 'outdated';

interface Kept {
  signature: string;
  result: BlockIllustration;
}

/**
 * Les illustrations déjà trouvées, le temps de la visite : en revenant d'une extension, la liste
 * reprend aussitôt la même allure et la même hauteur, donc la même place à l'écran. Rangées par
 * lecteur de cartes : chaque appli (et chaque test) a les siennes.
 */
const keptByReader = new WeakMap<ReadDeviceCards, Map<string, Kept>>();

function keptOf(reader: ReadDeviceCards): Map<string, Kept> {
  let kept = keptByReader.get(reader);
  if (!kept) {
    kept = new Map();
    keptByReader.set(reader, kept);
  }
  return kept;
}

function resultOf(
  { code, name }: Pick<SetInfo, 'code' | 'name'>,
  cards: readonly Card[] | null,
  context: SetLookContext,
): BlockIllustration {
  if (!cards || cards.length === 0) return { state: 'no-cards' };
  const shown = blockIllustration({ code, name, cards }, context);
  if (!shown) return { state: 'none' };
  return WEBP.test(shown.image) ? { state: 'found', shown } : { state: 'outdated' };
}

/** Tout ce qui, hors des cartes, change l'illustration choisie. */
function signatureOf({ code, name }: SetInfo, context: SetLookContext): string {
  const { source, seed, card } = context.prefs[code] ?? {};
  return JSON.stringify([
    name,
    source,
    seed,
    card,
    context.favorites[code],
    context.keywordEdits[code],
  ]);
}

/**
 * L'illustration d'une extension pour son bloc (`element`). Les cartes d'une extension ouverte
 * pendant cette visite sont déjà en mémoire ; sinon, elles sont lues dans le cache de l'appareil
 * quand le bloc approche de l'écran. `active` : faux pour un produit spécial, jamais illustré.
 */
export function useBlockIllustration(
  element: RefObject<Element | null>,
  set: SetInfo,
  context: SetLookContext,
  active: boolean,
): BlockIllustration {
  const { readDeviceCards } = useServices();
  const { code } = set;
  const loaded = useCardsStore((s) => {
    const entry = s.bySet[code];
    return active && entry?.status === 'ready' ? entry.cards : undefined;
  });
  const signature = useMemo(() => signatureOf(set, context), [set, context]);

  const inMemory = useMemo(
    () => (loaded ? resultOf(set, loaded, context) : undefined),
    [loaded, set, context],
  );
  const [read, setRead] = useState<Kept | undefined>(() => keptOf(readDeviceCards).get(code));
  const known = inMemory ?? (read?.signature === signature ? read.result : undefined);

  // Celle d'une extension ouverte sert aussi au prochain passage, sans la recalculer d'avance.
  useEffect(() => {
    if (inMemory && !mayImprove(inMemory))
      keptOf(readDeviceCards).set(code, { signature, result: inMemory });
  }, [inMemory, readDeviceCards, code, signature]);

  const needsReading = active && known === undefined;
  useEffect(() => {
    const block = element.current;
    if (!needsReading || !block) return;
    let wanted = true;
    const stop = readNearScreen(block, async () => {
      const result = resultOf(set, await readDeviceCards(code), context);
      // Une extension sans carte, ou aux cartes d'un ancien format, peut en recevoir d'un passage
      // à l'autre : elle sera relue.
      if (!mayImprove(result)) keptOf(readDeviceCards).set(code, { signature, result });
      if (wanted) setRead({ signature, result });
    });
    return () => {
      wanted = false;
      stop();
    };
  }, [needsReading, element, set, code, context, signature, readDeviceCards]);

  return known ?? UNKNOWN;
}
