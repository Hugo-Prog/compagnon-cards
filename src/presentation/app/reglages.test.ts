import { describe, expect, it } from 'vitest';
import reglages from './reglages.css?raw';
import themes from './themes.css?raw';

/*
 * Ce que la feuille des Réglages promet pour l'onglet « Cartes représentatives », lu dans son
 * texte (jsdom ne met rien en page) : la rangée de cartes, les puces et les petits textes dorés.
 * Le rendu réel est vérifié de bout en bout (`e2e/reglages.spec.ts`).
 */
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Les déclarations de toutes les règles qui portent exactement ce sélecteur. */
function regles(css: string, selecteur: string): string[] {
  return [...sansCommentaires(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((regle) => (regle[1] ?? '').trim() === selecteur)
    .map((regle) => (regle[2] ?? '').trim());
}

/** La valeur d'une variable dans un bloc de thème (`:root` ou `:root[data-mode='clair']`). */
function variable(bloc: string, nom: string): string {
  const css = sansCommentaires(themes);
  const debut = css.indexOf(`${bloc} {`);
  expect(debut).toBeGreaterThanOrEqual(0);
  const corps = css.slice(debut, css.indexOf('}', debut));
  const valeur = new RegExp(`${nom}:\\s*([^;]+);`).exec(corps)?.[1];
  if (valeur === undefined) throw new Error(`${nom} absente de ${bloc}`);
  return valeur.trim();
}

type Rgb = readonly [number, number, number];

/** Une couleur `#rrggbb` ou `rgb(r g b / a%)`, posée sur un fond si elle est translucide. */
function couleur(valeur: string, fond: Rgb = [0, 0, 0]): Rgb {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(valeur);
  if (hex) return [1, 2, 3].map((i) => Number.parseInt(hex[i] ?? '', 16)) as unknown as Rgb;
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ (\d+)%)?\)$/.exec(valeur);
  if (!rgb) throw new Error(`couleur illisible : ${valeur}`);
  const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]) / 100;
  return melange([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])], fond, alpha);
}

/** `color-mix(in srgb, a part, b)` : `part` de la première couleur, le reste de la seconde. */
const melange = (a: Rgb, b: Rgb, part: number): Rgb =>
  [0, 1, 2].map((i) => (a[i] ?? 0) * part + (b[i] ?? 0) * (1 - part)) as unknown as Rgb;

function luminance(rgb: Rgb): number {
  const [r = 0, g = 0, b = 0] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Le rapport de contraste des WCAG entre un texte et son fond. */
function contraste(texte: Rgb, fond: Rgb): number {
  const [clair, sombre] = [luminance(texte), luminance(fond)].sort((x, y) => y - x);
  return ((clair ?? 0) + 0.05) / ((sombre ?? 0) + 0.05);
}

describe('réglages : les petits textes dorés se lisent dans les deux modes', () => {
  const DORES = [
    '.mots__puce--ajoutee',
    '.mots__remettre',
    '.mots__plus-de-cartes',
    '.ambiance__choisir',
  ];

  it('prennent le doré du texte, pas celui des filets', () => {
    for (const selecteur of DORES) {
      const declarations = regles(reglages, selecteur).join('\n');
      expect(declarations, selecteur).toMatch(/(^|\n)\s*color: var\(--texte-alerte\);/);
      expect(declarations, selecteur).not.toMatch(/(^|\n)\s*color: var\(--or\);/);
    }
  });

  it('aucun texte de l’écran n’est écrit avec `--or` (trop pâle sur fond clair)', () => {
    const ecrits = [...sansCommentaires(reglages).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((regle) => /(^|\n)\s*color: var\(--or\);/.test(regle[2] ?? ''))
      .map((regle) => (regle[1] ?? '').trim());
    // Seuls deux dessins restent dorés : l'icône de l'état vide et le chevron de l'en-tête
    // dépliée. Aucun texte.
    expect(ecrits).toEqual([
      '.reglages__vide svg',
      ".mots__tete[aria-expanded='true'] .mots__chevron",
    ]);
  });

  for (const [mode, bloc] of [
    ['sombre', ':root'],
    ['clair', ":root[data-mode='clair']"],
  ] as const) {
    it(`mode ${mode} : au moins 4,5:1 sur la surface, et sur le fond doré de la puce`, () => {
      const fond = couleur(variable(bloc, '--fond'));
      // La surface du détail (translucide en sombre, posée sur le fond de la page).
      const surface = couleur(variable(bloc, '--surface'), fond);
      const texte = couleur(variable(bloc, '--texte-alerte'));
      const or = couleur(variable(bloc, '--or'));
      expect(contraste(texte, surface)).toBeGreaterThanOrEqual(4.5);
      // La puce « Ajoutés par toi » : 16 % de doré sur la surface.
      expect(contraste(texte, melange(or, surface, 0.16))).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('le doré des filets, lui, ne passerait pas en mode clair (d’où cette règle)', () => {
    const bloc = ":root[data-mode='clair']";
    const surface = couleur(variable(bloc, '--surface'));
    expect(contraste(couleur(variable(bloc, '--or')), surface)).toBeLessThan(4.5);
  });
});

describe('cartes représentatives : la rangée de cartes et les puces', () => {
  it('garde la rangée repliée sur une seule rangée, sur téléphone comme sur ordinateur', () => {
    // Des colonnes qui rétrécissent (minmax(0, …)) : cinq cartes et la tuile « + N » sur
    // téléphone, six et la tuile sur ordinateur. Jamais de colonnes qui passent à la ligne.
    expect(
      regles(reglages, '.mots__cartes').map((r) => /grid-template-columns: ([^;]+);/.exec(r)?.[1]),
    ).toEqual(['repeat(6, minmax(0, 3.5rem))', 'repeat(7, minmax(0, 3.5rem))']);
    expect(sansCommentaires(reglages)).not.toMatch(/\.mots__cartes[^}]*auto-fill/);
  });

  it('plie un mot très long dans sa puce au lieu de faire déborder la page', () => {
    const puce = regles(reglages, '.mots__puce').join('\n');
    expect(puce).toMatch(/max-width: 100%;/);
    expect(puce).toMatch(/min-width: 0;/);
    const mot = regles(reglages, '.mots__mot').join('\n');
    expect(mot).toMatch(/overflow-wrap: anywhere;/);
    expect(mot).toMatch(/min-width: 0;/);
    // Le message sous le champ cite le mot : il se plie aussi.
    expect(regles(reglages, '.mots__retour').join('\n')).toMatch(/overflow-wrap: anywhere;/);
  });
});
