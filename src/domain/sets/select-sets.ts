import type { SetInfo } from './set-info';

/** Types d'extensions jouables en limité (scellé, draft), affichés par défaut. */
export const LIMITED_SET_TYPES: readonly string[] = [
  'expansion',
  'core',
  'masters',
  'draft_innovation',
];

export interface SetSelection {
  /** Texte recherché dans le nom ou le code de l'extension. */
  query: string;
  /** Si vrai, affiche toutes les extensions, y compris numériques ou hors limité. */
  showAll: boolean;
}

/** Met un texte en minuscules et retire les accents, pour une recherche tolérante. */
export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Vrai si l'extension se joue en limité : type adapté et cartes physiques. */
export function isLimitedSet(set: SetInfo): boolean {
  return !set.digital && LIMITED_SET_TYPES.includes(set.setType);
}

/** Vrai si le nom ou le code de l'extension contient le texte recherché. */
export function matchesQuery(set: SetInfo, query: string): boolean {
  const wanted = normalizeText(query);
  if (wanted === '') {
    return true;
  }
  return normalizeText(set.name).includes(wanted) || normalizeText(set.code) === wanted;
}

/**
 * Compare deux extensions : la plus récente d'abord, celles sans date à la fin,
 * puis par nom pour départager.
 */
export function compareByReleaseDesc(a: SetInfo, b: SetInfo): number {
  if (a.releasedAt !== b.releasedAt) {
    if (a.releasedAt === null) return 1;
    if (b.releasedAt === null) return -1;
    return a.releasedAt < b.releasedAt ? 1 : -1;
  }
  return a.name.localeCompare(b.name, 'fr');
}

/** Filtre puis trie les extensions selon la sélection. Ne modifie pas la liste reçue. */
export function selectSets(sets: readonly SetInfo[], selection: SetSelection): SetInfo[] {
  return sets
    .filter((set) => selection.showAll || isLimitedSet(set))
    .filter((set) => matchesQuery(set, selection.query))
    .sort(compareByReleaseDesc);
}
