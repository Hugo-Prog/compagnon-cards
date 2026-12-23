import { frontTypeLine, isToken, printedNameOf, type Card } from '../cards/card';
import { normalizeText } from './select-sets';
import type { SetStyleSheet, SignatureOpening } from './set-style';

/*
 * Ce qui évoque une extension : son ouverture signature et ses mots-clés (personnages, lieux,
 * vaisseaux), lus dans sa fiche de style, et les noms qui reviennent dans ses cartes. Une carte
 * dont le nom contient un mot-clé illustre bien l'extension : « Spider-Man » pour Marvel's
 * Spider-Man, « Gandalf » pour Le Hobbit.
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

/** Les mots de la fiche, sinon ceux du nom de l'extension sans les mots vides. */
function listedKeywords(
  sheet: Pick<SetStyleSheet, 'motsCles'> | undefined,
  setName: string,
): string[] {
  const listed = sheet?.motsCles?.map((w) => w.trim()).filter((w) => w !== '') ?? [];
  if (listed.length > 0) return listed;
  const words = setName
    .split(/\s+/)
    .map(trimWord)
    .filter((w) => w.length >= 2 && !isStopWord(w));
  return [...new Set(words)];
}

/** Vrai pour un mot vide (« the », « de », « Marvel's »…), quelle que soit l'apostrophe. */
function isStopWord(word: string): boolean {
  return STOP_WORDS.has(normalizeText(word).replace(/’/g, "'"));
}

/**
 * Les mots-clés d'une extension : ceux de sa fiche, sinon les mots de son nom sans les mots
 * vides (« Marvel's Spider-Man » → « Spider-Man »), suivis des noms qui reviennent dans ses
 * cartes (voir `recurringNames`). Les mots composés restent entiers ; un même mot n'apparaît
 * qu'une fois (sans tenir compte des accents ni des majuscules).
 *
 * Avec `setCode`, seules les cartes de cette extension comptent pour les noms qui reviennent :
 * le bandeau, l'aperçu et les sachets d'un scellé (qui reçoit aussi les feuilles bonus, comme
 * « mar » pour SPM) trouvent alors les mêmes mots-clés, que les feuilles bonus soient chargées
 * ou non.
 */
export function setKeywords(
  sheet: Pick<SetStyleSheet, 'motsCles'> | undefined,
  setName: string,
  cards: readonly Card[] = [],
  setCode?: string,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const word of [...listedKeywords(sheet, setName), ...recurringNames(cards, setCode)]) {
    const key = tokens(word).join(' ');
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    result.push(word);
  }
  return result;
}

/**
 * Ce que la personne a changé aux mots-clés d'une extension, dans les Réglages : les mots
 * qu'elle a ajoutés, et ceux trouvés automatiquement qu'elle a retirés.
 */
export interface KeywordEdits {
  readonly added: readonly string[];
  readonly removed: readonly string[];
}

/** Aucun changement : les mots trouvés automatiquement, tels quels. */
export const NO_KEYWORD_EDITS: KeywordEdits = { added: [], removed: [] };

/**
 * Ce qui fait qu'un mot-clé est « le même » qu'un autre : ses mots, sans accents, majuscules
 * ni ponctuation (« Spider-Man », « spider man » et « SPIDER‑MAN » ont la même clé).
 */
export function keywordKey(word: string): string {
  return tokens(word).join(' ');
}

/**
 * Les mots-clés qui comptent vraiment pour une extension : ceux trouvés automatiquement (voir
 * `setKeywords`) moins ceux que la personne a retirés, suivis de ceux qu'elle a ajoutés. Un
 * même mot n'apparaît qu'une fois ; un mot vide est ignoré. C'est cette liste que lisent le
 * bandeau (« Marquantes ») et les sachets d'un scellé.
 */
export function effectiveKeywords(
  auto: readonly string[],
  edits: KeywordEdits = NO_KEYWORD_EDITS,
): string[] {
  const removed = new Set(edits.removed.map(keywordKey));
  const seen = new Set<string>();
  const result: string[] = [];
  const keep = (word: string) => {
    const key = keywordKey(word);
    if (key === '' || seen.has(key)) return;
    seen.add(key);
    result.push(word.trim());
  };
  for (const word of auto) if (!removed.has(keywordKey(word))) keep(word);
  for (const word of edits.added) keep(word);
  return result;
}

/** Les mots trouvés automatiquement que la personne a retirés, tels qu'ils ont été trouvés. */
export function removedKeywords(auto: readonly string[], edits: KeywordEdits): string[] {
  const removed = new Set(edits.removed.map(keywordKey));
  return auto.filter((word) => removed.has(keywordKey(word)));
}

/** Ce qu'a donné une demande d'ajout : ajouté, remis (il avait été retiré), ou refusé. */
export type AddKeywordOutcome = 'added' | 'restored' | 'empty' | 'duplicate';

/**
 * Ajoute un mot-clé. Un mot vide (ou fait de seule ponctuation) est refusé, comme un mot déjà
 * dans la liste (sans tenir compte des accents ni des majuscules). Ajouter un mot trouvé
 * automatiquement puis retiré le remet, sans le compter parmi les mots ajoutés.
 */
export function addKeyword(
  auto: readonly string[],
  edits: KeywordEdits,
  word: string,
): { edits: KeywordEdits; outcome: AddKeywordOutcome } {
  const key = keywordKey(word);
  if (key === '') return { edits, outcome: 'empty' };
  if (removedKeywords(auto, edits).some((w) => keywordKey(w) === key)) {
    return { edits: restoreKeyword(edits, word), outcome: 'restored' };
  }
  if (effectiveKeywords(auto, edits).some((w) => keywordKey(w) === key)) {
    return { edits, outcome: 'duplicate' };
  }
  return { edits: { ...edits, added: [...edits.added, word.trim()] }, outcome: 'added' };
}

/**
 * Retire un mot-clé : un mot ajouté par la personne disparaît ; un mot trouvé automatiquement
 * passe parmi les retirés (il peut être remis). Un mot inconnu ne change rien.
 */
export function removeKeyword(
  auto: readonly string[],
  edits: KeywordEdits,
  word: string,
): KeywordEdits {
  const key = keywordKey(word);
  const added = edits.added.filter((w) => keywordKey(w) !== key);
  const found = auto.some((w) => keywordKey(w) === key);
  const already = edits.removed.some((w) => keywordKey(w) === key);
  return {
    added,
    removed: found && !already ? [...edits.removed, word.trim()] : edits.removed,
  };
}

/** Remet un mot trouvé automatiquement que la personne avait retiré. */
export function restoreKeyword(edits: KeywordEdits, word: string): KeywordEdits {
  const key = keywordKey(word);
  return { ...edits, removed: edits.removed.filter((w) => keywordKey(w) !== key) };
}

/** Nombre de lettres en dessous duquel un nom ne compte pas (« Mo », « X »). */
const MIN_NAME_LETTERS = 3;

/** Nombre de cartes différentes où un nom doit revenir pour être gardé. */
const MIN_OCCURRENCES = 2;

/** Le nom de la face avant (« Peter Parker // Amazing Spider-Man » → « Peter Parker »). */
function frontName(card: Pick<Card, 'name' | 'faces'>): string {
  return card.faces?.[0]?.name ?? card.name.split(' // ')[0] ?? card.name;
}

/** Vrai si la face avant est légendaire (ligne de type anglaise ou imprimée). */
function isLegendary(card: Card): boolean {
  const printed = card.faces?.[0]?.printedTypeLine ?? card.printedTypeLine?.split(' // ')[0];
  return /\bLegendary\b/.test(frontTypeLine(card)) || /l[ée]gendaire/i.test(printed ?? '');
}

/**
 * La partie du nom d'une carte légendaire qui désigne le personnage : avant la virgule
 * (« Miles Morales, Ultimate Spider-Man » → « Miles Morales »), sinon le nom entier.
 */
function characterName(card: Pick<Card, 'name' | 'faces'>): string {
  return (frontName(card).split(',')[0] ?? '').trim();
}

/**
 * Les noms qui reviennent dans une extension : pour chaque carte légendaire, la partie de son
 * nom avant la virgule, gardée si elle figure (mots entiers, sans accents ni majuscules) dans
 * au moins deux cartes différentes de l'extension, légendaires ou non (« Spectacular
 * Spider-Man » compte pour « Spider-Man »). Les noms de moins de 3 lettres et ceux faits de
 * mots vides sont ignorés. Seules les impressions qui sortent des boosters comptent, s'il y en
 * a ; les jetons ne comptent pas, et plusieurs impressions d'une même carte comptent pour une.
 * Avec `setCode`, les cartes d'autres extensions (feuilles bonus d'un scellé) sont ignorées.
 * Fonction pure et déterministe : du nom le plus fréquent au moins fréquent, puis par ordre
 * alphabétique (sans accents ni majuscules).
 */
export function recurringNames(cards: readonly Card[], setCode?: string): string[] {
  const playable = cards.filter(
    (card) => !isToken(card) && (setCode === undefined || card.set === setCode),
  );
  const fromBoosters = playable.filter((card) => card.booster);
  const pool = fromBoosters.length > 0 ? fromBoosters : playable;

  // Une entrée par carte différente (nom de face avant), avec tous les noms qu'elle affiche.
  const distinct = new Map<string, { names: string[][]; legendary: Card | undefined }>();
  for (const card of pool) {
    const key = tokens(frontName(card)).join(' ');
    const entry = distinct.get(key) ?? { names: [], legendary: undefined };
    for (const name of [frontName(card), card.printedName, card.flavorName]) {
      if (name !== undefined) entry.names.push(tokens(name));
    }
    if (entry.legendary === undefined && isLegendary(card)) entry.legendary = card;
    distinct.set(key, entry);
  }

  // Les noms de personnages candidats, une fois chacun.
  const candidates = new Map<string, { name: string; needle: string[] }>();
  for (const { legendary } of distinct.values()) {
    if (legendary === undefined) continue;
    const name = characterName(legendary);
    const needle = tokens(name);
    const letters = needle.join('').replace(/[^\p{L}]/gu, '').length;
    if (letters < MIN_NAME_LETTERS || needle.every((t) => STOP_WORDS.has(t))) continue;
    const key = needle.join(' ');
    const known = candidates.get(key);
    // À orthographe égale (accents mis à part), la graphie la plus petite dans l'ordre du code.
    if (known === undefined || name < known.name) candidates.set(key, { name, needle });
  }

  const kept: { name: string; key: string; count: number }[] = [];
  for (const [key, { name, needle }] of candidates) {
    let count = 0;
    for (const { names } of distinct.values()) {
      if (names.some((n) => containsTokens(n, needle))) count++;
    }
    if (count >= MIN_OCCURRENCES) kept.push({ name, key, count });
  }
  // L'ordre alphabétique se lit sans accents (« Éowyn » avant « Théoden »).
  return kept
    .sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((k) => k.name);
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
 * imprimé (celui de la carte, sinon ceux de ses faces) et le nom de collection comptent tous.
 */
export function keywordMatcher(
  keywords: readonly string[],
): (card: Pick<Card, 'name' | 'printedName' | 'flavorName' | 'faces'>) => boolean {
  const needles = keywords.map(tokens).filter((t) => t.length > 0);
  if (needles.length === 0) return () => false;
  return (card) => {
    const names = [card.name, printedNameOf(card), card.flavorName]
      .filter((n): n is string => n !== undefined)
      .map(tokens);
    return needles.some((needle) => names.some((name) => containsTokens(name, needle)));
  };
}
