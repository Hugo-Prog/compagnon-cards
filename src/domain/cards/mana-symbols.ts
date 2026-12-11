/**
 * Lecture des symboles de mana et d'action écrits entre accolades par Scryfall,
 * par exemple « {2}{R} » ou « {T}: Add {G}. ».
 */

/** Morceau d'un texte de carte : du texte simple ou un symbole (sans accolades). */
export type TextSegment = { kind: 'text'; text: string } | { kind: 'symbol'; code: string };

const SYMBOL = /\{([^{}]+)\}/g;

/** « {2}{R} » donne ['2', 'R']. */
export function parseManaCost(cost: string): string[] {
  return [...cost.matchAll(SYMBOL)].map((m) => m[1] ?? '');
}

/** Découpe un texte en morceaux de texte et en symboles, dans l'ordre. */
export function splitSymbols(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(SYMBOL)) {
    if (match.index > last) segments.push({ kind: 'text', text: text.slice(last, match.index) });
    segments.push({ kind: 'symbol', code: match[1] ?? '' });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: 'text', text: text.slice(last) });
  return segments;
}

const COLOR_NAMES: Record<string, string> = {
  W: 'blanc',
  U: 'bleu',
  B: 'noir',
  R: 'rouge',
  G: 'vert',
  C: 'incolore',
  S: 'de neige',
};

/** Description française d'un symbole, pour les lecteurs d'écran (« un mana rouge »). */
export function describeSymbol(code: string): string {
  if (/^\d+$/.test(code)) {
    const n = Number(code);
    return n <= 1 ? `${code} mana générique` : `${code} manas génériques`;
  }
  const fixed: Record<string, string> = {
    X: 'X manas génériques',
    Y: 'Y manas génériques',
    Z: 'Z manas génériques',
    T: 'engager',
    Q: 'dégager',
    E: 'un pion énergie',
    P: 'un mana phyrexian',
    '½': 'un demi-mana générique',
    '∞': 'une infinité de manas',
  };
  if (code in fixed) return fixed[code] ?? code;
  const color = COLOR_NAMES[code];
  if (color) return `un mana ${color}`;

  const parts = code.split('/');
  if (parts.length === 2 && parts[1] === 'P') {
    return `un mana ${COLOR_NAMES[parts[0] ?? ''] ?? parts[0] ?? ''} phyrexian`;
  }
  if (parts.length >= 2) {
    const names = parts.map((p) => (/^\d+$/.test(p) ? `${p} générique` : (COLOR_NAMES[p] ?? p)));
    return `un mana hybride ${names.join(' ou ')}`;
  }
  return code;
}

/** Icône d'un symbole : code sans accolades (« R », « W/U », « T ») et adresse de son image. */
export interface ManaSymbol {
  code: string;
  svgUri: string;
}
