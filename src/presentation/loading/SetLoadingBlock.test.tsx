import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetCardsProgress } from '../../application/cards/load-set-cards';
import { createPoolUseCases } from '../../application/collection/pools';
import type { SealedUseCases } from '../../application/boosters/sealed';
import { makeCard, makeSet } from '../../test/fixtures';
import { fakeProgress, fakeStage, WAITING_STAGE } from '../../test/manual-catalog';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeServices, never, renderRoute } from '../../test/render-app';
import { ServicesProvider, type AppServices } from '../app/services';
import { createCardsStore } from '../cards/cards-store';
import { createCollectionStore } from '../collection/collection-store';
import { KeepOffline } from '../offline/KeepOffline';
import { createSetsStore } from '../sets/sets-store';
import { SetLoadingBlock, SetStoppedBar } from './SetLoadingBlock';

/*
 * La même barre sur les écrans où l'attente bloque (maquette v21, planche E) : la tuile du
 * scellé simulé, les decks proposés, un lot et « Garder hors ligne ». L'avancement est noté à
 * la main dans le magasin des cartes, comme le fait la racine de composition ; l'horloge est
 * simulée.
 */

const EN_COURS: SetCardsProgress = { state: 'running', ...fakeProgress(fakeStage(175, 409, 1, 3)) };
const SANS_REPONSE: SetCardsProgress = { state: 'running', ...fakeProgress() };
const ARRETE: SetCardsProgress = {
  state: 'stopped',
  ...fakeProgress(fakeStage(350, 464, 2, 3), WAITING_STAGE),
};

const attendre = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** Des services dont les cartes ne finissent jamais de charger, et l'extension « tst ». */
function services(overrides: Partial<AppServices> = {}) {
  const cardsStore = createCardsStore(never);
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  const tous = makeServices({ cardsStore, setsStore, ...overrides });
  const noter = (progress: SetCardsProgress) => {
    act(() => {
      tous.cardsStore.getState().noteDownload('tst', progress);
    });
  };
  return { tous, noter };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('SetLoadingBlock', () => {
  const bloc = (props: Partial<Parameters<typeof SetLoadingBlock>[0]> = {}) => {
    const { tous, noter } = services();
    render(
      <ServicesProvider services={tous}>
        <SetLoadingBlock
          setCode="tst"
          setName="Terres de Test"
          active
          idle={<p>Texte habituel</p>}
          seed="graine"
          {...props}
        />
      </ServicesProvider>,
    );
    return { noter };
  };

  it('aucun téléchargement (cartes sur l’appareil) : le texte habituel de l’écran, jamais de barre', async () => {
    bloc();
    await attendre(10_000);
    expect(screen.getByText('Texte habituel')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('un téléchargement : la barre à 0,4 s, « Le savais-tu ? » à 3 s', async () => {
    const { noter } = bloc();
    noter(EN_COURS);
    await attendre(399);
    expect(screen.getByText('Texte habituel')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
    await attendre(1);
    expect(screen.queryByText('Texte habituel')).toBeNull();
    expect(screen.getByRole('progressbar')).toHaveAccessibleName(
      'Chargement des cartes de Terres de Test',
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Étape 1 sur 2, cartes en anglais : 175 reçues sur 409',
    );
    expect(screen.getByText('Étape 1/2')).toBeVisible();
    // L'annonce : la zone d'abord vide, remplie un instant après.
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await attendre(100);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement des cartes en cours.');
    expect(screen.queryByText('Le savais-tu ?')).toBeNull();
    await attendre(2499);
    expect(screen.queryByText('Le savais-tu ?')).toBeNull();
    await attendre(1);
    expect(screen.getByText('Le savais-tu ?')).toBeVisible();
  });

  it('sans réponse encore : une barre sans valeur, « Chargement des cartes… »', async () => {
    const { noter } = bloc();
    noter(SANS_REPONSE);
    await attendre(400);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
  });

  it('l’écran n’attend plus : plus rien', async () => {
    const { noter } = bloc({ active: false, idle: null });
    noter(EN_COURS);
    await attendre(5000);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('en panneau, avec un titre, une explication et une précision ; sans « Le savais-tu ? » si on n’en veut pas', async () => {
    const { noter } = bloc({
      tip: false,
      panel: { title: 'Préparation de tes decks', text: 'Il faut toutes les cartes.' },
      children: <p>Une précision.</p>,
    });
    noter(EN_COURS);
    await attendre(5000);
    expect(screen.getByRole('heading', { name: 'Préparation de tes decks' })).toBeVisible();
    expect(screen.getByText('Il faut toutes les cartes.')).toBeVisible();
    expect(screen.getByText('Une précision.')).toBeVisible();
    expect(screen.getByRole('progressbar')).toBeVisible();
    expect(screen.queryByText('Le savais-tu ?')).toBeNull();
  });

  it('SetStoppedBar : la barre figée d’un arrêt, et rien sans arrêt', () => {
    const { tous, noter } = services();
    render(
      <ServicesProvider services={tous}>
        <SetStoppedBar setCode="tst" setName="Terres de Test" />
      </ServicesProvider>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    noter(EN_COURS);
    expect(screen.queryByRole('progressbar')).toBeNull();
    noter(ARRETE);
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Chargement arrêté : 350 cartes reçues sur 464',
    );
    expect(document.querySelector('.chargement__piste--stopped')).not.toBeNull();
  });
});

describe('scellé simulé : l’attente sur la tuile', () => {
  function tuile(start: SealedUseCases['start']) {
    const { tous, noter } = services({
      sealed: {
        hasProfile: () => true,
        sourceOf: () => undefined,
        start,
        replay: never,
      },
    });
    renderRoute('/extensions/tst/mes-cartes', tous);
    return { noter };
  }
  const bouton = () => screen.getByRole('button', { name: /Scellé simulé/ });

  it('la barre du téléchargement paraît dans la tuile, puis « Le savais-tu ? »', async () => {
    const { noter } = tuile(never);
    await attendre();
    fireEvent.click(bouton());
    await attendre();
    expect(bouton()).toHaveTextContent('Ouverture des boosters…');
    noter(EN_COURS);
    await attendre(400);
    const zone = bouton().closest<HTMLElement>('.nouveau-lot__tuile');
    if (!zone) throw new Error('tuile du scellé introuvable');
    expect(within(zone).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '21');
    expect(within(zone).getByText('Étape 1/2')).toBeVisible();
    await attendre(2600);
    expect(within(zone).getByText('Le savais-tu ?')).toBeVisible();
  });

  it('cartes déjà sur l’appareil : pas de barre', async () => {
    tuile(never);
    await attendre();
    fireEvent.click(bouton());
    await attendre(5000);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('arrêt en route : la barre figée, le message, « Réessayer », et aucun lot créé', async () => {
    let refuser: (raison: unknown) => void = () => undefined;
    const start = vi.fn<SealedUseCases['start']>(
      () =>
        new Promise((_, reject) => {
          refuser = reject;
        }),
    );
    const { noter } = tuile(start);
    await attendre();
    fireEvent.click(bouton());
    await attendre(500);
    noter(EN_COURS);
    noter(ARRETE);
    await act(async () => {
      refuser(new Error('Scryfall demande de ralentir'));
      await vi.advanceTimersByTimeAsync(0);
    });
    const zone = bouton().closest<HTMLElement>('.nouveau-lot__tuile');
    if (!zone) throw new Error('tuile du scellé introuvable');
    expect(within(zone).getByRole('alert')).toHaveTextContent('Impossible d’ouvrir les boosters');
    expect(within(zone).getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Chargement arrêté : 350 cartes reçues sur 464',
    );
    expect(screen.queryByText('Le savais-tu ?')).toBeNull();
    expect(screen.queryByRole('link', { name: /Scellé/ })).toBeNull();
    // Aucun nouvel essai tout seul ; « Réessayer » relance.
    await attendre(120_000);
    expect(start).toHaveBeenCalledTimes(1);
    fireEvent.click(within(zone).getByRole('button', { name: 'Réessayer' }));
    await attendre();
    expect(start).toHaveBeenCalledTimes(2);
    expect(within(zone).queryByRole('alert')).toBeNull();
  });
});

describe('decks proposés : l’attente bloque', () => {
  it('sans téléchargement : « Chargement… » ; avec : le panneau, la barre et « Le savais-tu ? »', async () => {
    const { tous, noter } = services();
    renderRoute('/extensions/tst/decks/propositions', tous);
    await attendre(600);
    expect(screen.getByText('Chargement…')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();

    noter(EN_COURS);
    await attendre(400);
    expect(screen.queryByText('Chargement…')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Préparation de tes decks' })).toBeVisible();
    expect(
      screen.getByText(
        'L’appli a besoin de toutes les cartes de l’extension pour proposer trois decks.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAccessibleName(
      'Chargement des cartes de Terres de Test',
    );
    await attendre(2600);
    expect(screen.getByText('Le savais-tu ?')).toBeVisible();
  });
});

describe('un lot dont les cartes arrivent encore', () => {
  it('la barre, et combien de ses cartes sont déjà là', async () => {
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 24, 10) },
      ids: sequentialIds(),
    });
    const lot = await pools.create({ name: 'Lot importé', set: 'tst' });
    await pools.add(lot.id, 'tst-en-1', 3);
    await pools.add(lot.id, 'tst-en-9', 2);
    const { tous, noter } = services({ collectionStore: createCollectionStore(pools) });
    renderRoute(`/extensions/tst/mes-cartes/${lot.id}`, tous);
    await attendre(600);
    expect(screen.getByRole('heading', { name: 'Lot importé' })).toBeVisible();
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();

    noter(EN_COURS);
    await attendre(400);
    expect(screen.getByRole('progressbar')).toBeVisible();
    expect(screen.getByText('Les 5 cartes de ton lot arrivent.')).toBeVisible();

    // La première page est là : trois de ses cinq cartes y sont.
    act(() => {
      tous.cardsStore.setState((s) => ({
        bySet: {
          ...s.bySet,
          tst: {
            status: 'loading',
            cards: [makeCard({ id: 'tst-en-1' })],
            incomplete: true,
            fetchedAt: null,
            source: null,
            refreshing: false,
            errorMessage: null,
          },
        },
      }));
    });
    expect(screen.getByText('3 de tes 5 cartes sont déjà là, les autres arrivent.')).toBeVisible();
  });
});

describe('« Garder hors ligne » pendant que la liste des cartes se télécharge', () => {
  it('la même barre, et la précision sur les images', async () => {
    const { tous, noter } = services();
    render(
      <ServicesProvider services={tous}>
        <KeepOffline setCode="tst" cards={[makeCard()]} />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Garder hors ligne' }));
    await attendre(600);
    // Les cartes sont à jour sur l'appareil : seule la préparation des images s'affiche.
    expect(screen.getByText('Préparation du téléchargement…')).toBeVisible();
    expect(screen.queryByText(/Les images se téléchargeront/)).toBeNull();

    expect(screen.getAllByRole('progressbar')).toHaveLength(1);

    noter(EN_COURS);
    await attendre(400);
    expect(screen.getByRole('progressbar', { name: /Chargement des cartes de/ })).toHaveAttribute(
      'aria-valuenow',
      '21',
    );
    // Une seule barre : celle des cartes a pris la place de la préparation des images.
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.queryByText('Préparation du téléchargement…')).toBeNull();
    expect(
      screen.getByText('Les images se téléchargeront dès que la liste des cartes sera complète.'),
    ).toBeVisible();
    // Pas de « Le savais-tu ? » dans cette petite fenêtre.
    await attendre(5000);
    expect(screen.queryByText('Le savais-tu ?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeVisible();
  });
});
