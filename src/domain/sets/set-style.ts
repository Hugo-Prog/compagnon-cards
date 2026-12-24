/*
 * Fiche de style d'une extension (« ambiances/<code>.json ») : de quoi habiller ses écrans sans
 * rien dessiner à la main. Une fiche est un petit fichier écrit à la main, sourcé et corrigeable
 * sans toucher au code, comme les profils de boosters. Elle ne contient aucune image : seulement
 * des couleurs, le nom d'une police libre livrée avec l'appli, et des numéros de cartes.
 *
 * Une extension peut avoir plusieurs styles (Final Fantasy : clair, ou menu de jeu vidéo).
 */

/** Polices libres (licence OFL) livrées avec l'appli, chargées seulement quand on en a besoin. */
export const STYLE_FONTS = [
  'bangers',
  'cinzel',
  'michroma',
  'oranienbaum',
  'marcellus-sc',
] as const;
export type StyleFont = (typeof STYLE_FONTS)[number];

/**
 * Formes des onglets, boutons et cadres de cartes :
 * - `cadre` : coins discrets, filet de la couleur d'accent (Le Hobbit) ;
 * - `pilule` : tout arrondis (Star Trek, Avatar) ;
 * - `net` : coins vifs, aplats francs (Marvel, Final Fantasy clair) ;
 * - `menu` : fenêtres de menu de jeu vidéo, dégradé et bord clair (Final Fantasy menu) ;
 * - `comics` : penchés, bord blanc et ombre décalée (Spider-Man).
 */
export const STYLE_SHAPES = ['cadre', 'pilule', 'net', 'menu', 'comics'] as const;
export type StyleShape = (typeof STYLE_SHAPES)[number];

/** Une couleur « r g b », de 0 à 255, pour la composer avec une transparence en CSS. */
export type Rgb = readonly [number, number, number];

export interface SetStyle {
  /** Identifiant du style dans la fiche (« clair », « menu »). */
  id: string;
  /** Nom du style, montré quand la fiche en propose plusieurs. */
  label: string;
  /** Fond sombre ou clair : le texte de l'écran suit. */
  tone: 'sombre' | 'clair';
  /** Couleur du dégradé posé sur l'illustration, depuis le bord du titre. */
  gradient: Rgb;
  /** Couleur de fond de l'écran sous le bandeau. */
  background: string;
  /** Couleur du titre. */
  title: string;
  /** Couleur des boutons choisis et des liens. */
  accent: string;
  /** Police du titre de l'extension. */
  font?: StyleFont | undefined;
  /** Titre en capitales. */
  uppercase?: boolean | undefined;
  /** Forme des onglets, des boutons et des cadres de cartes (voir `STYLE_SHAPES`). */
  shape?: StyleShape | undefined;
}

/**
 * Ouvertures signatures : l'animation propre à un thème d'extension, que donnent le bouton
 * « Ouvrir » et le toucher (voir `sealedPlan`) :
 * - `bd` : cases de bande dessinée qui éclatent (super-héros) ;
 * - `parchemin` : sceau brisé et parchemin déroulé (fantasy) ;
 * - `cristal` : cristal qui se fend en éclats de lumière (Final Fantasy) ;
 * - `cinq-couleurs` : les cinq couleurs du jeu en tourbillon (par défaut) ;
 * - `dematerialisation` : téléportation en scintillement (science-fiction).
 */
export const SIGNATURE_OPENINGS = [
  'bd',
  'parchemin',
  'cristal',
  'cinq-couleurs',
  'dematerialisation',
] as const;
export type SignatureOpening = (typeof SIGNATURE_OPENINGS)[number];

export interface SetStyleSheet {
  set: string;
  version: 1;
  styles: readonly SetStyle[];
  /**
   * Cartes les plus représentatives de l'extension, par clé « extension/numéro » (« hob/271 »),
   * choisies à la main en regardant la galerie. Vide : les terrains de l'extension servent.
   */
  representatives: readonly string[];
  /** L'ouverture signature de l'extension ; absente : `cinq-couleurs`. */
  ouverture?: SignatureOpening | undefined;
  /**
   * Mots qui évoquent l'extension (personnages, lieux, vaisseaux : « Spider-Man », « Gandalf »,
   * « Enterprise ») : une carte dont le nom en contient un illustre bien l'extension (sachets
   * des boosters, cartes marquantes du bandeau). Absents : les mots du nom de l'extension.
   */
  motsCles?: readonly string[] | undefined;
}

/** Le style choisi d'une fiche : celui demandé s'il existe, sinon le premier. */
export function styleOf(
  sheet: SetStyleSheet | undefined,
  id: string | null | undefined,
): SetStyle | undefined {
  return sheet?.styles.find((s) => s.id === id) ?? sheet?.styles[0];
}

/** Une couleur « #rrggbb » en trois nombres, ou rien si elle n'est pas écrite ainsi. */
function rgbOf(color: string): Rgb | undefined {
  const [, r, g, b] = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color) ?? [];
  if (r === undefined || g === undefined || b === undefined) return undefined;
  return [parseInt(r, 16), parseInt(g, 16), parseInt(b, 16)];
}

/**
 * Le style d'une fiche pour un bloc de l'écran Extensions, toujours nocturne : l'illustration y
 * est posée sous un dégradé sombre, en mode clair comme en mode sombre. C'est le style choisi
 * s'il est sombre, sinon le premier style sombre de la fiche (« Menu de jeu » pour Final
 * Fantasy). Une fiche qui n'a qu'un style clair (Avatar) est retournée : l'encre de ses titres
 * fait le dégradé, et son papier les titres.
 */
export function nightStyle(
  sheet: SetStyleSheet | undefined,
  id: string | null | undefined,
): SetStyle | undefined {
  const chosen = styleOf(sheet, id);
  if (!chosen || chosen.tone === 'sombre') return chosen;
  const night = sheet?.styles.find((s) => s.tone === 'sombre');
  if (night) return night;
  const ink = rgbOf(chosen.title);
  if (!ink) return undefined;
  return {
    ...chosen,
    tone: 'sombre',
    gradient: ink,
    background: chosen.title,
    title: chosen.background,
    accent: chosen.background,
  };
}

/** Couleurs d'un dégradé, par couleur du jeu, pour une extension sans fiche. */
const MANA_GRADIENTS: Record<string, Rgb> = {
  W: [120, 104, 70],
  U: [22, 60, 120],
  B: [52, 36, 70],
  R: [120, 30, 24],
  G: [24, 70, 36],
  C: [44, 48, 64],
};

/**
 * Le style par défaut d'une extension sans fiche : un dégradé de sa couleur dominante (la
 * couleur la plus présente parmi ses cartes), sur le fond de la charte de l'appli.
 */
export function defaultStyle(colors: readonly (readonly string[])[]): SetStyle {
  const counts = new Map<string, number>();
  for (const cardColors of colors) {
    for (const c of cardColors.length > 0 ? cardColors : ['C']) {
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  let dominant = 'C';
  let best = 0;
  for (const c of ['W', 'U', 'B', 'R', 'G', 'C']) {
    const n = counts.get(c) ?? 0;
    if (n > best) {
      best = n;
      dominant = c;
    }
  }
  return {
    id: 'auto',
    label: 'Couleurs de l’extension',
    tone: 'sombre',
    gradient: MANA_GRADIENTS[dominant] ?? [44, 48, 64],
    background: 'var(--fond)',
    // Le titre est posé sur le dégradé sombre : toujours clair, même en mode clair.
    title: '#f4f1ea',
    accent: 'var(--accent)',
  };
}
