/**
 * Ambiances d'extension : une charte propre à certaines extensions, qui remplace l'ambiance
 * classique (Nuit arcane en sombre, Parchemin en clair). Chaque ambiance est originale, dessinée
 * par nous : aucun logo, aucune police ni aucun élément graphique officiel n'est repris.
 */
export type AmbianceId = 'toile' | 'cosmos';

export interface Ambiance {
  id: AmbianceId;
  /** Nom de l'ambiance dans les Réglages. */
  label: string;
  /** Extensions qui la prennent, pour les Réglages. */
  forSets: string;
  /** Reconnaît une extension à son nom : on ne dépend pas d'un code qui pourrait changer. */
  matches: RegExp;
}

export const AMBIANCES: readonly Ambiance[] = [
  {
    id: 'toile',
    label: 'Toile et bande dessinée',
    forSets: 'Marvel’s Spider-Man et les feuilles Marvel',
    matches: /spider-man|marvel/i,
  },
  {
    id: 'cosmos',
    label: 'Espace et passerelle',
    forSets: 'Star Trek',
    matches: /star trek/i,
  },
];

/** L'ambiance d'une extension, d'après son nom, si elle en a une. */
export function ambianceOfSet(setName: string): AmbianceId | undefined {
  return AMBIANCES.find((a) => a.matches.test(setName))?.id;
}
