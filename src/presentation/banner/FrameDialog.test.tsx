import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/cards/card';
import { defaultStyle } from '../../domain/sets/set-style';
import { makeCard } from '../../test/fixtures';
import { reloadCardZoom } from '../cards/card-zoom';
import { DEFAULT_IMAGE_FRAME, type ImageFrame } from './banner-prefs';
import { FrameDialog } from './FrameDialog';
import type { PreviewPage } from './PagePreview';

const PAGE: PreviewPage = {
  tab: 'galerie',
  back: 'Extensions',
  surtitle: 'TST · 2025',
  title: 'Extension de test',
  symbol: undefined,
  logo: undefined,
  compact: false,
  cards: undefined,
};

/**
 * Un ordinateur (grand écran), une tablette (écran moyen) ou un téléphone, pour `useWideScreen`
 * et `useMediaQuery`.
 */
function simulerEcran(large: boolean, moyen = large) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: (large && query === '(min-width: 64rem)') || (moyen && query === '(min-width: 48rem)'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** Une image « chargée » avec ses dimensions (jsdom ne charge aucune image). */
function charger(image: Element | null, largeur: number, hauteur: number) {
  if (!(image instanceof HTMLImageElement)) throw new Error('image introuvable');
  Object.defineProperty(image, 'naturalWidth', { value: largeur, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: hauteur, configurable: true });
  fireEvent.load(image);
}

function ouvrir(
  props: Partial<Parameters<typeof FrameDialog>[0]> = {},
  ecran: 'ordinateur' | 'tablette' | 'telephone' = 'ordinateur',
) {
  simulerEcran(ecran === 'ordinateur', ecran !== 'telephone');
  const onSave = vi.fn<(frame: ImageFrame) => void>();
  const onCancel = vi.fn();
  const onReplace = vi.fn<(file: File) => void>();
  // La barre du bas de l'aperçu (téléphone) est celle de l'appli : elle a besoin du routeur.
  const rendu = render(
    <MemoryRouter>
      <FrameDialog
        image="blob:image"
        name="gandalf.jpg"
        style={defaultStyle([])}
        initial={DEFAULT_IMAGE_FRAME}
        setName="Extension de test"
        page={PAGE}
        measurePage={() => ({ width: 1184, height: 900 })}
        onReplace={onReplace}
        onSave={onSave}
        onCancel={onCancel}
        {...props}
      />
    </MemoryRouter>,
  );
  const fenetre = screen.getByRole('dialog', { name: 'Cadrer mon image' });
  return { ...rendu, fenetre, onSave, onCancel, onReplace };
}

const vignette = (fenetre: HTMLElement) => fenetre.querySelector('.cadrage__vignette img');
const coche = (fenetre: HTMLElement, groupe: string) =>
  within(within(fenetre).getByRole('radiogroup', { name: groupe }))
    .getAllByRole('radio')
    .find((r) => r.getAttribute('aria-checked') === 'true')
    ?.getAttribute('aria-label');

describe('fenêtre « Cadrer mon image »', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    // La taille des cartes choisie par un test ne vaut que pour lui.
    localStorage.clear();
    reloadCardZoom();
  });

  it('règle le format, l’ajustement, la position, le zoom et le rognage, puis enregistre le cadrage', async () => {
    const user = userEvent.setup();
    const { fenetre, onSave } = ouvrir();
    expect(fenetre).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveFocus();
    // Les réglages gardés : le bandeau seulement, entière, à droite.
    expect(screen.getByRole('radio', { name: 'Entière' })).toBeChecked();
    expect(coche(fenetre, 'Format')).toBe('Bandeau seulement');
    expect(coche(fenetre, 'Position')).toBe('Droite');
    await user.click(screen.getByRole('radio', { name: 'Tout l’écran' }));
    await user.click(screen.getByRole('radio', { name: 'Remplir' }));
    await user.click(screen.getByRole('radio', { name: 'Gauche' }));
    await user.click(screen.getByRole('button', { name: 'Plus de zoom' }));
    const zoom = screen.getByRole('slider', { name: 'Zoom de l’image' });
    expect(zoom).toHaveValue('1.25');
    expect(zoom).toHaveAttribute('aria-valuetext', '125 %');
    expect(fenetre.querySelector('.cadrage__zoom-valeur')).toHaveTextContent('125 %');
    const rogner = screen.getByRole('switch', { name: 'Rogner les bords blancs (4 % autour)' });
    expect(rogner).not.toBeChecked();
    await user.click(rogner);
    expect(rogner).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave).toHaveBeenCalledWith({
      format: 'ecran',
      fit: 'remplir',
      x: 0,
      y: 50,
      zoom: 1.25,
      trim: true,
      name: 'gandalf.jpg',
    });
  });

  it('borne le zoom : − éteint à 100 %, + éteint à 300 %, le curseur entre les deux', async () => {
    const user = userEvent.setup();
    const { onSave } = ouvrir({ initial: { ...DEFAULT_IMAGE_FRAME, zoom: 2.9 } });
    const moins = screen.getByRole('button', { name: 'Moins de zoom' });
    const plus = screen.getByRole('button', { name: 'Plus de zoom' });
    await user.click(plus);
    expect(plus).toBeDisabled();
    fireEvent.change(screen.getByRole('slider', { name: 'Zoom de l’image' }), {
      target: { value: '1.2' },
    });
    await user.click(moins);
    expect(moins).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave.mock.calls[0]?.[0].zoom).toBe(1);
  });

  it('se ferme avec Échap, la croix, le voile ou « Annuler », sans rien enregistrer', async () => {
    const user = userEvent.setup();
    const { fenetre, onCancel, onSave } = ouvrir();
    await user.click(screen.getByRole('radio', { name: 'Remplir' }));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    await user.click(screen.getByRole('button', { name: 'Fermer la fenêtre' }));
    await user.click(within(fenetre).getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(4);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('garde Échap pour elle : le menu du bandeau, dessous, ne se ferme pas aussi', async () => {
    const user = userEvent.setup();
    const dessous = vi.fn();
    const ecoute = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) dessous();
    };
    document.addEventListener('keydown', ecoute);
    try {
      const { onCancel } = ouvrir();
      await user.keyboard('{Escape}');
      expect(onCancel).toHaveBeenCalled();
      expect(dessous).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', ecoute);
    }
  });

  it('retient le focus dans la fenêtre, sans entrer dans la page de l’aperçu', async () => {
    const user = userEvent.setup();
    const { fenetre } = ouvrir();
    // Depuis « Fermer », Maj+Tab revient au dernier bouton ; Tab en repart vers le premier.
    await user.tab({ shift: true });
    expect(within(fenetre).getByRole('button', { name: 'Enregistrer' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveFocus();
    // La page montrée dans l'aperçu est inerte : ses boutons ne prennent jamais le focus.
    const page = fenetre.querySelector('.cadrage-page');
    expect(page).toHaveAttribute('aria-hidden', 'true');
    expect(page).toHaveAttribute('inert');
    for (const bouton of page?.querySelectorAll('button, input') ?? []) {
      expect(bouton).toHaveAttribute('tabindex', '-1');
    }
    for (let i = 0; i < 30; i += 1) {
      await user.tab();
      expect(fenetre.contains(document.activeElement)).toBe(true);
      expect(page?.contains(document.activeElement)).toBe(false);
    }
  });

  it('se parcourt aux flèches dans chaque groupe de choix', async () => {
    const user = userEvent.setup();
    const { fenetre, onSave } = ouvrir();
    // Un seul bouton du groupe est dans l'ordre de tabulation : celui qui est coché.
    const positions = within(fenetre).getByRole('radiogroup', { name: 'Position' });
    expect(
      within(positions)
        .getAllByRole('radio')
        .map((r) => r.tabIndex),
    ).toEqual([-1, -1, 0]);
    screen.getByRole('radio', { name: 'Droite' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Gauche' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Gauche' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowUp}');
    expect(coche(fenetre, 'Position')).toBe('Centre');
    screen.getByRole('radio', { name: 'Bandeau seulement' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(coche(fenetre, 'Format')).toBe('Tout l’écran');
    // Une autre touche ne change rien.
    await user.keyboard('a');
    expect(coche(fenetre, 'Format')).toBe('Tout l’écran');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({ format: 'ecran', x: 50 });
  });

  it('propose à l’import les réglages qui vont à la forme de l’image, une seule fois', async () => {
    const user = userEvent.setup();
    const { fenetre, onSave } = ouvrir({ fresh: true });
    // Tant que l'image n'est pas mesurée : ni forme, ni conseil.
    expect(fenetre.querySelector('.cadrage__forme')).toBeNull();
    expect(fenetre.querySelector('.cadrage__conseil')).toBeNull();
    charger(vignette(fenetre), 600, 900);
    expect(fenetre.querySelector('.cadrage__forme')).toHaveTextContent('en hauteur · 600 × 900');
    expect(coche(fenetre, 'Format')).toBe('Tout l’écran');
    expect(coche(fenetre, 'Ajustement')).toBe('Entière');
    expect(coche(fenetre, 'Position')).toBe('Droite');
    expect(fenetre.querySelector('.cadrage__conseil')).toHaveTextContent(
      'Image en hauteur : en Entière, elle ne prend qu’une bande de l’écran',
    );
    // Ce qu'on règle ensuite n'est plus écrasé par la proposition.
    await user.click(screen.getByRole('radio', { name: 'Centre' }));
    charger(vignette(fenetre), 600, 900);
    expect(coche(fenetre, 'Position')).toBe('Centre');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave).toHaveBeenCalledWith({
      format: 'ecran',
      fit: 'entiere',
      x: 50,
      y: 0,
      zoom: 1,
      trim: false,
      name: 'gandalf.jpg',
    });
  });

  it('propose le bandeau seulement pour une image très large, et le centre sur téléphone pour une image haute', () => {
    const large = ouvrir({ fresh: true });
    charger(vignette(large.fenetre), 2400, 600);
    expect(large.fenetre.querySelector('.cadrage__forme')).toHaveTextContent(
      'très large · paysage',
    );
    expect(coche(large.fenetre, 'Format')).toBe('Bandeau seulement');
    expect(coche(large.fenetre, 'Ajustement')).toBe('Remplir');
    expect(coche(large.fenetre, 'Position')).toBe('Centre');
    expect(large.fenetre.querySelector('.cadrage__conseil')).toHaveTextContent(
      'Image très large : elle remplit le bandeau sans presque rien perdre.',
    );
    large.unmount();

    const haute = ouvrir({ fresh: true }, 'telephone');
    charger(vignette(haute.fenetre), 1000, 1000);
    expect(coche(haute.fenetre, 'Format')).toBe('Tout l’écran');
    expect(coche(haute.fenetre, 'Position')).toBe('Centre');
    expect(haute.fenetre.querySelector('.cadrage__conseil')).toHaveTextContent(
      'Image presque carrée : elle prend toute la largeur',
    );
  });

  it('retrouve les réglages gardés quand on rouvre « Cadrer », sans rien proposer', () => {
    const { fenetre } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran', fit: 'remplir', x: 0, zoom: 1.6 },
    });
    charger(vignette(fenetre), 2400, 600);
    expect(coche(fenetre, 'Format')).toBe('Tout l’écran');
    expect(coche(fenetre, 'Ajustement')).toBe('Remplir');
    expect(coche(fenetre, 'Position')).toBe('Gauche');
    expect(screen.getByRole('slider', { name: 'Zoom de l’image' })).toHaveValue('1.6');
  });

  it('montre un seul aperçu, celui de cet ordinateur, et ce que les cartes cachent', async () => {
    const user = userEvent.setup();
    const cartes: Card[] = [1, 2, 3].map((n) =>
      makeCard({
        id: `c${String(n)}`,
        name: `Carte ${String(n)}`,
        images: {
          small: `https://img.test/c${String(n)}-small.jpg`,
          normal: `https://img.test/c${String(n)}-normal.jpg`,
          artCrop: `https://img.test/c${String(n)}-art.jpg`,
        },
      }),
    );
    const { fenetre } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran' },
      page: { ...PAGE, cards: cartes, symbol: 'https://img.test/tst.svg' },
    });
    expect(fenetre).toHaveTextContent(
      'Extension de test · aperçu de cet écran d’ordinateur, avec la vraie page de l’extension',
    );
    expect(fenetre.querySelectorAll('.cadrage__ecran')).toHaveLength(1);
    // La vraie page, réduite : retour, titre, onglets, compte, cartes entières.
    const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
    expect(page).toHaveTextContent('← Extensions');
    expect(page).toHaveTextContent('TST · 2025');
    expect(page?.querySelector('.bandeau__titre')).toHaveTextContent('Extension de test');
    expect(page?.querySelector('.extension-onglets')).toHaveTextContent('GalerieMes cartesDecks');
    expect(page).toHaveTextContent('3 cartes sur 3');
    expect(page?.querySelector('.bandeau__symbole img')).toHaveAttribute(
      'src',
      'https://img.test/tst.svg',
    );
    // Trois boutons en haut du bandeau, comme dans la Galerie : rechercher, hors ligne, bandeau.
    expect(page?.querySelectorAll('.bandeau__haut button')).toHaveLength(3);
    expect(page?.querySelector('.extension-onglets [aria-current="page"]')).toHaveTextContent(
      'Galerie',
    );
    // Sur ordinateur, le menu est à gauche, hors de l'aperçu : pas de barre du bas.
    expect(page?.querySelector('.main-nav')).toBeNull();
    // Tout l'écran : l'image est derrière toute la page, par le code du vrai rendu.
    expect(page?.querySelector('.cadrage-page__fond .image-cadree')).toHaveAttribute(
      'src',
      'blob:image',
    );
    expect(page?.querySelector('.bandeau__cadre')).toBeNull();
    expect(page?.querySelector('header')).toHaveClass('bandeau--ecran');
    // La zone des cartes, en pointillés, les cartes en transparence au départ.
    expect(page).toHaveTextContent('Ici, les cartes cachent l’image');
    expect(page).toHaveTextContent('Fais glisser l’image');
    const zone = page?.querySelector('.cadrage-page__cartes');
    expect(zone).toHaveClass('cadrage-page__cartes--zone', 'cadrage-page__cartes--transparentes');
    const transparence = screen.getByRole('switch', { name: 'Cartes en transparence' });
    expect(transparence).toBeChecked();
    expect(fenetre).toHaveTextContent('la zone des cartes : l’image y passe derrière');
    // En transparence, un gabarit par carte, au contour seul : aucune image de carte n'est rendue
    // translucide (CLAUDE.md : ni filtrée, ni modifiée).
    const images = () => [...(page?.querySelectorAll('.gallery__grid img') ?? [])];
    expect(images()).toHaveLength(0);
    expect(page?.querySelectorAll('.gallery__grid .cadrage-page__gabarit')).toHaveLength(3);
    await user.click(transparence);
    expect(transparence).not.toBeChecked();
    expect(zone).not.toHaveClass('cadrage-page__cartes--transparentes');
    // Sans transparence, les vraies cartes, entières (jamais leur illustration seule, recadrée).
    expect(images()).toHaveLength(3);
    for (const image of images()) expect(image.getAttribute('src')).not.toContain('art');
    expect(page?.querySelector('.gallery__grid .cadrage-page__gabarit')).toBeNull();

    // Bandeau seulement : l'image s'arrête sous le titre, les cartes restent sur le fond uni.
    await user.click(screen.getByRole('radio', { name: 'Bandeau seulement' }));
    expect(page?.querySelector('.cadrage-page__fond')).toBeNull();
    expect(page?.querySelector('header .bandeau__cadre .image-cadree')).toHaveAttribute(
      'src',
      'blob:image',
    );
    expect(page?.querySelector('header')).not.toHaveClass('bandeau--ecran');
    expect(zone).not.toHaveClass('cadrage-page__cartes--zone');
    // Sur le fond uni, les cartes n'ont rien à laisser voir : ce sont les vraies.
    expect(images()).toHaveLength(3);
    expect(page).not.toHaveTextContent('Ici, les cartes cachent l’image');
    expect(page).toHaveTextContent('Fais glisser l’image');
    expect(screen.queryByRole('switch', { name: /Cartes en transparence/ })).toBeNull();
    expect(fenetre).toHaveTextContent(
      'Bandeau seulement : l’image s’arrête sous le titre, les cartes restent sur le fond uni. Rien n’est caché par les cartes.',
    );
    expect(fenetre).toHaveTextContent(
      'L’image reste sur cet appareil : elle n’est envoyée nulle part.',
    );
  });

  it('montre dans l’aperçu l’image de la galerie, repli compris quand la grande ne vient pas', () => {
    // Les plus grandes cartes d'un ordinateur : la galerie y charge la grande image.
    localStorage.setItem('compagnon-cards.taille-cartes', '6');
    reloadCardZoom();
    const cartes: Card[] = [1, 2].map((n) =>
      makeCard({
        id: `c${String(n)}`,
        name: `Carte ${String(n)}`,
        images: {
          small: `https://img.test/c${String(n)}-small.jpg`,
          normal: `https://img.test/c${String(n)}-normal.jpg`,
          large: `https://img.test/c${String(n)}-large.jpg`,
          artCrop: `https://img.test/c${String(n)}-art.jpg`,
        },
      }),
    );
    // Bandeau seulement : les cartes de l'aperçu sont les vraies, pas des gabarits.
    const { fenetre } = ouvrir({ page: { ...PAGE, cards: cartes } });
    const images = () => [...fenetre.querySelectorAll<HTMLImageElement>('.gallery__grid img')];
    const premiere = () => {
      const image = images()[0];
      if (!image) throw new Error('aucune carte dans l’aperçu');
      return image;
    };
    expect(fenetre.querySelector('.gallery__grid')).toHaveAttribute('data-zoom', '6');
    expect(images().map((image) => image.getAttribute('src'))).toEqual([
      'https://img.test/c1-large.jpg',
      'https://img.test/c2-large.jpg',
    ]);
    // Un décor, qu'on ne fait pas glisser à la place de « Mon image ».
    expect(premiere()).toHaveAttribute('alt', '');
    expect(premiere()).toHaveAttribute('draggable', 'false');
    // La grande image ne vient pas (extension gardée hors ligne, Scryfall injoignable) : comme
    // dans la galerie, la normale prend sa place, puis la petite ; pas d'image cassée.
    fireEvent.error(premiere());
    expect(premiere()).toHaveAttribute('src', 'https://img.test/c1-normal.jpg');
    fireEvent.error(premiere());
    expect(premiere()).toHaveAttribute('src', 'https://img.test/c1-small.jpg');
    // Plus rien à essayer : on n'insiste pas.
    fireEvent.error(premiere());
    expect(premiere()).toHaveAttribute('src', 'https://img.test/c1-small.jpg');
    // L'autre carte garde sa grande image, et aucune n'est retouchée.
    expect(images()[1]).toHaveAttribute('src', 'https://img.test/c2-large.jpg');
    expect(premiere()).not.toHaveAttribute('style');
    expect(premiere()).not.toHaveAttribute('srcset');
  });

  it('montre l’aperçu de ce téléphone, avec sa barre du bas et des gabarits en attendant les cartes', async () => {
    const user = userEvent.setup();
    const { fenetre } = ouvrir(
      {
        initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran' },
        measurePage: () => ({ width: 412, height: 839 }),
        name: null,
        page: { ...PAGE, logo: 'blob:logo', compact: true },
      },
      'telephone',
    );
    expect(fenetre).toHaveTextContent('Aperçu de ce téléphone · Extension de test');
    expect(fenetre.querySelector('.cadrage__nom strong')).toHaveTextContent('Mon image');
    const ecran = fenetre.querySelector<HTMLElement>('.cadrage__ecran');
    expect(ecran?.style.getPropertyValue('--page-l')).toBe('412');
    expect(ecran?.style.getPropertyValue('--page-h')).toBe('839');
    const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
    expect(page?.style.width).toBe('412px');
    expect(page?.style.height).toBe('839px');
    expect(page?.querySelector('.main-nav')).not.toBeNull();
    expect(page).toHaveTextContent('Cartes en chargement');
    expect(page?.querySelectorAll('.cadrage-page__gabarit').length).toBeGreaterThan(0);
    expect(page?.querySelector('.bandeau__titre img')).toHaveAttribute('src', 'blob:logo');
    expect(page?.querySelector('header')).toHaveClass('bandeau--compact');
    expect(
      screen.getByRole('switch', { name: 'Cartes en transparence (zone en pointillés)' }),
    ).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Bandeau seulement' }));
    expect(fenetre).toHaveTextContent(
      'Bandeau seulement : les cartes restent sur le fond uni, rien n’est caché.',
    );
  });

  it('suit la taille de la fenêtre du navigateur', () => {
    let taille = { width: 1184, height: 900 };
    const { fenetre } = ouvrir({ measurePage: () => taille });
    taille = { width: 800, height: 600 };
    fireEvent(window, new Event('resize'));
    const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
    expect(page?.style.width).toBe('800px');
    expect(page?.style.height).toBe('600px');
  });

  it('déplace l’image dans l’aperçu, à la souris ou au doigt, et aux flèches', async () => {
    const user = userEvent.setup();
    const { fenetre, onSave } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran', fit: 'entiere', x: 100, y: 0 },
    });
    const apercu = within(fenetre).getByRole('group', {
      name: 'Aperçu de cet écran : fais glisser l’image, ou déplace-la avec les flèches',
    });
    const capture = vi.fn();
    apercu.setPointerCapture = capture;
    // Tant que l'image n'est pas mesurée, rien ne bouge.
    fireEvent.keyDown(apercu, { key: 'ArrowLeft' });
    charger(vignette(fenetre), 600, 900);
    // jsdom ne met rien en page : l'aperçu garde son échelle de départ, une demie. Sur une page
    // de 1184 × 900, l'image entière (600 × 900) a 584 px de libre : 146 px à l'écran en font 292
    // sur la page, la moitié du chemin.
    fireEvent.pointerDown(apercu, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(capture).toHaveBeenCalledWith(1);
    fireEvent.pointerMove(apercu, { pointerId: 1, clientX: 154, clientY: 180 });
    fireEvent.pointerUp(apercu, { pointerId: 1 });
    // Le doigt levé, l'image ne suit plus.
    fireEvent.pointerMove(apercu, { pointerId: 1, clientX: 0, clientY: 0 });
    const image = fenetre.querySelector<HTMLElement>('.cadrage-page__fond .image-cadree');
    expect(image?.style.getPropertyValue('--x')).toBe('0.5');
    expect(image?.style.getPropertyValue('--y')).toBe('0');
    // Aux flèches : 24 px de la page par appui.
    apercu.focus();
    await user.keyboard('{ArrowRight}{ArrowDown}');
    fireEvent.pointerDown(apercu, { pointerId: 2, clientX: 0, clientY: 0 });
    fireEvent.pointerCancel(apercu, { pointerId: 2 });
    fireEvent.pointerMove(apercu, { pointerId: 2, clientX: 90, clientY: 0 });
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const garde = onSave.mock.calls[0]?.[0];
    expect(garde?.x).toBeCloseTo(50 + (24 / 584) * 100, 5);
    expect(garde?.y).toBe(0);
    // Aucune position toute faite n'est plus cochée quand l'image a été déplacée à la main.
    expect(coche(fenetre, 'Position')).toBeUndefined();
  });

  it('déplace l’image dans le bandeau quand le format est « Bandeau seulement »', () => {
    const { fenetre } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'bandeau', fit: 'remplir', x: 50, y: 50 },
    });
    charger(vignette(fenetre), 2400, 600);
    const apercu = within(fenetre).getByRole('group', { name: /Aperçu de cet écran/ });
    // Sans mise en page (jsdom), le bandeau est pris pour un tiers de l'écran : 1184 × 300. Une
    // image 4 : 1 qui le remplit fait 1200 px de large : 16 px débordent.
    fireEvent.keyDown(apercu, { key: 'ArrowRight' });
    const image = fenetre.querySelector<HTMLElement>('header .bandeau__cadre .image-cadree');
    expect(image?.style.getPropertyValue('--x')).toBe('0');
    fireEvent.keyDown(apercu, { key: 'ArrowLeft' });
    expect(image?.style.getPropertyValue('--x')).toBe('1');
    // Une autre touche ne déplace rien.
    fireEvent.keyDown(apercu, { key: 'Enter' });
    expect(image?.style.getPropertyValue('--x')).toBe('1');
  });

  it('ne déplace l’image à la souris qu’avec son bouton principal, et lâche prise sans bouton', () => {
    const { fenetre } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran', fit: 'entiere', x: 100, y: 0 },
    });
    const apercu = within(fenetre).getByRole('group', { name: /Aperçu de cet écran/ });
    const capture = vi.fn();
    apercu.setPointerCapture = capture;
    charger(vignette(fenetre), 600, 900);
    const x = () =>
      fenetre
        .querySelector<HTMLElement>('.cadrage-page__fond .image-cadree')
        ?.style.getPropertyValue('--x');
    // Le bouton droit (ou la molette) ne commence aucun glissement.
    for (const button of [2, 1]) {
      fireEvent.pointerDown(apercu, { pointerId: 1, pointerType: 'mouse', button, clientX: 300 });
      fireEvent.pointerMove(apercu, {
        pointerId: 1,
        pointerType: 'mouse',
        buttons: 2,
        clientX: 154,
      });
      fireEvent.pointerUp(apercu, { pointerId: 1 });
    }
    expect(capture).not.toHaveBeenCalled();
    expect(x()).toBe('1');
    // Le bouton principal déplace l'image tant qu'il est enfoncé.
    fireEvent.pointerDown(apercu, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 300 });
    expect(capture).toHaveBeenCalledWith(1);
    fireEvent.pointerMove(apercu, { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 154 });
    expect(x()).toBe('0.5');
    // Le relâchement s'est perdu (un menu du navigateur l'a pris) : plus aucun bouton enfoncé,
    // l'image ne suit plus le pointeur, ni à ce mouvement ni aux suivants.
    fireEvent.pointerMove(apercu, { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: 300 });
    fireEvent.pointerMove(apercu, { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 300 });
    expect(x()).toBe('0.5');
    // Le doigt, lui, n'a pas de bouton : il déplace toujours.
    fireEvent.pointerDown(apercu, { pointerId: 2, pointerType: 'touch', button: 0, clientX: 300 });
    fireEvent.pointerMove(apercu, { pointerId: 2, pointerType: 'touch', buttons: 1, clientX: 446 });
    expect(x()).toBe('1');
  });

  it('refuse d’enregistrer une image qui ne se lit pas, et le dit', async () => {
    const user = userEvent.setup();
    const { fenetre, onSave } = ouvrir({ name: 'abimee.png', fresh: true });
    const enregistrer = within(fenetre).getByRole('button', { name: 'Enregistrer' });
    expect(enregistrer).toBeEnabled();
    expect(within(fenetre).queryByRole('alert')).toBeNull();
    // Le fichier se dit image, mais le navigateur ne sait pas le lire.
    const image = vignette(fenetre);
    if (!image) throw new Error('vignette introuvable');
    fireEvent.error(image);
    expect(within(fenetre).getByRole('alert')).toHaveTextContent(
      'Cette image ne peut pas être lue. Choisis-en une autre avec « Changer ».',
    );
    expect(enregistrer).toBeDisabled();
    await user.click(enregistrer);
    expect(onSave).not.toHaveBeenCalled();
    // Ni forme ni conseil pour une image qu'on n'a pas pu mesurer ; « Changer » et « Annuler »
    // restent là.
    expect(fenetre.querySelector('.cadrage__forme')).toBeNull();
    expect(fenetre.querySelector('.cadrage__conseil')).toBeNull();
    expect(within(fenetre).getByRole('button', { name: 'Changer' })).toBeEnabled();
    expect(within(fenetre).getByRole('button', { name: 'Annuler' })).toBeEnabled();
  });

  it('dit près de « Changer » pourquoi un fichier est refusé', () => {
    const { fenetre, unmount } = ouvrir({ message: 'Ce fichier n’est pas une image.' });
    const statut = within(fenetre).getByRole('status');
    expect(statut).toHaveTextContent('Ce fichier n’est pas une image.');
    expect(statut.closest('.cadrage__fichier')).not.toBeNull();
    // L'image qu'on cadrait reste, et peut toujours être enregistrée.
    expect(within(fenetre).getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
    expect(within(fenetre).queryByRole('alert')).toBeNull();
    unmount();
    // Sans refus, aucune annonce.
    expect(within(ouvrir().fenetre).queryByRole('status')).toBeNull();
  });

  it('reprend l’onglet où l’on est : Decks marqué, deux boutons, le contenu figuré sans cartes', async () => {
    const user = userEvent.setup();
    const cartes: Card[] = [makeCard({ id: 'c1', name: 'Carte 1' })];
    const { fenetre } = ouvrir({
      initial: { ...DEFAULT_IMAGE_FRAME, format: 'ecran' },
      page: { ...PAGE, tab: 'decks', cards: cartes },
    });
    const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
    const actif = page?.querySelectorAll('.extension-onglets [aria-current="page"]');
    expect(actif).toHaveLength(1);
    expect(actif?.[0]).toHaveTextContent('Decks');
    // Hors de la Galerie, pas de bouton de recherche : hors ligne et bandeau seulement.
    expect(page?.querySelectorAll('.bandeau__haut button')).toHaveLength(2);
    // Ni grille de cartes, ni compte, ni réglage de leur taille : des blocs neutres.
    expect(page?.querySelector('.gallery__grid')).toBeNull();
    expect(page?.querySelector('.gallery__count')).toBeNull();
    expect(page?.querySelector('.zoom-cartes')).toBeNull();
    expect(page?.querySelectorAll('.cadrage-page__bloc').length).toBeGreaterThan(0);
    expect(page?.querySelector('img[src*="img.test"]')).toBeNull();
    expect(page).toHaveTextContent('Ici, le contenu cache l’image');
    expect(page).not.toHaveTextContent('Ici, les cartes cachent l’image');
    expect(fenetre).toHaveTextContent('la zone du contenu : l’image y passe derrière');
    const transparence = screen.getByRole('switch', { name: 'Contenu en transparence' });
    expect(transparence).toBeChecked();
    const zone = page?.querySelector('.cadrage-page__cartes');
    expect(zone).toHaveClass('cadrage-page__cartes--zone', 'cadrage-page__cartes--transparentes');
    await user.click(transparence);
    expect(zone).not.toHaveClass('cadrage-page__cartes--transparentes');
  });

  it('marque « Mes cartes » depuis cet onglet ou un lot', () => {
    const { fenetre } = ouvrir({ page: { ...PAGE, tab: 'mes-cartes', compact: true } });
    const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
    expect(page?.querySelector('.extension-onglets [aria-current="page"]')).toHaveTextContent(
      'Mes cartes',
    );
    expect(page?.querySelectorAll('.bandeau__haut button')).toHaveLength(2);
    expect(page?.querySelector('.gallery__grid')).toBeNull();
  });

  it('ne parle pas de téléphone sur une tablette ou une fenêtre étroite', () => {
    const { fenetre } = ouvrir(
      { name: null, measurePage: () => ({ width: 800, height: 1000 }) },
      'tablette',
    );
    expect(fenetre).toHaveTextContent('Aperçu de cet écran · Extension de test');
    expect(fenetre).not.toHaveTextContent('téléphone');
    // La disposition reste celle du téléphone : la barre du bas est dans l'aperçu.
    expect(fenetre.querySelector('.cadrage-page .main-nav')).not.toBeNull();
  });

  it('pose autant de cartes que la vraie page en montre sur cet écran', () => {
    // Une mise en page (jsdom n'en fait pas) : 10 cartes de 140 px de haut par rangée, 8 px
    // d'écart, la grille en haut de la page. Sur 900 px de haut : 7 rangées, 70 cartes.
    const style = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const reel = style(element, pseudo);
      if (!element.classList.contains('gallery__grid')) return reel;
      return new Proxy(reel, {
        get: (cible, nom) =>
          nom === 'gridTemplateColumns'
            ? Array.from({ length: 10 }, () => '100px').join(' ')
            : nom === 'rowGap'
              ? '8px'
              : (Reflect.get(cible, nom) as unknown),
      });
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('gallery__item') ? 140 : 0;
    });
    try {
      const cartes: Card[] = Array.from({ length: 100 }, (_, n) =>
        makeCard({ id: `c${String(n)}`, name: `Carte ${String(n)}` }),
      );
      const { fenetre, unmount } = ouvrir({
        initial: { ...DEFAULT_IMAGE_FRAME, format: 'bandeau' },
        page: { ...PAGE, cards: cartes },
      });
      const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
      // Pas 72 (l'ancien plafond), mais ce que 900 px de haut demandent ; le compte, lui, dit
      // toute l'extension.
      expect(page?.querySelectorAll('.gallery__grid > li')).toHaveLength(70);
      expect(page).toHaveTextContent('100 cartes sur 100');
      unmount();
      // Une extension plus petite que l'écran : toutes ses cartes, sans rien inventer.
      const petite = ouvrir({ page: { ...PAGE, cards: cartes.slice(0, 12) } });
      expect(petite.fenetre.querySelectorAll('.gallery__grid > li')).toHaveLength(12);
      petite.unmount();
      // Les gabarits d'attente (cartes pas encore chargées) remplissent l'écran de même.
      const attente = ouvrir();
      expect(attente.fenetre.querySelectorAll('.cadrage-page__gabarit')).toHaveLength(70);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('change d’image avec « Changer »', async () => {
    const user = userEvent.setup();
    const { fenetre, onReplace } = ouvrir();
    expect(fenetre).toHaveTextContent('gandalf.jpg');
    const clic = vi.spyOn(HTMLInputElement.prototype, 'click');
    await user.click(within(fenetre).getByRole('button', { name: 'Changer' }));
    expect(clic).toHaveBeenCalled();
    const autre = new File(['x'], 'autre.png', { type: 'image/png' });
    await user.upload(within(fenetre).getByLabelText('Autre image à cadrer'), autre);
    expect(onReplace).toHaveBeenCalledWith(autre);
  });
});
