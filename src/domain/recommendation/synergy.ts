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

/** Lien possible entre une carte et les cartes qui la soutiennent, calculé une fois par réserve. */
interface SynergyLink {
  /** Thème (« le vol », « les Spider »…) ou manque de créatures pour une aura. */
  kind: 'theme' | 'tribal' | 'needs-creatures';
  topic: string;
  /** Identifiants des cartes de la réserve qui la soutiennent (la carte elle-même comprise si besoin). */
  partners: ReadonlySet<string>;
}

/** Index des synergies d'une réserve : on le construit une fois, puis on l'interroge pour chaque deck. */
export interface SynergyIndex {
  links: ReadonlyMap<string, readonly SynergyLink[]>;
}

/** Prépare les synergies possibles entre toutes les cartes d'une réserve. */
export function buildSynergyIndex(cards: readonly Card[]): SynergyIndex {
  const distinct = [...new Map(cards.map((c) => [c.id, c])).values()];
  const texts = new Map(distinct.map((c) => [c.id, rulesText(c)]));
  const textOf = (c: Card) => texts.get(c.id) ?? '';
  const types = new Set(distinct.flatMap(creatureTypes));
  const links = new Map<string, SynergyLink[]>();

  for (const card of distinct) {
    const text = textOf(card);
    const own: SynergyLink[] = [];
    for (const theme of THEMES) {
      const topic = theme.payoff(card, text);
      if (topic === undefined) continue;
      const partners = distinct.filter((c) => theme.partner(c, textOf(c))).map((c) => c.id);
      own.push({ kind: 'theme', topic, partners: new Set(partners) });
    }
    // Tribal : la carte nomme un type de créature (« other Spiders you control »).
    for (const type of types) {
      const word = type.toLowerCase();
      if (!new RegExp(`\\b(${word}|${word}s)\\b`).test(text)) continue;
      const partners = distinct.filter((c) => creatureTypes(c).includes(type)).map((c) => c.id);
      own.push({ kind: 'tribal', topic: type, partners: new Set(partners) });
    }
    // Auras et équipements ont besoin de créatures à porter.
    if (/\b(Aura|Equipment)\b/.test(card.typeLine) && !/can't (attack|block)/.test(text)) {
      const creatures = distinct.filter(isCreature).map((c) => c.id);
      own.push({ kind: 'needs-creatures', topic: '', partners: new Set(creatures) });
    }
    if (own.length > 0) links.set(card.id, own);
  }
  return { links };
}

/**
 * Synergies actives dans une liste de cartes (un identifiant par exemplaire), d'après l'index
 * de la réserve. Une carte en plusieurs exemplaires n'apparaît qu'une fois ; ses autres
 * exemplaires comptent comme soutiens s'ils en sont.
 */
export function synergiesIn(index: SynergyIndex, cardIds: readonly string[]): Synergy[] {
  const result: Synergy[] = [];
  for (const cardId of new Set(cardIds)) {
    for (const link of index.links.get(cardId) ?? []) {
      const partners = cardIds.filter((id) => link.partners.has(id));
      // La carte ne se soutient pas elle-même : on retire un exemplaire.
      if (link.partners.has(cardId)) partners.splice(partners.indexOf(cardId), 1);
      const n = partners.length;
      if (link.kind === 'needs-creatures') {
        if (n < SYNERGY_RULES.minCreaturesForAuras) {
          result.push({
            cardId,
            bonus: SYNERGY_RULES.auraPenalty,
            reason: `Peu de créatures pour la porter (${n}).`,
            partners,
          });
        }
      } else if (n >= SYNERGY_RULES.minPartners) {
        result.push({
          cardId,
          bonus: bonusFor(n),
          reason:
            link.kind === 'tribal'
              ? `Récompense les ${link.topic} : ${n} cartes de ce type.`
              : `Profite de ${link.topic} : ${n} cartes l’alimentent.`,
          partners,
        });
      }
    }
  }
  return result;
}

/** Synergies de chaque carte avec les autres cartes de la liste (une carte par exemplaire). */
export function findSynergies(cards: readonly Card[]): Synergy[] {
  return synergiesIn(
    buildSynergyIndex(cards),
    cards.map((c) => c.id),
  );
}

/** Somme des bonus de synergie par carte. */
export function synergyBonusByCard(synergies: readonly Synergy[]): Map<string, number> {
  const bonus = new Map<string, number>();
  for (const s of synergies) bonus.set(s.cardId, (bonus.get(s.cardId) ?? 0) + s.bonus);
  return bonus;
}
