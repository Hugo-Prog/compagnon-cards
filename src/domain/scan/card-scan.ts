/**
 * Reconnaître des cartes dans le texte lu sur une photo (plusieurs cartes posées à plat).
 *
 * La lecture du texte (Tesseract) rend des lignes, et une « ligne » peut traverser plusieurs
 * cartes alignées : « Loup des Brumes 2G Dragonnet 2G ». On cherche donc :
 * - les **noms** de cartes à l'intérieur des lignes, avec une tolérance aux fautes de lecture ;
 * - les **lignes du bas** : un numéro suivi de la rareté (« 0012 M », ou « 123/286 R ») et,
 *   juste en dessous, le code d'extension (« SPM • FR »), apparié au numéro le plus proche.
 * Une carte vue par son nom et par son numéro ne compte qu'une fois : la quantité retenue est
 * le plus grand des deux comptes.
 */
import { displayName, type Card } from '../cards/card';
import { findByCollectorNumber, normalizeCollectorNumber } from '../collection/pool';
import { normalizeText } from '../sets/select-sets';

export interface ReadWord {
  text: string;
  /** Bords gauche et droit du mot sur la photo, en pixels. */
  x0: number;
  x1: number;
}

export interface ReadLine {
  text: string;
  words: ReadWord[];
}

export type ScanEvidence = 'nom' | 'numéro';

export interface ScanFinding {
  card: Card;
  qty: number;
  evidence: ScanEvidence[];
  /** Ce qui a été lu sur la photo pour cette carte. */
  read: string[];
  /** Faux quand seul un nom approché a été lu : à vérifier dans le rapport. */
  sure: boolean;
}

export interface ScanReport {
  findings: ScanFinding[];
  /** Numéros lus qui ne correspondent à aucune carte (« BBB 999 »). */
  unknown: string[];
}

/** Ressemblance minimale d'un nom lu, et à partir de laquelle il est « sûr ». */
const NAME_MIN_SIMILARITY = 0.8;
const NAME_SURE_SIMILARITY = 0.9;
const LANGUAGES = new Set(['EN', 'FR', 'DE', 'IT', 'ES', 'PT', 'JA', 'JP', 'KO', 'RU', 'PH']);

/**
 * Distance d'édition entre deux textes, ou Infinity si elle dépasse `max` (calcul arrêté tôt :
 * on compare beaucoup de fenêtres à beaucoup de noms).
 */
export function boundedDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        (previous[j] ?? Infinity) + 1,
        (current[j - 1] ?? Infinity) + 1,
        (previous[j - 1] ?? Infinity) + cost,
      );
      current.push(value);
      best = Math.min(best, value);
    }
    if (best > max) return Infinity;
    previous = current;
  }
  const distance = previous[b.length] ?? Infinity;
  return distance > max ? Infinity : distance;
}

/** Mots d'une ligne, sans ponctuation, en minuscules et sans accents. */
const tokensOf = (text: string) =>
  normalizeText(text)
    .replace(/[^a-z0-9' -]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t !== '');

interface NameEntry {
  card: Card;
  name: string;
  words: number;
}

/** Les noms sous lesquels on peut lire une carte : français, anglais, de collection, faces. */
function nameEntries(cards: readonly Card[], mainSet: string): NameEntry[] {
  // Les cartes de l'extension principale d'abord : un nom partagé leur revient.
  const ordered = [...cards].sort((a, b) => Number(b.set === mainSet) - Number(a.set === mainSet));
  const seen = new Set<string>();
  const entries: NameEntry[] = [];
  for (const card of ordered) {
    const names = [
      displayName(card),
      card.name,
      card.printedName,
      card.flavorName,
      ...(card.faces ?? []).flatMap((f) => [f.name, f.printedName]),
    ];
    for (const raw of names) {
      if (raw === undefined) continue;
      const name = tokensOf(raw).join(' ');
      if (name.replace(/[^a-z]/g, '').length < 4 || seen.has(name)) continue;
      seen.add(name);
      entries.push({ card, name, words: name.split(' ').length });
    }
  }
  return entries;
}

interface NameHit {
  card: Card;
  similarity: number;
  start: number;
  end: number;
  read: string;
}

/** Les noms trouvés dans une ligne, sans chevauchement, les plus ressemblants d'abord. */
function namesInLine(line: ReadLine, entries: readonly NameEntry[]): NameHit[] {
  const tokens = tokensOf(line.text);
  const hits: NameHit[] = [];
  for (const entry of entries) {
    for (let size = Math.max(1, entry.words - 1); size <= entry.words + 1; size++) {
      for (let start = 0; start + size <= tokens.length; start++) {
        const window = tokens.slice(start, start + size).join(' ');
        const max = Math.floor(entry.name.length * (1 - NAME_MIN_SIMILARITY));
        const distance = boundedDistance(window, entry.name, max);
        if (distance === Infinity) continue;
        hits.push({
          card: entry.card,
          similarity: 1 - distance / Math.max(window.length, entry.name.length),
          start,
          end: start + size,
          read: window,
        });
      }
    }
  }
  hits.sort((a, b) => b.similarity - a.similarity || b.end - b.start - (a.end - a.start));
  const kept: NameHit[] = [];
  for (const hit of hits) {
    if (hit.similarity < NAME_MIN_SIMILARITY) continue;
    if (kept.some((k) => hit.start < k.end && k.start < hit.end)) continue;
    kept.push(hit);
  }
  // Dans l'ordre de lecture, de gauche à droite.
  return kept.sort((a, b) => a.start - b.start);
}

interface NumberHit {
  number: string;
  x: number;
  read: string;
}

const centerOf = (w: ReadWord) => (w.x0 + w.x1) / 2;

/** Numéros de collection d'une ligne : « 0012 M » ou « 123/286 R ». */
function numbersInLine(line: ReadLine): NumberHit[] {
  const hits: NumberHit[] = [];
  line.words.forEach((word, i) => {
    const next = line.words[i + 1];
    const slashed = /^(\d{1,4})\/\d{1,4}$/.exec(word.text);
    const plain = /^\d{1,4}$/.test(word.text) && next && /^[CURMSLTP]$/i.test(next.text);
    const number = slashed?.[1] ?? (plain ? word.text : undefined);
    if (number !== undefined) {
      hits.push({ number, x: centerOf(word), read: `${word.text} ${next?.text ?? ''}`.trim() });
    }
  });
  return hits;
}

/** Codes d'extension d'une ligne : « SPM • FR » donne SPM (la langue est ignorée). */
function setCodesInLine(line: ReadLine): { code: string; x: number }[] {
  return line.words
    .filter((w) => /^[A-Z0-9]{3,5}$/.test(w.text) && !/^\d+$/.test(w.text))
    .filter((w) => !LANGUAGES.has(w.text))
    .map((w) => ({ code: w.text.toLowerCase(), x: centerOf(w) }));
}

interface Tally {
  card: Card;
  byName: number;
  byNumber: number;
  read: string[];
  sure: boolean;
}

/** Reconnaît les cartes lues sur une photo, parmi celles de l'extension et de ses compléments. */
export function recognizeCards(
  lines: readonly ReadLine[],
  cards: readonly Card[],
  mainSet: string,
): ScanReport {
  const entries = nameEntries(cards, mainSet);
  const tallies = new Map<string, Tally>();
  const unknown: string[] = [];
  const tally = (card: Card) => {
    const found = tallies.get(card.id) ?? { card, byName: 0, byNumber: 0, read: [], sure: false };
    tallies.set(card.id, found);
    return found;
  };

  lines.forEach((line, i) => {
    for (const hit of namesInLine(line, entries)) {
      const t = tally(hit.card);
      t.byName += 1;
      t.read.push(hit.read);
      t.sure ||= hit.similarity >= NAME_SURE_SIMILARITY;
    }
    const numbers = numbersInLine(line);
    if (numbers.length === 0) return;
    // Le code d'extension est sur la ligne suivante ; chaque numéro prend le plus proche.
    const codes = setCodesInLine(lines[i + 1] ?? { text: '', words: [] });
    for (const hit of numbers) {
      const nearest = [...codes].sort((a, b) => Math.abs(a.x - hit.x) - Math.abs(b.x - hit.x))[0];
      const input = nearest ? `${nearest.code} ${hit.number}` : hit.number;
      const card = findByCollectorNumber(cards, input, mainSet);
      if (!card) {
        const number = normalizeCollectorNumber(hit.number);
        unknown.push(nearest ? `${nearest.code.toUpperCase()} ${number}` : number);
        continue;
      }
      const t = tally(card);
      t.byNumber += 1;
      t.read.push(nearest ? `${hit.read} · ${nearest.code.toUpperCase()}` : hit.read);
      t.sure = true;
    }
  });

  const findings = [...tallies.values()].map((t): ScanFinding => ({
    card: t.card,
    qty: Math.max(t.byName, t.byNumber),
    evidence: [
      ...(t.byName > 0 ? ['nom' as const] : []),
      ...(t.byNumber > 0 ? ['numéro' as const] : []),
    ],
    read: t.read,
    sure: t.sure,
  }));
  return { findings, unknown };
}
