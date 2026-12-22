import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulerEcran } from '../../test/screen-width';
import { CardZoom } from './CardZoom';
import {
  DEFAULT_ZOOM,
  DEFAULT_ZOOM_WIDE,
  MAX_ZOOM,
  MAX_ZOOM_NARROW,
  defaultZoom,
  maxZoom,
  parseZoom,
  reloadCardZoom,
  setCardZoom,
} from './card-zoom';
import styles from '../app/styles.css?raw';

const CLE = 'compagnon-cards.taille-cartes';
const curseur = () => screen.getByRole('slider', { name: 'Taille des cartes' });
const plusGrandes = () => screen.getByRole('button', { name: 'Cartes plus grandes' });
const plusPetites = () => screen.getByRole('button', { name: 'Cartes plus petites' });

describe('zoom des cartes', () => {
  beforeEach(() => {
    localStorage.clear();
    // Par défaut, un téléphone (jsdom, lui, fait 1024 px de large).
    simulerEcran(false);
    reloadCardZoom();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    reloadCardZoom();
  });

  it('relit un cran valide, sinon celui de départ', () => {
    expect(parseZoom('3')).toBe(3);
    expect(parseZoom('0')).toBe(0);
    expect(parseZoom(null)).toBe(DEFAULT_ZOOM);
    expect(parseZoom('9')).toBe(DEFAULT_ZOOM);
    expect(parseZoom('1.5')).toBe(DEFAULT_ZOOM);
    expect(parseZoom('-1')).toBe(DEFAULT_ZOOM);
    // Une valeur vide n'est pas le cran 0.
    expect(parseZoom('')).toBe(DEFAULT_ZOOM);
    expect(parseZoom(' ')).toBe(DEFAULT_ZOOM);
  });

  it('grossit et rapetisse les cartes, sans dépasser les crans, et s’en souvient', async () => {
    const user = userEvent.setup();
    render(<CardZoom />);
    expect(curseur()).toHaveValue(String(DEFAULT_ZOOM));
    await user.click(plusPetites());
    expect(curseur()).toHaveValue('0');
    expect(plusPetites()).toBeDisabled();
    act(() => {
      setCardZoom(99);
    });
    expect(curseur()).toHaveValue(String(MAX_ZOOM_NARROW));
    expect(plusGrandes()).toBeDisabled();
    expect(localStorage.getItem(CLE)).toBe(String(MAX_ZOOM_NARROW));
    act(() => {
      setCardZoom(-3);
    });
    expect(curseur()).toHaveValue('0');
    expect(localStorage.getItem(CLE)).toBe('0');
  });

  it('règle le cran au curseur', () => {
    render(<CardZoom />);
    fireEvent.change(curseur(), { target: { value: '3' } });
    expect(curseur()).toHaveValue('3');
    expect(localStorage.getItem(CLE)).toBe('3');
    // Le groupe a un nom, pour les lecteurs d'écran.
    expect(screen.getByRole('group', { name: 'Taille des cartes' })).toContainElement(curseur());
  });

  it('relit le cran gardé à chaque visite', () => {
    // Première visite : un choix, gardé.
    setCardZoom(3);
    expect(localStorage.getItem(CLE)).toBe('3');
    // Visite suivante : l'appli redémarre et relit ce qui est gardé.
    reloadCardZoom();
    render(<CardZoom />);
    expect(curseur()).toHaveValue('3');
  });

  it('garde le cran pour la visite si le stockage refuse d’écrire', () => {
    const ecrire = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('plein', 'QuotaExceededError');
    });
    render(<CardZoom />);
    act(() => {
      setCardZoom(2);
    });
    expect(curseur()).toHaveValue('2');
    expect(localStorage.getItem(CLE)).toBeNull();
    ecrire.mockRestore();
  });

  describe('crans selon l’écran', () => {
    it('part du cran 4 (19 rem) sur ordinateur et du cran 1 sur téléphone', () => {
      expect(DEFAULT_ZOOM).toBe(1);
      expect(DEFAULT_ZOOM_WIDE).toBe(4);
      expect(defaultZoom()).toBe(DEFAULT_ZOOM);
      expect(parseZoom(null)).toBe(DEFAULT_ZOOM);
      simulerEcran(true);
      expect(defaultZoom()).toBe(DEFAULT_ZOOM_WIDE);
      expect(parseZoom(null)).toBe(DEFAULT_ZOOM_WIDE);
      // Un réglage illisible ne compte pas pour un choix.
      expect(parseZoom('9')).toBe(DEFAULT_ZOOM_WIDE);
      expect(parseZoom('grand')).toBe(DEFAULT_ZOOM_WIDE);
      // Sans `matchMedia` (vieux navigateur) : le téléphone.
      vi.stubGlobal('matchMedia', undefined);
      expect(defaultZoom()).toBe(DEFAULT_ZOOM);
      expect(maxZoom()).toBe(MAX_ZOOM_NARROW);
    });

    it('va jusqu’au cran 6 sur ordinateur, jusqu’au cran 4 sur téléphone', () => {
      expect(MAX_ZOOM).toBe(6);
      expect(MAX_ZOOM_NARROW).toBe(4);
      expect(maxZoom()).toBe(4);
      expect(parseZoom('5')).toBe(4);
      expect(parseZoom('6')).toBe(4);
      simulerEcran(true);
      expect(maxZoom()).toBe(6);
      expect(parseZoom('5')).toBe(5);
      expect(parseZoom('6')).toBe(6);
      expect(parseZoom('7')).toBe(DEFAULT_ZOOM_WIDE);
    });

    it('ne regarde que le point de rupture « grand écran » de l’appli (1024 px)', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query !== '(min-width: 64rem)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));
      expect(defaultZoom()).toBe(DEFAULT_ZOOM);
      expect(maxZoom()).toBe(MAX_ZOOM_NARROW);
    });

    it('montre le cran 4 dès le premier affichage sur ordinateur, sans rien écrire', () => {
      simulerEcran(true);
      reloadCardZoom();
      render(<CardZoom />);
      expect(curseur()).toHaveValue('4');
      expect(curseur()).toHaveAttribute('max', '6');
      // Le maximum d'avant n'est plus le bout de la course : deux crans restent au-dessus.
      expect(plusGrandes()).toBeEnabled();
      // Tant que rien n'est choisi, rien n'est gardé : le cran de départ pourra encore changer.
      expect(localStorage.getItem(CLE)).toBeNull();
    });

    it('ajoute deux crans au-dessus de l’ancien maximum sur ordinateur', async () => {
      const user = userEvent.setup();
      simulerEcran(true);
      reloadCardZoom();
      render(<CardZoom />);
      await user.click(plusGrandes());
      expect(curseur()).toHaveValue('5');
      expect(localStorage.getItem(CLE)).toBe('5');
      await user.click(plusGrandes());
      expect(curseur()).toHaveValue('6');
      expect(localStorage.getItem(CLE)).toBe('6');
      expect(plusGrandes()).toBeDisabled();
      act(() => {
        setCardZoom(99);
      });
      expect(curseur()).toHaveValue('6');
    });

    it('garde le cran déjà choisi, sur ordinateur comme sur téléphone', () => {
      localStorage.setItem(CLE, '0');
      simulerEcran(true);
      reloadCardZoom();
      expect(parseZoom(localStorage.getItem(CLE))).toBe(0);
      const { unmount } = render(<CardZoom />);
      expect(curseur()).toHaveValue('0');
      unmount();

      // L'ancien réglage par défaut (cran 1), s'il avait été choisi, reste choisi.
      localStorage.setItem(CLE, '1');
      reloadCardZoom();
      const ordinateur = render(<CardZoom />);
      expect(curseur()).toHaveValue('1');
      ordinateur.unmount();

      localStorage.setItem(CLE, '4');
      simulerEcran(false);
      reloadCardZoom();
      render(<CardZoom />);
      expect(curseur()).toHaveValue('4');
      // Le réglage gardé n'a pas été réécrit.
      expect(localStorage.getItem(CLE)).toBe('4');
    });

    it('affiche un cran 5 ou 6 comme le cran 4 sur un écran étroit, sans l’oublier', async () => {
      const user = userEvent.setup();
      localStorage.setItem(CLE, '6');
      const fenetre = simulerEcran(false);
      reloadCardZoom();
      render(<CardZoom />);
      // Le curseur est borné à 4, et « plus grandes » n'a plus rien à offrir.
      expect(curseur()).toHaveValue('4');
      expect(curseur()).toHaveAttribute('max', '4');
      expect(plusGrandes()).toBeDisabled();
      // Rien n'est réécrit : de retour sur l'ordinateur, le cran 6 est toujours là.
      expect(localStorage.getItem(CLE)).toBe('6');
      act(() => {
        fenetre.tourner(true);
      });
      expect(curseur()).toHaveValue('6');
      expect(curseur()).toHaveAttribute('max', '6');
      act(() => {
        fenetre.tourner(false);
      });

      // Un choix sur l'écran étroit part de ce qui est affiché (4), pas de ce qui était gardé.
      await user.click(plusPetites());
      expect(curseur()).toHaveValue('3');
      expect(localStorage.getItem(CLE)).toBe('3');
    });

    it('ne garde le cran qu’au premier choix, à partir du cran de départ de l’écran', async () => {
      const user = userEvent.setup();
      simulerEcran(true);
      reloadCardZoom();
      render(<CardZoom />);
      expect(localStorage.getItem(CLE)).toBeNull();
      await user.click(plusPetites());
      expect(curseur()).toHaveValue('3');
      expect(localStorage.getItem(CLE)).toBe('3');
    });

    it('suit l’écran tant que rien n’est choisi, plus du tout ensuite', async () => {
      const user = userEvent.setup();
      const fenetre = simulerEcran(true);
      reloadCardZoom();
      const { unmount } = render(<CardZoom />);
      expect(curseur()).toHaveValue('4');
      // La fenêtre rétrécit sous 1024 px : la disposition téléphone, et son cran de départ.
      act(() => {
        fenetre.tourner(false);
      });
      expect(curseur()).toHaveValue('1');
      act(() => {
        fenetre.tourner(true);
      });
      expect(curseur()).toHaveValue('4');
      expect(localStorage.getItem(CLE)).toBeNull();

      // Un choix : il vaut désormais sur toutes les largeurs.
      await user.click(plusPetites());
      await user.click(plusPetites());
      expect(curseur()).toHaveValue('2');
      act(() => {
        fenetre.tourner(false);
      });
      expect(curseur()).toHaveValue('2');
      expect(localStorage.getItem(CLE)).toBe('2');

      // L'écran quitté, plus personne n'écoute la largeur de la fenêtre.
      unmount();
      expect(fenetre.ecoutes.size).toBe(0);
    });
  });

  describe('feuille de style', () => {
    /** La largeur d'une carte à ce cran, dans la grille des écrans de 768 px et plus. */
    const largeur = (cran: number) =>
      new RegExp(
        `\\.gallery__grid\\[data-zoom='${String(cran)}'\\] \\{\\s*--taille-carte: ([\\d.]+)rem;`,
      ).exec(styles)?.[1];

    it('donne une largeur de carte à chaque cran, les deux nouveaux compris', () => {
      expect([0, 1, 2, 3, 4, 5, 6].map(largeur)).toEqual([
        '6.5',
        '8.75',
        '11.5',
        '15',
        '19',
        '24',
        '30',
      ]);
      expect(largeur(MAX_ZOOM + 1)).toBeUndefined();
    });

    it('range 7, 5 et 4 cartes par rangée aux crans 4, 5 et 6 sur un écran de 2560 px', () => {
      // La place de la galerie à 2560 px : sans le menu (16 rem) ni les marges (2 × 2,5 rem).
      const place = 2560 - 16 * 16 - 2 * 2.5 * 16;
      const ecart = 0.625 * 16;
      const parRangee = (cran: number) =>
        Math.floor((place + ecart) / (Number(largeur(cran)) * 16 + ecart));
      expect([4, 5, 6].map(parRangee)).toEqual([7, 5, 4]);
    });

    it('garde une carte par rangée sur téléphone si un cran 5 ou 6 y arrive', () => {
      expect(styles).toMatch(
        /\.gallery__grid:is\(\[data-zoom='4'\], \[data-zoom='5'\], \[data-zoom='6'\]\) \{\s*grid-template-columns: 1fr;/,
      );
    });
  });
});
