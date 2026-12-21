import { fireEvent, screen, within } from '@testing-library/react';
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
import { defaultBannerPrefs, storeBannerPrefs } from './banner-prefs';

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
  Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
  return () => {
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  };
}

/** Règle d'avance la source du bandeau de l'extension de test, comme un réglage déjà gardé. */
const choisirSource = (source: BannerSource) => {
  storeBannerPrefs({ tst: { ...defaultBannerPrefs(0), source } });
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
    // L'aperçu montre la bande : trois illustrations au plus, leur nombre.
    expect(menu).toHaveTextContent('Défilement2 illustrations, sans fin');
    expect(within(menu).getByRole('group', { name: 'Vitesse du défilement' })).toBeVisible();
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    if (!header) throw new Error('bandeau absent');
    expect(header.querySelectorAll('.bandeau__piste img')).toHaveLength(4);
    // La vitesse se règle quand ça défile : deux terrains, 9 s chacun, puis 5 s en rapide.
    const piste = header.querySelector<HTMLElement>('.bandeau__piste');
    expect(piste?.style.getPropertyValue('--duree')).toBe('18s');
    await user.click(within(menu).getByRole('button', { name: 'Rapide' }));
    expect(piste?.style.getPropertyValue('--duree')).toBe('10s');
    // Le copyright reste visible ; les artistes se déplient d'un toucher.
    expect(header).toHaveTextContent('Terrains de l’extension · ™ & © Wizards of the Coast');
    expect(header).not.toHaveTextContent('Peintre Un');
    await user.click(within(header).getByRole('button', { name: '+ 2 artistes' }));
    expect(header).toHaveTextContent('Illustrations : Peintre Un, Peintre Deux');
    // Pas de dé quand tout défile : deux terrains, la bande les montre tous, dans l'ordre.
    expect(within(menu).queryByRole('button', { name: 'Une autre au hasard' })).toBeNull();
    expect(within(menu).queryByRole('button', { name: 'Mélanger l’ordre' })).toBeNull();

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

  it('montre mon image dans l’aperçu, la retire d’une croix, puis l’annule', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const services = bannerServices();
      await services.backgroundImages.save(
        'tst',
        new File(['x'], 'mon-image.png', { type: 'image/png' }),
      );
      renderRoute('/extensions/tst', services);
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      expect(pastille(menu, 'Mon image')).toHaveAttribute('aria-pressed', 'true');
      // L'image importée est l'aperçu, et celle du bandeau ; ni dé, ni affichage.
      const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
      await vi.waitFor(() => {
        expect(header?.querySelector('.bandeau__image')).toHaveAttribute('src', 'blob:image-1');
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
      // Cadrer n'a de sens que sur tout l'écran.
      expect(within(menu).queryByRole('button', { name: 'Cadrer mon image' })).toBeNull();
      await user.click(pastille(menu, 'Tout l’écran'));
      expect(pastille(menu, 'Tout l’écran')).toHaveAttribute('aria-pressed', 'true');
      expect(within(menu).getByRole('button', { name: 'Cadrer mon image' })).toBeVisible();
      await user.click(pastille(menu, 'Bandeau seulement'));

      // La croix retire l'image ; « Annuler » la remet, quelques secondes durant.
      await user.click(within(menu).getByRole('button', { name: 'Retirer mon image' }));
      const statut = await within(menu).findByText('Image retirée');
      expect(statut.closest('[role="status"]')).not.toBeNull();
      await expect(services.backgroundImages.load('tst')).resolves.toBeUndefined();
      expect(within(menu).queryByRole('button', { name: 'Retirer mon image' })).toBeNull();
      expect(menu).toHaveTextContent('Choisis une image sur l’appareil, ou colle-la.');
      await user.click(within(menu).getByRole('button', { name: 'Annuler' }));
      expect(await within(menu).findByRole('button', { name: 'Retirer mon image' })).toBeVisible();
      await expect(services.backgroundImages.load('tst')).resolves.toBeDefined();
      expect(within(menu).queryByText('Image retirée')).toBeNull();
    } finally {
      restaurer();
    }
  });

  it('importe mon image depuis l’aperçu, sans croix tant qu’il n’y en a pas', async () => {
    const restaurer = simulerAdressesImages('image');
    try {
      const user = userEvent.setup();
      const { services } = renderBanner();
      await imageDuBandeau();
      await user.click(screen.getByRole('button', { name: 'Bandeau de l’extension' }));
      const menu = screen.getByRole('dialog');
      await user.click(pastille(menu, 'Mon image'));
      expect(within(menu).queryByRole('button', { name: 'Retirer mon image' })).toBeNull();
      // Tout l'écran : l'image est gardée telle quelle, à cadrer ensuite.
      await user.click(pastille(menu, 'Tout l’écran'));
      await user.upload(
        within(menu).getByLabelText('Image à importer'),
        new File(['x'], 'mon-image.png', { type: 'image/png' }),
      );
      expect(await within(menu).findByRole('button', { name: 'Retirer mon image' })).toBeVisible();
      await expect(services.backgroundImages.load('tst')).resolves.toBeDefined();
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
      await user.click(pastille(menu, 'Tout l’écran'));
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
      // Une nouvelle image : « Annuler » n'est plus proposé (il l'écraserait).
      const nouvelle = new File(['neuve'], 'b.png', { type: 'image/png' });
      await user.upload(within(menu).getByLabelText('Image à importer'), nouvelle);
      expect(await within(menu).findByRole('button', { name: 'Retirer mon image' })).toBeVisible();
      await vi.waitFor(() => {
        expect(within(menu).queryByText('Image retirée')).toBeNull();
      });
      expect(within(menu).queryByRole('button', { name: 'Annuler' })).toBeNull();
      expect(menu).toHaveTextContent('Image gardée pour Extension de test, sur cet appareil.');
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
    expect(menu).toHaveTextContent('Aucune carte choisie');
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

  it('mélange l’ordre d’un long défilement d’un coup de dé', async () => {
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
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    const premiere = () => header?.querySelector('.bandeau__piste img')?.getAttribute('src');
    expect(premiere()).toBe('https://cards.example.test/art_crop/l0.jpg');
    // La bande en montre 24 sur 30, et le dit : le dé choisit où elle commence.
    expect(menu).toHaveTextContent('24 tirées parmi 30 illustrations, sans fin');
    expect(menu.querySelectorAll('.bandeau-menu__vignette--bande img')).toHaveLength(3);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    await user.click(within(menu).getByRole('button', { name: 'Mélanger l’ordre' }));
    expect(premiere()).toBe('https://cards.example.test/art_crop/l15.jpg');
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
