import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnavailableSetError, type LoadSetCards } from '../../application/cards/load-set-cards';
import type { Card } from '../../domain/cards/card';
import type { KeywordDefinition } from '../../domain/keywords/keyword';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, never, renderRoute } from '../../test/render-app';
import { PHONE_LANDSCAPE } from '../app/use-phone-landscape';
import { createSetsStore } from '../sets/sets-store';
import { reloadAllVersions } from './all-versions';
import { createCardsStore } from './cards-store';

const vol: KeywordDefinition = {
  en: 'Flying',
  fr: 'Vol',
  definition: 'Ne peut être bloquée que par des créatures avec le vol ou la portée.',
  example: 'Un dragon passe au-dessus de tes ours.',
};

const image = (nom: string) => ({
  small: `https://cards.example.test/thumb/${nom}.webp`,
  normal: `https://cards.example.test/grid/${nom}.webp`,
  artCrop: `https://cards.example.test/art/${nom}.webp`,
});

const ours = makeCard({
  id: 'c1',
  collectorNumber: '1',
  lang: 'fr',
  name: 'Test Bear',
  printedName: 'Ours de test',
  printedTypeLine: 'Créature : ours',
  printedText: 'Vol\n{T} : ajoutez {G}.',
  oracleText: 'Flying\n{T}: Add {G}.',
  keywords: ['Flying', 'Mystery'],
  rarity: 'uncommon',
});
const loup = makeCard({
  id: 'c2',
  collectorNumber: '2',
  name: 'Villager // Werewolf',
  layout: 'transform',
  images: undefined,
  keywords: [],
  faces: [
    {
      name: 'Villager',
      typeLine: 'Creature — Human',
      oracleText: 'At night, transform.',
      power: '1',
      toughness: '1',
      images: image('recto'),
    },
    {
      name: 'Werewolf',
      typeLine: 'Creature — Wolf',
      oracleText: 'Trample',
      power: '4',
      toughness: '4',
      images: image('verso'),
    },
  ],
});
// Une carte d'art fictive, décrite comme Scryfall décrit les siennes : deux faces du même nom,
// de type « Card », sans texte ; le verso est une image de remplacement.
const poneys = makeCard({
  id: 'c9',
  collectorNumber: '9',
  name: 'Test Ponies // Test Ponies',
  layout: 'art_series',
  typeLine: 'Card // Card',
  manaCost: undefined,
  oracleText: undefined,
  power: undefined,
  toughness: undefined,
  cmc: 0,
  colors: [],
  colorIdentity: [],
  keywords: [],
  booster: false,
  images: undefined,
  faces: [
    {
      name: 'Test Ponies',
      manaCost: '',
      typeLine: 'Card',
      oracleText: '',
      images: image('poneys'),
    },
    {
      name: 'Test Ponies',
      manaCost: '',
      typeLine: 'Card',
      oracleText: '',
      images: image('verso-indisponible'),
    },
  ],
});
// Une carte d'art fictive à vrai verso, comme les dix de l'extension `aafr` : deux faces de type
// « Card », de noms différents, chacune avec son image.
const guetteur = makeCard({
  ...poneys,
  id: 'c11',
  collectorNumber: '11',
  name: 'Mist Watcher // Watcher',
  faces: [
    {
      name: 'Mist Watcher',
      manaCost: '',
      typeLine: 'Card',
      oracleText: '',
      images: image('guetteur'),
    },
    {
      name: 'Watcher',
      manaCost: '',
      typeLine: 'Card',
      oracleText: '',
      images: image('fiche-du-guetteur'),
    },
  ],
});
// De vraies cartes à deux faces, sous les autres dispositions de Scryfall.
const rectoVerso = (numero: string, layout: string) =>
  makeCard({
    id: `dfc-${layout}`,
    collectorNumber: numero,
    name: 'Front Side // Back Side',
    layout,
    images: undefined,
    keywords: [],
    faces: [
      { name: 'Front Side', typeLine: 'Creature — Bear', images: image(`${layout}-recto`) },
      { name: 'Back Side', typeLine: 'Land', images: image(`${layout}-verso`) },
    ],
  });
// Une seconde carte d'art, voisine de la première.
const port = makeCard({
  ...poneys,
  id: 'c10',
  collectorNumber: '10',
  name: 'Test Harbor // Test Harbor',
  faces: [
    { name: 'Test Harbor', typeLine: 'Card', images: image('port') },
    { name: 'Test Harbor', typeLine: 'Card', images: image('verso-indisponible') },
  ],
});
// Une bataille fictive, comme Scryfall décrit les siennes : une carte `transform` dont la face
// avant, de type « Battle », est imprimée couchée ; son verso est en portrait.
const bataille = makeCard({
  id: 'c11',
  collectorNumber: '11',
  name: 'Test Siege // Test Victor',
  layout: 'transform',
  typeLine: 'Battle — Siege // Creature — Bear',
  images: undefined,
  keywords: [],
  faces: [
    { name: 'Test Siege', typeLine: 'Battle — Siege', defense: '4', images: image('siege') },
    {
      name: 'Test Victor',
      typeLine: 'Creature — Bear',
      power: '4',
      toughness: '4',
      images: image('vainqueur'),
    },
  ],
});
const partagee = (numero: string, keywords: string[]) =>
  makeCard({
    id: `split-${numero}`,
    collectorNumber: numero,
    name: 'Test Fire // Test Ice',
    layout: 'split',
    typeLine: 'Instant // Sorcery',
    keywords,
    faces: [
      { name: 'Test Fire', typeLine: 'Instant' },
      { name: 'Test Ice', typeLine: 'Sorcery' },
    ],
  });
const planeswalker = makeCard({
  id: 'c3',
  collectorNumber: '3',
  name: 'Walker',
  power: undefined,
  toughness: undefined,
  loyalty: '4',
  keywords: [],
});

function renderCard(
  number: string,
  cards: Card[] = [ours, loup, planeswalker],
  /** Le nom de l'extension « tst » dans la liste des extensions ; sans lui, la liste ne charge pas. */
  setName?: string,
) {
  const cardsStore = createCardsStore(() =>
    Promise.resolve({ cards, fetchedAt: new Date(), source: 'cache' as const }),
  );
  const setsStore =
    setName === undefined
      ? createSetsStore(never)
      : createSetsStore(() =>
          Promise.resolve({
            sets: [makeSet({ code: 'tst', name: setName, setType: 'memorabilia' })],
            fetchedAt: new Date(),
            source: 'cache' as const,
          }),
        );
  return renderRoute(
    `/extensions/tst/cartes/${number}`,
    makeServices({ cardsStore, setsStore, keywords: [vol] }),
  );
}

describe('CardPage', () => {
  it('distingue les mots-clés expliqués de ceux que le lexique n’a pas encore', async () => {
    renderCard('1');
    expect(await screen.findByRole('button', { name: 'Vol' })).toBeVisible();
    expect(screen.getByText('Mystery')).toHaveAttribute(
      'title',
      'Pas encore expliqué dans le lexique de l’appli',
    );
    expect(screen.getByText(/ceux en pointillés ne sont pas encore dans le lexique/)).toBeVisible();
  });

  it('dit que Scryfall est injoignable, sans parler de carte introuvable, et réessaie', async () => {
    const user = userEvent.setup();
    let essais = 0;
    const cardsStore = createCardsStore(() => {
      essais += 1;
      return essais === 1
        ? Promise.reject(new Error('Scryfall est injoignable.'))
        : Promise.resolve({ cards: [ours], fetchedAt: new Date(), source: 'cache' as const });
    });
    renderRoute('/extensions/tst/cartes/1', makeServices({ cardsStore, keywords: [vol] }));

    const alerte = await screen.findByRole('alert');
    expect(screen.queryByText('Carte introuvable')).not.toBeInTheDocument();
    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Ours de test' }),
    ).toBeInTheDocument();
  });

  it('dit qu’une extension n’est pas proposée (« The List »), avec un lien, sans « Réessayer »', async () => {
    const cardsStore = createCardsStore(() => Promise.reject(new UnavailableSetError('plst')));
    renderRoute('/extensions/plst/cartes/12', makeServices({ cardsStore, keywords: [vol] }));

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent(
      '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.',
    );
    expect(
      within(alerte).getByRole('link', { name: 'Voir les extensions proposées' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
    expect(screen.queryByText('Carte introuvable')).not.toBeInTheDocument();
  });

  it('montre l’image sans retouche et le texte français de la carte', async () => {
    renderCard('1');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Ours de test' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ours de test' })).toHaveAttribute(
      'src',
      ours.images?.normal,
    );
    expect(screen.getByText('Créature : ours')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
    expect(screen.getByText('Inhabituelle')).toBeInTheDocument();
    expect(screen.getByText('TST 1')).toBeInTheDocument();
    expect(screen.getByText('Artiste Fictif')).toBeInTheDocument();
    expect(screen.getByText('Texte de référence (anglais)')).toBeInTheDocument();
  });

  it('ouvre et referme la définition d’un mot-clé', async () => {
    const user = userEvent.setup();
    renderCard('1');
    const bouton = await screen.findByRole('button', { name: 'Vol' });

    await user.click(bouton);
    expect(bouton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Vol' })).toHaveTextContent('Ne peut être bloquée');
    expect(screen.getByText(/Exemple : Un dragon/)).toBeInTheDocument();

    await user.click(bouton);
    expect(screen.queryByRole('region', { name: 'Vol' })).toBeNull();
    // Un mot-clé sans définition reste affiché, sans bouton.
    expect(screen.getByText('Mystery')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mystery' })).toBeNull();
  });

  it('retourne une carte recto verso', async () => {
    const user = userEvent.setup();
    renderCard('2');
    expect(await screen.findByRole('img', { name: 'Villager' })).toHaveAttribute(
      'src',
      image('recto').normal,
    );
    expect(screen.getByText('EN')).toBeInTheDocument();
    // Le lecteur d'écran entend « …, en anglais », pas « …WerewolfEN ».
    expect(screen.getByRole('heading', { level: 2 })).toHaveAccessibleName(/, en anglais$/);

    await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(screen.getByRole('img', { name: 'Werewolf' })).toHaveAttribute(
      'src',
      image('verso').normal,
    );
    expect(screen.getByText('4/4')).toBeInTheDocument();
  });

  it.each(['transform', 'modal_dfc', 'reversible_card', 'double_faced_token'])(
    'garde « Retourner la carte » pour une vraie carte à deux faces (%s)',
    async (layout) => {
      const user = userEvent.setup();
      renderCard('5', [rectoVerso('5', layout)]);
      expect(await screen.findByRole('img', { name: 'Front Side' })).toHaveAttribute(
        'src',
        image(`${layout}-recto`).normal,
      );
      await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
      expect(screen.getByRole('img', { name: 'Back Side' })).toHaveAttribute(
        'src',
        image(`${layout}-verso`).normal,
      );
      expect(screen.getByRole('heading', { level: 3, name: 'Back Side' })).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
      expect(screen.getByRole('img', { name: 'Front Side' })).toBeVisible();
    },
  );

  it('ne retourne pas une carte d’art : sa face avant, un seul nom, un seul bloc', async () => {
    renderCard('9', [ours, poneys]);
    // Le nom une seule fois, pas « Test Ponies // Test Ponies ».
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Test Ponies, en anglais' }),
    ).toBeVisible();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    expect(screen.queryByText(/Test Ponies \/\/ Test Ponies/, { selector: 'h2, h3' })).toBeNull();
    // Une seule image, celle de la face avant, et aucun moyen de voir le verso.
    const images = within(
      document.querySelector<HTMLElement>('.card-details__image') ?? document.body,
    ).getAllByRole('img');
    expect(images).toHaveLength(1);
    expect(images[0]).toHaveAccessibleName('Test Ponies');
    expect(images[0]).toHaveAttribute('src', image('poneys').normal);
    expect(screen.queryByRole('button', { name: 'Retourner la carte' })).toBeNull();
    expect(document.body.innerHTML).not.toContain('verso-indisponible');
    // Un seul bloc de texte : « Carte d'art » à la place du type « Card » de Scryfall.
    expect(document.querySelectorAll('.face')).toHaveLength(1);
    expect(screen.getByText('Carte d’art')).toBeVisible();
    expect(screen.queryByText('Card')).toBeNull();
    expect(screen.queryByText('Card // Card')).toBeNull();
    // Le reste de la fiche ne change pas : rareté, numéro, artiste.
    expect(screen.getByText('TST 9')).toBeVisible();
    expect(screen.getByText('Artiste Fictif')).toBeVisible();
  });

  it('retourne une carte d’art à vrai verso, et la tourne sur ses deux faces', async () => {
    const user = userEvent.setup();
    renderCard('11', [guetteur]);
    // Le titre reste le nom de la face avant ; la face montrée est nommée sous lui.
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Mist Watcher, en anglais' }),
    ).toBeVisible();
    expect(screen.getByRole('img', { name: 'Mist Watcher' })).toHaveAttribute(
      'src',
      image('guetteur').normal,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Mist Watcher' })).toBeVisible();
    // « Retourner la carte » et les trois boutons pour la tourner, ensemble.
    const retourner = screen.getByRole('button', { name: 'Retourner la carte' });
    const tourner = screen.getByRole('group', { name: 'Tourner la carte' });
    expect(within(tourner).getAllByRole('button')).toHaveLength(3);
    // Tournée d'un quart de tour, puis retournée : le verso arrive droit, « Rétablir » éteint.
    await user.click(within(tourner).getByRole('button', { name: /Tourner à droite/ }));
    expect(document.querySelector('.card-details__cadre--couchee')).not.toBeNull();
    await user.click(retourner);
    expect(screen.getByRole('img', { name: 'Watcher' })).toHaveAttribute(
      'src',
      image('fiche-du-guetteur').normal,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Watcher' })).toBeVisible();
    expect(document.querySelector('.card-details__cadre--couchee')).toBeNull();
    expect(within(tourner).getByRole('button', { name: 'Rétablir' })).toBeDisabled();
    // Le verso se tourne lui aussi, et reste une carte d'art : type, artiste et copyright.
    await user.click(within(tourner).getByRole('button', { name: /Tourner à gauche/ }));
    expect(document.querySelector('.card-details__cadre--couchee')).not.toBeNull();
    expect(document.querySelectorAll('.face')).toHaveLength(1);
    expect(screen.getByText('Carte d’art')).toBeVisible();
    expect(screen.getByText('Artiste Fictif')).toBeVisible();
    expect(screen.getByText('Copyright')).toBeVisible();
    // Et revient à sa face avant.
    await user.click(retourner);
    expect(screen.getByRole('img', { name: 'Mist Watcher' })).toBeVisible();
  });

  it('nomme une carte d’art voisine une seule fois dans les liens précédent et suivant', async () => {
    const user = userEvent.setup();
    renderCard('9', [poneys, port]);
    await screen.findByRole('heading', { level: 2, name: 'Test Ponies, en anglais' });
    const voisines = screen.getByRole('navigation', { name: 'Cartes voisines' });
    expect(within(voisines).getByRole('link')).toHaveTextContent(/^Test Harbor →$/);
    await user.click(within(voisines).getByRole('link'));
    await screen.findByRole('heading', { level: 2, name: 'Test Harbor, en anglais' });
    expect(within(voisines).getByRole('link')).toHaveTextContent(/^← Test Ponies$/);
    expect(voisines).not.toHaveTextContent('//');
  });

  describe('copyright d’une carte d’art', () => {
    // Le recto montré est une illustration nue : la fiche écrit le crédit que portait le verso.
    const copyright = () => screen.getByText('Copyright').nextElementSibling;

    it('écrit celui de Wizards à côté de l’artiste', async () => {
      renderCard('9', [poneys], 'Souvenirs de test');
      await screen.findByRole('img', { name: 'Test Ponies' });
      expect(screen.getByText('Illustration').nextElementSibling).toHaveTextContent(
        'Artiste Fictif',
      );
      expect(copyright()).toHaveTextContent(/^™ & © Wizards of the Coast$/);
    });

    it('l’écrit aussi tant que la liste des extensions n’est pas chargée', async () => {
      renderCard('9', [poneys]);
      await screen.findByRole('img', { name: 'Test Ponies' });
      expect(copyright()).toHaveTextContent(/^™ & © Wizards of the Coast$/);
    });

    it('ajoute l’ayant droit de la licence pour une extension Universes Beyond', async () => {
      renderCard('9', [poneys], 'Marvel de test, série d’art');
      await screen.findByRole('img', { name: 'Test Ponies' });
      await screen.findByText('© MARVEL, ™ & © Wizards of the Coast');
      expect(copyright()).toHaveTextContent(/^© MARVEL, ™ & © Wizards of the Coast$/);
    });

    it('le dit sans le nommer quand l’ayant droit n’est pas connu de l’appli', async () => {
      renderCard('9', [{ ...poneys, securityStamp: 'triangle' }], 'Souvenirs de test');
      await screen.findByRole('img', { name: 'Test Ponies' });
      expect(copyright()).toHaveTextContent(
        /^™ & © Wizards of the Coast, © leurs ayants droit respectifs$/,
      );
    });

    it('n’ajoute rien à une carte ordinaire, dont l’image porte son crédit', async () => {
      renderCard('1', [ours, loup], 'Marvel de test');
      await screen.findByRole('img', { name: 'Ours de test' });
      expect(screen.queryByText('Copyright')).toBeNull();
    });
  });

  it('montre « Image indisponible » pour une carte d’art pas encore scannée', async () => {
    const sansImage = {
      ...poneys,
      faces: poneys.faces?.map((f) => ({ ...f, images: undefined })),
    };
    renderCard('9', [sansImage]);
    expect(await screen.findByText('Image indisponible')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Retourner la carte' })).toBeNull();
    expect(document.querySelectorAll('.face')).toHaveLength(1);
  });

  describe('tourner la carte : à gauche, à droite, « Rétablir »', () => {
    const cadre = () => document.querySelector<HTMLElement>('.card-details__cadre');
    /** La place de la carte dans la fiche, autour de son cadre. */
    const place = () => document.querySelector<HTMLElement>('.card-details__place');
    const fiche = () => document.querySelector('.card-details');
    const groupe = () => screen.getByRole('group', { name: 'Tourner la carte' });
    const gauche = () => screen.getByRole('button', { name: 'Tourner à gauche' });
    const droite = () => screen.getByRole('button', { name: 'Tourner à droite' });
    const retablir = () => screen.getByRole('button', { name: 'Rétablir' });
    /** Le nombre de quarts de tour posé sur le cadre (cumulé), vide pour une carte droite. */
    const quarts = () => cadre()?.style.getPropertyValue('--quarts-de-tour');
    /** La position dite à un lecteur d'écran. */
    const position = () => {
      const bloc = document.querySelector<HTMLElement>('.card-details__image');
      if (!bloc) throw new Error('fiche sans image');
      return within(bloc).getByRole('status').textContent;
    };
    const aucunBouton = () => {
      expect(screen.queryByRole('group', { name: 'Tourner la carte' })).toBeNull();
      expect(screen.queryByRole('button', { name: /^Tourner/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Rétablir' })).toBeNull();
    };
    // Une carte « flip » fictive, comme Scryfall décrit les siennes : une seule image, deux
    // moitiés sans image propre, la seconde imprimée à l'envers.
    const flip = makeCard({
      id: 'flip-30',
      collectorNumber: '30',
      name: 'Test Pupil // Test Master',
      layout: 'flip',
      typeLine: 'Creature — Human Monk // Legendary Creature — Spirit',
      keywords: [],
      faces: [
        { name: 'Test Pupil', typeLine: 'Creature — Human Monk' },
        { name: 'Test Master', typeLine: 'Legendary Creature — Spirit' },
      ],
    });
    const plan = makeCard({
      id: 'plan-31',
      collectorNumber: '31',
      name: 'Test Plane',
      layout: 'planar',
      typeLine: 'Plane — Test',
      keywords: [],
    });

    it('donne trois boutons à une carte d’art, sous l’image, dans le style des autres', async () => {
      renderCard('9', [ours, poneys]);
      await screen.findByRole('img', { name: 'Test Ponies' });
      // À l'arrivée : la carte est droite, rien n'est posé sur son cadre.
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(cadre()).not.toHaveAttribute('style');
      expect(fiche()).toHaveClass('card-details', { exact: true });
      // Les trois boutons, dans cet ordre, à la place de l'ancien « Tourner la carte » : des
      // boutons ordinaires, sans classe, juste sous l'image.
      const boutons = within(groupe()).getAllByRole('button');
      expect(boutons).toEqual([gauche(), droite(), retablir()]);
      for (const bouton of boutons) {
        expect(bouton).toHaveAttribute('type', 'button');
        expect(bouton).not.toHaveAttribute('class');
        expect(bouton).not.toHaveAttribute('aria-pressed');
      }
      expect(groupe().previousElementSibling).toBe(place());
      // La place de la carte est réservée : elle ne change pas quand la carte se couche, et
      // les boutons posés dessous ne bougent pas. Le cadre, dedans, suit la carte.
      expect(place()).toHaveClass('card-details__place card-details__place--tournable', {
        exact: true,
      });
      expect(cadre()?.parentElement).toBe(place());
      expect(screen.queryByRole('button', { name: 'Tourner la carte' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Retourner la carte' })).toBeNull();
      // Les flèches sont décoratives : masquées aux lecteurs d'écran, hors du nom des boutons.
      expect(gauche()).toHaveTextContent('↺ Tourner à gauche');
      expect(droite()).toHaveTextContent('↻ Tourner à droite');
      for (const fleche of groupe().querySelectorAll('span')) {
        expect(fleche).toHaveAttribute('aria-hidden', 'true');
      }
      // « Rétablir » n'est actif que si la carte a été tournée ; rien n'est annoncé à l'arrivée.
      expect(gauche()).toBeEnabled();
      expect(droite()).toBeEnabled();
      expect(retablir()).toBeDisabled();
      expect(position()).toBe('');
    });

    it('ajoute un quart de tour à droite à chaque appui, jusqu’à la carte à l’envers et au-delà', async () => {
      const user = userEvent.setup();
      renderCard('9', [ours, poneys]);
      const carte = await screen.findByRole('img', { name: 'Test Ponies' });

      await user.click(droite());
      expect(quarts()).toBe('1');
      expect(cadre()).toHaveClass('card-details__cadre--tournee', 'card-details__cadre--couchee');
      expect(fiche()).toHaveClass('card-details--couchee');
      // Sa place, elle, reste la même : celle de la carte droite.
      expect(place()).toHaveClass('card-details__place card-details__place--tournable', {
        exact: true,
      });
      expect(position()).toBe('Carte couchée vers la droite');
      expect(retablir()).toBeEnabled();
      // La même image, entière : seule sa place tourne, sans style en ligne ni autre adresse.
      expect(screen.getByRole('img', { name: 'Test Ponies' })).toBe(carte);
      expect(carte).toHaveAttribute('src', image('poneys').normal);
      expect(carte).not.toHaveAttribute('style');

      // À l'envers : de nouveau en portrait, le cadre n'est plus couché.
      await user.click(droite());
      expect(quarts()).toBe('2');
      expect(cadre()).toHaveClass('card-details__cadre--tournee');
      expect(cadre()).not.toHaveClass('card-details__cadre--couchee');
      expect(fiche()).toHaveClass('card-details', { exact: true });
      expect(position()).toBe('Carte à l’envers');
      expect(retablir()).toBeEnabled();

      await user.click(droite());
      expect(quarts()).toBe('3');
      expect(cadre()).toHaveClass('card-details__cadre--couchee');
      expect(position()).toBe('Carte couchée vers la gauche');

      // Un quatrième appui continue vers la droite (4, un tour complet), sans revenir en arrière
      // de trois quarts de tour : la carte est droite, il n'y a plus rien à rétablir.
      await user.click(droite());
      expect(quarts()).toBe('4');
      expect(cadre()).not.toHaveClass('card-details__cadre--couchee');
      expect(position()).toBe('Carte droite');
      expect(retablir()).toBeDisabled();

      await user.click(droite());
      expect(quarts()).toBe('5');
      expect(position()).toBe('Carte couchée vers la droite');
      expect(carte).toHaveAttribute('src', image('poneys').normal);
    });

    it('tourne à gauche de la même façon, et revient d’un appui dans l’autre sens', async () => {
      const user = userEvent.setup();
      renderCard('9', [poneys]);
      await screen.findByRole('img', { name: 'Test Ponies' });

      await user.click(gauche());
      expect(quarts()).toBe('-1');
      expect(cadre()).toHaveClass('card-details__cadre--tournee', 'card-details__cadre--couchee');
      expect(position()).toBe('Carte couchée vers la gauche');
      await user.click(gauche());
      expect(quarts()).toBe('-2');
      expect(position()).toBe('Carte à l’envers');
      await user.click(gauche());
      expect(quarts()).toBe('-3');
      expect(position()).toBe('Carte couchée vers la droite');
      await user.click(gauche());
      expect(quarts()).toBe('-4');
      expect(position()).toBe('Carte droite');
      expect(retablir()).toBeDisabled();

      // Un appui à droite défait un appui à gauche.
      await user.click(gauche());
      await user.click(droite());
      expect(quarts()).toBe('-4');
      expect(retablir()).toBeDisabled();
    });

    it('« Rétablir » remet la carte droite, par le chemin le plus court', async () => {
      const user = userEvent.setup();
      renderCard('9', [poneys]);
      await screen.findByRole('img', { name: 'Test Ponies' });

      // Un quart de tour : retour d'un quart de tour. Le cadre garde la main sur l'image (zéro
      // quart de tour), pour que le retour se voie, et n'est plus couché.
      await user.click(gauche());
      await user.click(retablir());
      expect(cadre()).toHaveClass('card-details__cadre card-details__cadre--tournee', {
        exact: true,
      });
      expect(quarts()).toBe('0');
      expect(fiche()).toHaveClass('card-details', { exact: true });
      expect(position()).toBe('Carte droite');
      expect(retablir()).toBeDisabled();
      // Le retour se voit, comme les quarts de tour.
      expect(screen.getByRole('img', { name: 'Test Ponies' })).toHaveClass(
        'card-details__quart-de-tour',
      );

      // Trois quarts de tour à droite : un quart de plus à droite (4), pas trois en arrière.
      await user.click(droite());
      await user.click(droite());
      await user.click(droite());
      expect(quarts()).toBe('3');
      await user.click(retablir());
      expect(quarts()).toBe('4');
      expect(position()).toBe('Carte droite');
      expect(retablir()).toBeDisabled();

      // À l'envers : un demi-tour en arrière.
      await user.click(droite());
      await user.click(droite());
      expect(quarts()).toBe('6');
      await user.click(retablir());
      expect(quarts()).toBe('4');
      expect(retablir()).toBeDisabled();
    });

    it('se commande au clavier', async () => {
      const user = userEvent.setup();
      renderCard('9', [poneys]);
      await screen.findByRole('img', { name: 'Test Ponies' });
      droite().focus();
      await user.keyboard('{Enter}');
      expect(position()).toBe('Carte couchée vers la droite');
      await user.keyboard(' ');
      expect(position()).toBe('Carte à l’envers');
      // « Rétablir » suit « Tourner à droite » dans l'ordre de tabulation.
      await user.tab();
      expect(retablir()).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(position()).toBe('Carte droite');
      // « Rétablir » s'éteint : le focus ne reste pas sur un bouton éteint (un navigateur le
      // rendrait au document), il passe à son voisin, et le clavier commande toujours la carte.
      expect(retablir()).toBeDisabled();
      expect(droite()).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(position()).toBe('Carte couchée vers la droite');
      // Revenue droite par « Tourner à gauche », au doigt : le focus reste où il est.
      await user.click(gauche());
      expect(retablir()).toBeDisabled();
      expect(gauche()).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(position()).toBe('Carte couchée vers la gauche');
    });

    it('remet la carte suivante droite : la position ne passe pas d’une carte à l’autre', async () => {
      const user = userEvent.setup();
      renderCard('9', [ours, poneys, port]);
      await screen.findByRole('img', { name: 'Test Ponies' });
      await user.click(droite());
      await user.click(droite());
      expect(quarts()).toBe('2');

      // Carte suivante, au clavier : une autre carte d'art, droite, sans rien d'annoncé.
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      const suivante = await screen.findByRole('img', { name: 'Test Harbor' });
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(cadre()).not.toHaveAttribute('style');
      expect(retablir()).toBeDisabled();
      expect(position()).toBe('');
      // Elle arrive d'un coup : la transition n'est posée qu'après un appui.
      expect(suivante).not.toHaveAttribute('class');

      // Retour à la première, par son lien : elle aussi est revenue droite.
      await user.click(gauche());
      await user.click(screen.getByRole('link', { name: /Test Ponies/ }));
      await screen.findByRole('img', { name: 'Test Ponies' });
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(retablir()).toBeDisabled();
    });

    it('garde « Retourner la carte » à une bataille, au-dessus des trois boutons', async () => {
      const user = userEvent.setup();
      renderCard('11', [bataille]);
      const recto = await screen.findByRole('img', { name: 'Test Siege' });
      // À l'arrivée, aucune transition n'est posée : rien n'a encore été tourné.
      expect(recto).not.toHaveAttribute('class');
      const retourner = screen.getByRole('button', { name: 'Retourner la carte' });
      // « Retourner » garde sa place, sous l'image ; les boutons qui tournent suivent.
      expect(retourner.previousElementSibling).toBe(place());
      expect(groupe().previousElementSibling).toBe(retourner);

      await user.click(droite());
      expect(quarts()).toBe('1');
      expect(recto).toHaveClass('card-details__quart-de-tour', { exact: true });
      expect(screen.getByRole('img', { name: 'Test Siege' })).toHaveAttribute(
        'src',
        image('siege').normal,
      );

      // Le verso, en portrait, arrive droit et ne se tourne pas.
      await user.click(retourner);
      expect(screen.getByRole('img', { name: 'Test Victor' })).toHaveAttribute(
        'src',
        image('vainqueur').normal,
      );
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(place()).toHaveClass('card-details__place', { exact: true });
      expect(quarts()).toBe('');
      expect(fiche()).toHaveClass('card-details', { exact: true });
      aucunBouton();
      // Le verso arrive d'un coup : la transition, posée par « Tourner à droite », est retirée
      // dans le même rendu (sinon il arriverait couché et se redresserait sous les yeux).
      expect(screen.getByRole('img', { name: 'Test Victor' })).not.toHaveAttribute('class');

      // De retour au recto : droit, « Rétablir » éteint, prêt à être tourné de nouveau, à vue.
      await user.click(retourner);
      expect(screen.getByRole('img', { name: 'Test Siege' })).toBeVisible();
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(retablir()).toBeDisabled();
      expect(position()).toBe('');
      expect(screen.getByRole('img', { name: 'Test Siege' })).not.toHaveAttribute('class');
      await user.click(gauche());
      expect(quarts()).toBe('-1');
      expect(screen.getByRole('img', { name: 'Test Siege' })).toHaveClass(
        'card-details__quart-de-tour',
      );
    });

    it('donne les boutons aux cartes partagées, à « Aftermath », aux plans et aux cartes « flip »', async () => {
      const user = userEvent.setup();
      for (const [numero, carte, titre] of [
        ['20', partagee('20', []), 'Test Fire // Test Ice'],
        ['21', partagee('21', ['Aftermath']), 'Test Fire // Test Ice'],
        ['31', plan, 'Test Plane'],
        ['30', flip, 'Test Pupil // Test Master'],
      ] as const) {
        const { unmount } = renderCard(numero, [carte]);
        await screen.findByRole('heading', { level: 2, name: new RegExp(`^${titre}`) });
        // Toutes arrivent droites, et se tournent dans les deux sens.
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(retablir()).toBeDisabled();
        await user.click(droite());
        expect(quarts()).toBe('1');
        await user.click(gauche());
        await user.click(gauche());
        expect(quarts()).toBe('-1');
        expect(position()).toBe('Carte couchée vers la gauche');
        unmount();
      }

      // La carte « flip » : un demi-tour met sa seconde moitié à l'endroit.
      renderCard('30', [flip]);
      await screen.findByRole('heading', { level: 3, name: 'Test Master' });
      await user.click(droite());
      await user.click(droite());
      expect(position()).toBe('Carte à l’envers');
      expect(cadre()).not.toHaveClass('card-details__cadre--couchee');
    });

    it('ne propose rien aux cartes en portrait, ni à une carte sans image', async () => {
      const { unmount } = renderCard('1');
      await screen.findByRole('img', { name: 'Ours de test' });
      aucunBouton();
      expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
      expect(document.querySelector('.card-details__image [role="status"]')).toBeNull();
      unmount();

      // Une vraie carte recto verso en portrait : « Retourner la carte » seulement.
      const deux = renderCard('2');
      await screen.findByRole('img', { name: 'Villager' });
      expect(screen.getByRole('button', { name: 'Retourner la carte' })).toBeVisible();
      aucunBouton();
      deux.unmount();

      const sansImage = {
        ...poneys,
        faces: poneys.faces?.map((f) => ({ ...f, images: undefined })),
      };
      renderCard('9', [sansImage]);
      expect(await screen.findByText('Image indisponible')).toBeVisible();
      aucunBouton();
    });

    describe('sur un téléphone tenu en paysage', () => {
      /** `matchMedia` simulé : un téléphone, couché ou tenu droit, qui peut tourner. */
      function telephone(couche: boolean) {
        const etat = { couche };
        const ecoutes = new Set<() => void>();
        vi.stubGlobal('matchMedia', (query: string) => ({
          get matches() {
            return etat.couche && query === PHONE_LANDSCAPE;
          },
          addEventListener: (_: string, ecoute: () => void) => ecoutes.add(ecoute),
          removeEventListener: (_: string, ecoute: () => void) => ecoutes.delete(ecoute),
        }));
        return (versPaysage: boolean) => {
          etat.couche = versPaysage;
          act(() => {
            for (const ecoute of ecoutes) ecoute();
          });
        };
      }
      const image = () => document.querySelector('.card-details__image img');

      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it('couche d’office, dans son sens de lecture, une carte dont le sens est connu', async () => {
        telephone(true);
        for (const [numero, carte, sens, annonce] of [
          ['20', partagee('20', []), '1', 'Carte couchée vers la droite'],
          ['31', plan, '1', 'Carte couchée vers la droite'],
        ] as const) {
          const user = userEvent.setup();
          const { unmount } = renderCard(numero, [carte]);
          await screen.findByRole('heading', { level: 2 });
          // Couchée dès l'arrivée, sans appui : rien à rétablir, rien d'annoncé, pas de
          // transition (elle n'a pas tourné sous les yeux).
          expect(quarts()).toBe(sens);
          expect(cadre()).toHaveClass(
            'card-details__cadre--tournee',
            'card-details__cadre--couchee',
          );
          expect(fiche()).toHaveClass('card-details--couchee');
          expect(retablir()).toBeDisabled();
          expect(position()).toBe('');
          expect(image()).not.toHaveAttribute('class');

          // Les boutons tournent depuis cette position ; « Rétablir » y ramène.
          await user.click(droite());
          expect(quarts()).toBe(String(Number(sens) + 1));
          expect(retablir()).toBeEnabled();
          await user.click(retablir());
          expect(quarts()).toBe(sens);
          expect(position()).toBe(annonce);
          expect(retablir()).toBeDisabled();
          unmount();
        }
      });

      it('laisse droites les cartes d’art, « flip » et à « Aftermath », et toute carte en portrait', async () => {
        telephone(true);
        for (const [numero, carte] of [
          ['9', poneys],
          ['30', flip],
          ['21', partagee('21', ['Aftermath'])],
        ] as const) {
          const { unmount } = renderCard(numero, [carte]);
          await screen.findByRole('heading', { level: 2 });
          expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
          expect(cadre()).not.toHaveAttribute('style');
          expect(retablir()).toBeDisabled();
          unmount();
        }
        renderCard('1');
        await screen.findByRole('img', { name: 'Ours de test' });
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        aucunBouton();
      });

      it('couche à la main la seconde moitié d’une carte à « Aftermath », arrivée droite', async () => {
        const user = userEvent.setup();
        telephone(true);
        renderCard('21', [partagee('21', ['Aftermath'])]);
        await screen.findByRole('heading', { level: 2 });
        await user.click(gauche());
        expect(quarts()).toBe('-1');
        expect(position()).toBe('Carte couchée vers la gauche');
        await user.click(retablir());
        expect(quarts()).toBe('0');
        expect(position()).toBe('Carte droite');
        expect(retablir()).toBeDisabled();
      });

      it('couche la face avant d’une bataille, pas son verso', async () => {
        const user = userEvent.setup();
        telephone(true);
        renderCard('11', [bataille]);
        await screen.findByRole('img', { name: 'Test Siege' });
        expect(quarts()).toBe('1');
        const retourner = screen.getByRole('button', { name: 'Retourner la carte' });

        // Le verso, en portrait, arrive droit ; le recto revient couché, d'un coup.
        await user.click(droite());
        await user.click(retourner);
        expect(screen.getByRole('img', { name: 'Test Victor' })).not.toHaveAttribute('class');
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        aucunBouton();
        await user.click(retourner);
        expect(screen.getByRole('img', { name: 'Test Siege' })).not.toHaveAttribute('class');
        expect(quarts()).toBe('1');
        expect(retablir()).toBeDisabled();
      });

      it('suit l’écran quand il tourne, tant que la carte n’a pas été tournée', async () => {
        const tourner = telephone(false);
        renderCard('20', [partagee('20', [])]);
        await screen.findByRole('heading', { level: 2 });
        // Téléphone tenu droit : la carte arrive droite.
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(cadre()).not.toHaveAttribute('style');

        tourner(true);
        expect(quarts()).toBe('1');
        expect(cadre()).toHaveClass('card-details__cadre--couchee');
        expect(retablir()).toBeDisabled();
        // De retour en portrait, elle revient droite.
        tourner(false);
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(fiche()).toHaveClass('card-details', { exact: true });
        expect(retablir()).toBeDisabled();
      });

      it('garde le choix de l’utilisateur quand l’écran tourne ; « Rétablir » suit l’écran', async () => {
        const user = userEvent.setup();
        const tourner = telephone(false);
        renderCard('20', [partagee('20', [])]);
        await screen.findByRole('heading', { level: 2 });

        // Tournée à gauche téléphone droit : elle le reste, téléphone couché.
        await user.click(gauche());
        expect(quarts()).toBe('-1');
        tourner(true);
        expect(quarts()).toBe('-1');
        expect(retablir()).toBeEnabled();
        // « Rétablir » remet la position d'arrivée de l'écran tel qu'il est tenu : couchée
        // dans le sens de lecture.
        await user.click(retablir());
        expect(quarts()).toBe('1');
        expect(position()).toBe('Carte couchée vers la droite');
        expect(retablir()).toBeDisabled();

        // Remise droite à la main, téléphone couché : elle reste droite quand il se redresse
        // (rien à rétablir alors), et quand il se recouche (« Rétablir » la recouche).
        await user.click(gauche());
        expect(quarts()).toBe('0');
        expect(retablir()).toBeEnabled();
        // (Droite sans appui en cours, le cadre ne porte plus rien, comme à l'arrivée.)
        tourner(false);
        expect(quarts()).toBe('');
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(retablir()).toBeDisabled();
        tourner(true);
        expect(quarts()).toBe('');
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(retablir()).toBeEnabled();
        await user.click(retablir());
        expect(quarts()).toBe('1');

        // Revenue à sa position d'arrivée par les boutons, elle suit de nouveau l'écran.
        await user.click(droite());
        await user.click(gauche());
        expect(quarts()).toBe('1');
        tourner(false);
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(retablir()).toBeDisabled();
      });

      it('suit l’écran d’un coup, sans rien annoncer, même après un appui sur un bouton', async () => {
        const user = userEvent.setup();
        const tourner = telephone(false);
        renderCard('20', [partagee('20', [])]);
        await screen.findByRole('heading', { level: 2 });

        // Un aller-retour par les boutons : la carte est revenue droite, à vue.
        await user.click(droite());
        await user.click(gauche());
        expect(quarts()).toBe('0');
        expect(image()).toHaveClass('card-details__quart-de-tour');
        expect(position()).toBe('Carte droite');

        // L'écran tourne : personne n'a appuyé. La carte se couche d'un coup (la transition est
        // retirée dans le même rendu) et rien n'est annoncé.
        tourner(true);
        expect(quarts()).toBe('1');
        expect(image()).not.toHaveAttribute('class');
        expect(position()).toBe('');
        // Pareil au retour, alors que la position d'arrivée redevient celle du dernier appui.
        tourner(false);
        expect(cadre()).toHaveClass('card-details__cadre', { exact: true });
        expect(image()).not.toHaveAttribute('class');
        expect(position()).toBe('');

        // Un appui rend la rotation à vue et l'annonce ; l'écran qui tourne les retire encore,
        // même quand la carte, tournée à la main, garde sa position.
        await user.click(droite());
        expect(image()).toHaveClass('card-details__quart-de-tour');
        expect(position()).toBe('Carte couchée vers la droite');
        tourner(true);
        expect(quarts()).toBe('1');
        expect(image()).not.toHaveAttribute('class');
        expect(position()).toBe('');
      });

      describe('la place de la carte', () => {
        // jsdom ne fait pas défiler : la fonction est posée ici, et ses appels sont comptés.
        const amenee = vi.fn();
        const sansDefilement = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
        beforeEach(() => {
          amenee.mockClear();
          Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            writable: true,
            value(this: Element, options: unknown) {
              amenee(this, options);
            },
          });
        });
        afterEach(() => {
          if (sansDefilement) {
            Object.defineProperty(Element.prototype, 'scrollIntoView', sansDefilement);
          } else {
            Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
          }
        });
        const surEcranBas = () =>
          document
            .querySelector('.card-details')
            ?.classList.contains('card-details--telephone-couche');

        it('tient dans la hauteur de l’écran et y est amenée, pour toute carte qui se tourne', async () => {
          telephone(true);
          // Couchée d'office (carte partagée) ou laissée droite (carte d'art, carte « flip ») :
          // la place est la même, et la fiche l'amène en haut de l'écran, d'un coup.
          for (const [numero, carte] of [
            ['20', partagee('20', [])],
            ['9', poneys],
            ['30', flip],
          ] as const) {
            amenee.mockClear();
            const { unmount } = renderCard(numero, [carte]);
            await screen.findByRole('heading', { level: 2 });
            expect(surEcranBas(), numero).toBe(true);
            expect(amenee.mock.calls, numero).toEqual([
              [place(), { block: 'start', behavior: 'instant' }],
            ]);
            unmount();
          }
        });

        it('ne bouge plus quand la carte tourne ou se retourne', async () => {
          const user = userEvent.setup();
          telephone(true);
          renderCard('11', [bataille]);
          await screen.findByRole('img', { name: 'Test Siege' });
          expect(surEcranBas()).toBe(true);
          expect(amenee).toHaveBeenCalledTimes(1);

          // Les boutons tournent la carte dans sa place : la page ne défile pas sous le doigt.
          await user.click(droite());
          await user.click(gauche());
          await user.click(gauche());
          await user.click(retablir());
          expect(surEcranBas()).toBe(true);
          // Le verso, en portrait et sans boutons, garde la même place : « Retourner la carte »
          // ne bouge pas non plus.
          await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
          expect(screen.getByRole('img', { name: 'Test Victor' })).toBeVisible();
          expect(surEcranBas()).toBe(true);
          expect(place()).toHaveClass('card-details__place', { exact: true });
          await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
          expect(surEcranBas()).toBe(true);
          expect(amenee).toHaveBeenCalledTimes(1);
        });

        it('suit l’écran : amenée en haut quand le téléphone se couche, rendue quand il se redresse', async () => {
          const tourner = telephone(false);
          renderCard('20', [partagee('20', [])]);
          await screen.findByRole('heading', { level: 2 });
          // Téléphone tenu droit : la place de la carte droite, et la page ne défile pas.
          expect(surEcranBas()).toBe(false);
          expect(amenee).not.toHaveBeenCalled();

          tourner(true);
          expect(surEcranBas()).toBe(true);
          expect(amenee.mock.calls).toEqual([[place(), { block: 'start', behavior: 'instant' }]]);
          tourner(false);
          expect(surEcranBas()).toBe(false);
          expect(amenee).toHaveBeenCalledTimes(1);
        });

        it('reste celle de toutes les cartes pour une carte en portrait, ou sans image', async () => {
          telephone(true);
          const { unmount } = renderCard('1');
          await screen.findByRole('img', { name: 'Ours de test' });
          expect(surEcranBas()).toBe(false);
          unmount();
          // Une vraie carte recto verso en portrait : aucune de ses faces ne se tourne.
          const deux = renderCard('2');
          await screen.findByRole('img', { name: 'Villager' });
          expect(surEcranBas()).toBe(false);
          deux.unmount();
          const sansImage = {
            ...poneys,
            faces: poneys.faces?.map((f) => ({ ...f, images: undefined })),
          };
          renderCard('9', [sansImage]);
          expect(await screen.findByText('Image indisponible')).toBeVisible();
          expect(surEcranBas()).toBe(false);
          expect(amenee).not.toHaveBeenCalled();
        });

        it('se passe du défilement là où le navigateur ne le connaît pas', async () => {
          Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
          telephone(true);
          renderCard('20', [partagee('20', [])]);
          await screen.findByRole('heading', { level: 2 });
          expect(surEcranBas()).toBe(true);
          expect(quarts()).toBe('1');
        });
      });
    });
  });

  it('affiche la loyauté d’un planeswalker', async () => {
    renderCard('3');
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  it('navigue vers les cartes voisines', async () => {
    const user = userEvent.setup();
    renderCard('2');
    await screen.findByRole('img', { name: 'Villager' });
    expect(screen.getByRole('link', { name: /Ours de test/ })).toHaveAttribute(
      'href',
      '/extensions/tst/cartes/1',
    );

    await user.click(screen.getByRole('link', { name: /Walker/ }));
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  it('passe à la carte voisine par un balayage ou les flèches du clavier', async () => {
    const { router } = renderCard('2');
    const image = await screen.findByRole('img', { name: 'Villager' });
    const balayer = (de: number, a: number, vertical = 0) => {
      fireEvent.touchStart(image, { touches: [{ clientX: de, clientY: 100 }] });
      fireEvent.touchEnd(image, { changedTouches: [{ clientX: a, clientY: 100 + vertical }] });
    };

    // Geste trop court, ou surtout vertical : on reste sur la carte.
    balayer(200, 170);
    balayer(200, 100, 300);
    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/2');

    // Le doigt part vers la gauche : carte suivante, sans empiler l'historique.
    balayer(300, 100);
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
    expect(router.state.historyAction).toBe('REPLACE');

    // Flèche gauche : carte précédente ; une flèche tapée dans un champ ne compte pas.
    const champ = document.createElement('input');
    document.body.append(champ);
    fireEvent.keyDown(champ, { key: 'ArrowLeft' });
    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/3');
    champ.remove();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(await screen.findByRole('img', { name: 'Villager' })).toBeInTheDocument();

    // Plus de carte à droite de la dernière : rien ne bouge.
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  describe('parmi les versions d’une carte', () => {
    afterEach(() => {
      localStorage.clear();
      reloadAllVersions();
    });

    // La plaine n° 2, en français, a un double brillant en anglais : le n° 3, que la galerie
    // masque. Le n° 4 est une autre carte.
    const courante = {
      oracleId: 'oracle-plaine',
      illustrationId: 'pics',
      frame: '2015',
      borderColor: 'black',
      fullArt: false,
    };
    const avecDouble: Card[] = [
      ours,
      makeCard({
        ...courante,
        id: 'p2',
        collectorNumber: '2',
        lang: 'fr',
        name: 'Plains',
        printedName: 'Plaine',
      }),
      makeCard({ ...courante, id: 'p3', collectorNumber: '3', name: 'Plains' }),
      makeCard({ id: 'c4', collectorNumber: '4', name: 'Walker', oracleId: 'oracle-walker' }),
    ];
    const voisines = () =>
      within(screen.getByRole('navigation', { name: 'Cartes voisines' }))
        .getAllByRole('link')
        .map((lien) => lien.getAttribute('href'));

    it('saute les versions que la galerie masque', async () => {
      const { router } = renderCard('2', avecDouble);
      expect(await screen.findByRole('heading', { level: 2, name: 'Plaine' })).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/1', '/extensions/tst/cartes/4']);

      // Les flèches du clavier suivent les mêmes voisines.
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(
        await screen.findByRole('heading', { level: 2, name: 'Walker, en anglais' }),
      ).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/4');
      expect(voisines()).toEqual(['/extensions/tst/cartes/2']);
    });

    it('garde ses voisines à une version masquée, ouverte par son adresse', async () => {
      renderCard('3', avecDouble);
      expect(
        await screen.findByRole('heading', { level: 2, name: 'Plains, en anglais' }),
      ).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/2', '/extensions/tst/cartes/4']);
    });

    it('passe par toutes les versions quand la galerie les montre toutes', async () => {
      localStorage.setItem('compagnon-cards.toutes-versions', 'oui');
      reloadAllVersions();
      renderCard('2', avecDouble);
      expect(await screen.findByRole('heading', { level: 2, name: 'Plaine' })).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/1', '/extensions/tst/cartes/3']);
    });
  });

  describe('pendant le renouvellement des cartes de l’appareil', () => {
    /**
     * Le cache périmé de « tst » ne connaît que l'ours ; le réseau répond quand on le lui dit.
     * Toute autre extension (« mar », complémentaire d'un lot) se charge aussitôt.
     */
    function appareilPerime(appareil: Card[] = [ours]) {
      let repondre: (cards: Card[]) => void = () => undefined;
      let rejeter: () => void = () => undefined;
      const load = vi.fn<LoadSetCards>((code, options) => {
        if (code !== 'tst') {
          return Promise.resolve({ cards: [invitee], fetchedAt: new Date(), source: 'network' });
        }
        options?.onDeviceCards?.({ cards: appareil, fetchedAt: new Date(2026, 11, 1) });
        return new Promise((resolve, reject) => {
          repondre = (cards) => {
            resolve({ cards, fetchedAt: new Date(), source: 'network' });
          };
          rejeter = () => {
            reject(new Error('réseau coupé'));
          };
        });
      });
      return {
        services: makeServices({ cardsStore: createCardsStore(load), keywords: [vol] }),
        /** Les extensions dont les cartes ont été demandées, dans l'ordre. */
        demandees: () => load.mock.calls.map(([code]) => code),
        arriver: (cards: Card[]) => {
          act(() => {
            repondre(cards);
          });
        },
        /** Le renouvellement échoue : les cartes de l'appareil restent. */
        echouer: () => {
          act(() => {
            rejeter();
          });
        },
      };
    }
    // Une carte bonus de « tst » (elle arrive avec ses cartes fraîches), et une carte d'une
    // extension complémentaire, qui n'en fait pas partie.
    const bonus = makeCard({ id: 'b12', set: 'bon', collectorNumber: '12', name: 'Bonus Drake' });
    const invitee = makeCard({ id: 'm12', set: 'mar', collectorNumber: '12', name: 'Guest Hero' });

    it('montre tout de suite une carte que l’appareil a déjà', async () => {
      const { services } = appareilPerime();
      renderRoute('/extensions/tst/cartes/1', services);
      expect(await screen.findByRole('heading', { level: 2, name: 'Ours de test' })).toBeVisible();
    });

    it('attend les cartes fraîches avant de dire qu’une carte est introuvable', async () => {
      const { services, arriver } = appareilPerime();
      renderRoute('/extensions/tst/cartes/3', services);

      expect(await screen.findByRole('status')).toHaveTextContent('Chargement de la carte…');
      expect(screen.queryByText('Carte introuvable')).not.toBeInTheDocument();

      arriver([ours, loup, planeswalker]);
      expect(await screen.findByText('Loyauté : 4')).toBeVisible();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('le dit une fois les cartes fraîches arrivées sans elle', async () => {
      const { services, arriver } = appareilPerime();
      renderRoute('/extensions/tst/cartes/999', services);
      await screen.findByRole('status');

      arriver([ours, loup, planeswalker]);
      expect(await screen.findByRole('heading', { name: 'Carte introuvable' })).toBeVisible();
    });

    it('patiente pour une carte bonus absente de l’appareil, sans changer d’extension', async () => {
      const { services, arriver, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/BON%2012', services);

      expect(await screen.findByRole('status')).toHaveTextContent('Chargement de la carte…');
      // Ni redirection vers l'extension bonus, ni téléchargement de celle-ci à part.
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/BON%2012');
      expect(demandees()).toEqual(['tst']);

      // Les cartes fraîches l'apportent : elle s'affiche dans son extension.
      arriver([ours, loup, planeswalker, bonus]);
      expect(await screen.findByRole('heading', { level: 2, name: /^Bonus Drake/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/BON%2012');
      expect(screen.getByRole('link', { name: '← Galerie' })).toHaveAttribute(
        'href',
        '/extensions/tst',
      );
      expect(demandees()).toEqual(['tst']);
    });

    it('garde la carte « 177 » quand sa française « 177† » la remplace, sans passer à l’extension bonus', async () => {
      // L'appareil garde encore l'anglaise n° 177 et la française n° 177† comme deux cartes ;
      // les cartes fraîches n'en font qu'une, et l'extension bonus a aussi un n° 177.
      const anglaise = makeCard({ id: 'en-177', collectorNumber: '177', name: 'Probe Relay' });
      const francaise = makeCard({
        id: 'fr-177',
        collectorNumber: '177†',
        lang: 'fr',
        name: 'Probe Relay',
        printedName: 'Relais de sonde',
      });
      const bonus177 = makeCard({
        id: 'b177',
        set: 'bon',
        collectorNumber: '177',
        name: 'Bonus Marsh',
      });
      const { services, arriver } = appareilPerime([ours, anglaise, francaise, bonus177]);
      const { router } = renderRoute('/extensions/tst/cartes/177', services);
      expect(await screen.findByRole('heading', { level: 2, name: /^Probe Relay/ })).toBeVisible();

      arriver([ours, { ...francaise, englishId: 'en-177' }, bonus177]);

      expect(
        await screen.findByRole('heading', { level: 2, name: /^Relais de sonde/ }),
      ).toBeVisible();
      // La carte de l'extension bonus n'est que sa voisine, pas la carte montrée.
      expect(screen.queryByRole('heading', { level: 2, name: /Bonus Marsh/ })).toBeNull();
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/177');
    });

    it('ne mène à une extension complémentaire qu’une fois les cartes fraîches arrivées sans la carte', async () => {
      const { services, arriver, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/MAR%2012', services);
      await screen.findByRole('status');
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/MAR%2012');

      arriver([ours, loup, planeswalker, bonus]);
      expect(await screen.findByRole('heading', { level: 2, name: /^Guest Hero/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/mar/cartes/12');
      expect(demandees()).toEqual(['tst', 'mar']);
    });

    it('y mène aussi quand le renouvellement échoue : les cartes de l’appareil ne l’ont pas', async () => {
      const { services, echouer, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/MAR%2012', services);
      await screen.findByRole('status');
      expect(demandees()).toEqual(['tst']);

      echouer();
      expect(await screen.findByRole('heading', { level: 2, name: /^Guest Hero/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/mar/cartes/12');
    });
  });

  it('signale une carte introuvable', async () => {
    renderCard('999');
    expect(await screen.findByRole('heading', { name: 'Carte introuvable' })).toBeInTheDocument();
  });

  it('affiche le chargement', () => {
    renderRoute('/extensions/tst/cartes/1', makeServices({ cardsStore: createCardsStore(never) }));
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la carte');
  });
});
