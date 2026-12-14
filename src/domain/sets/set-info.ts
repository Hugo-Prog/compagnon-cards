/**
 * Une extension, réduite aux champs utiles à l'appli.
 * Entité du domaine : elle ne dépend d'aucune source de données.
 */
export interface SetInfo {
  /** Code court de l'extension, en minuscules (ex. « fdn »). */
  code: string;
  name: string;
  /** Date de sortie au format AAAA-MM-JJ, ou null si elle n'est pas connue. */
  releasedAt: string | null;
  /** Type d'extension (« expansion », « core », « masters »…). */
  setType: string;
  cardCount: number;
  /** Adresse du symbole de l'extension (image SVG), affiché tel quel. */
  iconSvgUri: string;
  /** Vrai pour une extension uniquement numérique (sans cartes physiques). */
  digital: boolean;
  /**
   * Code de l'extension « parente », pour une extension rattachée à une autre
   * (feuille bonus des boosters, cartes promotionnelles, jetons…). Absent sinon.
   */
  parentSetCode?: string | undefined;
}
