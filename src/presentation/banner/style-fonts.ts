import type { StyleFont } from '../../domain/sets/set-style';

/*
 * Polices libres (licence OFL) des fiches de style, servies par l'appli elle-même (la CSP
 * n'autorise pas de police venue d'un autre site). Chacune n'est chargée qu'à l'ouverture
 * d'une extension qui la demande.
 */

/** Nom de famille CSS de chaque police. */
export const FONT_FAMILIES: Record<StyleFont, string> = {
  bangers: "'Bangers', Impact, sans-serif",
  cinzel: "'Cinzel', Georgia, serif",
  michroma: "'Michroma', 'Arial Black', sans-serif",
  oranienbaum: "'Oranienbaum', 'Times New Roman', serif",
  'marcellus-sc': "'Marcellus SC', Georgia, serif",
};

const LOADERS: Record<StyleFont, () => Promise<unknown>> = {
  bangers: () => import('@fontsource/bangers/latin-400.css'),
  cinzel: () => import('@fontsource/cinzel/latin-700.css'),
  michroma: () => import('@fontsource/michroma/latin-400.css'),
  oranienbaum: () => import('@fontsource/oranienbaum/latin-400.css'),
  'marcellus-sc': () => import('@fontsource/marcellus-sc/latin-400.css'),
};

const loaded = new Set<StyleFont>();

/** Charge une police une fois ; un échec (hors ligne) laisse la police de repli. */
export function loadStyleFont(font: StyleFont): void {
  if (loaded.has(font)) return;
  loaded.add(font);
  LOADERS[font]().catch(() => {
    loaded.delete(font);
  });
}
