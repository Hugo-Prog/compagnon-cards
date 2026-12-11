/** Définition d'un mot-clé, rédigée par nous (jamais copiée des règles complètes). */
export interface KeywordDefinition {
  /** Nom anglais, tel que Scryfall le donne dans le champ `keywords` d'une carte. */
  en: string;
  /** Nom français. */
  fr: string;
  definition: string;
  example: string;
}

/** Cherche la définition d'un mot-clé de carte (nom anglais, sans tenir compte de la casse). */
export function findKeyword(
  glossary: readonly KeywordDefinition[],
  keyword: string,
): KeywordDefinition | undefined {
  const wanted = keyword.toLowerCase();
  return glossary.find((entry) => entry.en.toLowerCase() === wanted);
}
