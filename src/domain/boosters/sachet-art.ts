import type { Card } from '../cards/card';
import { backdropCandidates } from '../game/card-backdrop';
import { seededRandom, shuffled, type Random } from '../recommendation/random';
import { bannerCards, representativeCards, type BannerChoice } from '../sets/banner';
import { keywordMatcher } from '../sets/set-keywords';
import { printingsOf } from './printing';

/*
 * L'illustration de chaque sachet d'un scellé simulé. Un sachet n'imite jamais un emballage
 * officiel : il montre l'illustration seule (art_crop) d'une carte de l'extension, sous un
 * dégradé, avec l'artiste et le copyright dans la même vue (l'écran s'en charge). Fonction
 * pure ; le hasard est tiré de la graine de l'ouverture.
 */

/** Ce que montre un sachet : l'illustration d'une carte, ou l'image importée de la personne. */
export type SachetArt = { kind: 'card'; card: Card } | { kind: 'image' };

/** Le réglage du bandeau de l'extension, tel que la personne l'a laissé. */
export interface SachetBannerSetting extends BannerChoice {
  /** La carte choisie dans la galerie (source « Une carte choisie »). */
  chosen?: string | null | undefined;
}

export interface SachetArtInput {
  /** Les cartes chargées pour l'ouverture (extension et feuilles bonus). */
  cards: readonly Card[];
  setCode: string;
  /** La graine de l'ouverture. */
  seed: string;
  /** Nombre de sachets (6 pour un scellé). */
  count: number;
  /** Le réglage du bandeau de l'extension ; absent si rien n'a été réglé. */
  banner?: SachetBannerSetting | undefined;
  /** Les cartes étoilées de l'extension (clés « code/numéro »). */
  favorites?: readonly string[] | undefined;
  /** Les cartes représentatives de sa fiche, à défaut d'étoile. */
  representatives?: readonly string[] | undefined;
  /** Vrai si la personne a importé une image pour cette extension (« Mon image »). */
  hasOwnImage?: boolean | undefined;
  /** Les mots-clés de l'extension (voir `setKeywords`). */
  keywords: readonly string[];
}

/** La même illustration sur tous les sachets. */
const same = (art: SachetArt, count: number): SachetArt[] =>
  Array.from({ length: count }, () => art);

/** Une illustration par sachet, dans l'ordre donné, en recommençant s'il en manque. */
function cycle(cards: readonly Card[], count: number): SachetArt[] {
  if (cards.length === 0) return [];
  return Array.from({ length: count }, (_, i) => cards[i % cards.length])
    .filter((card): card is Card => card !== undefined)
    .map((card) => ({ kind: 'card', card }));
}

/**
 * Rang d'une carte pour orner un sachet, du meilleur au moins bon : d'abord les cartes dont le
 * nom contient un mot-clé (mythiques, puis rares, puis les autres), puis les mythiques
 * légendaires, les mythiques, les rares, et enfin le reste.
 */
function tierOf(card: Card, hasKeyword: boolean): [number, number] {
  const mythic = card.rarity === 'mythic';
  if (hasKeyword) return [0, mythic ? 0 : card.rarity === 'rare' ? 1 : 2];
  if (mythic && /\bLegendary\b/.test(card.typeLine)) return [1, 0];
  if (mythic) return [2, 0];
  if (card.rarity === 'rare') return [3, 0];
  return [4, 0];
}

/**
 * Le choix automatique (bandeau en défilement, ou rien de réglé) : les meilleures cartes selon
 * `tierOf`, en préférant les impressions principales qui sortent des boosters ; à rang égal, la
 * graine décide. Toutes différentes s'il y en a assez, puis mélangées entre les sachets.
 */
function automatic(input: SachetArtInput, random: Random): SachetArt[] {
  const candidates = backdropCandidates(input.cards, input.setCode);
  const printings = printingsOf(input.cards);
  const hasKeyword = keywordMatcher(input.keywords);
  const ranked = candidates
    .map((card) => ({
      card,
      tier: tierOf(card, hasKeyword(card)),
      main: card.booster && printings.get(card.id) === 'main' ? 0 : 1,
      roll: random(),
    }))
    .sort(
      (a, b) =>
        a.tier[0] - b.tier[0] || a.tier[1] - b.tier[1] || a.main - b.main || a.roll - b.roll,
    );
  const best = ranked.slice(0, input.count).map((r) => r.card);
  return cycle(shuffled(best, random), input.count);
}

/**
 * Les illustrations des sachets d'un scellé. D'abord le réglage du bandeau de l'extension :
 * - « Une carte choisie » : cette carte sur tous les sachets ;
 * - « Mes favorites » : une favorite par sachet (sans étoile, les cartes de la fiche) ;
 * - une seule illustration de « Terrains », « Marquantes » ou « Toutes » : la carte du bandeau ;
 * - « Mon image » : l'image importée par la personne, sur tous les sachets.
 * Sinon (bandeau en défilement, rien de réglé, ou réglage sans carte) : le choix automatique,
 * qui préfère les cartes dont le nom contient un mot-clé de l'extension.
 * Rend `count` illustrations, ou aucune si l'extension n'a aucune carte illustrée.
 */
export function sachetIllustrations(input: SachetArtInput): SachetArt[] {
  const { cards, setCode, banner, count } = input;
  const random = seededRandom(`${input.seed}/sachets`);
  const favoritesOrSheet = (): SachetArt[] | undefined => {
    const starred = representativeCards(cards, input.favorites ?? []);
    const listed =
      starred.length > 0 ? starred : representativeCards(cards, input.representatives ?? []);
    return listed.length > 0 ? cycle(shuffled(listed, random), count) : undefined;
  };
  const fromBanner = (): SachetArt[] | undefined => {
    if (banner === undefined) return undefined;
    switch (banner.source) {
      case 'chosen': {
        const card = banner.chosen ? representativeCards(cards, [banner.chosen])[0] : undefined;
        return card ? same({ kind: 'card', card }, count) : favoritesOrSheet();
      }
      case 'favorites':
        return favoritesOrSheet();
      case 'image':
        return input.hasOwnImage === true ? same({ kind: 'image' }, count) : undefined;
      case 'lands':
      case 'emblematic':
      case 'all': {
        if (banner.display === 'scroll') return undefined;
        // Le bandeau ne voit que les cartes de l'extension : les feuilles bonus du scellé
        // (« mar » pour SPM) sont écartées, pour tirer exactement la carte du bandeau.
        const own = cards.filter((c) => c.set === setCode);
        const card = bannerCards(own, setCode, banner, {
          favorites: input.favorites,
          representatives: input.representatives,
          keywords: input.keywords,
        }).cards[0];
        return card ? same({ kind: 'card', card }, count) : undefined;
      }
    }
  };
  return fromBanner() ?? automatic(input, random);
}
