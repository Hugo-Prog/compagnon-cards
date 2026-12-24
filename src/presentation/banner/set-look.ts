import { useEffect, useMemo } from 'react';
import { artistOf, type Card } from '../../domain/cards/card';
import {
  backdropForCard,
  cardCopyright,
  isUniversesBeyondSet,
} from '../../domain/game/card-backdrop';
import { bannerCards, representativeCards, type BannerChoice } from '../../domain/sets/banner';
import {
  defaultStyle,
  styleOf,
  type SetStyle,
  type SetStyleSheet,
} from '../../domain/sets/set-style';
import { useServices } from '../app/services';
import { useFavorites, type BackdropFavorites } from '../backdrop/backdrop-favorites';
import {
  defaultBannerPrefs,
  loadBannerPrefs,
  type AllBannerPrefs,
  type BannerPrefs,
} from './banner-prefs';
import { keywordsOfSet, useKeywordEdits, type AllKeywordEdits } from './keyword-edits';
import { FONT_FAMILIES, loadStyleFont } from './style-fonts';

/*
 * L'allure d'une extension hors de son écran (Mes cartes, Decks) : le style de sa fiche (ou la
 * couleur dominante de ses cartes) et l'illustration de son bandeau, avec son crédit. Ainsi une
 * extension garde partout les couleurs, la police et l'image qu'on lui a choisies.
 */

/** L'illustration montrée pour une extension, avec ce que CLAUDE.md impose d'afficher à côté. */
export interface ShownIllustration {
  card: Card;
  image: string;
  artist: string;
  copyright: string;
}

export interface SetLook {
  code: string;
  style: SetStyle;
  /**
   * Vrai si le style vient d'une fiche : ses couleurs peuvent alors habiller la carte de
   * l'extension. Le style par défaut renvoie aux variables de l'appli, qu'on ne redéfinit pas.
   */
  themed: boolean;
  shown: ShownIllustration | undefined;
  /**
   * Ses illustrations pour la bande d'un écran qui réunit plusieurs extensions (Mes cartes,
   * Decks) : celle de son bandeau d'abord (`shown`), puis les suivantes de la même source, au
   * plus `STRIP_SIZE`. Vide sans illustration.
   */
  strip: readonly ShownIllustration[];
}

/**
 * Combien d'illustrations une bande réunie montre au moins, quand ses extensions en ont assez :
 * de quoi remplir un très grand écran sans y répéter une illustration. C'est aussi le plus
 * qu'une seule extension y apporte.
 */
export const STRIP_SIZE = 8;

/** Ce qu'il faut savoir d'une extension pour calculer son allure. */
export interface SetLookInput {
  code: string;
  name: string;
  /** Ses cartes, une fois chargées. */
  cards: readonly Card[] | undefined;
}

/** Graine stable par extension, quand son bandeau n'a jamais été réglé. */
function seedOf(code: string): number {
  let hash = 0;
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return hash / 997;
}

/** Ce que la personne a réglé et qui compte dans le choix d'une illustration. */
export interface SetLookContext {
  sheet: SetStyleSheet | undefined;
  prefs: AllBannerPrefs;
  favorites: BackdropFavorites;
  /** Les mots-clés ajoutés ou retirés dans les Réglages, par extension. */
  keywordEdits: AllKeywordEdits;
}

/** Les réglages du bandeau d'une extension, avec une graine stable s'ils n'ont jamais changé. */
const prefsOf = (prefs: AllBannerPrefs, code: string): BannerPrefs =>
  prefs[code] ?? defaultBannerPrefs(seedOf(code));

/** De quoi choisir une illustration parmi les cartes d'une extension, et la créditer. */
function illustrationTools(
  code: string,
  name: string,
  cards: readonly Card[],
  context: SetLookContext,
) {
  // Les mots-clés effectifs de l'extension (ceux de sa fiche et de ses noms récurrents, plus ou
  // moins ceux que la personne a ajoutés ou retirés dans les Réglages).
  const keywords = keywordsOfSet(context.keywordEdits, context.sheet, name, cards, code);
  const options = {
    favorites: context.favorites[code],
    representatives: context.sheet?.representatives,
    chosen: prefsOf(context.prefs, code).card,
    keywords,
  };
  const universesBeyond = isUniversesBeyondSet(cards, { code, name });
  /** L'illustration seule d'une carte et son crédit ; rien pour une carte sans artiste connu. */
  const illustrated = (card: Card): ShownIllustration | undefined => {
    const backdrop = backdropForCard(card, name, universesBeyond, code);
    const artist = artistOf(card);
    if (backdrop?.kind !== 'illustration' || artist === undefined) return undefined;
    return {
      card,
      image: backdrop.image,
      artist,
      copyright: cardCopyright(card, { code, name }, universesBeyond),
    };
  };
  return { keywords, options, illustrated };
}

/**
 * L'illustration du bloc d'une extension dans l'écran Extensions, toujours la même d'une visite
 * à l'autre (maquette v20, planche « Les trois états », et décision de Hugo du 24 décembre 2026) :
 * la carte choisie pour son bandeau ; sinon la première de ses cartes étoilées, s'il y en a ; sinon le
 * choix automatique du bandeau, une carte marquante. « Mon image » reste réservée au bandeau.
 *
 * Une carte sans illustration seule (ni artiste connu) est passée : le bloc prend la suivante de
 * la même source, puis n'importe quelle autre de l'extension. Rien, si aucune n'en a.
 */
export function blockIllustration(
  { code, name, cards }: SetLookInput,
  context: SetLookContext,
): ShownIllustration | undefined {
  if (!cards || cards.length === 0) return undefined;
  const { source, seed } = prefsOf(context.prefs, code);
  const { options, illustrated } = illustrationTools(code, name, cards, context);
  const firstIllustrated = (pool: readonly Card[]) => {
    for (const card of pool) {
      const shown = illustrated(card);
      if (shown) return shown;
    }
    return undefined;
  };
  // Le choix de la personne : la carte du bandeau, puis ses étoiles dans l'ordre où elle les a mises.
  const own = [
    ...(source === 'chosen' && options.chosen ? [options.chosen] : []),
    ...(options.favorites ?? []),
  ];
  const automatic = (choice: BannerChoice) =>
    firstIllustrated(
      bannerCards(cards, code, choice, { ...options, favorites: undefined, chosen: undefined })
        .cards,
    );
  return (
    firstIllustrated(representativeCards(cards, own)) ??
    // Sans étoile, « favorites » donne les cartes de la fiche, puis les marquantes, puis les terrains.
    automatic({ source: 'favorites', seed, display: 'one' }) ??
    automatic({ source: 'favorites', seed, display: 'scroll' }) ??
    automatic({ source: 'all', seed, display: 'scroll' })
  );
}

/** L'allure d'une extension : fonction pure, testée sans écran. */
export function setLook(input: SetLookInput, context: SetLookContext): SetLook {
  const { code, name, cards } = input;
  const prefs = prefsOf(context.prefs, code);
  const style =
    styleOf(context.sheet, prefs.style) ?? defaultStyle((cards ?? []).map((c) => c.colors));
  const themed = context.sheet !== undefined;
  if (!cards || cards.length === 0) return { code, style, themed, shown: undefined, strip: [] };
  const { keywords, options, illustrated } = illustrationTools(code, name, cards, context);
  const first = bannerCards(cards, code, { ...prefs, display: 'one' }, options).cards[0];
  // Une carte sans artiste connu n'a pas d'illustration seule : l'extension garde sa couleur.
  const shown = first && illustrated(first);
  if (!shown) return { code, style, themed, shown: undefined, strip: [] };
  // Pour la bande : la suite de la même source, dans l'ordre de son tapis roulant ; une source
  // trop courte (une carte choisie, peu d'étoiles) est complétée par les cartes marquantes.
  const scroll = { ...prefs, display: 'scroll' as const };
  const more = [
    ...bannerCards(cards, code, scroll, options).cards,
    ...bannerCards(cards, code, { ...scroll, source: 'emblematic' }, { keywords }).cards,
  ];
  const strip = [shown];
  const seen = new Set([shown.image]);
  for (const card of more) {
    if (strip.length >= STRIP_SIZE) break;
    const next = illustrated(card);
    if (!next || seen.has(next.image)) continue;
    seen.add(next.image);
    strip.push(next);
  }
  return { code, style, themed, shown, strip };
}

/**
 * La bande d'un écran qui réunit plusieurs extensions : leurs illustrations à tour de rôle (la
 * première de chacune, puis la deuxième…), pour que chaque extension se voie vite. Chacune en
 * apporte autant, juste assez pour en réunir au moins `STRIP_SIZE` : huit extensions ou plus,
 * une seule chacune (celle de son bandeau) ; une seule extension, jusqu'à huit.
 */
export function gatheredStrip(looks: readonly SetLook[]): ShownIllustration[] {
  const sets = looks.filter((l) => l.strip.length > 0);
  if (sets.length === 0) return [];
  const each = Math.ceil(STRIP_SIZE / sets.length);
  const strip: ShownIllustration[] = [];
  const seen = new Set<string>();
  for (let turn = 0; turn < each; turn++) {
    for (const look of sets) {
      const next = look.strip[turn];
      if (!next || seen.has(next.image)) continue;
      seen.add(next.image);
      strip.push(next);
    }
  }
  return strip;
}

/** L'allure de plusieurs extensions ; les polices de leurs fiches sont chargées au besoin. */
export function useSetLooks(inputs: readonly SetLookInput[]): Readonly<Record<string, SetLook>> {
  const { setStyles } = useServices();
  const favorites = useFavorites();
  const keywordEdits = useKeywordEdits();
  const looks = useMemo(() => {
    const prefs = loadBannerPrefs();
    return Object.fromEntries(
      inputs.map((input) => [
        input.code,
        setLook(input, { sheet: setStyles[input.code], prefs, favorites, keywordEdits }),
      ]),
    );
  }, [inputs, setStyles, favorites, keywordEdits]);
  useEffect(() => {
    for (const look of Object.values(looks)) if (look.style.font) loadStyleFont(look.style.font);
  }, [looks]);
  return looks;
}

/** Les variables CSS du bandeau d'une extension (couleur, fond, titre, accent, police). */
export function bannerVariables(style: SetStyle): Record<string, string> {
  return {
    '--bandeau-rgb': style.gradient.join(' '),
    '--bandeau-fond': style.background,
    '--bandeau-titre': style.title,
    '--bandeau-accent': style.accent,
    '--bandeau-police': style.font ? FONT_FAMILIES[style.font] : 'var(--police-titres)',
  };
}
