import type { Card } from '../../domain/cards/card';
import type { BoosterProfile } from '../../domain/boosters/booster-profile';
import {
  emptyOptions,
  openBoosters,
  poolEntries,
  type EmptyOption,
  type OpenedCard,
} from '../../domain/boosters/open-booster';
import type { PoolEntry } from '../../domain/collection/pool';

/*
 * Cas d'usage : ouvrir les boosters simulés d'une extension (6 pour un scellé). Il prend le
 * profil de l'extension, charge ses cartes et celles des extensions que le profil cite (feuille
 * bonus, cartes invitées), puis ouvre les boosters à partir d'une graine : la même graine
 * rejoue la même ouverture. Le résultat sert à remplir un lot, comme des cartes réelles.
 */

/** Nombre de boosters d'un scellé. */
export const SEALED_BOOSTERS = 6;
/** Au plus autant de boosters d'un coup (une boîte de Play Boosters). */
export const MAX_BOOSTERS = 36;

export interface SealedOpening {
  setCode: string;
  seed: string;
  /** Les boosters, dans l'ordre d'ouverture, carte par carte. */
  boosters: OpenedCard[][];
  /** Le contenu du lot qu'ils donnent (quantités par carte). */
  entries: PoolEntry[];
  /** Les autres extensions dont des cartes peuvent sortir : à rattacher au lot. */
  extraSets: string[];
  /** Les possibilités du profil sans aucune carte (rareté absente, feuille non chargée). */
  empty: EmptyOption[];
  /** L'adresse de la source des taux, pour la citer avec « simulation approximative ». */
  source: string;
}

export type OpenSealedResult =
  | { kind: 'opened'; opening: SealedOpening }
  /** L'extension n'a pas encore de profil de booster : rien n'est simulé. */
  | { kind: 'no-profile' };

/** Les extensions citées par un profil, hors la sienne, chacune une fois. */
export function profileExtraSets(profile: BoosterProfile): string[] {
  const codes = profile.slots.flatMap((slot) => slot.options.map((o) => o.set?.toLowerCase()));
  return [...new Set(codes.filter((c): c is string => c !== undefined && c !== profile.set))];
}

export function createOpenSealed(deps: {
  /** Le profil de booster d'une extension, s'il y en a un. */
  profileOf: (setCode: string) => BoosterProfile | undefined;
  /** Les cartes d'une extension (réseau ou cache, selon la politique de cache). */
  loadCards: (setCode: string) => Promise<readonly Card[]>;
  /** Une graine neuve, quand on n'en donne pas (une ouverture nouvelle). */
  newSeed: () => string;
}) {
  return async (
    setCode: string,
    options: { count?: number; seed?: string } = {},
  ): Promise<OpenSealedResult> => {
    const code = setCode.toLowerCase();
    const profile = deps.profileOf(code);
    if (!profile) return { kind: 'no-profile' };
    const count = Math.min(MAX_BOOSTERS, Math.max(1, Math.round(options.count ?? SEALED_BOOSTERS)));
    const seed = options.seed ?? deps.newSeed();
    const extraSets = profileExtraSets(profile);
    const loaded = await Promise.all([code, ...extraSets].map((c) => deps.loadCards(c)));
    // Une carte chargée deux fois (l'extension principale renvoie aussi ses feuilles bonus)
    // ne compte qu'une fois.
    const byId = new Map<string, Card>();
    for (const card of loaded.flat()) byId.set(card.id, card);
    const cards = [...byId.values()];
    const boosters = openBoosters(profile, cards, seed, count);
    return {
      kind: 'opened',
      opening: {
        setCode: code,
        seed,
        boosters,
        entries: poolEntries(boosters),
        extraSets,
        empty: emptyOptions(profile, cards),
        source: profile.source,
      },
    };
  };
}
