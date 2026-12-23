import { useEffect, useMemo } from 'react';
import { artistOf, type Card } from '../../domain/cards/card';
import {
  backdropForCard,
  cardCopyright,
  isUniversesBeyondSet,
} from '../../domain/game/card-backdrop';
import { bannerCards } from '../../domain/sets/banner';
import {
  defaultStyle,
  styleOf,
  type SetStyle,
  type SetStyleSheet,
} from '../../domain/sets/set-style';
import { useServices } from '../app/services';
import { useFavorites, type BackdropFavorites } from '../backdrop/backdrop-favorites';
import { defaultBannerPrefs, loadBannerPrefs, type AllBannerPrefs } from './banner-prefs';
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

/** L'allure d'une extension : fonction pure, testée sans écran. */
export function setLook(
  input: SetLookInput,
  context: {
    sheet: SetStyleSheet | undefined;
    prefs: AllBannerPrefs;
    favorites: BackdropFavorites;
    /** Les mots-clés ajoutés ou retirés dans les Réglages, par extension. */
    keywordEdits: AllKeywordEdits;
  },
): SetLook {
  const { code, name, cards } = input;
  const prefs = context.prefs[code] ?? defaultBannerPrefs(seedOf(code));
  const style =
    styleOf(context.sheet, prefs.style) ?? defaultStyle((cards ?? []).map((c) => c.colors));
  const themed = context.sheet !== undefined;
  if (!cards || cards.length === 0) return { code, style, themed, shown: undefined, strip: [] };
  // Les mots-clés effectifs de l'extension (ceux de sa fiche et de ses noms récurrents, plus ou
  // moins ceux que la personne a ajoutés ou retirés dans les Réglages).
  const keywords = keywordsOfSet(context.keywordEdits, context.sheet, name, cards, code);
  const options = {
    favorites: context.favorites[code],
    representatives: context.sheet?.representatives,
    chosen: prefs.card,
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
