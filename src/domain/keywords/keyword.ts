/**
 * Famille d'un terme du lexique : capacité d'une carte (Vol), action de jeu (Engager), mot de
 * capacité qui annonce un effet (Toucheterre) ou jeton courant (Trésor).
 */
export type KeywordFamily = 'capacite' | 'action' | 'mot-capacite' | 'jeton';

export const KEYWORD_FAMILY_LABELS: Record<KeywordFamily, string> = {
  capacite: 'Capacités',
  action: 'Actions de jeu',
  'mot-capacite': 'Mots de capacité',
  jeton: 'Jetons courants',
};

/** Définition d'un mot-clé, rédigée par nous (jamais copiée des règles complètes). */
export interface KeywordDefinition {
  /** Nom anglais, tel que Scryfall le donne dans le champ `keywords` d'une carte. */
  en: string;
  /** Nom français. */
  fr: string;
  definition: string;
  example: string;
  /** Famille du terme (capacité par défaut). */
  famille?: KeywordFamily | undefined;
}

/** Cherche la définition d'un mot-clé de carte (nom anglais, sans tenir compte de la casse). */
export function findKeyword(
  glossary: readonly KeywordDefinition[],
  keyword: string,
): KeywordDefinition | undefined {
  const wanted = keyword.toLowerCase();
  return glossary.find((entry) => entry.en.toLowerCase() === wanted);
}
