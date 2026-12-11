/**
 * Synergies entre les cartes d'un même ensemble (une réserve ou un deck) : une carte vaut plus
 * quand d'autres cartes la soutiennent. Chaque règle compte les « soutiens » présents et donne
 * un bonus à la carte qui en profite, avec la raison en français.
 */
import type { Card } from '../cards/card';
import { rulesText } from './card-evaluation';

export interface Synergy {
  /** Carte qui profite de la synergie. */
  cardId: string;
  /** Bonus ajouté à sa note (négatif pour un manque, par exemple une aura sans créatures). */
  bonus: number;
  reason: string;
  /** Cartes qui la soutiennent. */
  partners: string[];
}

/** Seuils et poids des synergies, réglables ici. */
export const SYNERGY_RULES = {
  /** Soutiens nécessaires avant qu'une synergie compte. */
  minPartners: 3,
  /** Bonus par soutien au-delà du minimum, plafonné. */
  bonusPerPartner: 0.15,
  baseBonus: 0.3,
  maxBonus: 0.8,
  /** Créatures en dessous desquelles auras et équipements perdent de leur intérêt. */
  minCreaturesForAuras: 13,
  auraPenalty: -0.5,
} as const;

/** Types de créature tirés de la ligne de type (« Creature — Human Spider » → Human, Spider). */
export function creatureTypes(card: Card): string[] {
  const types =
    card.faces !== undefined ? card.faces.map((f) => f.typeLine) : card.typeLine.split('//');
  return [
    ...new Set(
      types
        .filter((t) => /\bCreature\b/.test(t))
        .flatMap((t) => (t.split('—')[1] ?? '').trim().split(/\s+/))
        .filter((t) => t.length > 0),
    ),
  ];
}

const isCreature = (c: Card) => /\bCreature\b/.test(c.typeLine);
const isInstantOrSorcery = (c: Card) => /\b(Instant|Sorcery)\b/.test(c.typeLine);
const isArtifact = (c: Card) => /\bArtifact\b/.test(c.typeLine);

interface Rule {
  /** La carte profite-t-elle de ce thème ? Renvoie la raison, ou undefined. */
  payoff: (card: Card, text: string) => string | undefined;
  /** Les autres cartes qui la soutiennent. */
  partner: (card: Card, text: string) => boolean;
}

const THEMES: Rule[] = [
  {
    payoff: (_, t) =>
      /(creatures?|you control) with flying|flying creatures?/.test(t) ? 'le vol' : undefined,
    partner: (c) => c.keywords.includes('Flying'),
  },
  {
    payoff: (_, t) => (/\+1\/\+1 counters? on/.test(t) ? 'les marqueurs +1/+1' : undefined),
    partner: (_, t) => t.includes('+1/+1 counter'),
  },
  {
    payoff: (_, t) =>
      /whenever you cast (an instant or sorcery|a noncreature) spell|instant (and|or) sorcery cards? in your graveyard/.test(
        t,
      )
        ? 'les éphémères et rituels'
        : undefined,
    partner: (c) => isInstantOrSorcery(c),
  },
  {
    payoff: (_, t) =>
      /artifacts? you control|for each artifact/.test(t) ? 'les artefacts' : undefined,
    partner: (c) => isArtifact(c),
  },
];

/** Bonus selon le nombre de soutiens. */
function bonusFor(partners: number): number {
  const r = SYNERGY_RULES;
  const bonus = r.baseBonus + (partners - r.minPartners) * r.bonusPerPartner;
  return Math.round(Math.min(r.maxBonus, bonus) * 100) / 100;
}

/** Synergies de chaque carte avec les autres cartes de la liste (une carte par exemplaire). */
export function findSynergies(cards: readonly Card[]): Synergy[] {
  const texts = new Map(cards.map((c) => [c.id, rulesText(c)]));
  const textOf = (c: Card) => texts.get(c.id) ?? '';
  const result: Synergy[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    const text = textOf(card);
    const others = cards.filter((c) => c !== card);

    for (const theme of THEMES) {
      const topic = theme.payoff(card, text);
      if (topic === undefined) continue;
      const partners = others.filter((c) => theme.partner(c, textOf(c))).map((c) => c.id);
      if (partners.length >= SYNERGY_RULES.minPartners) {
        result.push({
          cardId: card.id,
          bonus: bonusFor(partners.length),
          reason: `Profite de ${topic} : ${partners.length} cartes l’alimentent.`,
          partners,
        });
      }
    }

    // Tribal : la carte nomme un type de créature (« other Spiders you control »).
    for (const type of new Set(others.flatMap(creatureTypes))) {
      const plural = type.toLowerCase() + 's';
      if (!new RegExp(`\\b(${type.toLowerCase()}|${plural})\\b`).test(text)) continue;
      const partners = others.filter((c) => creatureTypes(c).includes(type)).map((c) => c.id);
      if (partners.length >= SYNERGY_RULES.minPartners) {
        result.push({
          cardId: card.id,
          bonus: bonusFor(partners.length),
          reason: `Récompense les ${type} : ${partners.length} cartes de ce type.`,
          partners,
        });
      }
    }

    // Auras et équipements ont besoin de créatures à porter.
    if (/\b(Aura|Equipment)\b/.test(card.typeLine) && !/can't (attack|block)/.test(text)) {
      const creatures = others.filter(isCreature).map((c) => c.id);
      if (creatures.length < SYNERGY_RULES.minCreaturesForAuras) {
        result.push({
          cardId: card.id,
          bonus: SYNERGY_RULES.auraPenalty,
          reason: `Peu de créatures pour la porter (${creatures.length}).`,
          partners: creatures,
        });
      }
    }
  }
  return result;
}

/** Somme des bonus de synergie par carte. */
export function synergyBonusByCard(synergies: readonly Synergy[]): Map<string, number> {
  const bonus = new Map<string, number>();
  for (const s of synergies) bonus.set(s.cardId, (bonus.get(s.cardId) ?? 0) + s.bonus);
  return bonus;
}
