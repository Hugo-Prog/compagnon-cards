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

/**
 * Réglages : un onglet par sujet, gardé dans l'adresse (`?onglet=ambiance`) pour que le retour
 * arrière et les liens y mènent. « Apparence » est l'onglet par défaut, sans paramètre.
 */
export const SETTINGS_PATH = '/reglages';
export const SETTINGS_TAB_PARAM = 'onglet';
export const SETTINGS_TABS = ['apparence', 'ambiance', 'cartes', 'hors-ligne'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];
export const DEFAULT_SETTINGS_TAB: SettingsTab = 'apparence';

/** L'onglet que désigne l'adresse ; absent ou inconnu : « Apparence ». */
export function settingsTabOf(value: string | null): SettingsTab {
  return SETTINGS_TABS.find((tab) => tab === value) ?? DEFAULT_SETTINGS_TAB;
}

/** Adresse d'un onglet des Réglages. */
export const settingsTabPath = (tab: SettingsTab) =>
  tab === DEFAULT_SETTINGS_TAB ? SETTINGS_PATH : `${SETTINGS_PATH}?${SETTINGS_TAB_PARAM}=${tab}`;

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
 * Écran d'ouverture d'un scellé simulé (plein écran, sans le cadre de l'extension) : les
 * boosters du lot simulé `poolId`.
 */
export const sealedPath = (setCode: string, poolId: string) =>
  `/extensions/${setCode}/scelle/${encodeURIComponent(poolId)}`;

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
/**
 * Le lot dont viennent les decks proposés, en paramètre d'adresse : seulement pour un lot
 * simulé, qui a ses propres propositions (sans lui, ce sont les cartes possédées).
 */
export const LOT_PARAM = 'lot';
const lotQuery = (poolId?: string) =>
  poolId === undefined ? '' : `?${LOT_PARAM}=${encodeURIComponent(poolId)}`;
/**
 * Les decks proposés à partir des cartes possédées d'une extension (onglet Mes cartes), ou à
 * partir d'un seul lot simulé (`poolId`) : les 6 boosters d'un scellé.
 */
export const proposalsPath = (setCode: string, poolId?: string) =>
  `/extensions/${setCode}/decks/propositions${lotQuery(poolId)}`;
/** Tous les decks gardés, toutes extensions confondues. */
export const ALL_DECKS_PATH = '/decks';
export const proposalPath = (setCode: string, proposalId: string, poolId?: string) =>
  `${decksPath(setCode)}/proposition/${encodeURIComponent(proposalId)}${lotQuery(poolId)}`;
export const savedDeckPath = (setCode: string, deckId: string) =>
  `${decksPath(setCode)}/${encodeURIComponent(deckId)}`;
/** Écran pour constituer un deck gardé avec ses vraies cartes. */
export const gatherPath = (setCode: string, deckId: string) =>
  `${savedDeckPath(setCode, deckId)}/constituer`;

/**
 * Les cinq onglets du menu principal, dans l'ordre du menu, et l'adresse de l'écran de chacun.
 * Ces cinq écrans portent le même en-tête (`TabHeader`).
 */
export const TAB_PATHS = {
  extensions: '/',
  cartes: COLLECTION_PATH,
  decks: ALL_DECKS_PATH,
  guides: GUIDES_PATH,
  reglages: SETTINGS_PATH,
} as const;
export type TabId = keyof typeof TAB_PATHS;
export const TAB_IDS = Object.keys(TAB_PATHS) as TabId[];

/** L'onglet dont cette adresse est l'écran même (`/decks`, pas `/decks/…`), sinon rien. */
export function tabRootOf(pathname: string): TabId | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  return TAB_IDS.find((tab) => TAB_PATHS[tab] === path);
}
