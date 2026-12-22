import { useEffect, useMemo } from 'react';
import type { Card } from '../../domain/cards/card';
import {
  backdropForCard,
  copyrightOf,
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
}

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
  if (!cards || cards.length === 0) return { code, style, themed, shown: undefined };
  const result = bannerCards(
    cards,
    code,
    { ...prefs, display: 'one' },
    {
      favorites: context.favorites[code],
      representatives: context.sheet?.representatives,
      chosen: prefs.card,
      keywords: keywordsOfSet(context.keywordEdits, context.sheet, name, cards, code),
    },
  );
  const card = result.cards[0];
  const universesBeyond = isUniversesBeyondSet(cards, { code, name });
  const backdrop = card && backdropForCard(card, name, universesBeyond, code);
  // Une carte sans artiste connu n'a pas d'illustration seule : l'extension garde sa couleur.
  if (backdrop?.kind !== 'illustration' || card?.artist === undefined) {
    return { code, style, themed, shown: undefined };
  }
  return {
    code,
    style,
    themed,
    shown: {
      card,
      image: backdrop.image,
      artist: card.artist,
      copyright: copyrightOf(universesBeyond || card.securityStamp === 'triangle', name, [
        card.set,
        code,
      ]),
    },
  };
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
