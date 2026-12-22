import { collectorLabel, type Card } from '../../domain/cards/card';

/*
 * Adresses des écrans de l'appli (après le « # » en ligne). Elles sont rangées ici, à part des
 * écrans : chaque écran est chargé seulement quand on l'ouvre, et un lien vers lui ne doit pas
 * obliger à charger tout son code.
 */

/** Onglet « Mes cartes » : toute la collection. */
export const COLLECTION_PATH = '/mes-cartes';

/** Partie en cours : compteur de points de vie, plein écran. */
export const LIFE_COUNTER_PATH = '/partie';

/** Guides et lexique des capacités. */
export const GUIDES_PATH = '/guides';
export const BUILD_GUIDE_PATH = '/guides/construire';
export const TURN_GUIDE_PATH = '/guides/tour-de-jeu';
export const LEXICON_PATH = '/guides/capacites';

/** Adresse du lexique, avec un terme déjà cherché. */
export const lexiconSearchPath = (term: string) => `${LEXICON_PATH}?q=${encodeURIComponent(term)}`;

/**
 * Adresse de la fiche d'une carte, vue depuis une extension (la sienne par défaut).
 * Une carte bonus garde l'extension principale : « …/spm/cartes/MAR%2012 ».
 */
export function cardPath(card: Pick<Card, 'set' | 'collectorNumber'>, setCode = card.set): string {
  return `/extensions/${setCode}/cartes/${encodeURIComponent(collectorLabel(card, setCode))}`;
}

/** Adresse de « Mes cartes » d'une extension, et d'un de ses lots. */
export const myCardsPath = (setCode: string) => `/extensions/${setCode}/mes-cartes`;
export const poolPath = (setCode: string, poolId: string) =>
  `${myCardsPath(setCode)}/${encodeURIComponent(poolId)}`;

/**
 * État d'un lien « + Nouveau lot » vers l'onglet « Mes cartes » d'une extension : l'onglet
 * s'ouvre le curseur dans le champ du nom, prêt à créer le lot.
 */
export const NEW_POOL_STATE = { nouveauLot: true } as const;

/** Vrai si l'écran a été ouvert par un lien « + Nouveau lot ». */
export function wantsNewPool(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as { nouveauLot?: unknown }).nouveauLot === true
  );
}

/** Adresses des decks d'une extension. */
export const decksPath = (setCode: string) => `/extensions/${setCode}/decks`;
/** Les decks proposés à partir des cartes possédées d'une extension (onglet Mes cartes). */
export const proposalsPath = (setCode: string) => `/extensions/${setCode}/decks/propositions`;
/** Tous les decks gardés, toutes extensions confondues. */
export const ALL_DECKS_PATH = '/decks';
export const proposalPath = (setCode: string, proposalId: string) =>
  `${decksPath(setCode)}/proposition/${encodeURIComponent(proposalId)}`;
export const savedDeckPath = (setCode: string, deckId: string) =>
  `${decksPath(setCode)}/${encodeURIComponent(deckId)}`;
/** Écran pour constituer un deck gardé avec ses vraies cartes. */
export const gatherPath = (setCode: string, deckId: string) =>
  `${savedDeckPath(setCode, deckId)}/constituer`;
