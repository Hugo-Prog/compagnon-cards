import { useEffect } from 'react';
import { styleOf, type SetStyle } from '../../domain/sets/set-style';
import { setForcedMode, useAppearance } from '../app/appearance';
import { useServices } from '../app/services';
import { FONT_FAMILIES, loadStyleFont } from './style-fonts';

/*
 * Les couleurs et les formes de la fiche d'une extension, sur tout l'écran de l'extension : le
 * fond, les surfaces, le texte, l'accent des boutons et des onglets. Elles redéfinissent les
 * variables de la charte (`themes.css`) sur <html> tant que l'écran est ouvert, puis rendent
 * les valeurs d'avant. Les nuances sont mélangées en CSS (`color-mix`) à partir des trois
 * couleurs de la fiche : fond, titre, accent.
 */

const LIGHT = 'rgb(244 241 234)';

/** Les variables de la charte que prend une fiche, d'après son ton. */
export function ficheVariables(style: SetStyle): Record<string, string> {
  const b = style.background;
  const a = style.accent;
  const common = {
    '--fond': b,
    '--accent': a,
    '--or': a,
    '--onglet-actif-texte': a,
    '--onglet-actif-texte-large': a,
    '--onglet-gemme': a,
    '--bordure': `color-mix(in srgb, ${a} 28%, transparent)`,
    '--bordure-forte': `color-mix(in srgb, ${a} 55%, transparent)`,
    '--barre-onglets-fond': `color-mix(in srgb, ${b} 92%, transparent)`,
    '--filet-titre': `linear-gradient(90deg, ${a}, transparent)`,
    '--fond-decor': 'none',
    '--etoiles': 'none',
    // Les titres de l'écran prennent la police de la fiche.
    ...(style.font ? { '--police-titres': FONT_FAMILIES[style.font] } : {}),
  };
  if (style.tone === 'clair') {
    return {
      ...common,
      '--surface': `color-mix(in srgb, ${b} 94%, black)`,
      '--surface-pleine': `color-mix(in srgb, ${b} 94%, black)`,
      '--surface-douce': `color-mix(in srgb, ${b} 88%, black)`,
      '--champ': `color-mix(in srgb, ${b} 97%, black)`,
      '--texte': style.title,
      '--texte-doux': `color-mix(in srgb, ${style.title} 72%, ${b})`,
      '--accent-clair': `color-mix(in srgb, ${a} 80%, white)`,
      '--or-clair': `color-mix(in srgb, ${a} 80%, white)`,
      '--sur-accent': LIGHT,
      '--sur-or': LIGHT,
      '--lien': a,
    };
  }
  return {
    ...common,
    '--surface': `color-mix(in srgb, ${b} 86%, white)`,
    '--surface-pleine': `color-mix(in srgb, ${b} 88%, white)`,
    '--surface-douce': `color-mix(in srgb, ${b} 80%, white)`,
    '--champ': `color-mix(in srgb, ${b} 80%, black)`,
    '--texte': `color-mix(in srgb, ${a} 10%, ${LIGHT})`,
    '--texte-doux': `color-mix(in srgb, ${a} 25%, rgb(176 180 190))`,
    '--accent-clair': `color-mix(in srgb, ${a} 75%, white)`,
    '--or-clair': `color-mix(in srgb, ${a} 75%, white)`,
    '--sur-accent': b,
    '--sur-or': b,
    '--lien': `color-mix(in srgb, ${a} 70%, white)`,
  };
}

/** Pose les couleurs et la forme d'une fiche sur la page, le temps que l'écran est ouvert. */
export function useFicheTheme(style: SetStyle | undefined, active: boolean): void {
  const key = style && active ? JSON.stringify(style) : '';
  useEffect(() => {
    if (!style || !active || typeof document === 'undefined') return;
    const root = document.documentElement;
    const variables = ficheVariables(style);
    const before: [string, string][] = Object.keys(variables).map((name) => [
      name,
      root.style.getPropertyValue(name),
    ]);
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
    if (style.font) loadStyleFont(style.font);
    // Un style a son propre ton (Logo blanc est clair) : il passe avant le réglage Sombre/Clair.
    setForcedMode(style.tone);
    const shapeBefore = root.dataset.forme;
    if (style.shape) root.dataset.forme = style.shape;
    else Reflect.deleteProperty(root.dataset, 'forme');
    const meta = document.querySelector('meta[name="theme-color"]');
    const colorBefore = meta?.getAttribute('content');
    if (style.background.startsWith('#')) meta?.setAttribute('content', style.background);
    return () => {
      for (const [name, value] of before) {
        if (value) root.style.setProperty(name, value);
        else root.style.removeProperty(name);
      }
      if (shapeBefore) root.dataset.forme = shapeBefore;
      else Reflect.deleteProperty(root.dataset, 'forme');
      if (colorBefore) meta?.setAttribute('content', colorBefore);
      setForcedMode(undefined);
    };
    // La fiche est comparée par sa valeur (`key`), pas par son identité.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** Le style choisi pour l'ambiance « Celle d'une extension, partout », s'il existe encore. */
export function useChosenFiche(): SetStyle | undefined {
  const { ambiance, fiche } = useAppearance();
  const { setStyles } = useServices();
  if (ambiance !== 'fiche' || fiche === null) return undefined;
  const [set = '', id] = fiche.split('/');
  const sheet = setStyles[set];
  return sheet ? styleOf(sheet, id) : undefined;
}

/** Pose sur toute l'appli le style choisi dans les Réglages (ambiance « fiche »). */
export function useAmbianceFiche(): void {
  useFicheTheme(useChosenFiche(), true);
}
