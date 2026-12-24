import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadSetCards, LoadSetCardsResult } from '../../application/cards/load-set-cards';
import type { Card } from '../../domain/cards/card';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, never, renderRoute } from '../../test/render-app';
import type { AppServices } from '../app/services';
import { loadKeywordEdits, storeKeywordEdits } from '../banner/keyword-edits';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';

/*
 * Deux extensions fictives sur l'appareil. « Terres de Test » : ses mots trouvés sont « Terres »
 * et « Test » (son nom) et « Mirelle » (un personnage légendaire qui revient dans deux cartes).
 */
let numero = 0;
const carte = (set: string, name: string, extra: Partial<Card> = {}): Card => {
  numero += 1;
  return makeCard({
    id: `${set}-${String(numero)}`,
    oracleId: `oracle-${set}-${String(numero)}`,
    set,
    collectorNumber: String(numero),
    name,
    artist: 'Cléo Imaginaire',
    images: {
      small: `https://cards.example.test/small/${set}-${String(numero)}.jpg`,
      normal: `https://cards.example.test/normal/${set}-${String(numero)}.jpg`,
      artCrop: `https://cards.example.test/art_crop/${set}-${String(numero)}.jpg`,
    },
    ...extra,
  });
};

function cartesDeTest(): Record<string, Card[]> {
  numero = 0;
  const tst = [
    carte('tst', 'Lame de Mirelle', { artist: 'Bo Inventé' }),
    carte('tst', 'Mirelle, Gardienne', {
      typeLine: 'Legendary Creature — Human',
      rarity: 'rare',
      artist: 'Ada Fictive',
    }),
    carte('tst', 'Ours des Terres', { artist: 'Ada Fictive' }),
    carte('tst', 'Loup Gris'),
    carte('tst', 'Phare du Cap', { rarity: 'rare', artist: 'Dan Factice' }),
    ...[6, 7, 8, 9, 10].map((n) => carte('tst', `Épreuve de Test ${String(n)}`)),
  ];
  numero = 0;
  const val = [
    carte('val', 'Vallée Paisible', { securityStamp: 'triangle' }),
    carte('val', 'Colline Fictive', { securityStamp: 'triangle' }),
  ];
  return { tst, val };
}

function services(overrides: Partial<AppServices> = {}): AppServices {
  const cartes = cartesDeTest();
  return makeServices({
    listDeviceSets: () => Promise.resolve(['val', 'tst']),
    // Ce qui est gardé sur l'appareil : les mêmes cartes, lues sans réseau.
    readDeviceCards: (code) => Promise.resolve(cartes[code] ?? null),
    cardsStore: createCardsStore((code) =>
      cartes[code]
        ? Promise.resolve({ cards: cartes[code], fetchedAt: new Date(), source: 'cache' })
        : Promise.reject(new Error('inconnue')),
    ),
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [
          makeSet({ code: 'tst', name: 'Terres de Test' }),
          makeSet({ code: 'val', name: 'Vallée Fictive' }),
        ],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
    ...overrides,
  });
}

const CARTES = '/reglages?onglet=cartes';

/** Largeur d'écran simulée : jsdom fait 1024 px de large, soit déjà un « grand écran ». */
function ecran(large: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: large && query.includes('min-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

/** Les détails dépliés (un par extension ouverte). */
const details = () => screen.queryAllByRole('region', { name: /^Mots de/ });

/**
 * Les en-têtes des extensions : leur nom, puis « N mots ». Le compte de chacune arrive quand ses
 * cartes sont lues sur l'appareil : on attend qu'elles l'aient toutes.
 */
const tetes = (nombre = 2) =>
  waitFor(() => {
    const boutons = screen.getAllByRole('button', { name: /\d+ mots?$/ });
    expect(boutons).toHaveLength(nombre);
    return boutons;
  });

/** Le détail de « Terres de Test », une fois ses cartes chargées. */
async function detail(nom = 'Terres de Test') {
  const zone = await screen.findByRole('region', { name: `Mots de ${nom}` });
  await within(zone).findByText(/^Cartes trouvées · \d+$/);
  return zone;
}

/** Les mots d'un groupe (« Trouvés automatiquement », « Ajoutés par toi », « Retirés »). */
function motsDe(zone: HTMLElement, groupe: string): string[] {
  const titre = within(zone).queryByRole('heading', { name: groupe });
  if (!titre) return [];
  const liste = titre.parentElement?.querySelector('ul');
  if (!liste) return [];
  return within(liste)
    .getAllByRole('listitem')
    .map((item) => item.firstChild?.textContent ?? '');
}

/** Les cartes trouvées affichées, par leur nom. */
const cartesTrouvees = (zone: HTMLElement) =>
  within(zone)
    .queryAllByRole('link')
    .map((lien) => lien.getAttribute('aria-label'));

// Téléphone par défaut : l'appli est d'abord pensée pour lui.
beforeEach(() => {
  ecran(false);
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  // jsdom n'a pas de défilement : un test qui en pose un le retire.
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('Réglages : onglet « Cartes représentatives »', () => {
  it('invite à ouvrir une extension quand aucune n’est sur l’appareil', async () => {
    renderRoute(CARTES, services({ listDeviceSets: () => Promise.resolve([]) }));

    expect(await screen.findByText('Ouvre une extension pour voir ses mots.')).toBeVisible();
    expect(screen.getByText(/Ces mots aident l’appli à choisir des illustrations/)).toBeVisible();
    expect(details()).toEqual([]);
  });

  it('fait de même quand la liste des extensions de l’appareil ne se lit pas', async () => {
    renderRoute(
      CARTES,
      services({ listDeviceSets: () => Promise.reject(new Error('base fermée')) }),
    );
    expect(await screen.findByText('Ouvre une extension pour voir ses mots.')).toBeVisible();
  });

  it('patiente tant que la liste des extensions n’est pas lue', async () => {
    renderRoute(CARTES, services({ listDeviceSets: never }));
    const panneau = await screen.findByRole('tabpanel', { name: 'Cartes représentatives' });
    expect(within(panneau).getByRole('status')).toHaveTextContent('Chargement…');
  });

  it('attend les noms des extensions avant de ranger la liste', async () => {
    // La liste des extensions arrive après celle de l'appareil : rangée par code (« tst » avant
    // « val »), puis par nom, elle changerait d'ordre sous les yeux.
    let livrer: () => void = () => undefined;
    const setsStore = createSetsStore(
      () =>
        new Promise((resolve) => {
          livrer = () => {
            resolve({
              sets: [
                makeSet({ code: 'tst', name: 'Zone de Test' }),
                makeSet({ code: 'val', name: 'Abords Fictifs' }),
              ],
              fetchedAt: new Date(),
              source: 'cache',
            });
          };
        }),
    );
    renderRoute(CARTES, services({ setsStore }));
    const panneau = await screen.findByRole('tabpanel', { name: 'Cartes représentatives' });
    // Le temps que l'appareil réponde : toujours rien, faute de noms.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(within(panneau).getByRole('status')).toHaveTextContent('Chargement…');
    // Aucun en-tête d'extension (ce sont les seuls boutons de l'onglet).
    expect(within(panneau).queryAllByRole('button')).toEqual([]);

    act(() => {
      livrer();
    });
    await detail('Abords Fictifs');
    expect((await tetes()).map((t) => t.textContent)).toEqual([
      'Abords Fictifs2 mots',
      'Zone de Test3 mots',
    ]);
    expect(details()).toHaveLength(1);
  });

  it('montre les extensions par leur code quand leurs noms ne se chargent pas', async () => {
    const setsStore = createSetsStore(() => Promise.reject(new Error('hors ligne')));
    renderRoute(CARTES, services({ setsStore }));
    await detail('TST');
    // Faute de nom, le code sert de mot ; « Mirelle » revient toujours dans deux cartes.
    expect((await tetes()).map((t) => t.textContent)).toEqual(['TST2 mots', 'VAL1 mot']);
  });

  it('montre chaque extension de l’appareil, avec le nombre de ses mots', async () => {
    renderRoute(CARTES, services());
    await detail();

    // Par ordre alphabétique ; la première est dépliée.
    const entetes = await tetes();
    expect(entetes.map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
    ]);
    expect(entetes.map((t) => t.getAttribute('aria-expanded'))).toEqual(['true', 'false']);
    // L'en-tête dépliée désigne son détail.
    const zone = screen.getByRole('region', { name: 'Mots de Terres de Test' });
    expect(entetes[0]).toHaveAttribute('aria-controls', zone.id);
    expect(entetes[1]).not.toHaveAttribute('aria-controls');
    expect(details()).toHaveLength(1);
  });

  it('ne charge que l’extension dépliée, et compte les mots des autres sans réseau', async () => {
    ecran(true);
    const cartes = cartesDeTest();
    cartes.zed = [carte('zed', 'Zèbre de Zed')];
    // Le chargement « pour de bon » (cache d'abord : il télécharge quand le cache a vieilli).
    const charger = vi.fn((code: string) =>
      Promise.resolve({
        cards: cartes[code] ?? [],
        fetchedAt: new Date(),
        source: 'cache' as const,
      }),
    );
    // La lecture de l'appareil, qui ne télécharge jamais rien.
    const lire = vi.fn((code: string) => Promise.resolve(cartes[code] ?? null));
    const user = userEvent.setup();
    renderRoute(
      CARTES,
      services({
        listDeviceSets: () => Promise.resolve(['val', 'zed', 'tst']),
        cardsStore: createCardsStore(charger),
        readDeviceCards: lire,
      }),
    );
    await detail();

    // Trois extensions sur l'appareil, chacune avec son compte ; une seule chargée.
    expect((await tetes(3)).map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
      'ZED1 mot',
    ]);
    expect(charger.mock.calls.map(([code]) => code)).toEqual(['tst']);
    expect(lire.mock.calls.map(([code]) => code).sort()).toEqual(['tst', 'val', 'zed']);

    // En déplier une autre la charge à son tour, et elle seule.
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    await detail('Vallée Fictive');
    expect(charger.mock.calls.map(([code]) => code)).toEqual(['tst', 'val']);
    expect((await tetes(3)).map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
      'ZED1 mot',
    ]);
  });

  it('ne relit pas sur l’appareil une extension déjà en mémoire', async () => {
    const cartes = cartesDeTest();
    const cardsStore = createCardsStore((code) =>
      Promise.resolve({ cards: cartes[code] ?? [], fetchedAt: new Date(), source: 'cache' }),
    );
    // « Vallée Fictive » a été ouverte plus tôt dans la visite : ses cartes sont en mémoire.
    await cardsStore.getState().load('val');
    const lire = vi.fn((code: string) => Promise.resolve(cartes[code] ?? null));
    renderRoute(CARTES, services({ cardsStore, readDeviceCards: lire }));
    await detail();

    expect((await tetes()).map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
    ]);
    expect(lire.mock.calls.map(([code]) => code)).not.toContain('val');
  });

  it('compte les mots du nom quand les cartes ne se lisent pas sur l’appareil', async () => {
    renderRoute(
      CARTES,
      services({ readDeviceCards: () => Promise.reject(new Error('base fermée')) }),
    );
    await detail();
    // L'extension dépliée est comptée d'après ses cartes chargées ; l'autre d'après son nom.
    expect((await tetes()).map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
    ]);
  });

  it('range les mots trouvés, et montre les cartes qui les portent', async () => {
    renderRoute(CARTES, services());
    const zone = await detail();

    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test', 'Mirelle']);
    expect(
      within(zone).getByText(
        'Le nom de l’extension et les personnages qui reviennent dans plusieurs cartes.',
      ),
    ).toBeVisible();
    // Rien d'ajouté ni de retiré : ces groupes n'apparaissent pas.
    expect(within(zone).queryByRole('heading', { name: 'Ajoutés par toi' })).toBeNull();
    expect(within(zone).queryByRole('heading', { name: 'Retirés' })).toBeNull();

    // Huit cartes portent un de ces mots : la marquante d'abord, puis l'ordre du catalogue.
    expect(within(zone).getByText('Cartes trouvées · 8')).toBeVisible();
    expect(cartesTrouvees(zone)).toEqual([
      'Mirelle, Gardienne',
      'Lame de Mirelle',
      'Ours des Terres',
      'Épreuve de Test 6',
      'Épreuve de Test 7',
    ]);
    expect(
      within(zone).getByText(
        /Ce sont elles qui ornent les sachets et sortent plus souvent dans « Marquantes »\. Tes favorites passent toujours avant\./,
      ),
    ).toBeVisible();
  });

  it('montre les cartes entières, en petit, et ouvre leur fiche', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(CARTES, services());
    const zone = await detail();

    const lien = within(zone).getByRole('link', { name: 'Mirelle, Gardienne' });
    expect(lien).toHaveAttribute('href', '/extensions/tst/cartes/2');
    // L'image entière de la carte (format small), pas son illustration recadrée.
    expect(lien.querySelector('img')).toHaveAttribute(
      'src',
      'https://cards.example.test/small/tst-2.jpg',
    );

    await user.click(lien);
    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/2');
  });

  it('déplie toutes les cartes trouvées avec la tuile « + N », puis les replie', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    const zone = await detail();

    const tuile = within(zone).getByRole('button', { name: 'Voir les 3 autres cartes trouvées' });
    expect(tuile).toHaveTextContent('+ 3');
    expect(tuile).toHaveAttribute('aria-expanded', 'false');
    const liste = within(zone).getByRole('list', { name: 'Cartes trouvées pour Terres de Test' });
    expect(tuile).toHaveAttribute('aria-controls', liste.id);

    await user.click(tuile);
    expect(cartesTrouvees(zone)).toHaveLength(8);
    const moins = within(zone).getByRole('button', { name: 'Montrer moins de cartes' });
    expect(moins).toHaveAttribute('aria-expanded', 'true');

    await user.click(moins);
    expect(cartesTrouvees(zone)).toHaveLength(5);
  });

  it('crédite les artistes et le copyright des cartes trouvées, sur une ligne commune', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    const zone = await detail();

    const credit = within(zone).getByText(/^Illustrations : Ada Fictive/);
    expect(credit).toHaveTextContent(
      'Illustrations : Ada Fictive + 2 artistes · ™ & © Wizards of the Coast',
    );
    // Les autres artistes se déplient sur place.
    const autres = within(credit).getByRole('button', { name: '+ 2 artistes' });
    expect(autres).toHaveAttribute('aria-expanded', 'false');
    await user.click(autres);
    expect(credit).toHaveTextContent('Illustrations : Ada Fictive, Bo Inventé, Cléo Imaginaire');
    expect(within(credit).getByRole('button', { name: 'Masquer les artistes' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('crédite l’ayant droit d’une licence, même inconnu de l’appli', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    await detail();
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    const zone = await detail('Vallée Fictive');

    // Les cartes portent le triangle des licences : le crédit le dit, sans nommer l'ayant droit.
    expect(cartesTrouvees(zone)).toEqual(['Vallée Paisible', 'Colline Fictive']);
    expect(within(zone).getByText(/^Illustrations : Cléo Imaginaire/)).toHaveTextContent(
      'Illustrations : Cléo Imaginaire · © leurs ayants droit respectifs, ™ & © Wizards of the Coast',
    );
    // Un seul artiste : rien à déplier.
    expect(within(zone).queryByRole('button', { name: /artiste/ })).toBeNull();
  });

  it('retire un mot trouvé, qui passe barré dans « Retirés », puis le remet', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    const zone = await detail();

    await user.click(within(zone).getByRole('button', { name: 'Retirer « Mirelle »' }));

    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test']);
    expect(motsDe(zone, 'Retirés')).toEqual(['Mirelle']);
    expect(within(zone).getByText('Mirelle').tagName).toBe('S');
    expect(within(zone).getByRole('status')).toHaveTextContent('« Mirelle » est retiré.');
    // La croix a disparu avec le mot : le focus passe au bouton qui le remet.
    expect(within(zone).getByRole('button', { name: 'Remettre « Mirelle »' })).toHaveFocus();
    // Le mot ne compte plus : ni dans l'en-tête, ni pour les cartes trouvées.
    expect(screen.getByRole('button', { name: /Terres de Test/ })).toHaveTextContent('2 mots');
    expect(within(zone).getByText('Cartes trouvées · 6')).toBeVisible();
    expect(cartesTrouvees(zone)).not.toContain('Mirelle, Gardienne');
    // Le retrait est gardé sur l'appareil, pour cette extension seulement.
    expect(loadKeywordEdits()).toEqual({ tst: { added: [], removed: ['Mirelle'] } });

    await user.click(within(zone).getByRole('button', { name: 'Remettre « Mirelle »' }));

    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test', 'Mirelle']);
    expect(within(zone).queryByRole('heading', { name: 'Retirés' })).toBeNull();
    expect(within(zone).getByRole('status')).toHaveTextContent('« Mirelle » est remis.');
    expect(within(zone).getByRole('button', { name: 'Retirer « Mirelle »' })).toHaveFocus();
    expect(within(zone).getByText('Cartes trouvées · 8')).toBeVisible();
    expect(loadKeywordEdits()).toEqual({});
  });

  it('ajoute un mot avec Entrée ou avec le bouton « + »', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    const zone = await detail();
    const champ = within(zone).getByRole('textbox', { name: 'Ajouter un mot pour Terres de Test' });
    expect(champ).toHaveAttribute('placeholder', 'Ajouter un mot : un nom, un lieu…');

    await user.type(champ, ' Phare {Enter}');

    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare']);
    expect(champ).toHaveValue('');
    expect(within(zone).getByRole('status')).toHaveTextContent('« Phare » est ajouté.');
    expect(screen.getByRole('button', { name: /Terres de Test/ })).toHaveTextContent('4 mots');
    // La carte qui porte ce mot rejoint les cartes trouvées, parmi les marquantes (elle est rare).
    expect(within(zone).getByText('Cartes trouvées · 9')).toBeVisible();
    expect(cartesTrouvees(zone).slice(0, 2)).toEqual(['Mirelle, Gardienne', 'Phare du Cap']);

    await user.type(champ, 'loup');
    await user.click(within(zone).getByRole('button', { name: 'Ajouter ce mot' }));

    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare', 'loup']);
    expect(within(zone).getByText('Cartes trouvées · 10')).toBeVisible();
    expect(loadKeywordEdits()).toEqual({ tst: { added: ['Phare', 'loup'], removed: [] } });
    // Les mots trouvés ne bougent pas.
    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test', 'Mirelle']);
  });

  it('refuse un mot vide ou déjà dans la liste, sans accents ni majuscules', async () => {
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    const zone = await detail();
    const champ = within(zone).getByRole('textbox', { name: /Ajouter un mot/ });
    const retour = within(zone).getByRole('status');

    // Vide, ou fait de seuls espaces : le champ le dit, et reprend le focus.
    expect(champ).not.toHaveAttribute('aria-invalid');
    await user.click(within(zone).getByRole('button', { name: 'Ajouter ce mot' }));
    expect(retour).toHaveTextContent('Écris d’abord un mot : un nom, un lieu…');
    expect(champ).toHaveFocus();
    expect(champ).toHaveAttribute('aria-invalid', 'true');
    expect(champ).toHaveAccessibleDescription('Écris d’abord un mot : un nom, un lieu…');
    await user.type(champ, '   {Enter}');
    expect(retour).toHaveTextContent('Écris d’abord un mot : un nom, un lieu…');
    expect(loadKeywordEdits()).toEqual({});

    // Déjà trouvé automatiquement.
    await user.clear(champ);
    await user.type(champ, 'TERRES{Enter}');
    expect(retour).toHaveTextContent('« TERRES » est déjà dans la liste.');
    expect(champ).toHaveValue('TERRES');
    expect(loadKeywordEdits()).toEqual({});
    // Le message s'efface dès qu'on reprend la saisie.
    await user.clear(champ);
    expect(retour).toBeEmptyDOMElement();
    expect(champ).not.toHaveAttribute('aria-invalid');

    // Déjà ajouté, à un accent près.
    await user.type(champ, 'Phare{Enter}');
    await user.type(champ, 'pharé{Enter}');
    expect(retour).toHaveTextContent('« pharé » est déjà dans la liste.');
    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare']);
    expect(loadKeywordEdits()).toEqual({ tst: { added: ['Phare'], removed: [] } });
  });

  it('retire un mot ajouté sans le garder parmi les retirés', async () => {
    const user = userEvent.setup();
    storeKeywordEdits('tst', { added: ['Phare'], removed: [] });
    renderRoute(CARTES, services());
    const zone = await detail();
    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare']);

    await user.click(within(zone).getByRole('button', { name: 'Retirer « Phare »' }));

    expect(within(zone).queryByRole('heading', { name: 'Ajoutés par toi' })).toBeNull();
    expect(within(zone).queryByRole('heading', { name: 'Retirés' })).toBeNull();
    expect(loadKeywordEdits()).toEqual({});
    // Rien à remettre, plus aucun mot ajouté : le focus va au bouton « + », pas au champ (sur
    // un téléphone, le focus du champ ferait surgir le clavier à chaque mot retiré).
    expect(within(zone).getByRole('button', { name: 'Ajouter ce mot' })).toHaveFocus();
  });

  it('passe à la croix du mot ajouté voisin quand on en retire un', async () => {
    const user = userEvent.setup();
    storeKeywordEdits('tst', { added: ['Phare', 'Loup', 'Cap'], removed: [] });
    renderRoute(CARTES, services());
    const zone = await detail();
    const croix = (mot: string) => within(zone).getByRole('button', { name: `Retirer « ${mot} »` });

    // Le mot suivant prend sa place sous le doigt…
    await user.click(croix('Loup'));
    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare', 'Cap']);
    expect(croix('Cap')).toHaveFocus();
    // … et, pour le dernier de la rangée, le mot d'avant.
    await user.click(croix('Cap'));
    expect(motsDe(zone, 'Ajoutés par toi')).toEqual(['Phare']);
    expect(croix('Phare')).toHaveFocus();
    expect(within(zone).getByRole('textbox', { name: /Ajouter un mot/ })).not.toHaveFocus();
  });

  it('rend le focus au champ quand le dernier mot ajouté est retiré au clavier', async () => {
    const user = userEvent.setup();
    storeKeywordEdits('tst', { added: ['Phare'], removed: [] });
    renderRoute(CARTES, services());
    const zone = await detail();

    within(zone).getByRole('button', { name: 'Retirer « Phare »' }).focus();
    await user.keyboard('{Enter}');

    expect(within(zone).queryByRole('heading', { name: 'Ajoutés par toi' })).toBeNull();
    // Au clavier, pas de clavier virtuel à craindre : on peut écrire le mot suivant aussitôt.
    expect(within(zone).getByRole('textbox', { name: /Ajouter un mot/ })).toHaveFocus();
  });

  it('remet un mot retiré quand on l’ajoute de nouveau', async () => {
    const user = userEvent.setup();
    storeKeywordEdits('tst', { added: [], removed: ['Test'] });
    renderRoute(CARTES, services());
    const zone = await detail();
    expect(motsDe(zone, 'Retirés')).toEqual(['Test']);

    await user.type(within(zone).getByRole('textbox', { name: /Ajouter un mot/ }), 'test{Enter}');

    // Il redevient un mot trouvé automatiquement, pas un mot ajouté.
    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test', 'Mirelle']);
    expect(within(zone).queryByRole('heading', { name: 'Ajoutés par toi' })).toBeNull();
    expect(within(zone).getByRole('status')).toHaveTextContent('« test » est remis.');
    expect(loadKeywordEdits()).toEqual({});
  });

  it('dit quand plus aucun mot ne trouve de carte', async () => {
    const user = userEvent.setup();
    storeKeywordEdits('tst', { added: [], removed: ['Terres', 'Test'] });
    renderRoute(CARTES, services());
    const zone = await detail();

    await user.click(within(zone).getByRole('button', { name: 'Retirer « Mirelle »' }));

    expect(
      within(zone).getByText('Aucun mot trouvé automatiquement n’est en service.'),
    ).toBeVisible();
    expect(within(zone).getByText('Cartes trouvées · 0')).toBeVisible();
    expect(
      within(zone).getByText('Aucune carte ne porte un de ces mots dans son nom.'),
    ).toBeVisible();
    // Sans carte, ni liste ni crédit.
    expect(within(zone).queryByRole('list', { name: /Cartes trouvées/ })).toBeNull();
    expect(within(zone).queryByText(/^Illustrations/)).toBeNull();
    expect(screen.getByRole('button', { name: /Terres de Test/ })).toHaveTextContent('0 mot');
  });

  it('montre une carte de plus plutôt qu’une tuile « + 1 »', async () => {
    // Six cartes trouvées pour une rangée de cinq : la sixième prend la place de la tuile.
    storeKeywordEdits('tst', { added: [], removed: ['Mirelle'] });
    renderRoute(CARTES, services());
    const zone = await detail();

    expect(within(zone).getByText('Cartes trouvées · 6')).toBeVisible();
    expect(cartesTrouvees(zone)).toHaveLength(6);
    expect(within(zone).queryByRole('button', { name: /autres cartes trouvées/ })).toBeNull();
  });

  it('garde les mots du nom quand les cartes d’une extension ne se chargent pas', async () => {
    renderRoute(CARTES, services({ listDeviceSets: () => Promise.resolve(['tst', 'zzz']) }));
    await detail();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^ZZZ/ }));

    const zone = await screen.findByRole('region', { name: 'Mots de ZZZ' });
    expect(
      await within(zone).findByText(
        'Les cartes de cette extension ne sont pas disponibles pour le moment.',
      ),
    ).toBeVisible();
    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['ZZZ']);
    expect(within(zone).getByText('Cartes trouvées')).toBeVisible();
  });

  it('patiente pendant le chargement des cartes', async () => {
    renderRoute(
      CARTES,
      services({
        cardsStore: createCardsStore(never),
        listDeviceSets: () => Promise.resolve(['tst']),
      }),
    );
    const zone = await screen.findByRole('region', { name: 'Mots de Terres de Test' });
    // Les mots du nom sont déjà là ; les cartes arrivent.
    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test']);
    expect(within(zone).getByText('Chargement des cartes…')).toBeVisible();
  });
});

describe('Cartes représentatives : cartes de l’appareil d’abord, renouvelées ensuite', () => {
  /** Un cache périmé sur l'appareil, et un réseau qui ne répond que quand on le lui dit. */
  function appareilPerime() {
    const anciennes = cartesDeTest().tst ?? [];
    // Les cartes fraîches : les mêmes, plus une carte parue depuis, qui porte un des mots.
    const fraiches = [...anciennes, carte('tst', 'Tour de Mirelle')];
    let repondre: (result: LoadSetCardsResult) => void = () => undefined;
    let echouer: (error: Error) => void = () => undefined;
    const load = vi.fn<LoadSetCards>((code, options) => {
      if (code !== 'tst') return Promise.reject(new Error('inconnue'));
      options?.onDeviceCards?.({ cards: anciennes, fetchedAt: new Date(2026, 11, 1) });
      return new Promise((resolve, reject) => {
        repondre = resolve;
        echouer = reject;
      });
    });
    return {
      load,
      services: services({ cardsStore: createCardsStore(load) }),
      arriver: () => {
        act(() => {
          repondre({ cards: fraiches, fetchedAt: new Date(), source: 'network' });
        });
      },
      echouer: () => {
        act(() => {
          echouer(new Error('hors ligne'));
        });
      },
    };
  }

  it('montre les mots et les cartes du cache sans attendre le réseau', async () => {
    const { load, services: avecCache } = appareilPerime();
    renderRoute(CARTES, avecCache);
    // Le réseau n'a rien répondu, et ne répondra pas dans ce test.
    const zone = await detail();

    expect(load).toHaveBeenCalledTimes(1);
    expect(motsDe(zone, 'Trouvés automatiquement')).toEqual(['Terres', 'Test', 'Mirelle']);
    expect(within(zone).getByText('Cartes trouvées · 8')).toBeVisible();
    expect(cartesTrouvees(zone)).toHaveLength(5);
    expect(within(zone).queryByText('Chargement des cartes…')).toBeNull();
  });

  it('met à jour les mots et les cartes quand les fraîches arrivent, sans replier l’extension', async () => {
    const user = userEvent.setup();
    const { load, services: avecCache, arriver } = appareilPerime();
    const { router } = renderRoute(CARTES, avecCache);
    const zone = await detail();
    // La personne est en train d'écrire un mot, toutes les cartes trouvées dépliées.
    await user.click(
      within(zone).getByRole('button', { name: 'Voir les 3 autres cartes trouvées' }),
    );
    const champ = within(zone).getByRole('textbox', { name: 'Ajouter un mot pour Terres de Test' });
    await user.type(champ, 'Pha');
    const premiere = within(zone).getAllByRole('link')[0];

    arriver();

    // La carte parue depuis est comptée, et montrée dans la liste restée dépliée.
    expect(await within(zone).findByText('Cartes trouvées · 9')).toBeVisible();
    expect(cartesTrouvees(zone)).toContain('Tour de Mirelle');
    expect(within(zone).getByRole('button', { name: 'Montrer moins de cartes' })).toBeVisible();
    // Le détail est le même élément : ni replié, ni remonté. La saisie et le focus restent.
    expect(screen.getByRole('region', { name: 'Mots de Terres de Test' })).toBe(zone);
    expect(within(zone).getAllByRole('link')[0]).toBe(premiere);
    expect(champ).toHaveValue('Pha');
    expect(champ).toHaveFocus();
    expect(screen.getByRole('button', { name: /Terres de Test/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(router.state.location.search).toBe('?onglet=cartes');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('garde les cartes du cache si le réseau échoue, sans message d’erreur', async () => {
    const { services: avecCache, echouer } = appareilPerime();
    renderRoute(CARTES, avecCache);
    const zone = await detail();

    echouer();
    await waitFor(() => {
      expect(avecCache.cardsStore.getState().bySet.tst).toMatchObject({
        source: 'stale-cache',
        refreshing: false,
      });
    });

    expect(within(zone).getByText('Cartes trouvées · 8')).toBeVisible();
    expect(
      within(zone).queryByText(/ne sont pas disponibles pour le moment/),
    ).not.toBeInTheDocument();
  });
});

describe('Cartes représentatives sur téléphone : un accordéon', () => {
  it('déplie une extension à la fois, et garde laquelle dans l’adresse', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(CARTES, services());
    await detail();

    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));

    await detail('Vallée Fictive');
    expect(screen.queryByRole('region', { name: 'Mots de Terres de Test' })).toBeNull();
    expect(screen.getByRole('button', { name: /Terres de Test/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(router.state.location.search).toBe('?onglet=cartes&extension=val');

    // La toucher de nouveau la replie : tout est fermé.
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    expect(details()).toEqual([]);
    expect(router.state.location.search).toBe('?onglet=cartes&extension=aucune');
    expect((await tetes()).map((t) => t.getAttribute('aria-expanded'))).toEqual(['false', 'false']);
  });

  it('fait de chaque en-tête un titre, au-dessus des intertitres de son détail', async () => {
    renderRoute(CARTES, services());
    const zone = await detail();

    // Niveau 2 pour les extensions (sous « Réglages », le titre de la page), 3 pour leurs groupes.
    const titres = screen.getAllByRole('heading', { level: 2 });
    expect(titres.map((t) => t.textContent)).toEqual([
      'Terres de Test3 mots',
      'Vallée Fictive2 mots',
    ]);
    for (const [i, tete] of (await tetes()).entries()) expect(titres[i]).toContainElement(tete);
    expect(
      within(zone)
        .getAllByRole('heading')
        .map((t) => [t.tagName, t.textContent]),
    ).toEqual([
      ['H3', 'Trouvés automatiquement'],
      ['H3', 'Cartes trouvées · 8'],
    ]);
  });

  it('ramène dans la vue l’en-tête de l’extension qu’on déplie', async () => {
    const amenes: { tete: string | null; options: unknown }[] = [];
    Element.prototype.scrollIntoView = function (this: Element, options?: unknown) {
      if (this.matches('.mots__tete')) amenes.push({ tete: this.textContent, options });
    };
    const user = userEvent.setup();
    renderRoute(CARTES, services());
    await detail();
    // Rien à l'ouverture de l'onglet : la page ne bouge que sur un geste.
    expect(amenes).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    await detail('Vallée Fictive');
    expect(amenes).toEqual([{ tete: 'Vallée Fictive2 mots', options: { block: 'nearest' } }]);

    // La replier ne déplace rien.
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    expect(amenes).toHaveLength(1);
  });

  it('rouvre l’extension que dit l’adresse, au retour d’une fiche de carte', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/', services());
    await act(() => router.navigate(CARTES));
    await detail();
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    const zone = await detail('Vallée Fictive');

    await user.click(within(zone).getByRole('link', { name: 'Vallée Paisible' }));
    expect(router.state.location.pathname).toBe('/extensions/val/cartes/1');

    await act(() => router.navigate(-1));
    await detail('Vallée Fictive');
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName(
      'Cartes représentatives',
    );
    // Déplier une extension ne remplit pas l'historique : un retour de plus quitte les Réglages.
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/');
  });

  it('oublie l’extension dépliée en changeant d’onglet', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`${CARTES}&extension=val`, services());
    await detail('Vallée Fictive');

    await user.click(screen.getByRole('tab', { name: 'Hors ligne' }));
    expect(router.state.location.search).toBe('?onglet=hors-ligne');
  });
});

describe('Cartes représentatives sur ordinateur : la liste à gauche, le détail à droite', () => {
  it('montre le détail de l’extension choisie dans la liste, avec son nom', async () => {
    ecran(true);
    const user = userEvent.setup();
    const { router } = renderRoute(CARTES, services());
    const zone = await detail();

    // Le détail rappelle l'extension (la liste est à côté), et la rangée compte six cartes.
    expect(within(zone).getByRole('heading', { level: 2, name: 'Terres de Test' })).toBeVisible();
    expect(within(zone).getByText('3 mots')).toBeVisible();
    expect(cartesTrouvees(zone)).toHaveLength(6);
    expect(
      within(zone).getByRole('button', { name: 'Voir les 2 autres cartes trouvées' }),
    ).toHaveTextContent('+ 2');
    // Les en-têtes sont réunies dans la liste, hors du détail ; le seul titre de niveau 2 est
    // celui du détail.
    for (const tete of await tetes()) expect(zone).not.toContainElement(tete);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    const autre = await detail('Vallée Fictive');
    expect(within(autre).getByRole('heading', { level: 2, name: 'Vallée Fictive' })).toBeVisible();
    expect(details()).toHaveLength(1);
    expect(router.state.location.search).toBe('?onglet=cartes&extension=val');

    // Sur ordinateur, le détail montre toujours une extension : la retoucher ne la ferme pas.
    await user.click(screen.getByRole('button', { name: /Vallée Fictive/ }));
    expect(screen.getByRole('region', { name: 'Mots de Vallée Fictive' })).toBeVisible();
  });

  it('montre la première extension quand l’adresse en dit une inconnue', async () => {
    ecran(true);
    renderRoute(`${CARTES}&extension=aucune`, services());
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Mots de Terres de Test' })).toBeVisible();
    });
  });
});
