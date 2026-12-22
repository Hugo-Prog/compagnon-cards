import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/cards/card';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { reloadFavorites } from '../backdrop/backdrop-favorites';
import type { BannerSource } from '../../domain/sets/banner';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import {
  defaultBannerPrefs,
  loadBannerPrefs,
  storeBannerPrefs,
  type BannerPrefs,
} from './banner-prefs';
import { storeKeywordEdits } from './keyword-edits';

/** Images fictives d'une carte, reconnaissables à son identifiant. */
const imagesOf = (id: string) => ({
  small: `https://cards.example.test/small/${id}.jpg`,
  normal: `https://cards.example.test/normal/${id}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
});

const carte = (id: string, n: number, overrides: Partial<Card> = {}): Card =>
  makeCard({
    id,
    oracleId: `oracle-${id}`,
    collectorNumber: String(n),
    name: `Carte ${id}`,
    artist: `Artiste ${id}`,
    illustrationId: `art-${id}`,
    images: imagesOf(id),
    ...overrides,
  });

const CARTES = [
  carte('h1', 1, { name: 'Héros', rarity: 'mythic' }),
  carte('h2', 2, { name: 'Ruelle' }),
  carte('t1', 260, { name: 'Forêt', typeLine: 'Basic Land — Forest', artist: 'Peintre Un' }),
  carte('t2', 261, { name: 'Île', typeLine: 'Basic Land — Island', artist: 'Peintre Deux' }),
];

const FICHE: SetStyleSheet = {
  set: 'tst',
  version: 1,
  representatives: ['tst/2'],
  styles: [
    {
      id: 'clair',
      label: 'Logo blanc',
      tone: 'clair',
      gradient: [255, 255, 255],
      background: '#ffffff',
      title: '#000000',
      accent: '#1d5fa8',
      font: 'oranienbaum',
      uppercase: true,
    },
    {
      id: 'menu',
      label: 'Menu de jeu',
      tone: 'sombre',
      gradient: [16, 30, 102],
      background: '#050a24',
      title: '#ffffff',
      accent: '#7cc4ff',
    },
  ],
};

function bannerServices(setStyles: Record<string, SetStyleSheet> = {}, cards = CARTES) {
  return makeServices({
    setsStore: createSetsStore(() =>
      Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
    ),
    cardsStore: createCardsStore(() =>
      Promise.resolve({ cards, fetchedAt: new Date(), source: 'cache' }),
    ),
    setStyles,
  });
}

function renderBanner(setStyles: Record<string, SetStyleSheet> = {}, cards = CARTES) {
  return renderRoute('/extensions/tst', bannerServices(setStyles, cards));
}

/** Une pastille du menu, et si elle est choisie. */
const pastille = (menu: HTMLElement, nom: string) =>
  within(menu).getByRole('button', { name: nom });

/** Des adresses d'images importées reconnaissables (jsdom n'en fabrique pas). */
function simulerAdressesImages(prefixe: string) {
  let n = 0;
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => `blob:${prefixe}-${String((n += 1))}`),
    configurable: true,
  });
  const liberer = vi.fn();
  Object.defineProperty(URL, 'revokeObjectURL', { value: liberer, configurable: true });
  const restaurer = () => {
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  };
  /** `liberer` : les adresses rendues au navigateur (`URL.revokeObjectURL`). */
  return Object.assign(restaurer, { liberer });
}

/** Un ordinateur (grand écran) ou un téléphone, pour `useWideScreen`. */
function simulerEcran(large: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: large && query === '(min-width: 64rem)',
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** Une image « chargée » avec ses dimensions (jsdom ne charge aucune image). */
function chargerImage(image: HTMLImageElement | null, largeur: number, hauteur: number) {
  if (!image) throw new Error('image introuvable');
  Object.defineProperty(image, 'naturalWidth', { value: largeur, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: hauteur, configurable: true });
  fireEvent.load(image);
}

/** Règle d'avance la source du bandeau de l'extension de test, comme un réglage déjà gardé. */
const choisirSource = (source: BannerSource) => {
  storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), source } });
};

/** Règle d'avance tout le bandeau de l'extension de test. */
const regler = (patch: Partial<BannerPrefs>) => {
  storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), ...patch } });
};

/** Trente terrains de base, jamais « marquants » : la source Terrains, longue. */
const TRENTE_TERRAINS = Array.from({ length: 30 }, (_, i) =>
  carte(`l${String(i)}`, 300 + i, { name: `Plaine ${String(i)}`, typeLine: 'Basic Land' }),
);

/**
 * Le temps des animations, piloté par le test : chaque image demandée par
 * `requestAnimationFrame` attend `avancer`, qui fait passer le temps par pas de 50 ms.
 */
function simulerAnimation() {
  let rappels = new Map<number, FrameRequestCallback>();
  let dernier = 0;
  let maintenant = 1000;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((rappel) => {
    dernier += 1;
    rappels.set(dernier, rappel);
    return dernier;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    rappels.delete(id);
  });
  return {
    avancer(ms: number) {
      for (let t = 0; t < ms; t += 50) {
        maintenant += 50;
        const enCours = [...rappels.values()];
        rappels = new Map();
        act(() => {
          for (const rappel of enCours) rappel(maintenant);
        });
      }
    },
    enAttente: () => rappels.size,
  };
}

/**
 * Une mise en page (jsdom n'en fait pas) : chaque illustration de la bande mesure 100 px de
 * large, le bandeau 300 px. Quatre places visibles, trois préchargées.
 */
function simulerMiseEnPage() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const largeur = this.matches('.bandeau__piste > img') ? 100 : 0;
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: largeur,
      bottom: 0,
      width: largeur,
      height: 0,
    } as DOMRect;
  });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('bandeau') ? 300 : 0;
  });
}

/** Les illustrations de la bande qui défile, et son décalage vers la gauche (en px). */
const bande = () => {
  const piste = document.querySelector<HTMLElement>('.bandeau__piste');
  const images = [...(piste?.querySelectorAll('img') ?? [])];
  const decalage = /translate3d\((-?[\d.e-]+)px/.exec(piste?.style.transform ?? '')?.[1];
  return {
    images,
    sources: images.map((i) => i.getAttribute('src')),
    decalage: decalage === undefined ? 0 : -Number(decalage),
  };
};

/** La n-ième illustration de la bande (elle doit y être). */
const illustration = (images: readonly HTMLImageElement[], n: number) => {
  const image = images[n];
  if (!image) throw new Error(`pas d’illustration n° ${String(n)}`);
  return image;
};

const imageDuBandeau = async () => {
  const titre = await screen.findByRole('heading', { name: 'Extension de test' });
  await vi.waitFor(() => {
    expect(titre.closest('header')?.querySelector('.bandeau__image')).not.toBeNull();
  });
  return titre.closest('header')?.querySelector('.bandeau__image')?.getAttribute('src');
};

describe('bandeau en tête d’une extension', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadFavorites();
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('montre au départ une carte marquante, et les six choix dans l’ordre de la maquette', async () => {
    const user = userEvent.setup();
    renderBanner({ tst: FICHE });
    // Aucun réglage gardé : la seule carte mythique, pas la carte de la fiche ni un terrain.
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/h1.jpg');
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    expect(header).toHaveTextContent('Héros · Illustration : Artiste h1');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog', { name: 'Bandeau de Extension de test' });
    const choix = within(menu).getByRole('group', { name: 'Choix d’illustration' });
    // Les cartes tirées par l'appli d'abord, puis tes choix à toi (l'étoile est décorative).
    expect(
      within(choix)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Marquantes', 'Toutes', 'Terrains', '★ Favorites', 'Choisie', 'Mon image']);
    expect(pastille(menu, 'Marquantes')).toHaveAttribute('aria-pressed', 'true');
    for (const autre of ['Toutes', 'Terrains', 'Favorites', 'Choisie', 'Mon image']) {
      expect(pastille(menu, autre)).toHaveAttribute('aria-pressed', 'false');
    }
    expect(menu).toHaveTextContent('Au hasard parmi les marquantes');
  });

  it('montre un terrain de l’extension, son symbole et le crédit de l’illustration', async () => {
    choisirSource('lands');
    renderBanner();
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/t1.jpg');
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    if (!header) throw new Error('bandeau absent');
    expect(header.querySelector('.bandeau__symbole img')).toHaveAttribute(
      'src',
      'https://example.test/sets/tst.svg',
    );
    expect(header).toHaveTextContent('TST · 2025');
    expect(header).toHaveTextContent(
      'Forêt · Illustration : Peintre Un — ™ & © Wizards of the Coast',
    );
    expect(within(header).getByRole('link', { name: '← Extensions' })).toHaveAttribute('href', '/');
  });

  it('prend la carte représentative de la fiche, dans son style', async () => {
    // Les favorites, sans étoile : la carte de la fiche.
    choisirSource('favorites');
    renderBanner({ tst: FICHE });
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/h2.jpg');
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    expect(header).toHaveClass('bandeau--clair');
    expect(header?.querySelector('.bandeau__titre')).toHaveClass('bandeau__titre--capitales');
  });

  it('habille tout l’écran aux couleurs et à la forme de la fiche, le temps qu’il est ouvert', async () => {
    const { unmount } = renderBanner({ tst: FICHE });
    await imageDuBandeau();
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--fond')).toBe('#ffffff');
    expect(root.style.getPropertyValue('--accent')).toBe('#1d5fa8');
    expect(root.style.getPropertyValue('--texte')).toBe('#000000');
    expect(root.dataset.forme).toBeUndefined();
    unmount();
    expect(root.style.getPropertyValue('--fond')).toBe('');
  });

  it('change de source, de terrain et de style depuis son menu, et s’en souvient', async () => {
    const user = userEvent.setup();
    const { unmount } = renderBanner({ tst: FICHE });
    await imageDuBandeau();
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog', { name: 'Bandeau de Extension de test' });
    expect(within(menu).getByRole('button', { name: 'Fermer' })).toHaveFocus();
    // Six pastilles à choix unique : Marquantes au départ.
    const choix = within(menu).getByRole('group', { name: 'Choix d’illustration' });
    expect(within(choix).getAllByRole('button')).toHaveLength(6);
    expect(pastille(menu, 'Marquantes')).toHaveAttribute('aria-pressed', 'true');
    expect(pastille(menu, 'Terrains')).toHaveAttribute('aria-pressed', 'false');
    expect(pastille(menu, 'Unique')).toHaveAttribute('aria-pressed', 'true');
    // La vitesse ne se règle que quand ça défile.
    expect(within(menu).queryByRole('group', { name: 'Vitesse du défilement' })).toBeNull();

    // Les terrains, qui défilent : tous à la suite, deux fois, avec leurs artistes.
    await user.click(pastille(menu, 'Terrains'));
    expect(pastille(menu, 'Terrains')).toHaveAttribute('aria-pressed', 'true');
    expect(pastille(menu, 'Marquantes')).toHaveAttribute('aria-pressed', 'false');
    await user.click(pastille(menu, 'Défilement'));
    expect(pastille(menu, 'Défilement')).toHaveAttribute('aria-pressed', 'true');
    // L'aperçu montre la bande : trois illustrations au plus, et combien passent en tout.
    expect(menu).toHaveTextContent('Défilement2 illustrations, l’une après l’autre');
    expect(menu).toHaveTextContent('Les terrains de l’extension, l’un après l’autre.');
    expect(within(menu).getByRole('group', { name: 'Vitesse du défilement' })).toBeVisible();
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    if (!header) throw new Error('bandeau absent');
    // Le tapis : quatre places (sans mise en page) et trois préchargées ; deux terrains qui
    // reviennent l'un après l'autre.
    const { sources } = bande();
    expect(sources).toHaveLength(7);
    expect(new Set(sources)).toEqual(
      new Set([
        'https://cards.example.test/art_crop/t1.jpg',
        'https://cards.example.test/art_crop/t2.jpg',
      ]),
    );
    expect(sources[0]).not.toBe(sources[1]);
    expect(sources[2]).toBe(sources[0]);
    await user.click(within(menu).getByRole('button', { name: 'Rapide' }));
    expect(within(menu).getByRole('button', { name: 'Rapide' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Le copyright reste visible ; les artistes se déplient d'un toucher.
    expect(header).toHaveTextContent('Terrains de l’extension · ™ & © Wizards of the Coast');
    expect(header).not.toHaveTextContent('Peintre Un');
    await user.click(within(header).getByRole('button', { name: '+ 2 artistes' }));
    // Par ordre alphabétique, quel que soit l'ordre du tapis.
    expect(header).toHaveTextContent('Illustrations : Peintre Deux, Peintre Un');
    // Quand tout défile, le dé mélange l'ordre (dès deux illustrations) ; pas d'« autre au
    // hasard ».
    expect(within(menu).queryByRole('button', { name: 'Une autre au hasard' })).toBeNull();
    expect(within(menu).getByRole('button', { name: 'Mélanger l’ordre' })).toBeVisible();

    // Un seul terrain, son aperçu, puis un autre au hasard d'un coup de dé.
    await user.click(pastille(menu, 'Unique'));
    expect(within(menu).queryByRole('button', { name: 'Rapide' })).not.toBeInTheDocument();
    expect(menu).toHaveTextContent('ForêtIllustration : Peintre Un');
    expect(menu).toHaveTextContent('Au hasard parmi les terrains de l’extension.');
    expect(menu.querySelector('.bandeau-menu__vignette img')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/t1.jpg',
    );
    // Étoiler n'a de sens qu'avec les favorites.
    expect(
      within(menu).queryByRole('button', { name: 'Étoiler des cartes dans la galerie' }),
    ).toBeNull();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const de = within(menu).getByRole('button', { name: 'Une autre au hasard' });
    expect(de).toHaveAttribute('title', 'Une autre au hasard');
    await user.click(de);
    expect(header.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/t2.jpg',
    );
    expect(menu).toHaveTextContent('ÎleIllustration : Peintre Deux');

    // Le second style de la fiche.
    await user.click(within(menu).getByRole('button', { name: 'Menu de jeu' }));
    expect(header).toHaveClass('bandeau--sombre');

    // Échap referme le menu et rend le focus à son bouton.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bandeau de l’extension' })).toHaveFocus();

    // Revenir sur l'extension : les réglages sont gardés.
    unmount();
    renderBanner({ tst: FICHE });
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/t2.jpg');
  });

  it('prend les cartes marquantes, puis les favorites partagées avec la Partie', async () => {
    localStorage.setItem(
      'compagnon-cards.partie.favorites',
      JSON.stringify({ schemaVersion: 1, parExtension: { tst: ['tst/2'] } }),
    );
    reloadFavorites();
    const user = userEvent.setup();
    renderBanner();
    await imageDuBandeau();
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    await user.click(pastille(menu, 'Marquantes'));
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    expect(header?.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/h1.jpg',
    );
    expect(menu).toHaveTextContent('Au hasard parmi les marquantes');
    // Les étoiles de la Partie sont celles du bandeau : une seule liste par extension.
    await user.click(pastille(menu, 'Favorites'));
    expect(header?.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/h2.jpg',
    );
    expect(menu).toHaveTextContent('Ta seule favorite, partagée avec la Partie.');
    // Le dé et l'étoile, côte à côte : l'étoile mène à la galerie.
    expect(within(menu).getByRole('button', { name: 'Une autre au hasard' })).toBeVisible();
    expect(
      within(menu).getByRole('button', { name: 'Étoiler des cartes dans la galerie' }),
    ).toHaveAttribute('title', 'Étoiler des cartes dans la galerie');
  });

  it('importe des logos, en montre un à la place du titre, puis le retire', async () => {
    const restaurer = simulerAdressesImages('logo');
    try {
      const user = userEvent.setup();
      const { services } = renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      const logos = [
        new File(['a'], 'logo-a.png', { type: 'image/png' }),
        new File(['b'], 'logo-b.png', { type: 'image/png' }),
      ];
      // « + » ouvre un petit menu : un fichier de l'appareil, ou coller.
      const plus = within(menu).getByRole('button', { name: 'Ajouter un logo' });
      expect(plus).toHaveAttribute('aria-expanded', 'false');
      await user.click(plus);
      expect(plus).toHaveAttribute('aria-expanded', 'true');
      const ajout = within(menu).getByRole('group', { name: 'Ajouter un logo' });
      expect(within(ajout).getByRole('button', { name: 'Fichier de l’appareil' })).toBeVisible();
      expect(within(ajout).getByRole('button', { name: 'Coller une image' })).toBeVisible();
      await user.upload(within(menu).getByLabelText('Logos à importer'), logos);
      // Le petit menu se referme une fois les logos choisis.
      expect(within(menu).queryByRole('group', { name: 'Ajouter un logo' })).toBeNull();

      // Le premier logo importé remplace le titre écrit ; le titre reste son nom accessible.
      const titre = await screen.findByRole('heading', { name: 'Extension de test' });
      const imageDe = (nom: string) =>
        within(menu).getByRole('button', { name: nom }).querySelector('img')?.getAttribute('src');
      await vi.waitFor(() => {
        expect(titre.querySelector('img')).toHaveAttribute('src', imageDe('Logo 1'));
      });
      expect(within(menu).getByRole('button', { name: 'Logo 1' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await user.click(within(menu).getByRole('button', { name: 'Logo 2' }));
      expect(titre.querySelector('img')).toHaveAttribute('src', imageDe('Logo 2'));
      expect(imageDe('Logo 1')).not.toBe(imageDe('Logo 2'));
      await user.click(within(menu).getByRole('button', { name: 'Titre' }));
      expect(titre.querySelector('img')).toBeNull();
      expect(within(menu).getByRole('button', { name: 'Titre' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // La croix d'un logo le retire tout de suite ; « Annuler » le remet à sa place.
      const croix = within(menu).getByRole('button', { name: 'Retirer le logo 1' });
      expect(croix).toHaveAttribute('title', 'Retirer ce logo');
      await user.click(croix);
      const statut = await within(menu).findByText('Logo retiré');
      expect(statut.closest('[role="status"]')).not.toBeNull();
      await vi.waitFor(() => {
        expect(within(menu).queryByRole('button', { name: 'Logo 2' })).toBeNull();
      });
      await user.click(within(menu).getByRole('button', { name: 'Annuler' }));
      expect(await within(menu).findByRole('button', { name: 'Logo 2' })).toBeVisible();
      expect(within(menu).queryByText('Logo retiré')).toBeNull();
      expect(
        (
          JSON.parse(localStorage.getItem('compagnon-cards.logos') ?? '{}') as {
            sets: Record<string, string[]>;
          }
        ).sets.tst,
      ).toHaveLength(2);

      // Retirer un logo l'efface de l'appareil.
      await user.click(within(menu).getByRole('button', { name: 'Retirer le logo 1' }));
      await vi.waitFor(() => {
        expect(within(menu).queryByRole('button', { name: 'Logo 2' })).toBeNull();
      });
      const index = JSON.parse(localStorage.getItem('compagnon-cards.logos') ?? '{}') as {
        sets: Record<string, string[]>;
      };
      expect(index.sets.tst).toHaveLength(1);
      const [reste] = index.sets.tst ?? [];
      await expect(
        services.backgroundImages.load(`logo:tst:${reste ?? ''}`),
      ).resolves.toBeDefined();
    } finally {
      restaurer();
    }
  });

  it('colle un logo : par le presse-papiers, ou dans la zone quand le navigateur refuse', async () => {
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:colle'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    try {
      const user = userEvent.setup();
      renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      // Le navigateur ne laisse pas lire le presse-papiers : une zone où coller apparaît.
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      await user.click(within(menu).getByRole('button', { name: 'Ajouter un logo' }));
      const ajout = within(menu).getByRole('group', { name: 'Ajouter un logo' });
      await user.click(within(ajout).getByRole('button', { name: 'Coller une image' }));
      const zone = within(menu).getByRole('textbox', { name: 'Zone où coller une image' });
      const image = new File(['x'], 'logo.png', { type: 'image/png' });
      fireEvent.paste(zone, { clipboardData: { files: [image] } });
      const titre = screen.getByRole('heading', { name: 'Extension de test' });
      await vi.waitFor(() => {
        expect(titre.querySelector('img')).toHaveAttribute('src', 'blob:colle');
      });
      expect(within(menu).queryByRole('textbox')).toBeNull();
    } finally {
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('montre mon image dans l’aperçu, la cadre, la retire d’une croix, puis l’annule', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      await services.backgroundImages.save(
        'tst',
        new File(['x'], 'mon-image.png', { type: 'image/png' }),
      );
      const enregistrer = vi.spyOn(services.backgroundImages, 'save');
      renderRoute('/extensions/tst', services);
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      let menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      expect(pastille(menu, 'Mon image')).toHaveAttribute('aria-pressed', 'true');
      // L'image importée est l'aperçu, et celle du bandeau ; ni dé, ni affichage.
      const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
      await vi.waitFor(() => {
        expect(header?.querySelector('.bandeau__cadre .image-cadree')).toHaveAttribute(
          'src',
          'blob:image-1',
        );
      });
      expect(menu.querySelector('.bandeau-menu__vignette img')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      expect(within(menu).queryByRole('button', { name: 'Une autre au hasard' })).toBeNull();
      expect(pastille(menu, 'Défilement')).toBeDisabled();
      expect(
        within(menu).getByRole('button', { name: 'Choisir une image sur l’appareil' }),
      ).toBeVisible();
      expect(within(menu).getByRole('button', { name: 'Coller une image' })).toBeVisible();
      expect(menu).toHaveTextContent('Elle reste sur cet appareil : rien n’est envoyé.');
      // Dossier, coller, « Cadrer » et corbeille : quatre boutons de la même rangée, de la même
      // famille (même hauteur, même forme) ; le format se choisit dans la fenêtre, plus ici.
      const rangee = menu.querySelector('.bandeau-menu__icones--ligne');
      const boutons = [...(rangee?.querySelectorAll(':scope > button') ?? [])];
      expect(boutons.map((b) => b.getAttribute('aria-label'))).toEqual([
        'Choisir une image sur l’appareil',
        'Coller une image',
        'Cadrer mon image',
        'Supprimer mon image',
      ]);
      for (const bouton of boutons) expect(bouton).toHaveClass('bandeau-menu__icone');
      expect(within(menu).getByRole('button', { name: 'Cadrer mon image' })).toHaveTextContent(
        'Cadrer',
      );
      expect(within(menu).queryByRole('button', { name: 'Tout l’écran' })).toBeNull();
      expect(within(menu).queryByRole('button', { name: 'Bandeau seulement' })).toBeNull();
      // Le résumé du cadrage remplace « Recadrée à la taille du bandeau. ».
      expect(menu.querySelector('.bandeau-menu__resume')).toHaveTextContent(
        'Bandeau seulement · Entière · Droite',
      );
      expect(menu).not.toHaveTextContent('Recadrée à la taille du bandeau.');

      // « Cadrer » rouvre la fenêtre sur les réglages gardés ; Échap annule et rend le focus.
      await user.click(within(menu).getByRole('button', { name: 'Cadrer mon image' }));
      let fenetre = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      expect(within(fenetre).getByRole('radio', { name: 'Bandeau seulement' })).toBeChecked();
      expect(within(fenetre).getByRole('radio', { name: 'Droite' })).toBeChecked();
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: 'Cadrer mon image' })).toBeNull();
      expect(menu).toBeVisible();
      expect(within(menu).getByRole('button', { name: 'Cadrer mon image' })).toHaveFocus();

      // Tout l'écran, choisi dans la fenêtre : l'image passe derrière toute la page, le menu se
      // referme sur le bandeau appliqué.
      await user.click(within(menu).getByRole('button', { name: 'Cadrer mon image' }));
      fenetre = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      await user.click(within(fenetre).getByRole('radio', { name: 'Tout l’écran' }));
      await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Bandeau de l’extension' })).toHaveFocus();
      expect(document.querySelector('.fond-ecran .image-cadree')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      expect(header?.querySelector('.bandeau__cadre')).toBeNull();
      expect(loadBannerPrefs().tst?.image).toMatchObject({ format: 'ecran', fit: 'entiere' });
      // L'image n'a pas été enregistrée de nouveau : seul son cadrage a changé.
      expect(enregistrer).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      menu = screen.getByRole('dialog');
      expect(menu.querySelector('.bandeau-menu__resume')).toHaveTextContent(
        'Tout l’écran · Entière · Droite',
      );

      // La croix retire l'image ; « Annuler » la remet, quelques secondes durant.
      await user.click(within(menu).getByRole('button', { name: 'Retirer mon image' }));
      const statut = await within(menu).findByText('Image retirée');
      expect(statut.closest('[role="status"]')).not.toBeNull();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
      expect(within(menu).queryByRole('button', { name: 'Retirer mon image' })).toBeNull();
      expect(within(menu).queryByRole('button', { name: 'Cadrer mon image' })).toBeNull();
      expect(within(menu).queryByRole('button', { name: 'Supprimer mon image' })).toBeNull();
      expect(menu.querySelector('.bandeau-menu__resume')).toBeNull();
      expect(menu).toHaveTextContent('Choisis une image sur l’appareil, ou colle-la.');
      await user.click(within(menu).getByRole('button', { name: 'Annuler' }));
      expect(await within(menu).findByRole('button', { name: 'Retirer mon image' })).toBeVisible();
      await expect(services.backgroundImages.load('tst')).resolves.toBeDefined();
      expect(within(menu).queryByText('Image retirée')).toBeNull();

      // La corbeille retire l'image, comme la croix.
      await user.click(within(menu).getByRole('button', { name: 'Supprimer mon image' }));
      expect(await within(menu).findByText('Image retirée')).toBeVisible();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
    } finally {
      restaurer();
    }
  });

  it('« Cadrer mon image » montre la galerie telle qu’elle s’ouvre : triée, une impression par version', async () => {
    const restaurer = simulerAdressesImages('image');
    simulerEcran(false);
    try {
      const user = userEvent.setup();
      // Deux impressions de la même version (l'anglaise et la française), données dans le
      // désordre : la galerie n'en montre qu'une, la française, à la place de son numéro.
      const version = { frame: '2015', borderColor: 'black', fullArt: false };
      const jumelle = { ...version, oracleId: 'oracle-loup', illustrationId: 'art-loup' };
      renderBanner({}, [
        carte('c3', 3, { name: 'Tour', ...version }),
        carte('c2-en', 2, { name: 'Loup', ...jumelle }),
        carte('c1', 1, { name: 'Aube', ...version }),
        carte('c2-fr', 2, { name: 'Loup', printedName: 'Loup (VF)', lang: 'fr', ...jumelle }),
      ]);
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['une image'], 'mon-image.png', { type: 'image/png' }),
      );
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      const page = fenetre.querySelector<HTMLElement>('.cadrage-page');
      // Le compte de la vraie galerie, pas celui de toutes les impressions.
      expect(page).toHaveTextContent('3 cartes sur 3');
      expect(page).not.toHaveTextContent('4 cartes sur 4');
      // Sans transparence, les vraies cartes : dans l'ordre de leurs numéros, la française gardée.
      chargerImage(fenetre.querySelector<HTMLImageElement>('.cadrage__vignette img'), 600, 900);
      await user.click(within(fenetre).getByRole('switch', { name: /Cartes en transparence/ }));
      const images = [...(page?.querySelectorAll<HTMLImageElement>('.gallery__grid img') ?? [])];
      expect(images.map((image) => image.getAttribute('src'))).toEqual([
        'https://cards.example.test/small/c1.jpg',
        'https://cards.example.test/small/c2-fr.jpg',
        'https://cards.example.test/small/c3.jpg',
      ]);
    } finally {
      restaurer();
    }
  });

  it('importe mon image entière et ouvre aussitôt « Cadrer mon image », réglée selon sa forme', async () => {
    const restaurer = simulerAdressesImages('image');
    simulerEcran(false);
    try {
      const user = userEvent.setup();
      const { services } = renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      expect(within(menu).queryByRole('button', { name: 'Retirer mon image' })).toBeNull();
      expect(within(menu).queryByRole('button', { name: 'Cadrer mon image' })).toBeNull();
      const fichier = new File(['une image en hauteur'], 'mon-image.png', { type: 'image/png' });
      await user.upload(within(menu).getByLabelText('Image à importer'), fichier);
      // La fenêtre s'ouvre sur l'image, sans passer par un recadrage ; rien n'est encore gardé.
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      expect(screen.queryByRole('dialog', { name: 'Recadrer l’image' })).toBeNull();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
      expect(fenetre).toHaveTextContent('mon-image.png');
      expect(fenetre).toHaveTextContent('Aperçu de ce téléphone · Extension de test');
      const vignette = fenetre.querySelector<HTMLImageElement>('.cadrage__vignette img');
      expect(vignette).toHaveAttribute('src', 'blob:image-1');
      // Une image en hauteur, sur téléphone : tout l'écran, entière, au centre.
      chargerImage(vignette, 600, 900);
      expect(fenetre).toHaveTextContent('en hauteur · 600 × 900');
      expect(within(fenetre).getByRole('radio', { name: 'Tout l’écran' })).toBeChecked();
      expect(within(fenetre).getByRole('radio', { name: 'Entière' })).toBeChecked();
      expect(within(fenetre).getByRole('radio', { name: 'Centre' })).toBeChecked();
      await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }));
      // L'image est gardée entière, telle qu'elle a été choisie, avec son cadrage.
      await vi.waitFor(async () => {
        expect((await services.backgroundImages.load('tst'))?.size).toBe(fichier.size);
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(loadBannerPrefs().tst).toMatchObject({
        source: 'image',
        image: {
          format: 'ecran',
          fit: 'entiere',
          x: 50,
          y: 0,
          zoom: 1,
          trim: false,
          name: 'mon-image.png',
        },
      });
      await vi.waitFor(() => {
        expect(document.querySelector('.fond-ecran .image-cadree')).not.toBeNull();
      });
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const rouvert = screen.getByRole('dialog');
      expect(within(rouvert).getByRole('button', { name: 'Retirer mon image' })).toBeVisible();
      expect(rouvert.querySelector('.bandeau-menu__resume')).toHaveTextContent(
        'Tout l’écran · Entière · Centre',
      );
      // « Cadrer » retrouve les réglages gardés et le nom de l'image, sans rien proposer d'autre.
      await user.click(within(rouvert).getByRole('button', { name: 'Cadrer mon image' }));
      const retour = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      expect(retour).toHaveTextContent('mon-image.png');
      chargerImage(retour.querySelector<HTMLImageElement>('.cadrage__vignette img'), 2400, 600);
      expect(within(retour).getByRole('radio', { name: 'Tout l’écran' })).toBeChecked();
      expect(within(retour).getByRole('radio', { name: 'Centre' })).toBeChecked();
    } finally {
      restaurer();
      vi.unstubAllGlobals();
    }
  });

  it('garde l’ancienne image si on annule le cadrage d’une nouvelle', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      const ancienne = new File(['ancienne'], 'a.png', { type: 'image/png' });
      await services.backgroundImages.save('tst', ancienne);
      regler({ source: 'image' });
      const enregistrer = vi.spyOn(services.backgroundImages, 'save');
      renderRoute('/extensions/tst', services);
      const titre = await screen.findByRole('heading', { name: 'Extension de test' });
      await vi.waitFor(() => {
        expect(titre.closest('header')?.querySelector('.image-cadree')).not.toBeNull();
      });
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['une nouvelle image'], 'b.png', { type: 'image/png' }),
      );
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      // L'aperçu montre la nouvelle image, pas encore gardée.
      expect(fenetre.querySelector('.cadrage__vignette img')).toHaveAttribute(
        'src',
        'blob:image-2',
      );
      await user.click(within(fenetre).getByRole('radio', { name: 'Tout l’écran' }));
      await user.click(within(fenetre).getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByRole('dialog', { name: 'Cadrer mon image' })).toBeNull();
      // Le menu est toujours là, l'ancienne image et son cadrage aussi.
      expect(menu).toBeVisible();
      expect((await services.backgroundImages.load('tst'))?.size).toBe(ancienne.size);
      expect(enregistrer).not.toHaveBeenCalled();
      expect(loadBannerPrefs().tst?.image.format).toBe('bandeau');
      expect(menu.querySelector('.bandeau-menu__vignette img')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      expect(restaurer.liberer).toHaveBeenCalledWith('blob:image-2');
    } finally {
      restaurer();
    }
  });

  it('cadre aussi une image collée, et « Changer » en prend une autre avant d’enregistrer', async () => {
    const restaurer = simulerAdressesImages('image');
    simulerEcran(true);
    try {
      const user = userEvent.setup();
      const { services } = renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      const collee = new Blob(['image collée'], { type: 'image/png' });
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          read: () =>
            Promise.resolve([{ types: ['image/png'], getType: () => Promise.resolve(collee) }]),
        },
        configurable: true,
      });
      await user.click(within(menu).getByRole('button', { name: 'Coller une image' }));
      let fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      // Une image collée n'a pas de nom de fichier.
      expect(fenetre.querySelector('.cadrage__nom strong')).toHaveTextContent('Mon image');
      expect(fenetre.querySelector('.cadrage__vignette img')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      // « Changer » : une autre image, toujours sans rien garder.
      const autre = new File(['une tout autre image, très large'], 'large.png', {
        type: 'image/png',
      });
      await user.upload(within(fenetre).getByLabelText('Autre image à cadrer'), autre);
      await vi.waitFor(() => {
        expect(
          screen
            .getByRole('dialog', { name: 'Cadrer mon image' })
            .querySelector('.cadrage__vignette img'),
        ).toHaveAttribute('src', 'blob:image-2');
      });
      expect(restaurer.liberer).toHaveBeenCalledWith('blob:image-1');
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
      fenetre = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      expect(fenetre).toHaveTextContent('large.png');
      expect(fenetre).toHaveTextContent(
        'Extension de test · aperçu de cet écran d’ordinateur, avec la vraie page de l’extension',
      );
      // Très large : le bandeau seulement, rempli, au centre.
      chargerImage(fenetre.querySelector<HTMLImageElement>('.cadrage__vignette img'), 2400, 600);
      expect(within(fenetre).getByRole('radio', { name: 'Bandeau seulement' })).toBeChecked();
      expect(within(fenetre).getByRole('radio', { name: 'Remplir' })).toBeChecked();
      expect(within(fenetre).getByRole('radio', { name: 'Centre' })).toBeChecked();
      await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }));
      await vi.waitFor(async () => {
        expect((await services.backgroundImages.load('tst'))?.size).toBe(autre.size);
      });
      expect(loadBannerPrefs().tst?.image).toMatchObject({
        format: 'bandeau',
        fit: 'remplir',
        x: 50,
        name: 'large.png',
      });
      // Dans le bandeau seulement : l'image cadrée est dans le bandeau, rien derrière la page.
      const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
      await vi.waitFor(() => {
        expect(header?.querySelector('.bandeau__cadre .image-cadree--remplir')).not.toBeNull();
      });
      expect(document.querySelector('.fond-ecran')).toBeNull();
    } finally {
      restaurer();
      vi.unstubAllGlobals();
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('refuse un fichier qui n’est pas une image sans ouvrir la fenêtre, et le dit', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup({ applyAccept: false });
      const { services } = renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['du texte'], 'notes.txt', { type: 'text/plain' }),
      );
      expect(await within(menu).findByText(/n’est pas une image/)).toBeVisible();
      expect(screen.queryByRole('dialog', { name: 'Cadrer mon image' })).toBeNull();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
    } finally {
      restaurer();
    }
  });

  it('dit dans la fenêtre pourquoi « Changer » refuse un fichier, et garde l’image qu’on cadrait', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup({ applyAccept: false });
      const { services } = renderBanner();
      const enregistrer = vi.spyOn(services.backgroundImages, 'save');
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['une image'], 'affiche.png', { type: 'image/png' }),
      );
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      expect(within(fenetre).queryByRole('status')).toBeNull();
      // Un fichier qui n'est pas une image : le refus se lit dans la fenêtre (le menu, dessous,
      // est caché par elle), près de « Changer ».
      const changer = within(fenetre).getByLabelText('Autre image à cadrer');
      await user.upload(changer, new File(['du texte'], 'notes.txt', { type: 'text/plain' }));
      const refus = await within(fenetre).findByRole('status');
      expect(refus).toHaveTextContent('Ce fichier n’est pas une image.');
      expect(refus.closest('.cadrage__fichier')).not.toBeNull();
      // La fenêtre garde l'image qu'on cadrait, toujours bonne à enregistrer.
      expect(fenetre).toBeVisible();
      expect(fenetre).toHaveTextContent('affiche.png');
      expect(fenetre.querySelector('.cadrage__vignette img')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      expect(within(fenetre).getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
      // Une image trop lourde : son refus remplace le précédent.
      const lourde = new File([new Uint8Array(6 * 1024 * 1024 + 1)], 'lourde.png', {
        type: 'image/png',
      });
      await user.upload(changer, lourde);
      await vi.waitFor(() => {
        expect(within(fenetre).getByRole('status')).toHaveTextContent(
          'Cette image est trop lourde : choisis-en une plus petite.',
        );
      });
      expect(enregistrer).not.toHaveBeenCalled();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
      // Une bonne image ensuite : la fenêtre repart d'elle, sans le message.
      await user.upload(changer, new File(['une autre'], 'autre.png', { type: 'image/png' }));
      await vi.waitFor(() => {
        expect(screen.getByRole('dialog', { name: 'Cadrer mon image' })).toHaveTextContent(
          'autre.png',
        );
      });
      const suivante = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      expect(within(suivante).queryByRole('status')).toBeNull();
      // Un refus n'attend pas la prochaine ouverture : « Annuler » l'efface.
      await user.upload(
        within(suivante).getByLabelText('Autre image à cadrer'),
        new File(['du texte'], 'notes.txt', { type: 'text/plain' }),
      );
      expect(await within(suivante).findByRole('status')).toBeVisible();
      await user.click(within(suivante).getByRole('button', { name: 'Annuler' }));
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['une image'], 'affiche.png', { type: 'image/png' }),
      );
      const rouverte = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      expect(within(rouverte).queryByRole('status')).toBeNull();
    } finally {
      restaurer();
    }
  });

  it('ne remplace pas la bonne image par un fichier abîmé qui se dit image', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      const bonne = new File(['une bonne image'], 'bonne.png', { type: 'image/png' });
      await services.backgroundImages.save('tst', bonne);
      regler({ source: 'image' });
      const enregistrer = vi.spyOn(services.backgroundImages, 'save');
      renderRoute('/extensions/tst', services);
      const titre = await screen.findByRole('heading', { name: 'Extension de test' });
      await vi.waitFor(() => {
        expect(titre.closest('header')?.querySelector('.image-cadree')).not.toBeNull();
      });
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      // Le type et le poids sont bons : seul le navigateur peut dire qu'elle ne se lit pas.
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['pas une vraie image'], 'abimee.png', { type: 'image/png' }),
      );
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      const vignette = fenetre.querySelector('.cadrage__vignette img');
      expect(vignette).toHaveAttribute('src', 'blob:image-2');
      if (!vignette) throw new Error('vignette introuvable');
      fireEvent.error(vignette);
      expect(within(fenetre).getByRole('alert')).toHaveTextContent(
        'Cette image ne peut pas être lue.',
      );
      const bouton = within(fenetre).getByRole('button', { name: 'Enregistrer' });
      expect(bouton).toBeDisabled();
      await user.click(bouton);
      // Rien n'est enregistré : la fenêtre reste ouverte, l'ancienne image est toujours gardée.
      expect(fenetre).toBeVisible();
      expect(enregistrer).not.toHaveBeenCalled();
      await user.click(within(fenetre).getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByRole('dialog', { name: 'Cadrer mon image' })).toBeNull();
      expect((await services.backgroundImages.load('tst'))?.size).toBe(bonne.size);
      expect(enregistrer).not.toHaveBeenCalled();
      expect(titre.closest('header')?.querySelector('.image-cadree')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
      expect(menu.querySelector('.bandeau-menu__vignette img')).toHaveAttribute(
        'src',
        'blob:image-1',
      );
    } finally {
      restaurer();
    }
  });

  it('montre dans l’aperçu toute la largeur de la page, pas celle du bandeau et de ses marges', async () => {
    const restaurer = simulerAdressesImages('image');
    // Une tablette en portrait : la page fait 800 px, le bandeau 768 (16 px de marge de chaque
    // côté). jsdom ne met rien en page : ces largeurs sont données ici.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.classList.contains('layout__main') ? 800 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('bandeau') ? 768 : 0;
    });
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      await services.backgroundImages.save('tst', new File(['x'], 'a.png', { type: 'image/png' }));
      regler({ source: 'image' });
      renderRoute('/extensions/tst', services);
      const titre = await screen.findByRole('heading', { name: 'Extension de test' });
      expect(titre.closest('.layout__main')).not.toBeNull();
      await vi.waitFor(() => {
        expect(titre.closest('header')?.querySelector('.image-cadree')).not.toBeNull();
      });
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Cadrer mon image' }),
      );
      const fenetre = screen.getByRole('dialog', { name: 'Cadrer mon image' });
      const ecran = fenetre.querySelector<HTMLElement>('.cadrage__ecran');
      expect(ecran?.style.getPropertyValue('--page-l')).toBe('800');
      expect(ecran?.style.getPropertyValue('--page-h')).toBe(String(window.innerHeight));
      expect(fenetre.querySelector<HTMLElement>('.cadrage-page')?.style.width).toBe('800px');
    } finally {
      vi.restoreAllMocks();
      restaurer();
    }
  });

  it('reprend dans l’aperçu l’onglet d’où l’on cadre : Galerie, Mes cartes ou Decks', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      for (const [route, onglet, boutons] of [
        ['/extensions/tst', 'Galerie', 3],
        ['/extensions/tst/mes-cartes', 'Mes cartes', 2],
        ['/extensions/tst/decks', 'Decks', 2],
      ] as const) {
        const services = bannerServices();
        await services.backgroundImages.save(
          'tst',
          new File(['x'], 'a.png', { type: 'image/png' }),
        );
        regler({ source: 'image' });
        const { unmount } = renderRoute(route, services);
        const titre = await screen.findByRole('heading', { name: 'Extension de test' });
        await vi.waitFor(() => {
          expect(titre.closest('header')?.querySelector('.image-cadree')).not.toBeNull();
        });
        await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
        await user.click(
          within(screen.getByRole('dialog')).getByRole('button', { name: 'Cadrer mon image' }),
        );
        const page = screen
          .getByRole('dialog', { name: 'Cadrer mon image' })
          .querySelector<HTMLElement>('.cadrage-page');
        expect(page?.querySelector('.extension-onglets [aria-current="page"]')).toHaveTextContent(
          onglet,
        );
        // Autant de boutons en haut du bandeau que sur l'écran : la recherche n'est que dans la
        // Galerie.
        expect(page?.querySelectorAll('.bandeau__haut button')).toHaveLength(boutons);
        expect(titre.closest('header')?.querySelectorAll('.bandeau__haut button')).toHaveLength(
          boutons,
        );
        expect(page?.querySelector('.gallery__grid') !== null).toBe(onglet === 'Galerie');
        unmount();
      }
    } finally {
      restaurer();
    }
  });

  it('ne remet pas l’image retirée par-dessus une nouvelle image, ni une note de collage périmée', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      const ancienne = new File(['ancienne'], 'a.png', { type: 'image/png' });
      await services.backgroundImages.save('tst', ancienne);
      renderRoute('/extensions/tst', services);
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      // Un presse-papiers sans image : la note le dit.
      Object.defineProperty(navigator, 'clipboard', {
        value: { read: () => Promise.resolve([]) },
        configurable: true,
      });
      await user.click(within(menu).getByRole('button', { name: 'Coller une image' }));
      expect(
        await within(menu).findByText('Le presse-papiers ne contient pas d’image.'),
      ).toBeVisible();
      // La croix : « Image retirée · Annuler ».
      await user.click(within(menu).getByRole('button', { name: 'Retirer mon image' }));
      expect(await within(menu).findByText('Image retirée')).toBeVisible();
      expect(within(menu).queryByText('Le presse-papiers ne contient pas d’image.')).toBeNull();
      // Une nouvelle image, cadrée puis enregistrée : « Annuler » n'est plus proposé (il
      // l'écraserait).
      const nouvelle = new File(['neuve'], 'b.png', { type: 'image/png' });
      await user.upload(within(menu).getByLabelText('Image à importer'), nouvelle);
      const fenetre = await screen.findByRole('dialog', { name: 'Cadrer mon image' });
      await user.click(within(fenetre).getByRole('button', { name: 'Enregistrer' }));
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const rouvert = screen.getByRole('dialog');
      expect(
        await within(rouvert).findByRole('button', { name: 'Retirer mon image' }),
      ).toBeVisible();
      await vi.waitFor(() => {
        expect(within(rouvert).queryByText('Image retirée')).toBeNull();
      });
      expect(within(rouvert).queryByRole('button', { name: 'Annuler' })).toBeNull();
      expect(rouvert).toHaveTextContent('Image gardée pour Extension de test, sur cet appareil.');
      const gardee = await services.backgroundImages.load('tst');
      expect(gardee?.size).toBe(nouvelle.size);
    } finally {
      restaurer();
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('garde le chemin vers la galerie pour la carte choisie, sans dé ni défilement', async () => {
    const terrains = Array.from({ length: 30 }, (_, i) =>
      carte(`l${String(i)}`, 300 + i, { name: `Plaine ${String(i)}`, typeLine: 'Basic Land' }),
    );
    // Rien que des terrains de base, qui ne sont jamais « marquants » : la source Terrains.
    choisirSource('lands');
    const user = userEvent.setup();
    renderBanner({}, terrains);
    await imageDuBandeau();
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    await user.click(pastille(menu, 'Défilement'));
    // Aucune carte encore choisie : une seule illustration en attendant, plus de défilement.
    await user.click(pastille(menu, 'Choisie'));
    // L'extension n'a aucune marquante : l'attente se fait sur les terrains, et le menu le dit.
    expect(menu).toHaveTextContent('Aucune carte choisie : un des terrains en attendant.');
    expect(pastille(menu, 'Unique')).toHaveAttribute('aria-pressed', 'true');
    expect(pastille(menu, 'Unique')).toBeDisabled();
    // Pas de hasard : ni dé, ni étoile ; le bouton et la vignette mènent à la galerie.
    expect(within(menu).queryByRole('button', { name: 'Mélanger l’ordre' })).toBeNull();
    expect(within(menu).queryByRole('button', { name: 'Une autre au hasard' })).toBeNull();
    expect(
      within(menu).queryByRole('button', { name: 'Étoiler des cartes dans la galerie' }),
    ).toBeNull();
    expect(
      within(menu).getByRole('button', { name: 'Choisir une carte dans la galerie' }),
    ).toHaveAttribute('title', 'Choisir une carte dans la galerie');
    await user.click(
      within(menu).getByRole('button', { name: /^Choisir une carte dans la galerie \(aperçu/ }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('garde aussi le chemin vers la galerie si un ancien réglage fait défiler la carte choisie', async () => {
    // Réglage enregistré avant que « Choisie » ne repasse en « Unique » : la bande défile.
    storeBannerPrefs({ tst: { ...defaultBannerPrefs(0.1), source: 'chosen', display: 'scroll' } });
    const terrains = Array.from({ length: 30 }, (_, i) =>
      carte(`l${String(i)}`, 300 + i, { name: `Plaine ${String(i)}`, typeLine: 'Basic Land' }),
    );
    const user = userEvent.setup();
    renderBanner({}, terrains);
    await screen.findByRole('heading', { name: 'Extension de test' });
    await vi.waitFor(() => {
      expect(document.querySelector('.bandeau__piste img')).not.toBeNull();
    });
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    expect(menu).toHaveTextContent(
      'Aucune carte choisie : ces illustrations défilent en attendant.',
    );
    expect(within(menu).queryByRole('button', { name: 'Mélanger l’ordre' })).toBeNull();
    const vignette = within(menu).getByRole('button', {
      name: 'Choisir une carte dans la galerie (aperçu)',
    });
    expect(vignette.querySelectorAll('.bandeau-menu__vignette--bande img')).toHaveLength(3);
    await user.click(vignette);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mélange tout l’ordre d’un long défilement d’un coup de dé', async () => {
    // Rien que des terrains de base, qui ne sont jamais « marquants » : la source Terrains.
    choisirSource('lands');
    const user = userEvent.setup();
    renderBanner({}, TRENTE_TERRAINS);
    await imageDuBandeau();
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    await user.click(pastille(menu, 'Défilement'));
    // Les trente passeront, l'une après l'autre ; seules sept sont dans la page.
    expect(menu).toHaveTextContent('30 illustrations, l’une après l’autre');
    expect(menu.querySelectorAll('.bandeau-menu__vignette--bande img')).toHaveLength(3);
    const avant = bande().sources;
    expect(avant).toHaveLength(7);
    expect(new Set(avant).size).toBe(7);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    await user.click(within(menu).getByRole('button', { name: 'Mélanger l’ordre' }));
    const apres = bande().sources;
    expect(apres).toHaveLength(7);
    expect(new Set(apres).size).toBe(7);
    expect(apres).not.toEqual(avant);
    // La vignette de l'aperçu suit le nouvel ordre.
    expect(
      [...menu.querySelectorAll('.bandeau-menu__vignette--bande img')].map((i) =>
        i.getAttribute('src'),
      ),
    ).toEqual(apres.slice(0, 3));
  });

  it('remplace l’illustration sortie par la suivante, sans saut, à la vitesse choisie', async () => {
    simulerMiseEnPage();
    const temps = simulerAnimation();
    regler({ source: 'lands', display: 'scroll' });
    const user = userEvent.setup();
    const { unmount } = renderBanner({}, TRENTE_TERRAINS);
    await screen.findByRole('heading', { name: 'Extension de test' });
    // Bandeau de 300 px, illustrations de 100 px : quatre places et trois préchargées.
    await vi.waitFor(() => {
      expect(bande().images).toHaveLength(7);
    });
    const depart = bande();
    expect(new Set(depart.sources).size).toBe(7);
    temps.avancer(50);
    expect(bande().decalage).toBe(0);

    // Vitesse normale : 9 s pour parcourir une illustration. À mi-chemin, rien n'a changé.
    temps.avancer(4500);
    expect(bande().decalage).toBeCloseTo(50, 3);
    expect(bande().sources).toEqual(depart.sources);

    // La première est entièrement sortie : elle laisse sa place, la suivante de l'ordre
    // entre au bout, et la bande recule d'autant (aucun saut à l'écran).
    temps.avancer(4550);
    const apres = bande();
    expect(apres.sources.slice(0, 6)).toEqual(depart.sources.slice(1));
    expect(depart.sources).not.toContain(apres.sources[6]);
    expect(apres.decalage).toBeCloseTo((9.05 * 100) / 9 - 100, 3);
    // Les illustrations déjà posées gardent leur élément : rien n'est rechargé.
    expect(apres.images[0]).toBe(depart.images[1]);

    // Toute la source finit par passer, puis le tapis revient au début.
    const vues = new Set(apres.sources);
    for (let i = 0; i < 30; i++) {
      temps.avancer(9000);
      for (const source of bande().sources) vues.add(source);
    }
    expect(vues.size).toBe(30);

    // En rapide (5 s par illustration), la bande avance plus vite.
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Rapide' }));
    temps.avancer(50);
    const avant = bande();
    temps.avancer(2500);
    const ensuite = bande();
    const parcouru =
      ensuite.decalage - avant.decalage + (ensuite.sources[0] === avant.sources[0] ? 0 : 100);
    expect(parcouru).toBeCloseTo(50, 3);

    // Onglet caché : la bande s'arrête, puis reprend là où elle en était.
    const visibilite = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    expect(temps.enAttente()).toBe(0);
    const cachee = bande();
    temps.avancer(3000);
    expect(bande()).toEqual(cachee);
    visibilite.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    temps.avancer(1000);
    expect(bande().decalage).not.toBe(cachee.decalage);

    // Démonté : plus aucune image demandée.
    unmount();
    expect(temps.enAttente()).toBe(0);
  });

  it('passe une image cassée en route sans déplacer celles déjà à l’écran', async () => {
    simulerMiseEnPage();
    const temps = simulerAnimation();
    regler({ source: 'lands', display: 'scroll' });
    renderBanner({}, TRENTE_TERRAINS);
    await vi.waitFor(() => {
      expect(bande().images).toHaveLength(7);
    });
    temps.avancer(50);
    // Deuxième tour du tapis : trente-deux illustrations sont déjà sorties.
    temps.avancer(32 * 9000);
    const avant = bande();
    expect(avant.images).toHaveLength(7);
    // Une illustration préchargée, hors de l'écran, ne se charge pas : celles posées avant elle
    // gardent leur élément et leur image, la suivante de l'ordre prend sa place au bout.
    const cassee = avant.sources[6];
    fireEvent.error(illustration(avant.images, 6));
    const apres = bande();
    expect(apres.sources).toHaveLength(7);
    expect(apres.sources).not.toContain(cassee);
    expect(apres.sources.slice(0, 6)).toEqual(avant.sources.slice(0, 6));
    expect(apres.images.slice(0, 6)).toEqual(avant.images.slice(0, 6));
    expect(apres.decalage).toBe(avant.decalage);
    // Une illustration visible qui casse : seules celles d'après avancent d'une place.
    fireEvent.error(illustration(apres.images, 2));
    const ensuite = bande();
    expect(ensuite.images.slice(0, 2)).toEqual(apres.images.slice(0, 2));
    expect(ensuite.images.slice(2, 6)).toEqual(apres.images.slice(3, 7));
    // Le tapis continue, sans plus jamais la reposer.
    const vues = new Set<string | null>();
    for (let i = 0; i < 30; i++) {
      temps.avancer(9000);
      for (const source of bande().sources) vues.add(source);
    }
    expect(vues.size).toBe(28);
    expect(vues).not.toContain(cassee);
  });

  it('ne fait rien défiler quand les animations sont réduites', async () => {
    simulerMiseEnPage();
    const temps = simulerAnimation();
    regler({ source: 'lands', display: 'scroll' });
    try {
      // Le réglage de l'appli.
      setAppearance({ motion: 'reduites' });
      const { unmount } = renderBanner({}, TRENTE_TERRAINS);
      await vi.waitFor(() => {
        expect(bande().images).toHaveLength(7);
      });
      const immobile = bande();
      temps.avancer(20000);
      expect(bande()).toEqual(immobile);
      expect(immobile.decalage).toBe(0);
      unmount();

      // La préférence du système, même avec le réglage de l'appli sur « complètes ».
      setAppearance({ motion: 'completes' });
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
      renderBanner({}, TRENTE_TERRAINS);
      await vi.waitFor(() => {
        expect(bande().images).toHaveLength(7);
      });
      const systeme = bande();
      temps.avancer(20000);
      expect(bande()).toEqual(systeme);
    } finally {
      vi.unstubAllGlobals();
      setAppearance(DEFAULT_APPEARANCE);
    }
  });

  it('se rabat sur les marquantes quand les favorites n’ont aucune étoile, et le dit', async () => {
    choisirSource('favorites');
    const user = userEvent.setup();
    renderBanner();
    // Ni étoile ni fiche : une carte de l'extension, pas un terrain.
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/h1.jpg');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    expect(pastille(menu, 'Favorites')).toHaveAttribute('aria-pressed', 'true');
    expect(menu).toHaveTextContent('Aucune étoile : au hasard parmi les marquantes, en attendant.');
    await user.click(pastille(menu, 'Défilement'));
    expect(menu).toHaveTextContent('2 illustrations, l’une après l’autre');
    expect(menu).toHaveTextContent(
      'Aucune étoile : les marquantes, l’une après l’autre, en attendant.',
    );
    expect(new Set(bande().sources)).toEqual(
      new Set([
        'https://cards.example.test/art_crop/h1.jpg',
        'https://cards.example.test/art_crop/h2.jpg',
      ]),
    );
    // « Choisie », sans carte choisie : la même attente.
    await user.click(pastille(menu, 'Choisie'));
    expect(menu).toHaveTextContent('Aucune carte choisie : une des marquantes en attendant.');
  });

  it('attend sur les cartes de la fiche quand rien n’est choisi ni étoilé, et le dit', async () => {
    storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), source: 'chosen', display: 'one' } });
    const user = userEvent.setup();
    renderBanner({ tst: FICHE });
    // La fiche désigne la carte n° 2 : c'est elle qu'on montre en attendant.
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/h2.jpg');
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Aucune carte choisie : une des cartes choisies pour l’extension en attendant.',
    );
  });

  it('crédite chaque ayant droit de la bande, une carte bonus Universes Beyond comprise', async () => {
    regler({ source: 'all', display: 'scroll' });
    renderBanner({}, [
      ...CARTES,
      carte('b1', 7, { set: 'spm', securityStamp: 'triangle', name: 'Héros masqué' }),
    ]);
    const titre = await screen.findByRole('heading', { name: 'Extension de test' });
    await vi.waitFor(() => {
      expect(titre.closest('header')).toHaveTextContent(
        'Toutes les cartes · © MARVEL, ™ & © Wizards of the Coast',
      );
    });
    expect(
      within(titre.closest('header') ?? document.body).getByRole('button', {
        name: '+ 3 artistes',
      }),
    ).toBeVisible();
  });

  it('repasse en « Unique » et cache la vitesse quand on choisit Mon image ou la carte choisie', async () => {
    const terrains = Array.from({ length: 5 }, (_, i) =>
      carte(`m${String(i)}`, 400 + i, { name: `Marais ${String(i)}`, typeLine: 'Basic Land' }),
    );
    // Rien que des terrains de base, qui ne sont jamais « marquants » : la source Terrains.
    choisirSource('lands');
    const user = userEvent.setup();
    renderBanner({}, terrains);
    await imageDuBandeau();
    await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
    const menu = screen.getByRole('dialog');
    await user.click(pastille(menu, 'Défilement'));
    expect(within(menu).getByRole('button', { name: 'Rapide' })).toBeInTheDocument();

    // Mon image ne défile pas : l'affichage repasse en « Unique », la vitesse disparaît.
    await user.click(pastille(menu, 'Mon image'));
    expect(pastille(menu, 'Unique')).toHaveAttribute('aria-pressed', 'true');
    expect(pastille(menu, 'Défilement')).toHaveAttribute('aria-pressed', 'false');
    expect(within(menu).queryByRole('button', { name: 'Rapide' })).toBeNull();

    // Pareil pour la carte choisie, après être revenu au défilement.
    await user.click(pastille(menu, 'Terrains'));
    await user.click(pastille(menu, 'Défilement'));
    expect(within(menu).getByRole('button', { name: 'Rapide' })).toBeInTheDocument();
    await user.click(pastille(menu, 'Choisie'));
    expect(pastille(menu, 'Unique')).toHaveAttribute('aria-pressed', 'true');
    expect(within(menu).queryByRole('button', { name: 'Rapide' })).toBeNull();
  });

  it('nomme l’ayant droit d’une licence Universes Beyond', async () => {
    const services = makeServices({
      setsStore: createSetsStore(() =>
        Promise.resolve({
          sets: [makeSet({ code: 'fin', name: 'Final Fantasy' })],
          fetchedAt: new Date(),
          source: 'cache',
        }),
      ),
      cardsStore: createCardsStore(() =>
        Promise.resolve({
          cards: CARTES.map((c) => ({ ...c, set: 'fin' })),
          fetchedAt: new Date(),
          source: 'cache',
        }),
      ),
    });
    renderRoute('/extensions/fin', services);
    const titre = await screen.findByRole('heading', { name: 'Final Fantasy' });
    await vi.waitFor(() => {
      expect(titre.closest('header')).toHaveTextContent(
        '© SQUARE ENIX, ™ & © Wizards of the Coast',
      );
    });
    expect(titre.closest('header')).toHaveTextContent('FIN · Universes Beyond · 2025');
  });
});

describe('bandeau : les mots-clés réglés dans les Réglages', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadFavorites();
  });

  // Six rares (les « marquantes ») : avec la graine 0,7 et des poids égaux, la cinquième sort.
  // Une marquante qui porte un mot-clé pèse trois fois plus : alors c'est la sixième.
  const RARES = Array.from({ length: 6 }, (_, i) =>
    carte(`r${String(i)}`, 10 + i, { name: `Rare ${String(i)}`, rarity: 'rare' }),
  );
  const avecZorro = [...RARES.slice(0, 5), carte('r5', 15, { name: 'Zorro', rarity: 'rare' })];

  it('tire plus souvent une marquante dont le nom porte un mot ajouté, dès qu’il est ajouté', async () => {
    regler({ seed: 0.7 });
    renderBanner({}, avecZorro);
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/r4.jpg');

    act(() => {
      storeKeywordEdits('tst', { added: ['zorro'], removed: [] });
    });
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/r5.jpg');
  });

  it('ne favorise plus une marquante dont le mot, trouvé automatiquement, a été retiré', async () => {
    // « Extension de test » donne les mots « Extension » et « test ».
    const avecTest = [
      ...RARES.slice(0, 5),
      carte('r5', 15, { name: 'Banc de test', rarity: 'rare' }),
    ];
    regler({ seed: 0.7 });
    renderBanner({}, avecTest);
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/r5.jpg');

    act(() => {
      storeKeywordEdits('tst', { added: [], removed: ['Test'] });
    });
    expect(await imageDuBandeau()).toBe('https://cards.example.test/art_crop/r4.jpg');
  });
});
