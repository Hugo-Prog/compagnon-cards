import type { Card } from '../cards/card';
import { normalizeText } from './select-sets';
import type { SetStyleSheet, SignatureOpening } from './set-style';

/*
 * Ce qui évoque une extension : son ouverture signature et ses mots-clés (personnages, lieux,
 * vaisseaux), lus dans sa fiche de style. Une carte dont le nom contient un mot-clé illustre
 * bien l'extension : « Spider-Man » pour Marvel's Spider-Man, « Gandalf » pour Le Hobbit.
 */

/** L'ouverture signature d'une extension sans fiche, ou dont la fiche n'en donne pas. */
export const DEFAULT_SIGNATURE: SignatureOpening = 'cinq-couleurs';

/** L'ouverture signature d'une extension. */
export function signatureOf(sheet: Pick<SetStyleSheet, 'ouverture'> | undefined): SignatureOpening {
  return sheet?.ouverture ?? DEFAULT_SIGNATURE;
}

/**
 * Mots vides, retirés du nom d'une extension pour en tirer des mots-clés : articles anglais et
 * français, et mots qui ne disent rien de son univers (« Magic », « Marvel's »…).
 */
const STOP_WORDS = new Set([
  'the',
  'of',
  'a',
  'an',
  'and',
  'in',
  'on',
  'at',
  'to',
  'for',
  'from',
  'with',
  'de',
  'la',
  'le',
  'les',
  'l',
  'du',
  'des',
  'd',
  'et',
  'en',
  'un',
  'une',
  'au',
  'aux',
  "marvel's",
  'magic',
  'gathering',
  'edition',
]);

/** Un mot du nom d'une extension, sans la ponctuation qui l'entoure (« Earth: » → « Earth »). */
function trimWord(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/**
 * Les mots-clés d'une extension : ceux de sa fiche, sinon les mots de son nom sans les mots
 * vides (« Marvel's Spider-Man » → « Spider-Man »). Les mots composés restent entiers.
 */
export function setKeywords(
  sheet: Pick<SetStyleSheet, 'motsCles'> | undefined,
  setName: string,
): string[] {
  const listed = sheet?.motsCles?.map((w) => w.trim()).filter((w) => w !== '') ?? [];
  if (listed.length > 0) return listed;
  const words = setName
    .split(/\s+/)
    .map(trimWord)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(normalizeText(w).replace(/’/g, "'")));
  return [...new Set(words)];
}

/** Les mots d'un texte, sans accents ni majuscules ni ponctuation (« Spider-Man » → spider, man). */
function tokens(text: string): string[] {
  return normalizeText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t !== '');
}

/** Vrai si `needle` apparaît, mots entiers et dans l'ordre, dans `haystack`. */
function containsTokens(haystack: readonly string[], needle: readonly string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((t, j) => haystack[i + j] === t)) return true;
  }
  return false;
}

/**
 * Un test « le nom de cette carte contient-il un mot-clé ? », préparé une fois pour toute une
 * liste de cartes. Les mots se comparent entiers, sans accents ni majuscules : « Thor » ne
 * reconnaît pas « Thorin », « Spider » reconnaît « Spider-Man ». Le nom de référence, le nom
 * imprimé et le nom de collection comptent tous.
 */
export function keywordMatcher(
  keywords: readonly string[],
): (card: Pick<Card, 'name' | 'printedName' | 'flavorName'>) => boolean {
  const needles = keywords.map(tokens).filter((t) => t.length > 0);
  if (needles.length === 0) return () => false;
  return (card) => {
    const names = [card.name, card.printedName, card.flavorName]
      .filter((n): n is string => n !== undefined)
      .map(tokens);
    return needles.some((needle) => names.some((name) => containsTokens(name, needle)));
  };
}
