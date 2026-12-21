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

function renderBanner(setStyles: Record<string, SetStyleSheet> = {}) {
  const services = makeServices({
    setsStore: createSetsStore(() =>
      Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
    ),
    cardsStore: createCardsStore(() =>
      Promise.resolve({ cards: CARTES, fetchedAt: new Date(), source: 'cache' }),
    ),
    setStyles,
  });
  return renderRoute('/extensions/tst', services);
}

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

  it('montre un terrain de l’extension, son symbole et le crédit de l’illustration', async () => {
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
    expect(within(menu).getByRole('radio', { name: /Mes favorites/ })).toBeChecked();

    // Les terrains, qui défilent : tous à la suite, deux fois, avec leurs artistes.
    await user.click(within(menu).getByRole('radio', { name: /Les terrains de l’extension/ }));
    await user.click(within(menu).getByRole('radio', { name: /Défilement/ }));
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
    expect(within(menu).getByRole('button', { name: 'Une autre au hasard' })).toBeDisabled();

    // Un seul terrain, puis un autre au hasard.
    await user.click(within(menu).getByRole('radio', { name: /Unique/ }));
    expect(within(menu).queryByRole('button', { name: 'Rapide' })).not.toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await user.click(within(menu).getByRole('button', { name: 'Une autre au hasard' }));
    expect(header.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/t2.jpg',
    );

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
    await user.click(within(menu).getByRole('radio', { name: /marquantes/ }));
    const header = screen.getByRole('heading', { name: 'Extension de test' }).closest('header');
    expect(header?.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/h1.jpg',
    );
    // Les étoiles de la Partie sont celles du bandeau : une seule liste par extension.
    expect(within(menu).getByRole('radio', { name: /Mes favorites/ })).toHaveAccessibleName(
      /★ 1 carte, partagées avec la Partie/,
    );
    await user.click(within(menu).getByRole('radio', { name: /Mes favorites/ }));
    expect(header?.querySelector('.bandeau__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art_crop/h2.jpg',
    );
  });

  it('importe des logos, en montre un à la place du titre, puis le retire', async () => {
    let n = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => `blob:logo-${String((n += 1))}`),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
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
      await user.upload(within(menu).getByLabelText('Importer des fichiers…'), logos);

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
      await user.click(within(menu).getByRole('button', { name: 'Titre écrit' }));
      expect(titre.querySelector('img')).toBeNull();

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
      Reflect.deleteProperty(URL, 'createObjectURL');
      Reflect.deleteProperty(URL, 'revokeObjectURL');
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
      const [coller] = within(menu).getAllByRole('button', { name: 'Coller une image' });
      if (!coller) throw new Error('bouton Coller absent');
      await user.click(coller);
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
