import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  UnavailableSetError,
  type LoadSetCardsResult,
} from '../../application/cards/load-set-cards';
import { createPoolUseCases } from '../../application/collection/pools';
import { avancerHorloge } from '../../test/clock';
import { makeCard, makeSet } from '../../test/fixtures';
import { fictionalPool } from '../../test/fictional-pool';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCardsStore } from '../cards/cards-store';
import { createCollectionStore } from '../collection/collection-store';
import { createSetsStore } from '../sets/sets-store';

const pool = fictionalPool();
const cards = pool.map((p) => p.card);
const attente = { timeout: 5000 };

/** Premier élément d'une liste, ou une erreur claire. */
function premier<T>(items: readonly T[]): T {
  const [item] = items;
  if (item === undefined) throw new Error('liste vide');
  return item;
}

async function setup(path: string, withCards = true, cartes = pool) {
  const pools = createPoolUseCases({
    store: new MemoryPoolStore(),
    clock: { now: () => new Date(2026, 11, 11, 10) },
    ids: sequentialIds(),
  });
  if (withCards) {
    const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
    for (const { card, qty } of cartes) await pools.add(lot.id, card.id, qty);
  }
  const services = makeServices({
    collectionStore: createCollectionStore(pools),
    cardsStore: createCardsStore(() =>
      Promise.resolve({
        // Les cartes de l'extension, plus celles du lot qui n'y seraient pas (un jeton…).
        cards: [...cards, ...cartes.map((p) => p.card).filter((c) => !cards.includes(c))],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });
  return renderRoute(path, services);
}

describe('écrans des decks', () => {
  it('invite à saisir ses cartes quand il n’y en a aucune', async () => {
    const { router } = await setup('/extensions/tst/decks/propositions', false);
    expect(await screen.findByText(/Aucune carte saisie pour cette extension/)).toBeVisible();
    // L'onglet Decks mène aux propositions tant qu'aucun deck n'est gardé.
    await act(() => router.navigate('/extensions/tst/decks'));
    expect(await screen.findByText(/Aucun deck gardé pour l'instant/)).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'decks proposés à partir de tes cartes' }),
    ).toHaveAttribute('href', '/extensions/tst/decks/propositions');
  });

  it('compte dans la réserve les cartes des extensions complémentaires des lots', async () => {
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 11, 10) },
      ids: sequentialIds(),
    });
    const lot = await pools.create({ set: 'tst', name: 'Lot' });
    await pools.addExtraSet(lot.id, 'bon');
    for (const { card, qty } of pool) await pools.add(lot.id, card.id, qty);
    // La moitié des cartes n'arrive qu'avec l'extension complémentaire « bon ».
    const moitie = Math.floor(cards.length / 2);
    const charger = vi.fn((code: string) =>
      Promise.resolve({
        cards: code === 'bon' ? cards.slice(moitie) : cards.slice(0, moitie),
        fetchedAt: new Date(),
        source: 'cache' as const,
      }),
    );
    renderRoute(
      '/extensions/tst/decks/propositions',
      makeServices({
        collectionStore: createCollectionStore(pools),
        cardsStore: createCardsStore(charger),
        setsStore: createSetsStore(() =>
          Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
        ),
      }),
    );

    const liens = await screen.findAllByRole('link', { name: 'Voir le deck' }, attente);
    expect(liens).toHaveLength(3);
    expect(charger).toHaveBeenCalledWith('bon', expect.anything());
  });

  it('propose les decks d’un scellé simulé à partir de ses seules cartes', async () => {
    const user = userEvent.setup();
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 21, 10) },
      ids: sequentialIds(),
    });
    const scelle = await pools.createSimulated({
      set: 'tst',
      name: 'Scellé simulé du 21/12',
      cards: pool.map(({ card, qty }) => ({ cardId: card.id, qty })),
      seed: 'graine',
    });
    const services = makeServices({
      collectionStore: createCollectionStore(pools),
      cardsStore: createCardsStore(() =>
        Promise.resolve({ cards, fetchedAt: new Date(), source: 'cache' }),
      ),
      setsStore: createSetsStore(() =>
        Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
      ),
    });
    const { router } = renderRoute('/extensions/tst/decks/propositions', services);
    // Les cartes simulées ne sont pas possédées : rien à proposer à partir des vraies cartes.
    expect(await screen.findByText(/Aucune carte saisie pour cette extension/)).toBeVisible();

    await act(() => router.navigate(`/extensions/tst/decks/propositions?lot=${scelle.id}`));
    expect(
      await screen.findByText(/de « Scellé simulé du 21\/12 » \(seulement ce lot simulé/),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: '← Scellé simulé du 21/12' })).toHaveAttribute(
      'href',
      `/extensions/tst/mes-cartes/${scelle.id}`,
    );
    const liens = await screen.findAllByRole('link', { name: 'Voir le deck' }, attente);
    expect(liens).toHaveLength(3);
    expect(premier(liens).getAttribute('href')).toMatch(/\?lot=lot-1$/);

    // Le deck gardé depuis ces propositions retient le lot du scellé.
    await user.click(premier(liens));
    await user.click(await screen.findByRole('button', { name: 'Garder ce deck' }, attente));
    const [garde] = services.decksStore.getState().decks;
    expect(garde?.poolIds).toEqual([scelle.id]);
  });

  it('mène de « Mes cartes » aux trois decks proposés', async () => {
    const user = userEvent.setup();
    await setup('/extensions/tst/mes-cartes');
    await user.click(await screen.findByRole('link', { name: 'Decks proposés' }));
    expect(await screen.findByRole('heading', { name: 'Decks proposés' })).toBeVisible();
    const liens = await screen.findAllByRole('link', { name: 'Voir le deck' }, attente);
    expect(liens).toHaveLength(3);
    expect(screen.getByRole('link', { name: /^Rouge-vert / })).toBeVisible();
    expect(screen.getAllByRole('img', { name: /^Courbe de mana/ })).toHaveLength(3);
  });

  it('ne compte pas les jetons du lot dans la réserve', async () => {
    const jeton = makeCard({
      id: 'jeton',
      name: 'Spider',
      layout: 'token',
      typeLine: 'Token Creature — Spider',
    });
    const total = pool.reduce((sum, { qty }) => sum + qty, 0);
    await setup('/extensions/tst/decks/propositions', true, [...pool, { card: jeton, qty: 4 }]);
    expect(
      await screen.findByText(new RegExp(`Construits à partir de tes ${String(total)} cartes`)),
    ).toBeVisible();
  });

  it('explique pourquoi il y a moins de trois propositions', async () => {
    const rouges = pool.filter(({ card }) => card.colors.every((c) => c === 'R'));
    await setup('/extensions/tst/decks/propositions', true, rouges);
    const liens = await screen.findAllByRole('link', { name: 'Voir le deck' }, attente);
    expect(liens.length).toBeLessThan(3);
    expect(screen.getByText(/reprenaient presque les mêmes cartes/)).toBeVisible();
  });

  it('passe d’une carte du deck à l’autre dans la fiche, dans l’ordre des piles', async () => {
    const user = userEvent.setup();
    await setup('/extensions/tst/decks/proposition/RG');
    const tuiles = await screen.findAllByRole('button', { name: /: détail et échange$/ }, attente);
    await user.click(premier(tuiles));
    const fiche = screen.getByRole('dialog');
    expect(fiche).toHaveTextContent(`1 / ${String(tuiles.length)}`);
    // La deuxième tuile de l'écran est la carte suivante.
    const deuxieme = tuiles[1]?.getAttribute('aria-label')?.split(',')[0] ?? '';
    await user.click(screen.getByRole('button', { name: `Carte suivante : ${deuxieme}` }));
    expect(screen.getByRole('dialog', { name: deuxieme })).toHaveTextContent(
      `2 / ${String(tuiles.length)}`,
    );
  });

  it('ouvre la fiche complète depuis la petite carte, et « Retour » rouvre la fiche du deck', async () => {
    const user = userEvent.setup();
    const { router } = await setup('/extensions/tst/decks/proposition/RG');
    const tuiles = await screen.findAllByRole('button', { name: /: détail et échange$/ }, attente);
    await user.click(premier(tuiles.slice(1)));
    const nom = tuiles[1]?.getAttribute('aria-label')?.split(',')[0] ?? '';
    // La carte ouverte est dans l'adresse, sans entrée d'historique en plus.
    expect(router.state.location.search).toContain('carte=');
    expect(router.state.historyAction).toBe('REPLACE');

    await user.click(screen.getByRole('link', { name: `Fiche complète : ${nom}` }));
    expect(
      await screen.findByRole('heading', { level: 2, name: new RegExp(`^${nom}`) }),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '← Galerie' })).not.toBeInTheDocument();
    // Passer à la carte suivante de la fiche complète garde le « Retour » vers le deck.
    const avant = router.state.location.pathname;
    await user.keyboard('{ArrowRight}');
    expect(router.state.location.pathname).not.toBe(avant);

    await user.click(screen.getByRole('button', { name: '← Retour' }));
    expect(await screen.findByRole('dialog', { name: nom }, attente)).toHaveTextContent(
      `2 / ${String(tuiles.length)}`,
    );

    // Fermer la fiche retire la carte de l'adresse.
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.search).not.toContain('carte=');
  });

  it('ne garde pas deux fois le même deck', async () => {
    const user = userEvent.setup();
    const { services, router } = await setup('/extensions/tst/decks/proposition/RG');
    await user.click(await screen.findByRole('button', { name: 'Garder ce deck' }, attente));
    await screen.findByRole('heading', { name: 'Ce deck' });
    expect(services.decksStore.getState().decks).toHaveLength(1);

    // Retour à la liste : la proposition est marquée, puis elle renvoie au deck gardé.
    await act(() => router.navigate('/extensions/tst/decks/propositions'));
    expect(await screen.findByText('Déjà gardé', {}, attente)).toBeVisible();
    await act(() => router.navigate('/extensions/tst/decks/proposition/RG'));
    expect(
      await screen.findByText(/Ce deck est déjà dans tes decks gardés/, {}, attente),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Garder ce deck' })).not.toBeInTheDocument();
    expect(services.decksStore.getState().decks).toHaveLength(1);
  });

  it('offre sur téléphone un raccourci vers les decks à côté du contenu d’un lot', async () => {
    // jsdom fait 1024 px de large (un ordinateur) : on simule un téléphone.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const user = userEvent.setup();
      await setup('/extensions/tst/mes-cartes/lot-1');
      await user.click(await screen.findByRole('link', { name: /^Decks proposés/ }, attente));
      expect(await screen.findByRole('heading', { name: 'Decks proposés' })).toBeVisible();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('mène sur ordinateur aux decks depuis la colonne de droite d’un lot', async () => {
    const user = userEvent.setup();
    await setup('/extensions/tst/mes-cartes/lot-1');
    const colonne = await screen.findByRole('complementary', { name: 'Résumé du lot' });
    await user.click(
      await within(colonne).findByRole('link', { name: 'Voir les decks proposés' }, attente),
    );
    expect(await screen.findByRole('heading', { name: 'Decks proposés' })).toBeVisible();
  });

  it('montre un deck expliqué, échange une carte puis garde le deck', async () => {
    const user = userEvent.setup();
    const { services, router } = await setup('/extensions/tst/decks/proposition/RG');
    expect(
      await screen.findByRole('heading', { level: 2, name: /^Rouge-vert / }, attente),
    ).toBeVisible();
    expect(screen.getByText('Suggestion indicative, à adapter à ton jeu.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Les 23 cartes' })).toBeVisible();
    const terrains = screen.getByRole('heading', { name: 'Terrains à ajouter' }).nextElementSibling;
    expect(terrains?.textContent).toMatch(/\d+ Montagnes/);
    expect(terrains?.textContent).toMatch(/\d+ Forêts/);
    expect(screen.getByText(/3 terrains au tour 3 \(calcul exact\)/)).toBeVisible();

    // Comment jouer ce deck : le bouton mène à la section, qui donne plan, main et cartes clés.
    const defiler = vi.fn();
    Element.prototype.scrollIntoView = defiler;
    await user.click(screen.getByRole('button', { name: 'Comment jouer ce deck' }));
    expect(defiler).toHaveBeenCalled();
    const jouer = screen.getByRole('region', { name: 'Comment jouer ce deck' });
    expect(jouer).toHaveTextContent(/Avec 17 terrains sur 40 cartes/);
    expect(jouer).toHaveTextContent('Les cartes clés');

    // Échange : la carte de la réserve entre dans le deck.
    await user.click(premier(screen.getAllByRole('button', { name: /: détail et échange$/ })));
    expect(screen.getByRole('dialog')).toBeVisible();
    const option = premier(screen.getAllByRole('button', { name: /^Prendre / }));
    const choix = option.getAttribute('aria-label')?.replace('Prendre ', '') ?? '';
    await user.click(option);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Tu as modifié cette proposition/)).toBeVisible();
    expect(screen.getByRole('button', { name: new RegExp(`^${choix}, `) })).toBeVisible();

    // Garder : le deck est rangé et s'ouvre à sa propre adresse.
    await user.click(screen.getByRole('button', { name: 'Garder ce deck' }));
    expect(await screen.findByRole('heading', { name: 'Ce deck' })).toBeVisible();
    const decks = services.decksStore.getState().decks;
    expect(decks).toHaveLength(1);
    expect(router.state.location.pathname).toBe(`/extensions/tst/decks/${decks[0]?.id ?? ''}`);
    // Le deck gardé a remplacé la proposition dans l'historique.
    expect(router.state.historyAction).toBe('REPLACE');
    expect(decks[0]?.cards.some((c) => cards.find((k) => k.id === c.cardId)?.name === choix)).toBe(
      true,
    );
  });

  it('constitue un deck gardé en cochant ses cartes, terrains compris', async () => {
    const user = userEvent.setup();
    const { services } = await setup('/extensions/tst/decks');
    // Un deck de 22 cartes différentes, et la première en deux exemplaires.
    const [premiere] = pool;
    const deck = await services.decksStore.getState().create({
      set: 'tst',
      name: 'Mon deck',
      poolIds: ['lot-1'],
      cards: pool
        .slice(0, 22)
        .map(({ card }) => ({ cardId: card.id, qty: card.id === premiere?.card.id ? 2 : 1 })),
    });
    await user.click(await screen.findByRole('link', { name: 'Mon deck' }));
    await user.click(
      await screen.findByRole('link', { name: 'Constituer ce deck avec mes cartes' }, attente),
    );
    expect(
      await screen.findByRole('heading', { name: 'Constituer le deck' }, attente),
    ).toBeVisible();
    expect(screen.getByText(/cartes mises de côté/)).toHaveTextContent('0 / 40');

    // Deux exemplaires : deux cases, la 2ᵉ coche aussi la 1ʳᵉ.
    const nom = premiere ? premiere.card.name : '';
    await user.click(screen.getByRole('checkbox', { name: `${nom}, exemplaire 2 sur 2` }));
    expect(await screen.findByText(/cartes mises de côté/)).toHaveTextContent('2 / 40');
    expect(screen.getByRole('checkbox', { name: `${nom}, exemplaire 1 sur 2` })).toBeChecked();

    // Un seul exemplaire : toucher n'importe où sur la ligne coche la carte.
    const deuxieme = pool[1]?.card.name ?? '';
    const ligne = screen
      .getByRole('checkbox', { name: `${deuxieme} mise de côté` })
      .closest('label');
    if (!ligne) throw new Error('ligne introuvable');
    await user.click(ligne);
    expect(await screen.findByText(/cartes mises de côté/)).toHaveTextContent('3 / 40');

    // Terrains de base : une case par couleur, qui compte tous ses terrains.
    const terrains = screen.getByRole('region', { name: 'Terrains de base' });
    const [premierTerrain] = within(terrains).getAllByRole('checkbox');
    if (!premierTerrain) throw new Error('aucun terrain');
    await user.click(premierTerrain);
    await vi.waitFor(() => {
      expect(services.decksStore.getState().decks[0]?.gatheredBasics).toHaveLength(1);
    });

    // Masquer ce qui est fait : la carte cochée disparaît de la liste.
    await user.click(
      screen.getByRole('checkbox', { name: /Masquer les cartes déjà mises de côté/ }),
    );
    expect(
      screen.queryByRole('checkbox', { name: `${nom}, exemplaire 1 sur 2` }),
    ).not.toBeInTheDocument();

    // Tout décocher, après confirmation.
    await user.click(screen.getByRole('button', { name: 'Tout décocher' }));
    await user.click(screen.getByRole('button', { name: 'Oui, tout décocher' }));
    expect(await screen.findByText(/cartes mises de côté/)).toHaveTextContent('0 / 40');
    expect(services.decksStore.getState().decks.find((d) => d.id === deck.id)?.gathered).toEqual(
      [],
    );
  });

  it('dit quand le deck à constituer n’existe pas', async () => {
    await setup('/extensions/tst/decks/inconnu/constituer');
    expect(await screen.findByRole('heading', { name: 'Deck introuvable' })).toBeVisible();
  });

  it('renomme, échange, copie et supprime un deck gardé', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { services, router } = await setup('/extensions/tst/decks');
    const deck = await services.decksStore.getState().create({
      set: 'tst',
      name: 'Mon deck',
      poolIds: ['lot-1'],
      cards: pool.slice(0, 23).map(({ card }) => ({ cardId: card.id, qty: 1 })),
    });
    await user.click(await screen.findByRole('link', { name: 'Mon deck' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Mon deck' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Renommer' }));
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await user.click(screen.getByRole('button', { name: 'Renommer' }));
    await user.type(screen.getByLabelText('Nom du deck'), '{Escape}');
    expect(screen.queryByLabelText('Nom du deck')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Renommer' }));
    const champ = screen.getByLabelText('Nom du deck');
    await user.clear(champ);
    await user.type(champ, 'Braise et sève');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Braise et sève' })).toBeVisible();

    await user.click(premier(screen.getAllByRole('button', { name: /: détail et échange$/ })));
    await user.click(premier(screen.getAllByRole('button', { name: /^Prendre / })));
    const avant = deck.cards.map((c) => c.cardId).sort();
    const apres = () =>
      (services.decksStore.getState().decks[0]?.cards ?? []).map((c) => c.cardId).sort();
    await vi.waitFor(() => {
      expect(apres()).not.toEqual(avant);
    });

    await user.click(screen.getByRole('button', { name: 'Copier la liste' }));
    expect(await screen.findByText('Liste copiée.')).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^1 /));

    await user.click(screen.getByRole('button', { name: 'Supprimer ce deck' }));
    await user.click(screen.getByRole('button', { name: 'Oui, supprimer' }));
    await vi.waitFor(() => {
      expect(router.state.location.pathname).toBe('/extensions/tst/decks');
    });
    expect(services.decksStore.getState().decks).toEqual([]);
  });

  describe('onglet « Decks » d’une extension', () => {
    const avecDeuxDecks = async () => {
      const rendu = await setup('/extensions/tst/decks');
      const create = rendu.services.decksStore.getState().create;
      await create({
        set: 'tst',
        name: 'Braise et sève',
        poolIds: ['lot-1'],
        cards: pool.slice(0, 23).map(({ card }) => ({ cardId: card.id, qty: 1 })),
      });
      const tempo = await create({
        set: 'tst',
        name: 'Tempo',
        poolIds: ['lot-1'],
        cards: pool.slice(3, 20).map(({ card }) => ({ cardId: card.id, qty: 1 })),
      });
      await rendu.services.decksStore
        .getState()
        .toggleGathered(tempo.id, tempo.cards[0]?.cardId ?? '', 1);
      return { ...rendu, user: userEvent.setup() };
    };

    it('montre chaque deck gardé en ligne : couleurs, cartes, date, courbe, chevron, poubelle', async () => {
      await avecDeuxDecks();
      const lien = await screen.findByRole('link', { name: 'Braise et sève' });
      expect(lien).toHaveAttribute('href', expect.stringMatching(/^\/extensions\/tst\/decks\/./));
      const ligne = lien.closest('li');
      if (!ligne) throw new Error('ligne absente');
      expect(ligne).toHaveClass('ligne');
      expect(
        await within(ligne).findByText(/^23 cartes hors terrains de base · gardé le 11\/12\/2026$/),
      ).toBeVisible();
      // Ses couleurs, dites aux lecteurs d'écran, et sa courbe de mana en petit.
      const couleurs = ligne.querySelector('.all-decks__couleurs');
      expect(couleurs?.querySelectorAll('.all-decks__pastille').length).toBeGreaterThan(0);
      expect(couleurs?.querySelector('.visually-hidden')).toHaveTextContent(
        /^(blanc|bleu|noir|rouge|vert)(, (blanc|bleu|noir|rouge|vert))*$/,
      );
      const courbe = within(ligne).getByRole('img', { name: /^Courbe de mana : / });
      expect(courbe).toHaveClass('mana-curve', 'mana-curve--mini');
      expect(courbe.querySelectorAll('rect')).toHaveLength(7);
      expect(ligne.querySelector('.ligne__chevron')).not.toBeNull();
      const poubelle = within(ligne).getByRole('button', {
        name: 'Supprimer le deck « Braise et sève »',
      });
      expect(poubelle).toHaveAttribute('title', 'Supprimer le deck');
      expect(ligne.lastElementChild).toBe(poubelle);
      expect(lien).not.toContainElement(poubelle);
    });

    it('mène aux decks proposés par un bouton à la taille de son texte', async () => {
      await avecDeuxDecks();
      const bouton = await screen.findByRole('link', { name: /^Voir les decks proposés/ });
      expect(bouton).toHaveAttribute('href', '/extensions/tst/decks/propositions');
      expect(bouton).toHaveClass('button-like');
      // Il dit avec combien de cartes les trois decks sont construits.
      const total = pool.reduce((somme, { qty }) => somme + qty, 0);
      expect(bouton).toHaveTextContent(`trois decks de 40 cartes avec tes ${String(total)} cartes`);
    });

    it('supprime un deck sans l’ouvrir, puis « Annuler » le remet exactement', async () => {
      const { user, services, router } = await avecDeuxDecks();
      const decks = () => services.decksStore.getState().decks;
      await screen.findByRole('link', { name: 'Tempo' });
      const avant = structuredClone(decks());
      expect(avant.find((d) => d.name === 'Tempo')?.gathered).toHaveLength(1);

      await user.click(screen.getByRole('button', { name: 'Supprimer le deck « Tempo »' }));
      expect(router.state.location.pathname).toBe('/extensions/tst/decks');
      expect(screen.queryByRole('link', { name: 'Tempo' })).not.toBeInTheDocument();
      expect(decks().map((d) => d.name)).toEqual(['Braise et sève']);
      // Pas de nombre de cartes pour un deck : son nom suffit.
      expect(screen.getByRole('status')).toHaveTextContent(/^Deck « Tempo » supprimé\s*Annuler/);
      expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();

      await user.keyboard('{Enter}');
      // Identifiant, nom, lots d'origine, cartes, cartes déjà mises de côté, dates : tout y est.
      expect(decks()).toEqual(avant);
      expect(await screen.findByRole('link', { name: 'Tempo' })).toHaveFocus();
      expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    });

    it('garde « Annuler » à l’écran quand le dernier deck gardé est supprimé', async () => {
      const { user, services } = await avecDeuxDecks();
      await screen.findByRole('link', { name: 'Tempo' });
      const avant = structuredClone(services.decksStore.getState().decks);
      await user.click(screen.getByRole('button', { name: 'Supprimer le deck « Tempo »' }));
      // Une seconde plus tard (ce n'est pas un double clic), le second deck.
      const retablir = avancerHorloge(1000);
      await user.click(
        screen.getByRole('button', { name: 'Supprimer le deck « Braise et sève »' }),
      );
      retablir();
      expect(services.decksStore.getState().decks).toEqual([]);
      expect(screen.getByRole('status')).toHaveTextContent(/^2 decks supprimés\s*Annuler/);
      // « Annuler » remet les deux decks, pas seulement le dernier.
      await user.click(screen.getByRole('button', { name: 'Annuler' }));
      expect(await screen.findByRole('link', { name: 'Braise et sève' })).toBeVisible();
      expect(screen.getByRole('link', { name: 'Tempo' })).toHaveFocus();
      expect(services.decksStore.getState().decks).toEqual(avant);
    });
  });

  it('refait la proposition avec les cartes fraîches quand elles remplacent celles de l’appareil', async () => {
    // Un lot à part (son identifiant fait la graine) : ses decks ne sont calculés qu'ici.
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 22, 10) },
      ids: sequentialIds('renouvele'),
    });
    const lot = await pools.create({ set: 'tst', name: 'Avant-première' });
    for (const { card, qty } of pool) await pools.add(lot.id, card.id, qty);
    // Sur l'appareil, les mêmes cartes sous d'autres noms ; le réseau répond quand on le dit.
    const anciennes = cards.map((card) => ({ ...card, name: `Vieille ${card.name}` }));
    let arriver: (result: LoadSetCardsResult) => void = () => undefined;
    const services = makeServices({
      collectionStore: createCollectionStore(pools),
      cardsStore: createCardsStore((_code, options) => {
        options?.onDeviceCards?.({ cards: anciennes, fetchedAt: new Date(2026, 11, 1) });
        return new Promise((resolve) => {
          arriver = resolve;
        });
      }),
      setsStore: createSetsStore(() =>
        Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
      ),
    });
    renderRoute('/extensions/tst/decks/proposition/RG', services);
    const tuiles = () =>
      screen
        .queryAllByRole('button', { name: /: détail et échange$/ })
        .map((tuile) => tuile.getAttribute('aria-label') ?? '');
    await screen.findAllByRole('button', { name: /: détail et échange$/ }, attente);
    const avant = tuiles();
    expect(avant.every((nom) => nom.startsWith('Vieille '))).toBe(true);

    // Les cartes fraîches arrivent : le deck reste à l'écran le temps d'être refait.
    act(() => {
      arriver({ cards, fetchedAt: new Date(2026, 11, 22), source: 'network' });
    });
    expect(screen.queryByText('Calcul des decks en cours…')).not.toBeInTheDocument();
    expect(tuiles()).toHaveLength(avant.length);
    await waitFor(() => {
      expect(tuiles().some((nom) => nom.startsWith('Vieille '))).toBe(false);
    }, attente);
    // Le même deck, avec les cartes fraîches.
    expect(tuiles()).toEqual(avant.map((nom) => nom.replace('Vieille ', '')));
    expect(screen.queryByText('Calcul des decks en cours…')).not.toBeInTheDocument();
    // Deux calculs de suite : de la marge au-delà des deux attentes.
  }, 15_000);

  it('dit quand une proposition ou un deck n’existe pas', async () => {
    await setup('/extensions/tst/decks/proposition/WUBRG');
    expect(await screen.findByText('Proposition introuvable', {}, attente)).toBeVisible();
  });

  it('ne calcule pas sans fin une proposition quand il ne reste aucune carte', async () => {
    await setup('/extensions/tst/decks/proposition/RG', false);
    expect(await screen.findByText('Proposition introuvable', {}, attente)).toBeVisible();
    expect(screen.queryByText('Calcul des decks en cours…')).not.toBeInTheDocument();
  });

  it('dit qu’une extension n’est pas proposée à l’adresse d’une de ses propositions, sans attendre', async () => {
    // Adresse tapée à la main : l'écran d'une proposition est hors du cadre de l'extension.
    const cardsStore = createCardsStore(() => Promise.reject(new UnavailableSetError('plst')));
    renderRoute('/extensions/plst/decks/proposition/p1', makeServices({ cardsStore }));

    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent(
      '« The List » n’est pas proposée dans Compagnon Cards : cette extension compte trop de cartes pour être chargée ici.',
    );
    expect(
      within(alerte).getByRole('link', { name: 'Voir les extensions proposées' }),
    ).toBeVisible();
    expect(screen.queryByText('Chargement…')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
  });

  it('propose de réessayer quand les cartes d’une proposition ou d’un deck gardé ne se chargent pas', async () => {
    let enPanne = true;
    const charger = vi.fn(() =>
      enPanne
        ? Promise.reject(new Error('hors ligne'))
        : Promise.resolve<LoadSetCardsResult>({ cards, fetchedAt: new Date(), source: 'network' }),
    );
    const services = makeServices({ cardsStore: createCardsStore(charger) });
    const deck = await services.decksStore.getState().create({
      set: 'tst',
      name: 'Deck en panne',
      poolIds: [],
      cards: cards.slice(0, 23).map((card) => ({ cardId: card.id, qty: 1 })),
    });
    const { router } = renderRoute('/extensions/tst/decks/proposition/WU', services);

    // La proposition : un message et « Réessayer », pas une attente sans fin.
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible();
    expect(screen.queryByText('Chargement…')).not.toBeInTheDocument();

    // Le deck gardé : son nom, le retour à ses decks, le même message.
    await act(() => router.navigate(`/extensions/tst/decks/${deck.id}`));
    expect(await screen.findByRole('heading', { name: 'Deck en panne' })).toBeVisible();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.getByRole('link', { name: '← Mes decks gardés' })).toBeVisible();

    // L'écran « constituer » : le retour au deck, puis les cartes dès qu'elles se chargent.
    await act(() => router.navigate(`/extensions/tst/decks/${deck.id}/constituer`));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('link', { name: '← Deck en panne' })).toBeVisible();
    enPanne = false;
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: /Constituer/ }, attente)).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('dit quand un deck gardé n’existe pas', async () => {
    await setup('/extensions/tst/decks/inconnu');
    await screen.findByRole('heading', { name: 'Deck introuvable' });
    expect(screen.getByRole('link', { name: '← Mes decks gardés' })).toHaveAttribute(
      'href',
      '/extensions/tst/decks',
    );
  });
});
