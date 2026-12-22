import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_FRAME, type ImageFrame } from './banner-prefs';
import {
  cardsToFill,
  clampZoom,
  fitSentence,
  frameBox,
  frameSummary,
  frameVariables,
  framingAdvice,
  imageShape,
  moveFrame,
  positionLabel,
  ratioOf,
  shapeLabel,
  suggestFrame,
  TRIM_SCALE,
  zoomLabel,
} from './image-framing';

const cadre = (patch: Partial<ImageFrame>): ImageFrame => ({ ...DEFAULT_IMAGE_FRAME, ...patch });

/** Le bandeau et l'écran d'un ordinateur (1184 × 352 et 1184 × 900), puis d'un téléphone. */
const BANDEAU = { width: 1184, height: 352 };
const ECRAN = { width: 1184, height: 900 };
const TELEPHONE = { width: 412, height: 839 };

describe('forme d’une image', () => {
  it('reconnaît une image en hauteur, presque carrée, en paysage, très large', () => {
    expect(imageShape({ width: 600, height: 900 })).toBe('hauteur');
    expect(imageShape({ width: 1000, height: 1000 })).toBe('carree');
    expect(imageShape({ width: 1100, height: 1000 })).toBe('carree');
    expect(imageShape({ width: 900, height: 1000 })).toBe('carree');
    expect(imageShape({ width: 1600, height: 900 })).toBe('paysage');
    expect(imageShape({ width: 2400, height: 600 })).toBe('large');
    expect(imageShape({ width: 2400, height: 1000 })).toBe('large');
  });

  it('prend une image aux dimensions inconnues pour une image ordinaire', () => {
    expect(ratioOf(undefined)).toBeUndefined();
    expect(ratioOf({ width: 0, height: 0 })).toBeUndefined();
    expect(ratioOf({ width: 10, height: 0 })).toBeUndefined();
    expect(ratioOf({ width: 600, height: 900 })).toBeCloseTo(2 / 3);
    expect(imageShape({ width: 0, height: 0 })).toBe('carree');
  });

  it('la dit en clair, avec ses dimensions quand elles tiennent', () => {
    expect(shapeLabel({ width: 600, height: 900 })).toBe('en hauteur · 600 × 900');
    expect(shapeLabel({ width: 1000, height: 1000 })).toBe('presque carrée · 1000 × 1000');
    expect(shapeLabel({ width: 1600, height: 900 })).toBe('paysage · 1600 × 900');
    expect(shapeLabel({ width: 2400, height: 600 })).toBe('très large · paysage');
  });
});

describe('réglages proposés à l’import', () => {
  it('propose le bandeau seulement, rempli, au centre, pour une image très large', () => {
    for (const ecran of ['ordinateur', 'telephone'] as const) {
      expect(suggestFrame('large', ecran)).toEqual({
        format: 'bandeau',
        fit: 'remplir',
        x: 50,
        y: 50,
        zoom: 1,
        trim: false,
        name: null,
      });
    }
  });

  it('propose tout l’écran, entière, à droite sur ordinateur et au centre sur téléphone, pour une image en hauteur ou presque carrée', () => {
    for (const forme of ['hauteur', 'carree'] as const) {
      expect(suggestFrame(forme, 'ordinateur')).toEqual({
        format: 'ecran',
        fit: 'entiere',
        x: 100,
        y: 0,
        zoom: 1,
        trim: false,
        name: null,
      });
      expect(suggestFrame(forme, 'telephone')).toMatchObject({
        format: 'ecran',
        fit: 'entiere',
        x: 50,
      });
    }
  });

  it('traite un paysage comme une image large sur téléphone, comme une image haute sur ordinateur', () => {
    expect(suggestFrame('paysage', 'telephone')).toMatchObject({
      format: 'bandeau',
      fit: 'remplir',
      x: 50,
    });
    expect(suggestFrame('paysage', 'ordinateur')).toMatchObject({
      format: 'ecran',
      fit: 'entiere',
      x: 100,
    });
  });
});

describe('place de l’image dans sa zone', () => {
  it('entière, tient dans la zone et se cale à gauche, au centre ou à droite', () => {
    // Une image 2 : 3 sur tout l'écran : toute la hauteur, 600 px de large.
    expect(frameBox(cadre({ fit: 'entiere', x: 100, y: 0 }), 2 / 3, ECRAN)).toEqual({
      left: 584,
      top: 0,
      width: 600,
      height: 900,
    });
    expect(frameBox(cadre({ fit: 'entiere', x: 0, y: 0 }), 2 / 3, ECRAN).left).toBe(0);
    expect(frameBox(cadre({ fit: 'entiere', x: 50, y: 0 }), 2 / 3, ECRAN).left).toBe(292);
  });

  it('entière dans le bandeau : toute l’image se voit, dans la hauteur du bandeau', () => {
    const boite = frameBox(cadre({ format: 'bandeau', fit: 'entiere', x: 100 }), 2 / 3, BANDEAU);
    expect(boite.height).toBe(352);
    expect(boite.width).toBeCloseTo(234.67, 1);
    expect(boite.left + boite.width).toBeCloseTo(1184);
  });

  it('en Remplir, couvre la zone et garde la partie choisie', () => {
    // Une image 4 : 1 dans le bandeau : toute la hauteur, 1408 px de large, 224 px qui débordent.
    const centre = frameBox(cadre({ fit: 'remplir', x: 50, y: 50 }), 4, BANDEAU);
    expect(centre).toEqual({ left: -112, top: 0, width: 1408, height: 352 });
    expect(frameBox(cadre({ fit: 'remplir', x: 0 }), 4, BANDEAU).left).toBe(0);
    expect(frameBox(cadre({ fit: 'remplir', x: 100 }), 4, BANDEAU).left).toBe(-224);
    // Une image 2 : 3 sur un téléphone : elle couvre tout, rognée sur les côtés.
    const tel = frameBox(cadre({ fit: 'remplir', x: 50, y: 50 }), 2 / 3, TELEPHONE);
    expect(tel.height).toBeCloseTo(839);
    expect(tel.width).toBeGreaterThan(412);
    expect(tel.left).toBeLessThan(0);
  });

  it('agrandit autour du point gardé avec le zoom', () => {
    const boite = frameBox(cadre({ fit: 'entiere', x: 100, y: 0, zoom: 2 }), 2 / 3, ECRAN);
    expect(boite).toEqual({ left: -16, top: 0, width: 1200, height: 1800 });
    // Calée en bas : c'est le bas de l'image qu'on garde.
    expect(frameBox(cadre({ fit: 'entiere', x: 100, y: 100, zoom: 2 }), 2 / 3, ECRAN).top).toBe(
      -900,
    );
  });

  it('donne à la feuille de style les mêmes réglages, rognage compris', () => {
    expect(frameVariables(cadre({ x: 30, y: 60, zoom: 1.5 }), 0.75)).toEqual({
      '--r': '0.75',
      '--z': '1.5',
      '--x': '0.3',
      '--y': '0.6',
      '--t': '1',
    });
    // Rogner 4 % de chaque côté : l'affichage grandit pour que le reste prenne la même place.
    expect(TRIM_SCALE).toBeCloseTo(1 / 0.92);
    expect(frameVariables(cadre({ trim: true }), 2)['--t']).toBe(String(TRIM_SCALE));
  });
});

describe('déplacer l’image', () => {
  it('suit le doigt quand l’image est plus petite que la zone', () => {
    // 584 px de libre à l'horizontale : 292 px vers la gauche, c'est la moitié du chemin.
    const bouge = moveFrame(cadre({ fit: 'entiere', x: 100, y: 0 }), 2 / 3, ECRAN, -292, 40);
    expect(bouge.x).toBe(50);
    // Elle a toute la hauteur de la zone : pas de marge, elle n'y bouge pas.
    expect(bouge.y).toBe(0);
  });

  it('suit le doigt quand l’image déborde, et s’arrête à ses bords', () => {
    const depart = cadre({ fit: 'remplir', x: 50, y: 50 });
    // 224 px débordent : 56 px vers la droite montrent 56 px de plus de la gauche de l'image.
    const bouge = moveFrame(depart, 4, BANDEAU, 56, 0);
    expect(bouge.x).toBe(25);
    expect(frameBox(bouge, 4, BANDEAU).left).toBe(frameBox(depart, 4, BANDEAU).left + 56);
    expect(moveFrame(depart, 4, BANDEAU, 5000, 0).x).toBe(0);
    expect(moveFrame(depart, 4, BANDEAU, -5000, 0).x).toBe(100);
    // Le reste du cadrage ne change pas.
    expect(bouge).toMatchObject({ fit: 'remplir', zoom: 1, y: 50 });
  });

  it('borne le zoom', () => {
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(1.254)).toBe(1.25);
    expect(clampZoom(9)).toBe(3);
  });
});

describe('phrases du cadrage', () => {
  it('résume le cadrage en une ligne pour le menu', () => {
    expect(frameSummary(cadre({ format: 'ecran', fit: 'entiere', x: 100 }))).toBe(
      'Tout l’écran · Entière · Droite',
    );
    expect(frameSummary(cadre({ format: 'bandeau', fit: 'remplir', x: 50 }))).toBe(
      'Bandeau seulement · Remplir · Centre',
    );
    // Une image déplacée à la main : la position la plus proche ; le zoom, s'il y en a un.
    expect(frameSummary(cadre({ format: 'ecran', fit: 'remplir', x: 12, zoom: 1.6 }))).toBe(
      'Tout l’écran · Remplir · Gauche · zoom 160 %',
    );
    expect(positionLabel(60)).toBe('Centre');
    expect(positionLabel(80)).toBe('Droite');
    expect(zoomLabel(1)).toBe('100 %');
  });

  it('explique l’ajustement choisi', () => {
    expect(fitSentence('entiere')).toBe(
      'Entière : toute l’image se voit, le reste prend la couleur de l’extension.',
    );
    expect(fitSentence('remplir')).toBe(
      'Remplir : l’image couvre toute la zone, quitte à être rognée.',
    );
  });

  it('conseille selon la forme de l’image, l’écran et le format', () => {
    expect(framingAdvice('hauteur', 'ordinateur', 'ecran')).toBe(
      'Image en hauteur : en Entière, elle ne prend qu’une bande de l’écran, le reste garde la couleur de l’extension. Droite la cale à côté du titre (proposé à l’import). Si elle a des bords blancs, zoome un peu ou rogne-les.',
    );
    expect(framingAdvice('carree', 'telephone', 'ecran')).toBe(
      'Image presque carrée : elle prend toute la largeur, Gauche, Centre et Droite n’agissent qu’après un zoom. Si elle a des bords blancs, ils longent l’écran : rogne-les.',
    );
    expect(framingAdvice('large', 'ordinateur', 'bandeau')).toBe(
      'Image très large : elle remplit le bandeau sans presque rien perdre. Sous le bandeau, les cartes restent sur le fond uni de l’extension.',
    );
    expect(framingAdvice('paysage', 'telephone', 'bandeau')).toMatch(
      /^Image en paysage : elle remplit le bandeau/,
    );
    expect(framingAdvice('large', 'telephone', 'bandeau')).toBe(
      'Image très large : le bandeau n’en garde que le milieu. Fais glisser pour choisir la partie gardée.',
    );
    expect(framingAdvice('paysage', 'ordinateur', 'bandeau')).toBe(
      'Image en paysage : le bandeau n’en garde qu’une bande. Zoome puis fais glisser pour choisir la partie gardée.',
    );
    expect(framingAdvice('carree', 'telephone', 'bandeau')).toBe(
      'Image presque carrée : le bandeau n’en garde qu’une bande. Zoome puis fais glisser pour garder l’essentiel (les visages, par exemple).',
    );
    expect(framingAdvice('large', 'ordinateur', 'ecran')).toBe(
      'Image très large : en Entière, elle reste en haut de la page, derrière le titre ; en Remplir, elle couvre toute la page, ses côtés rognés.',
    );
  });
});

describe('cartes de l’aperçu', () => {
  it('pose autant de rangées pleines qu’il en faut pour descendre au bas de la page', () => {
    // 1440 × 900 : 7 cartes par rangée de 208 px, la grille commence à 460 px du haut. Il reste
    // 440 px à couvrir : trois rangées (la dernière dépasse).
    expect(cardsToFill({ columns: 7, rowHeight: 208, gap: 8, top: 460 }, 900)).toBe(21);
    // Un très grand écran aux cartes les plus petites : 19 par rangée, 7 rangées et non 4.
    expect(cardsToFill({ columns: 19, rowHeight: 151, gap: 8, top: 460 }, 1440)).toBe(19 * 7);
    // Une rangée qui s'arrête juste au bas de la page suffit.
    expect(cardsToFill({ columns: 3, rowHeight: 100, gap: 10, top: 0 }, 210)).toBe(6);
    expect(cardsToFill({ columns: 3, rowHeight: 100, gap: 10, top: 0 }, 211)).toBe(9);
    // La grille commence sous le bas de la page (bandeau très haut) : une rangée quand même.
    expect(cardsToFill({ columns: 4, rowHeight: 170, gap: 8, top: 1000 }, 800)).toBe(4);
  });

  it('borne le nombre de cartes, et ne dit rien d’une grille qu’on n’a pas pu mesurer', () => {
    expect(cardsToFill({ columns: 40, rowHeight: 10, gap: 0, top: 0 }, 4000)).toBe(600);
    // Sans mise en page (tests), ou avant elle : ni colonnes ni hauteur.
    expect(cardsToFill({ columns: 0, rowHeight: 0, gap: 0, top: 0 }, 900)).toBeUndefined();
    expect(cardsToFill({ columns: 7, rowHeight: 0, gap: 8, top: 0 }, 900)).toBeUndefined();
    expect(cardsToFill({ columns: 7, rowHeight: 200, gap: -1, top: 0 }, 900)).toBeUndefined();
    expect(
      cardsToFill({ columns: 7, rowHeight: 200, gap: 8, top: Number.NaN }, 900),
    ).toBeUndefined();
  });
});
