import type { Card, Color, Rarity } from '../domain/cards/card';
import type { PoolCard } from '../domain/collection/pool';
import { makeCard } from './fixtures';

/**
 * Réserve fictive d'environ 80 cartes pour tester les recommandations. Tout est inventé :
 * noms, textes et valeurs. Le rouge et le vert sont volontairement les meilleures couleurs.
 */

interface Template {
  name: string;
  cmc: number;
  pips?: number;
  type?: string;
  stats?: [number, number];
  keywords?: string[];
  text?: string;
  rarity?: Rarity;
}

let serial = 0;

/** Fabrique une carte fictive d'une couleur (ou incolore si `color` est absent). */
export function fakeCard(t: Template, color?: Color): Card {
  serial += 1;
  const n = String(serial).padStart(4, '0');
  const pips = color === undefined ? 0 : (t.pips ?? 1);
  const generic = Math.max(0, t.cmc - pips);
  const cost = (generic > 0 ? `{${generic}}` : '') + `{${color ?? ''}}`.repeat(pips);
  const type = t.type ?? 'Creature — Golem';
  const creature = type.includes('Creature');
  return makeCard({
    id: `00000000-0000-0000-0000-00000000${n}`,
    oracleId: undefined,
    collectorNumber: String(serial),
    name: t.name,
    manaCost: t.cmc === 0 && pips === 0 ? '{0}' : cost,
    cmc: t.cmc,
    colors: color === undefined ? [] : [color],
    colorIdentity: color === undefined ? [] : [color],
    typeLine: type,
    oracleText: t.text ?? (t.keywords ?? []).join(', '),
    power: creature ? String(t.stats?.[0] ?? 2) : undefined,
    toughness: creature ? String(t.stats?.[1] ?? 2) : undefined,
    keywords: t.keywords ?? [],
    rarity: t.rarity ?? 'common',
  });
}

/** Cartes communes à chaque couleur ; `strong` ajoute du retrait et des corps efficaces. */
function colorCards(color: Color, label: string, strong: boolean): Card[] {
  const bodies: Template[] = strong
    ? [
        { name: `${label} Éclaireur`, cmc: 1, stats: [1, 2] },
        { name: `${label} Pisteur`, cmc: 2, stats: [3, 2] },
        { name: `${label} Garde`, cmc: 2, stats: [2, 3], keywords: ['Vigilance'] },
        { name: `${label} Faucon`, cmc: 2, stats: [2, 1], keywords: ['Flying'] },
        { name: `${label} Brute`, cmc: 3, stats: [3, 4] },
        { name: `${label} Chasseur`, cmc: 3, stats: [3, 3], keywords: ['Trample'] },
        { name: `${label} Griffon`, cmc: 4, stats: [3, 3], keywords: ['Flying'] },
        { name: `${label} Colosse`, cmc: 4, stats: [5, 4] },
        { name: `${label} Titan`, cmc: 5, stats: [5, 5], keywords: ['Trample'] },
        { name: `${label} Ancien`, cmc: 6, stats: [6, 6] },
        {
          name: `${label} Champion`,
          cmc: 3,
          stats: [3, 3],
          keywords: ['Deathtouch'],
          rarity: 'rare',
        },
      ]
    : [
        { name: `${label} Badaud`, cmc: 2, stats: [1, 1] },
        { name: `${label} Errant`, cmc: 3, stats: [2, 2] },
        { name: `${label} Veilleur`, cmc: 3, stats: [1, 3] },
        { name: `${label} Lourdaud`, cmc: 5, stats: [3, 3] },
        { name: `${label} Mur`, cmc: 2, stats: [0, 4], keywords: ['Defender'] },
        { name: `${label} Géant`, cmc: 7, stats: [5, 5] },
      ];
  const spells: Template[] = strong
    ? [
        {
          name: `${label} Éclair`,
          cmc: 1,
          type: 'Instant',
          text: 'X deals 3 damage to any target.',
        },
        {
          name: `${label} Fin`,
          cmc: 3,
          type: 'Sorcery',
          text: 'Destroy target creature.',
          rarity: 'uncommon',
        },
        {
          name: `${label} Élan`,
          cmc: 1,
          type: 'Instant',
          text: 'Target creature gets +2/+2 until end of turn.',
        },
        { name: `${label} Savoir`, cmc: 3, type: 'Sorcery', text: 'Draw two cards.' },
      ]
    : [
        {
          name: `${label} Refus`,
          cmc: 2,
          type: 'Instant',
          text: 'Counter target spell unless its controller pays {1}.',
        },
        {
          name: `${label} Rumeur`,
          cmc: 2,
          type: 'Sorcery',
          text: 'Target player mills two cards.',
        },
      ];
  return [...bodies, ...spells].map((t) => fakeCard(t, color));
}

/** Réserve complète : rouge et vert forts, les autres faibles, quelques incolores. */
export function fictionalPool(): PoolCard[] {
  const cards = [
    ...colorCards('R', 'Braise', true),
    ...colorCards('G', 'Sylve', true),
    ...colorCards('W', 'Aube', false),
    ...colorCards('U', 'Brume', false),
    ...colorCards('B', 'Ombre', false),
    fakeCard({ name: 'Golem de Fer', cmc: 4, stats: [3, 3], type: 'Artifact Creature — Golem' }),
    fakeCard({ name: 'Talisman Terne', cmc: 2, type: 'Artifact', text: '{T}: Add {C}.' }),
  ];
  // Deux exemplaires des créatures à 2 manas, comme dans un vrai lot.
  return cards.map((card) => ({
    card,
    qty: card.cmc === 2 && card.typeLine.includes('Creature') ? 2 : 1,
  }));
}
