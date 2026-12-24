import { looksLikeNumber } from './PoolPage';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnavailableSetError } from '../../application/cards/load-set-cards';
import { createPoolUseCases } from '../../application/collection/pools';
import type { ScanCards } from '../../application/scan/scan-cards';
import type { Card } from '../../domain/cards/card';
import { avancerHorloge } from '../../test/clock';
import { makeCard, makeSet } from '../../test/fixtures';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { NEW_POOL_STATE } from '../app/paths';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { createCollectionStore } from './collection-store';

const images = (n: string) => ({
  small: `https://images.test/thumb/${n}.webp`,
  normal: `https://images.test/grid/${n}.webp`,
  artCrop: `https://images.test/art/${n}.webp`,
});
const ours = makeCard({
  id: 'ours',
  collectorNumber: '12',
  name: 'Test Bear',
  printedName: 'Ours de test',
  lang: 'fr',
  colors: ['G'],
  images: images('12'),
});
const eclair = makeCard({
  id: 'eclair',
  collectorNumber: '7',
  name: 'Bolt',
  printedName: 'Éclair',
  lang: 'fr',
  colors: ['R'],
  cmc: 1,
  manaCost: '{R}',
  images: images('7'),
});
const ange = makeCard({
  id: 'ange',
  collectorNumber: '3',
  name: 'Angel',
  colors: ['W'],
  cmc: 5,
  images: undefined,
});
// Carte d'une extension bonus (feuille bonus des boosters), même numéro que l'ours.
const pieuvre = makeCard({
  id: 'pieuvre',
  set: 'bon',
  collectorNumber: '12',
  name: 'Bonus Octopus',
  printedName: 'Pieuvre bonus',
  colors: ['U'],
  images: undefined,
});
// Jeton glissé dans un booster : il reste dans le lot, mais hors des decks.
const jeton = makeCard({
  id: 'jeton',
  collectorNumber: '20',
  name: 'Spider',
  printedName: 'Araignée',
  layout: 'token',
  typeLine: 'Token Creature — Spider',
  colors: ['G'],
  images: undefined,
});
const cartes: Card[] = [pieuvre, ours, eclair, ange, jeton];
// Carte d'une extension complémentaire, ajoutée au lot à la main.
const invitee = makeCard({
  id: 'invitee',
  set: 'inv',
  collectorNumber: '5',
  name: 'Guest',
  printedName: 'Invitée de test',
  colors: ['B'],
  images: undefined,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * Largeur d'écran simulée. jsdom fait 1024 px de large : c'est déjà un « grand écran »
 * (ordinateur) ; `ecran(false)` simule un téléphone.
 */
function ecran(large: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: large && query.includes('min-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

/**
 * « Exporter » puis « Supprimer » : « Copier la liste » et « Exporter en fichier » sur une
 * même ligne ; « Supprimer ce lot » seul sur la sienne, sous son intertitre.
 */
function exportPuisSuppression(zone: HTMLElement) {
  const copier = within(zone).getByRole('button', { name: 'Copier la liste' });
  const ligne = copier.parentElement;
  if (!ligne) throw new Error('ligne d’export absente');
  expect(ligne).toHaveClass('pool__export');
  expect(
    within(ligne)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['Copier la liste', 'Exporter en fichier']);
  expect(ligne.previousElementSibling).toHaveTextContent('Exporter');
  const supprimer = within(zone).getByRole('button', { name: 'Supprimer ce lot' });
  expect(ligne).not.toContainElement(supprimer);
  expect(supprimer).toHaveTextContent('Supprimer ce lot');
  expect(supprimer).toHaveClass('pool__supprimer');
  expect(supprimer.previousElementSibling).toEqual(
    within(zone).getByRole('heading', { level: 3, name: 'Supprimer' }),
  );
  // Export et suppression dans le même panneau.
  expect(supprimer.parentElement).toBe(ligne.parentElement);
}

async function setup(
  path: string,
  prepare?: (pools: ReturnType<typeof createPoolUseCases>) => Promise<void>,
  scanCards?: ScanCards,
) {
  const memoire = new MemoryPoolStore();
  const pools = createPoolUseCases({
    store: memoire,
    clock: { now: () => new Date(2026, 11, 11, 10) },
    ids: sequentialIds(),
  });
  await prepare?.(pools);
  const services = makeServices({
    ...(scanCards ? { scanCards } : {}),
    collectionStore: createCollectionStore(pools),
    cardsStore: createCardsStore((code) =>
      code === 'err'
        ? Promise.reject(new Error('hors ligne'))
        : code === 'plst'
          ? // Comme le cas d'usage : « The List » n'est pas proposée, rien n'est chargé.
            Promise.reject(new UnavailableSetError(code))
          : Promise.resolve({
              cards: code === 'inv' ? [invitee] : cartes,
              fetchedAt: new Date(),
              source: 'cache',
            }),
    ),
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [
          makeSet({ code: 'tst', name: 'Terres de Test' }),
          makeSet({ code: 'inv', name: 'Invités de Test', setType: 'masterpiece' }),
          makeSet({ code: 'err', name: 'Extension en panne', setType: 'masterpiece' }),
        ],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });
  return { ...renderRoute(path, services), memoire, user: userEvent.setup() };
}

describe('Mes cartes', () => {
  it('s’ouvre depuis la galerie, crée un lot et y mène', async () => {
    const { user, router } = await setup('/extensions/tst');

    await user.click(
      await within(screen.getByRole('main')).findByRole('link', { name: 'Mes cartes' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Mes cartes de Terres de Test' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Aucun prix ici/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nom du lot'), 'Avant-première');
    await user.click(screen.getByRole('button', { name: 'Créer le lot' }));

    expect(await screen.findByRole('heading', { name: 'Avant-première' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes/lot-1');
  });

  it('refuse de créer un lot dans une extension inconnue', async () => {
    await setup('/extensions/zzz/mes-cartes');
    expect(await screen.findByRole('heading', { name: 'Extension inconnue' })).toBeVisible();
    expect(screen.getByText(/Aucune extension n'a le code « ZZZ »/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Créer le lot' })).not.toBeInTheDocument();
  });

  it('liste les lots avec leur total, et le total de l’extension', async () => {
    await setup('/extensions/tst/mes-cartes', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
      await pools.add(lot.id, 'ours', 3);
    });

    const lien = await screen.findByRole('link', { name: 'Avant-première' });
    expect(lien).toHaveAttribute('href', '/extensions/tst/mes-cartes/lot-1');
    expect(screen.getByText('3 cartes', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/3 cartes · créé le 11\/12\/2026/)).toBeInTheDocument();
  });

  it('montre dans la liste des extensions celles où j’ai des cartes', async () => {
    await setup('/', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(lot.id, 'ours', 2);
    });

    expect(await screen.findByRole('img', { name: '2 cartes' })).toHaveTextContent('2');
    expect(screen.getByRole('link', { name: /^Ouvrir .* : tu as 2 cartes$/ })).toHaveAttribute(
      'href',
      '/extensions/tst',
    );
  });

  it('importe un fichier de lot, et refuse un fichier abîmé ou d’une autre extension', async () => {
    await setup('/extensions/tst/mes-cartes');
    const champ = await screen.findByLabelText(/Importer un lot/);
    const fichier = (contenu: string) =>
      new File([contenu], 'lot.json', { type: 'application/json' });

    fireEvent.change(champ, { target: { files: [fichier('pas du json')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent("n'est pas un lot");

    const autre = {
      format: 'compagnon-cards/lot',
      version: 1,
      name: 'X',
      set: 'fdn',
      origin: 'real',
      cards: [],
    };
    fireEvent.change(champ, { target: { files: [fichier(JSON.stringify(autre))] } });
    expect(await screen.findByText(/autre extension \(FDN\)/)).toBeInTheDocument();

    const bon = { ...autre, name: 'Importé', set: 'tst', cards: [{ cardId: 'ours', qty: 2 }] };
    fireEvent.change(champ, { target: { files: [fichier(JSON.stringify(bon))] } });
    expect(await screen.findByRole('heading', { name: 'Importé' })).toBeInTheDocument();
  });

  it('ne fait rien si aucun fichier n’est choisi', async () => {
    await setup('/extensions/tst/mes-cartes');
    fireEvent.change(await screen.findByLabelText(/Importer un lot/), { target: { files: [] } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('fait d’« Importer un lot » un vrai bouton, le champ fichier restant accessible', async () => {
    await setup('/extensions/tst/mes-cartes');
    const champ = await screen.findByLabelText('Importer un lot');
    expect(champ).toHaveAttribute('type', 'file');
    expect(champ).toHaveAttribute('accept', 'application/json,.json');
    // Le champ natif est masqué à l'œil, pas aux lecteurs d'écran ni au clavier.
    expect(champ).toHaveClass('visually-hidden');
    expect(champ).not.toHaveAttribute('hidden');
    expect(champ).not.toHaveAttribute('tabindex');
    expect(champ).not.toHaveAttribute('aria-hidden');
    expect(champ).toHaveAccessibleDescription("un fichier .json exporté depuis l'appli");
    // Ce qu'on voit : un bouton, et la précision à côté.
    const bouton = champ.closest('label');
    expect(bouton).toHaveClass('button-like', 'button-secondary');
    expect(bouton).toHaveTextContent(/^Importer un lot$/);
    expect(screen.getByText("un fichier .json exporté depuis l'appli")).toBeVisible();
  });

  it('pose le champ du nom d’un nouveau lot et son bouton ensemble, dans la tuile « Mes vraies cartes »', async () => {
    await setup('/extensions/tst/mes-cartes');
    // « Nouveau lot » réunit deux tuiles : les vraies cartes (un nom, puis « Créer le lot »)
    // et le scellé simulé.
    const section = await screen.findByRole('region', { name: 'Nouveau lot' });
    const champ = within(section).getByLabelText('Nom du lot');
    const bouton = within(section).getByRole('button', { name: 'Créer le lot' });
    expect(champ.parentElement).toHaveClass('my-cards__saisie');
    expect(bouton.parentElement).toBe(champ.parentElement);
    expect(champ.closest('form')).toHaveClass('nouveau-lot__tuile', 'my-cards__new');
    expect(within(section).getByText('Mes vraies cartes')).toBeVisible();
    // Ouvert par l'onglet, l'écran ne vole pas le focus.
    expect(champ).not.toHaveFocus();
  });

  it('ne fait pas défiler la page quand on ouvre l’onglet', async () => {
    const defiler = vi.spyOn(Element.prototype, 'scrollIntoView');
    await setup('/extensions/tst/mes-cartes');
    await screen.findByRole('region', { name: 'Nouveau lot' });
    expect(defiler).not.toHaveBeenCalled();
  });

  it('arrive le curseur dans le nom du nouveau lot depuis un lien « + Nouveau lot »', async () => {
    // Ce que fait le routeur à chaque changement de page : il la remet en haut.
    const ordre: string[] = [];
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {
      ordre.push('page en haut');
    });
    const focus = vi.spyOn(HTMLInputElement.prototype, 'focus');
    const defiler = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (
      this: Element,
    ) {
      ordre.push(`champ à l’écran : ${this.id}`);
    });
    const { router } = await setup('/');
    ordre.length = 0;
    await act(() => router.navigate('/extensions/tst/mes-cartes', { state: NEW_POOL_STATE }));
    const section = await screen.findByRole('region', { name: 'Nouveau lot' });
    const champ = within(section).getByLabelText('Nom du lot');
    expect(champ).toHaveFocus();
    // Le focus ne fait pas défiler lui-même : le champ est amené au milieu de l'écran, après la
    // remise en haut du routeur (sinon il resterait sous le bas de l'écran, caché).
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(defiler).toHaveBeenCalledWith({ block: 'center' });
    expect(defiler.mock.contexts[0]).toBe(champ);
    expect(ordre).toEqual(['page en haut', 'champ à l’écran : nom-lot']);
  });

  describe('poubelle d’un lot', () => {
    const deuxLots = () =>
      setup('/extensions/tst/mes-cartes', async (pools) => {
        const avp = await pools.create({ set: 'tst', name: 'Avant-première' });
        await pools.add(avp.id, 'ours', 3);
        await pools.addExtraSet(avp.id, 'inv');
        await pools.add(avp.id, 'invitee', 1);
        const samedi = await pools.create({ set: 'tst', name: 'Boosters du samedi' });
        await pools.add(samedi.id, 'eclair', 2);
      });

    it('montre chaque lot en ligne : nom, cartes et date, chevron, poubelle au bout', async () => {
      await deuxLots();
      const lien = await screen.findByRole('link', { name: 'Avant-première' });
      const ligne = lien.closest('li');
      if (!ligne) throw new Error('ligne absente');
      expect(ligne).toHaveClass('ligne');
      expect(within(ligne).getByText('4 cartes · créé le 11/12/2026')).toBeVisible();
      expect(ligne.querySelector('.ligne__chevron')).toHaveAttribute('aria-hidden', 'true');
      const poubelle = within(ligne).getByRole('button', {
        name: 'Supprimer le lot « Avant-première »',
      });
      expect(poubelle).toHaveAttribute('title', 'Supprimer le lot');
      // Au bout de la ligne, hors du lien : la toucher n'ouvre pas le lot.
      expect(ligne.lastElementChild).toBe(poubelle);
      expect(lien).not.toContainElement(poubelle);
    });

    it('supprime tout de suite, sans ouvrir le lot, puis « Annuler » le remet tel quel', async () => {
      const { user, memoire, router } = await deuxLots();
      await screen.findByRole('link', { name: 'Avant-première' });
      const avant = structuredClone(memoire.pools.get('lot-1'));
      expect(avant?.cards).toEqual([
        { cardId: 'ours', qty: 3 },
        { cardId: 'invitee', qty: 1 },
      ]);

      await user.click(screen.getByRole('button', { name: 'Supprimer le lot « Avant-première »' }));
      expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes');
      expect(screen.queryByRole('link', { name: 'Avant-première' })).not.toBeInTheDocument();
      expect(memoire.pools.has('lot-1')).toBe(false);
      expect(screen.getByText('2 cartes', { selector: 'strong' })).toBeVisible();
      expect(screen.getByRole('status')).toHaveTextContent(
        'Lot « Avant-première » supprimé (4 cartes)',
      );
      const annuler = screen.getByRole('button', { name: 'Annuler' });
      expect(annuler).toHaveFocus();

      await user.keyboard('{Enter}');
      const remis = await screen.findByRole('link', { name: 'Avant-première' });
      expect(remis).toHaveFocus();
      // Même identifiant, mêmes cartes, mêmes dates, même extension complémentaire.
      expect(memoire.pools.get('lot-1')).toEqual(avant);
      expect(remis).toHaveAttribute('href', '/extensions/tst/mes-cartes/lot-1');
      expect(screen.getByText('6 cartes', { selector: 'strong' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
      // L'autre lot n'a pas bougé (la place du lot remis est vérifiée avec le store).
      expect(screen.getByRole('link', { name: 'Boosters du samedi' })).toBeVisible();
    });

    it('remet les deux lots si deux poubelles ont été touchées avant « Annuler »', async () => {
      const { user, memoire } = await deuxLots();
      await screen.findByRole('link', { name: 'Avant-première' });
      const avant = structuredClone(
        [...memoire.pools.values()].sort((a, b) => a.id.localeCompare(b.id)),
      );
      expect(avant).toHaveLength(2);

      await user.click(screen.getByRole('button', { name: 'Supprimer le lot « Avant-première »' }));
      // Une seconde passe : ce n'est plus un double clic, la poubelle suivante répond.
      const retablir = avancerHorloge(1000);
      await user.click(
        screen.getByRole('button', { name: 'Supprimer le lot « Boosters du samedi »' }),
      );
      retablir();
      expect(memoire.pools.size).toBe(0);
      expect(screen.getByRole('status')).toHaveTextContent(/^2 lots supprimés/);

      await user.click(screen.getByRole('button', { name: 'Annuler' }));
      expect(await screen.findByRole('link', { name: 'Avant-première' })).toHaveFocus();
      expect(screen.getByRole('link', { name: 'Boosters du samedi' })).toBeVisible();
      // Les deux lots sont revenus tels qu'ils étaient (leur place est vérifiée avec le store).
      expect([...memoire.pools.values()].sort((a, b) => a.id.localeCompare(b.id))).toEqual(avant);
      expect(screen.getByText('6 cartes', { selector: 'strong' })).toBeVisible();
    });

    it('propose encore « Annuler » quand le dernier lot d’une extension inconnue est supprimé', async () => {
      // Un lot rangé sous un code absent de la liste des extensions (un vieux fichier importé).
      const { user, memoire } = await setup('/extensions/zzz/mes-cartes', async (pools) => {
        const lot = await pools.create({ set: 'zzz', name: 'Lot orphelin' });
        await pools.add(lot.id, 'ours', 2);
      });
      await screen.findByRole('link', { name: 'Lot orphelin' });
      const avant = structuredClone(memoire.pools.get('lot-1'));

      await user.click(screen.getByRole('button', { name: 'Supprimer le lot « Lot orphelin »' }));
      // L'écran bascule sur « Extension inconnue », mais le bandeau est toujours là.
      expect(await screen.findByRole('heading', { name: 'Extension inconnue' })).toBeVisible();
      expect(screen.getByRole('status')).toHaveTextContent(
        'Lot « Lot orphelin » supprimé (2 cartes)',
      );
      const annuler = screen.getByRole('button', { name: 'Annuler' });
      expect(annuler).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(await screen.findByRole('link', { name: 'Lot orphelin' })).toHaveFocus();
      expect(memoire.pools.get('lot-1')).toEqual(avant);
      expect(screen.queryByRole('heading', { name: 'Extension inconnue' })).not.toBeInTheDocument();
    });

    it('rend le focus à l’écran « Extension inconnue » quand le bandeau y est fermé', async () => {
      const { user, memoire } = await setup('/extensions/zzz/mes-cartes', async (pools) => {
        await pools.create({ set: 'zzz', name: 'Lot orphelin' });
      });
      await user.click(
        await screen.findByRole('button', { name: 'Supprimer le lot « Lot orphelin »' }),
      );
      await user.click(screen.getByRole('button', { name: 'Fermer' }));
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'Extension inconnue' }).closest('section'),
      ).toHaveFocus();
      expect(memoire.pools.size).toBe(0);
    });

    it('rend la suppression définitive quand on quitte l’écran', async () => {
      const { user, memoire, router } = await deuxLots();
      await user.click(
        await screen.findByRole('button', { name: 'Supprimer le lot « Boosters du samedi »' }),
      );
      expect(screen.getByRole('button', { name: 'Annuler' })).toBeVisible();
      await act(() => router.navigate('/extensions/tst/decks'));
      expect(await screen.findByRole('heading', { name: 'Mes decks gardés' })).toBeVisible();
      // Le bandeau est parti avec l'écran, et il ne revient pas avec lui.
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
      await act(() => router.navigate('/extensions/tst/mes-cartes'));
      await screen.findByRole('link', { name: 'Avant-première' });
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
      expect(memoire.pools.has('lot-2')).toBe(false);
    });
  });
});

describe('Écran d’un lot', () => {
  const avecLot = (path = '/extensions/tst/mes-cartes/lot-1') =>
    setup(path, async (pools) => {
      await pools.create({ set: 'tst', name: 'Avant-première' });
    });

  it('ajoute une carte par son numéro, montre la miniature et permet d’annuler', async () => {
    const { user, memoire } = await avecLot();
    const champ = await screen.findByLabelText(/son numéro ou son nom/);

    await user.type(champ, '99');
    expect(screen.getByText('Aucune carte n° 99 dans cette extension.')).toBeInTheDocument();
    // Pas de carte : pas de bouton « Ajouter » (il vient avec la miniature).
    expect(screen.queryByRole('button', { name: 'Ajouter' })).not.toBeInTheDocument();

    await user.clear(champ);
    await user.type(champ, '012');
    expect(screen.getByText('Ours de test')).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(await screen.findByText(/Ajoutée : Ours de test/)).toBeInTheDocument();
    expect(champ).toHaveValue('');
    expect(champ).toHaveFocus();
    expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 1 }]);

    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([]);
    });
  });

  it('ne perd aucune carte quand on enchaîne les numéros sans attendre', async () => {
    const { memoire } = await avecLot();
    const champ = await screen.findByLabelText(/son numéro ou son nom/);
    // Saisie très rapide : chaque numéro est validé avant la fin de l'enregistrement précédent.
    for (const n of ['12', '7', '12', '3', '7', '12']) {
      fireEvent.change(champ, { target: { value: n } });
      fireEvent.submit(champ);
    }
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([
        { cardId: 'ours', qty: 3 },
        { cardId: 'eclair', qty: 2 },
        { cardId: 'ange', qty: 1 },
      ]);
    });
  });

  it('garde le numéro tapé pendant l’enregistrement du précédent', async () => {
    const { memoire } = await avecLot();
    const champ = await screen.findByLabelText(/son numéro ou son nom/);
    fireEvent.change(champ, { target: { value: '12' } });
    fireEvent.submit(champ);
    // Le joueur tape déjà le suivant, avant la fin de l'enregistrement.
    fireEvent.change(champ, { target: { value: '7' } });
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 1 }]);
    });
    expect(champ).toHaveValue('7');
  });

  it('annule un ajout fait par le nom', async () => {
    const { user, memoire } = await avecLot();
    await user.type(await screen.findByLabelText(/son numéro ou son nom/), 'pieuvre');
    await user.click(screen.getByRole('button', { name: 'Ajouter Pieuvre bonus (n° BON 12)' }));
    expect(await screen.findByText(/Ajoutée : Pieuvre bonus\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([]);
    });
    expect(screen.queryByText(/Ajoutée :/)).not.toBeInTheDocument();
  });

  it('dit quand la recherche par nom ne trouve rien', async () => {
    const { user } = await avecLot();
    await user.type(await screen.findByLabelText(/son numéro ou son nom/), 'zzzz');
    expect(screen.getByText('Aucune carte ne contient « zzzz » dans son nom.')).toBeInTheDocument();
  });

  it('ajoute une carte bonus par son nom ou par le code de son extension', async () => {
    const { user, memoire } = await avecLot();

    await user.type(await screen.findByLabelText(/son numéro ou son nom/), 'pieuvre');
    await user.click(screen.getByRole('button', { name: 'Ajouter Pieuvre bonus (n° BON 12)' }));
    expect(await screen.findByText('Ajoutée : Pieuvre bonus.')).toBeInTheDocument();

    // Un seul champ : on l'efface, puis le numéro préfixé.
    const champ = screen.getByLabelText(/son numéro ou son nom/);
    await user.clear(champ);
    await user.type(champ, 'bon 12');
    expect(screen.getByText(/N° BON 12/)).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'pieuvre', qty: 2 }]);
    });
  });

  it('ajoute une extension complémentaire au lot et y saisit ses cartes', async () => {
    const { user, memoire } = await avecLot();

    // Sur ordinateur, les extensions du lot sont dans la colonne de droite, sans menu.
    await user.type(await screen.findByLabelText('Ajouter une extension au lot'), 'invit');
    await user.click(screen.getByRole('button', { name: /Invités de Test/ }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.extraSets).toEqual(['inv']);
    });
    const retirer = await screen.findByRole('button', { name: 'Retirer Invités de Test du lot' });
    expect(retirer).toBeEnabled();

    await user.type(screen.getByLabelText(/son numéro ou son nom/), 'invitee');
    await user.click(
      await screen.findByRole('button', { name: 'Ajouter Invitée de test (n° INV 5)' }),
    );
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'invitee', qty: 1 }]);
    });
    expect(retirer).toBeDisabled();

    await user.type(screen.getByLabelText('Ajouter une extension au lot'), 'zzz');
    expect(screen.getByText('Aucune extension trouvée.')).toBeInTheDocument();
  });

  it('propose d’ajouter l’extension d’un numéro préfixé qui n’est pas dans le lot', async () => {
    const { user, memoire } = await avecLot();

    const champ = await screen.findByLabelText(/son numéro ou son nom/);
    await user.type(champ, 'INV 5');
    expect(screen.getByText(/Aucune carte n° INV 5 dans cette extension/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ajouter Invités de Test au lot' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.extraSets).toEqual(['inv']);
    });

    // L'extension chargée, le même numéro trouve sa carte.
    expect(await screen.findByText(/N° INV 5/)).toBeInTheDocument();
    await user.click(champ);
    await user.keyboard('{Enter}');
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'invitee', qty: 1 }]);
    });
  });

  it('retire une extension complémentaire, et signale celle qui ne se charge pas', async () => {
    // Sur téléphone : les extensions du lot sont dans le menu « ⋯ ».
    ecran(false);
    const { user, memoire } = await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.addExtraSet(lot.id, 'inv');
      await pools.addExtraSet(lot.id, 'err');
    });

    expect(await screen.findByText(/Cartes indisponibles pour ERR/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Plus d’actions sur le lot' }));
    await user.click(screen.getByRole('button', { name: 'Retirer Invités de Test du lot' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.extraSets).toEqual(['err']);
    });
  });

  it('dit d’une extension complémentaire qui n’est plus proposée qu’elle peut être retirée du lot', async () => {
    // « The List » ajoutée au lot avant que l'appli cesse de la proposer : elle n'est plus dans
    // la liste des extensions, et aucune de ses cartes n'a pu entrer dans le lot.
    ecran(false);
    const { user, memoire } = await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.addExtraSet(lot.id, 'plst');
    });

    expect(
      await screen.findByText(
        '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici. Tu peux la retirer des extensions du lot.',
      ),
    ).toBeVisible();
    // Ce n'est pas la connexion, et le reste du lot s'utilise.
    expect(screen.queryByText(/Cartes indisponibles pour/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/son numéro ou son nom/)).toBeVisible();
    await user.click(await screen.findByRole('button', { name: 'Plus d’actions sur le lot' }));
    await user.click(screen.getByRole('button', { name: 'Retirer PLST du lot' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.extraSets).toEqual([]);
    });
  });

  it('garde sur ordinateur les actions du lot quand ses cartes ne se chargent pas', async () => {
    // L'extension principale est indisponible (hors ligne, pas en cache) : pas de cartes.
    const { user, memoire, router } = await setup(
      '/extensions/err/mes-cartes/lot-1',
      async (pools) => {
        const lot = await pools.create({ set: 'err', name: 'Lot en panne' });
        await pools.add(lot.id, 'ours', 2);
        await pools.addExtraSet(lot.id, 'inv');
      },
    );

    expect(await screen.findByRole('heading', { name: 'Lot en panne' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/son numéro ou son nom/)).not.toBeInTheDocument();
    // Pas de « ⋯ » sur ordinateur : la colonne de droite reste là, sans les cartes.
    expect(
      screen.queryByRole('button', { name: 'Plus d’actions sur le lot' }),
    ).not.toBeInTheDocument();
    const colonne = screen.getByRole('complementary', { name: 'Résumé du lot' });
    expect(within(colonne).getByRole('heading', { name: 'Extensions du lot' })).toBeVisible();
    // Des cartes du lot ne sont pas reconnues : on ne sait pas d'où elles viennent, alors
    // aucune extension ne se retire.
    expect(
      await within(colonne).findByRole('button', { name: 'Retirer Invités de Test du lot' }),
    ).toBeDisabled();
    expect(within(colonne).getByRole('button', { name: 'Exporter en fichier' })).toBeEnabled();

    await user.click(within(colonne).getByRole('button', { name: 'Supprimer ce lot' }));
    await user.click(within(colonne).getByRole('button', { name: 'Oui, supprimer' }));
    await vi.waitFor(() => {
      expect(memoire.pools.has('lot-1')).toBe(false);
    });
    expect(router.state.location.pathname).toBe('/extensions/err/mes-cartes');
  });

  it('ajoute une carte par son nom', async () => {
    const { user, memoire } = await avecLot();

    await user.type(await screen.findByLabelText(/son numéro ou son nom/), 'eclair');
    await user.click(screen.getByRole('button', { name: /Éclair/ }));

    expect(await screen.findByText('Ajoutée : Éclair.')).toBeInTheDocument();
    expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'eclair', qty: 1 }]);
  });

  it('montre le contenu par couleur et modifie les quantités', async () => {
    const { user } = await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(lot.id, 'ours', 2);
      await pools.add(lot.id, 'eclair');
      await pools.add(lot.id, 'ange');
    });

    expect(await screen.findByText('4 cartes', { selector: '.pool__resume' })).toBeInTheDocument();
    // Filtres par couleur : toutes les cartes, puis une seule couleur.
    const filtres = screen.getByRole('group', { name: 'Filtrer par couleur' });
    expect(
      within(filtres)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Toutes 4', 'Blanc 1', 'Rouge 1', 'Vert 2']);
    await user.click(within(filtres).getByRole('button', { name: 'Vert 2' }));
    expect(screen.getAllByRole('button', { name: /: voir la fiche$/ })).toHaveLength(1);
    await user.click(within(filtres).getByRole('button', { name: 'Toutes 4' }));
    expect(screen.getAllByRole('button', { name: /: voir la fiche$/ })).toHaveLength(3);

    // Fiche d'une carte : quantité modifiable, fermeture par Échap.
    await user.click(
      screen.getByRole('button', { name: 'Ours de test, 2 exemplaires : voir la fiche' }),
    );
    const fiche = screen.getByRole('dialog', { name: 'Ours de test' });
    await user.click(
      within(fiche).getByRole('button', { name: 'Ajouter un exemplaire de Ours de test' }),
    );
    expect(await within(fiche).findByLabelText('3 exemplaires')).toBeInTheDocument();
    await user.click(
      within(fiche).getByRole('button', { name: 'Retirer un exemplaire de Ours de test' }),
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ajouter un exemplaire de Éclair' }));
    // L'Ours en avait déjà 2 ; l'Éclair passe à 2 à son tour.
    expect(await screen.findAllByLabelText('2 exemplaires', { selector: 'span' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Retirer un exemplaire de Angel' }));
    expect(await screen.findByText('4 cartes', { selector: '.pool__resume' })).toBeInTheDocument();
    expect(screen.queryByText('Angel')).not.toBeInTheDocument();
    // Le retrait est annoncé ; le focus va sur « Annuler », qui remet la carte.
    expect(screen.getByText(/Retirée du lot : Angel\./)).toBeInTheDocument();
    const annuler = screen.getByRole('button', { name: 'Annuler' });
    expect(annuler).toHaveFocus();
    await user.click(annuler);
    expect(await screen.findByText('5 cartes', { selector: '.pool__resume' })).toBeInTheDocument();
    expect(screen.queryByText(/Retirée du lot/)).not.toBeInTheDocument();
  });

  it('propose d’ajouter les cartes depuis la galerie, en mode ajout', async () => {
    const { user, memoire } = await avecLot();

    await user.click(await screen.findByRole('link', { name: 'Choisir dans la galerie' }));
    expect(await screen.findByText(/Ajout au lot « Avant-première »/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ajouter Ours de test au lot' }));
    expect(
      await screen.findByRole('button', { name: 'Ajouter Ours de test au lot : déjà ×1' }),
    ).toBeInTheDocument();
    expect(screen.getByText('×1')).toBeInTheDocument();
    expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 1 }]);

    // Un toucher de trop : « Annuler » retire l'exemplaire ajouté.
    await user.click(screen.getByRole('button', { name: 'Ajouter Ours de test au lot : déjà ×1' }));
    expect(await screen.findByText(/Ajoutée : Ours de test\./)).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 2 }]);
    });
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 1 }]);
    });
    expect(screen.queryByText(/Ajoutée :/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Terminer' }));
    expect(await screen.findByRole('heading', { name: 'Avant-première' })).toBeInTheDocument();
  });

  it('renomme le lot', async () => {
    const { user } = await avecLot();

    await user.click(await screen.findByRole('button', { name: 'Renommer le lot' }));
    const champ = screen.getByLabelText('Nom du lot');
    await user.clear(champ);
    await user.type(champ, 'Avant-première Spider-Man');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le nom' }));

    expect(
      await screen.findByRole('heading', { name: 'Avant-première Spider-Man' }),
    ).toBeInTheDocument();
  });

  it('range les jetons à part, sans les compter dans le lot', async () => {
    await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(lot.id, 'ours', 2);
      await pools.add(lot.id, 'jeton', 1);
    });
    expect(
      await screen.findByText('2 cartes + 1 jeton', { selector: '.pool__resume' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jetons 1' })).toBeInTheDocument();
    expect(screen.getByText(/Avec 2 cartes, l'appli te propose/)).toBeInTheDocument();
    expect(screen.getByText(/Les jetons ne comptent pas/)).toBeInTheDocument();
    // Les couleurs du lot ne comptent pas le jeton (vert) : seulement les 2 ours.
    const resume = screen.getByRole('heading', { name: 'Couleurs du lot' }).parentElement;
    expect(resume).not.toHaveTextContent('Jetons');
  });

  it('scanne une photo de cartes, montre le rapport, puis ajoute ce qui est coché', async () => {
    let finir: () => void = () => undefined;
    const scanCards: ScanCards = ({ onProgress }) => {
      onProgress?.(0.2, 'chargement');
      onProgress?.(0.5, 'lecture');
      return new Promise((resolve) => {
        finir = () => {
          resolve({
            findings: [
              {
                card: ours,
                qty: 2,
                evidence: ['nom', 'numéro'],
                read: ['ours de test'],
                sure: true,
              },
              { card: eclair, qty: 1, evidence: ['nom'], read: ['eciair'], sure: false },
            ],
            unknown: ['TST 999'],
          });
        };
      });
    };
    const { user, memoire } = await setup(
      '/extensions/tst/mes-cartes/lot-1',
      async (pools) => {
        await pools.create({ set: 'tst', name: 'Lot' });
      },
      scanCards,
    );

    await user.upload(
      await screen.findByLabelText('Scanner des cartes (photo)'),
      new File(['photo'], 'cartes.jpg', { type: 'image/jpeg' }),
    );
    expect(screen.getByText('Lecture de la photo… 50 %')).toBeInTheDocument();
    finir();

    const rapport = await screen.findByRole('heading', { name: 'Rapport du scan' });
    expect(rapport).toBeInTheDocument();
    expect(screen.getByText(/2 cartes reconnues/)).toBeInTheDocument();
    expect(screen.getByText('à vérifier', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/lu : « eciair »/)).toBeInTheDocument();
    expect(screen.getByText(/Numéros lus sans carte correspondante : TST 999/)).toBeInTheDocument();

    // Une carte en moins pour l'ours, et l'éclair décoché.
    await user.click(screen.getByRole('button', { name: 'Un exemplaire de moins : Ours de test' }));
    await user.click(screen.getByRole('checkbox', { name: 'Ajouter Éclair' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter 1 carte au lot' }));

    expect(await screen.findByText('Ajoutées au lot : 1 carte.')).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(memoire.pools.get('lot-1')?.cards).toEqual([{ cardId: 'ours', qty: 1 }]);
    });
  });

  it('dit quand la photo n’a pas pu être lue, et propose d’en reprendre une', async () => {
    const { user } = await setup(
      '/extensions/tst/mes-cartes/lot-1',
      async (pools) => {
        await pools.create({ set: 'tst', name: 'Lot' });
      },
      () => Promise.reject(new Error('lecteur absent')),
    );
    await user.upload(
      await screen.findByLabelText('Scanner des cartes (photo)'),
      new File(['photo'], 'cartes.jpg', { type: 'image/jpeg' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/La photo n'a pas pu être lue/);
    expect(screen.getByLabelText('Reprendre une photo')).toBeInTheDocument();
  });

  it('annule le renommage avec Échap ou « Annuler »', async () => {
    const { user } = await avecLot();

    await user.click(await screen.findByRole('button', { name: 'Renommer le lot' }));
    await user.type(screen.getByLabelText('Nom du lot'), ' bis{Escape}');
    expect(screen.queryByLabelText('Nom du lot')).not.toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: 'Renommer le lot' }));
    await user.type(screen.getByLabelText('Nom du lot'), ' bis');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByText(/bis$/)).not.toBeInTheDocument();
    expect(document.getElementById('titre-lot')).not.toHaveTextContent('bis');
  });

  it('copie la liste, ou l’affiche si la copie est impossible', async () => {
    const { user } = await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
      const lot = await pools.create({ set: 'tst', name: 'Lot' });
      await pools.add(lot.id, 'ours', 2);
    });
    const ecrire = vi.spyOn(navigator.clipboard, 'writeText');

    await user.click(await screen.findByRole('button', { name: 'Copier la liste' }));
    expect(await screen.findByText('Liste copiée.')).toBeInTheDocument();
    expect(ecrire).toHaveBeenCalledWith('2 Ours de test');

    ecrire.mockRejectedValueOnce(new Error('refus'));
    await user.click(screen.getByRole('button', { name: 'Copier la liste' }));
    expect(await screen.findByLabelText('Liste des cartes')).toHaveValue('2 Ours de test');
  });

  it('exporte le fichier du lot', async () => {
    const { user } = await avecLot();
    const creer = vi.fn(() => 'blob:lot');
    URL.createObjectURL = creer;
    URL.revokeObjectURL = vi.fn();
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.click(await screen.findByRole('button', { name: 'Exporter en fichier' }));

    expect(creer).toHaveBeenCalled();
    expect(clic).toHaveBeenCalled();
  });

  it('supprime le lot après confirmation', async () => {
    const { user, router, memoire } = await avecLot();

    await user.click(await screen.findByRole('button', { name: 'Supprimer ce lot' }));
    await user.click(screen.getByRole('button', { name: 'Non' }));
    await user.click(screen.getByRole('button', { name: 'Supprimer ce lot' }));
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }));

    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes');
    });
    expect(memoire.pools.size).toBe(0);
  });

  it('indique un lot introuvable', async () => {
    await setup('/extensions/tst/mes-cartes/absent');
    expect(await screen.findByRole('heading', { name: 'Lot introuvable' })).toBeInTheDocument();
    // Le retour du bandeau et celui du message mènent tous deux à Mes cartes de l'extension.
    for (const lien of screen.getAllByRole('link', { name: '← Mes cartes' })) {
      expect(lien).toHaveAttribute('href', '/extensions/tst/mes-cartes');
    }
  });

  it('affiche un lot vide', async () => {
    await avecLot();
    expect(await screen.findByText(/Le lot est vide/)).toBeInTheDocument();
  });

  describe('renommer avec le crayon', () => {
    it('change le titre en champ focalisé, nom sélectionné ; Entrée enregistre', async () => {
      const { user, memoire } = await avecLot();

      const crayon = await screen.findByRole('button', { name: 'Renommer le lot' });
      // Le crayon est juste à côté du titre.
      expect(crayon.previousElementSibling).toBe(
        screen.getByRole('heading', { name: 'Avant-première' }),
      );
      await user.click(crayon);
      const champ = screen.getByLabelText<HTMLInputElement>('Nom du lot');
      expect(champ).toHaveFocus();
      expect(champ).toHaveValue('Avant-première');
      // Tout le nom est sélectionné : la frappe le remplace.
      expect([champ.selectionStart, champ.selectionEnd]).toEqual([0, 'Avant-première'.length]);
      expect(screen.getByRole('button', { name: 'Enregistrer le nom' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Annuler' })).toBeInTheDocument();

      await user.keyboard('Scellé du vendredi{Enter}');
      expect(await screen.findByRole('heading', { name: 'Scellé du vendredi' })).toBeVisible();
      expect(memoire.pools.get('lot-1')?.name).toBe('Scellé du vendredi');
      // Le champ refermé, le focus revient sur le crayon.
      expect(screen.getByRole('button', { name: 'Renommer le lot' })).toHaveFocus();
    });

    it('enregistre avec ✓, et un nom vide redevient « Lot sans nom »', async () => {
      const { user, memoire } = await avecLot();

      await user.click(await screen.findByRole('button', { name: 'Renommer le lot' }));
      await user.clear(screen.getByLabelText('Nom du lot'));
      await user.click(screen.getByRole('button', { name: 'Enregistrer le nom' }));
      expect(await screen.findByRole('heading', { name: 'Lot sans nom' })).toBeInTheDocument();
      expect(memoire.pools.get('lot-1')?.name).toBe('Lot sans nom');
    });

    it('annule avec Échap ou ×, sans rien enregistrer, et rend le focus au crayon', async () => {
      const { user, memoire } = await avecLot();

      await user.click(await screen.findByRole('button', { name: 'Renommer le lot' }));
      await user.keyboard('Autre nom{Escape}');
      expect(screen.queryByLabelText('Nom du lot')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Avant-première' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Renommer le lot' })).toHaveFocus();

      // Rouvert, le champ repart du nom enregistré (pas du brouillon abandonné).
      await user.click(screen.getByRole('button', { name: 'Renommer le lot' }));
      expect(screen.getByLabelText('Nom du lot')).toHaveValue('Avant-première');
      await user.keyboard('Encore un autre');
      await user.click(screen.getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByLabelText('Nom du lot')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Avant-première' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Renommer le lot' })).toHaveFocus();
      expect(memoire.pools.get('lot-1')?.name).toBe('Avant-première');
    });

    it('est aussi à côté du titre sur téléphone, avant le bouton « ⋯ »', async () => {
      ecran(false);
      const { user } = await avecLot();

      const crayon = await screen.findByRole('button', { name: 'Renommer le lot' });
      expect(crayon.nextElementSibling).toBe(
        screen.getByRole('button', { name: 'Plus d’actions sur le lot' }),
      );
      await user.click(crayon);
      await user.keyboard('{Control>}a{/Control}Lot du mardi{Enter}');
      expect(await screen.findByRole('heading', { name: 'Lot du mardi' })).toBeInTheDocument();
    });
  });

  describe('sur ordinateur', () => {
    const avecCartes = () =>
      setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
        const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
        await pools.add(lot.id, 'ours', 2);
      });

    it('n’a pas de bouton « ⋯ » : la colonne de droite montre tout, dans l’ordre', async () => {
      await avecCartes();

      const colonne = await screen.findByRole('complementary', { name: 'Résumé du lot' });
      expect(
        await within(colonne).findByRole('heading', { name: 'Extensions du lot' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Plus d’actions sur le lot' }),
      ).not.toBeInTheDocument();
      expect(
        within(colonne)
          .getAllByRole('heading', { level: 3 })
          .map((h) => h.textContent),
      ).toEqual([
        'Extensions du lot',
        'Prêt à construire',
        'Couleurs du lot',
        'Exporter',
        'Supprimer',
      ]);
      expect(within(colonne).getByLabelText('Ajouter une extension au lot')).toBeInTheDocument();
      exportPuisSuppression(colonne);
      // Plus de « Renommer le lot » ailleurs que le crayon, ni d'ancien libellé du fichier.
      expect(screen.getAllByRole('button', { name: 'Renommer le lot' })).toHaveLength(1);
      expect(screen.queryByText('Télécharger le fichier du lot')).not.toBeInTheDocument();
    });

    it('choisit dans la galerie depuis la ligne de saisie, en mode ajout au lot', async () => {
      await avecCartes();

      const galerie = await screen.findByRole('link', { name: 'Choisir dans la galerie' });
      expect(galerie).toHaveTextContent('Choisir dans la galerie');
      expect(galerie).toHaveAttribute('href', '/extensions/tst?ajouter=lot-1');
      // Dans la ligne de saisie, après l'appareil photo ; un seul lien vers la galerie.
      const saisie = galerie.parentElement;
      expect(saisie).toHaveClass('pool__saisie');
      expect(galerie.previousElementSibling).toHaveAccessibleName('Scanner des cartes');
      expect(screen.getAllByRole('link', { name: 'Choisir dans la galerie' })).toHaveLength(1);
      // Rien à côté du titre « Contenu du lot » : le bouton de la saisie suffit.
      const tete = screen.getByRole('heading', { name: 'Contenu du lot' }).parentElement;
      if (!tete) throw new Error('en-tête du contenu absent');
      expect(within(tete).queryByRole('link')).not.toBeInTheDocument();
    });

    it('demande confirmation avant de supprimer, depuis la colonne de droite', async () => {
      const { user, router, memoire } = await avecCartes();

      await user.click(await screen.findByRole('button', { name: 'Supprimer ce lot' }));
      expect(screen.getByText(/Supprimer ce lot et toutes ses cartes \?/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Non' }));
      expect(screen.queryByText(/toutes ses cartes/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Supprimer ce lot' }));
      await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
      await vi.waitFor(() => {
        expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes');
      });
      expect(memoire.pools.size).toBe(0);
    });
  });

  describe('sur téléphone', () => {
    const avecCartes = () => {
      ecran(false);
      return setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
        const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
        await pools.add(lot.id, 'ours', 2);
      });
    };

    it('pose « Choisir dans la galerie » en pleine largeur, sous la recherche', async () => {
      await avecCartes();

      const galerie = await screen.findByRole('link', { name: 'Choisir dans la galerie' });
      expect(galerie).toHaveTextContent('Choisir dans la galerie');
      expect(galerie).toHaveAttribute('href', '/extensions/tst?ajouter=lot-1');
      expect(galerie).toHaveClass('pool__galerie--bloc');
      // Juste après la ligne de saisie (recherche et appareil photo), pas dedans.
      const saisie = galerie.previousElementSibling;
      expect(saisie).toHaveClass('pool__saisie');
      expect(within(saisie as HTMLElement).queryByRole('link')).not.toBeInTheDocument();
      expect(
        within(saisie as HTMLElement).getByLabelText('Scanner des cartes (photo)'),
      ).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Choisir dans la galerie' })).toHaveLength(1);
    });

    it('pose « Decks proposés » à droite du titre « Contenu du lot »', async () => {
      const { user, router } = await avecCartes();

      const titre = await screen.findByRole('heading', { name: 'Contenu du lot' });
      const decks = screen.getByRole('link', { name: 'Decks proposés' });
      expect(titre.nextElementSibling).toBe(decks);
      expect(decks).toHaveClass('button-like', 'button-primary');
      expect(decks).toHaveAttribute('href', '/extensions/tst/decks/propositions');
      // La galerie n'est plus à côté du titre, et l'ancienne ligne des decks a disparu.
      const tete = titre.parentElement;
      if (!tete) throw new Error('en-tête du contenu absent');
      expect(within(tete).getAllByRole('link')).toEqual([decks]);
      expect(document.querySelector('.pool__decks-ligne')).toBeNull();

      await user.click(decks);
      expect(router.state.location.pathname).toBe('/extensions/tst/decks/propositions');
      // Retour au lot proposé par l'écran des decks.
      expect(router.state.location.state).toEqual({
        depuis: '/extensions/tst/mes-cartes/lot-1',
        retour: 'Avant-première',
      });
    });

    it('n’offre pas « Decks proposés » pour un lot vide', async () => {
      ecran(false);
      await setup('/extensions/tst/mes-cartes/lot-1', async (pools) => {
        await pools.create({ set: 'tst', name: 'Lot vide' });
      });

      expect(await screen.findByRole('heading', { name: 'Contenu du lot' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Decks proposés/ })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Choisir dans la galerie' })).toBeInTheDocument();
    });

    it('garde dans le menu « ⋯ » les extensions, l’export et la suppression', async () => {
      const { user } = await avecCartes();

      // La colonne de droite (masquée sur téléphone) ne double pas le menu.
      const colonne = await screen.findByRole('complementary', { name: 'Résumé du lot' });
      expect(
        within(colonne).queryByRole('heading', { name: 'Extensions du lot' }),
      ).not.toBeInTheDocument();
      expect(within(colonne).queryByRole('heading', { name: 'Exporter' })).not.toBeInTheDocument();
      expect(within(colonne).queryByRole('heading', { name: 'Supprimer' })).not.toBeInTheDocument();

      const plus = screen.getByRole('button', { name: 'Plus d’actions sur le lot' });
      expect(plus).toHaveAttribute('aria-expanded', 'false');
      await user.click(plus);
      const menu = screen.getByRole('dialog', { name: 'Avant-première' });
      expect(
        within(menu)
          .getAllByRole('heading', { level: 3 })
          .map((h) => h.textContent),
      ).toEqual(['Extensions du lot', 'Exporter', 'Supprimer']);
      expect(within(menu).getByLabelText('Ajouter une extension au lot')).toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: 'Copier la liste' })).toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: 'Exporter en fichier' })).toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: 'Supprimer ce lot' })).toBeInTheDocument();
      exportPuisSuppression(menu);
      // Ni renommage ni galerie dans le menu : ils sont à portée de main dans l'écran.
      expect(within(menu).queryByRole('button', { name: /Renommer/ })).not.toBeInTheDocument();
      expect(within(menu).queryByRole('link', { name: /galerie/i })).not.toBeInTheDocument();
      // Un seul champ d'ajout d'extension dans la page : pas d'identifiant en double.
      expect(screen.getAllByLabelText('Ajouter une extension au lot')).toHaveLength(1);

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('exporte et supprime le lot depuis le menu « ⋯ »', async () => {
      const { user, router, memoire } = await avecCartes();
      const creer = vi.fn(() => 'blob:lot');
      URL.createObjectURL = creer;
      URL.revokeObjectURL = vi.fn();
      const clic = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      await user.click(await screen.findByRole('button', { name: 'Plus d’actions sur le lot' }));
      const menu = screen.getByRole('dialog', { name: 'Avant-première' });
      await user.click(within(menu).getByRole('button', { name: 'Exporter en fichier' }));
      expect(creer).toHaveBeenCalled();
      expect(clic).toHaveBeenCalled();

      await user.click(within(menu).getByRole('button', { name: 'Supprimer ce lot' }));
      await user.click(within(menu).getByRole('button', { name: 'Non' }));
      await user.click(within(menu).getByRole('button', { name: 'Supprimer ce lot' }));
      await user.click(within(menu).getByRole('button', { name: 'Oui, supprimer' }));
      await vi.waitFor(() => {
        expect(router.state.location.pathname).toBe('/extensions/tst/mes-cartes');
      });
      expect(memoire.pools.size).toBe(0);
    });
  });
});

describe('saisie d’un lot en un seul champ', () => {
  it('reconnaît un numéro (même préfixé ou avec son total) plutôt qu’un nom', () => {
    expect(looksLikeNumber('12')).toBe(true);
    expect(looksLikeNumber('012/250')).toBe(true);
    expect(looksLikeNumber('MAR 12')).toBe(true);
    expect(looksLikeNumber('bon-12')).toBe(true);
    expect(looksLikeNumber('Venom')).toBe(false);
    expect(looksLikeNumber('mar')).toBe(false);
    expect(looksLikeNumber('')).toBe(false);
  });
});
