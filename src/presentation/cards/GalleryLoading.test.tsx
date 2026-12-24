import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS_FORMAT, createLoadSetCards } from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import { makeCard, makeSet } from '../../test/fixtures';
import { fakeProgress, fakeStage, manualCatalog } from '../../test/manual-catalog';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { createCardsStore, type CardsStore } from './cards-store';

/*
 * La galerie pendant un premier chargement au fil des pages : la barre fine, la fenêtre au
 * centre, le relais de l'une à l'autre, la fin et les arrêts en route. Le vrai magasin et le
 * vrai cas d'usage ; le catalogue est mené à la main, l'horloge est simulée, les cartes sont
 * fictives.
 */

const maintenant = new Date('2026-12-24T09:00:00Z');
const clock = { now: () => maintenant };

const en = (n: number) =>
  makeCard({ id: `tst-en-${String(n)}`, collectorNumber: String(n), name: `Card ${String(n)}` });
const fr = (n: number) =>
  makeCard({
    id: `tst-fr-${String(n)}`,
    collectorNumber: String(n),
    lang: 'fr',
    name: `Card ${String(n)}`,
    printedName: `Carte ${String(n)}`,
    englishId: `tst-en-${String(n)}`,
  });

/** Trois pages anglaises de deux cartes, puis une page française. */
const EN_1 = fakeProgress(fakeStage(2, 6, 1, 3));
const EN_2 = fakeProgress(fakeStage(4, 6, 2, 3));
const EN_3 = fakeProgress(fakeStage(6, 6, 3, 3));
const FR_1 = fakeProgress(fakeStage(6, 6, 3, 3), fakeStage(2, 2, 1, 1));
const page1 = [en(1), en(2)];
const page2 = [...page1, en(3), en(4)];
const page3 = [...page2, en(5), en(6)];
const completes = [fr(1), fr(2), en(3), en(4), en(5), en(6)];

function appareil(initial: Record<string, CachedCards> = {}): CardStore {
  const entries = { ...initial };
  return {
    read: (code) => Promise.resolve(entries[code] ?? null),
    list: () => Promise.resolve([]),
    write: (code, entry) => {
      entries[code] = entry;
      return Promise.resolve();
    },
    readAll: () => Promise.resolve([]),
  };
}

/** Laisse passer les promesses en attente, puis `ms` millisecondes. */
const attendre = async (ms = 0) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** La galerie de « Terres de Test », branchée comme dans l'appli. */
async function galerie(initial: Record<string, CachedCards> = {}, store = appareil(initial)) {
  const reseau = manualCatalog();
  const charger = createLoadSetCards({
    catalog: reseau.catalog,
    store,
    clock,
    onDownloadProgress: (code, progress) => {
      cardsStore.getState().noteDownload(code, progress);
    },
  });
  const cardsStore: CardsStore = createCardsStore(charger);
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  const rendu = renderRoute('/extensions/tst', makeServices({ cardsStore, setsStore }));
  await attendre();
  return { ...rendu, ...reseau, cardsStore, charger };
}

const fenetre = () => screen.queryByRole('dialog', { name: 'Chargement de Terres de Test' });
/** La fenêtre, quand elle doit être là. */
const fenetreOuverte = () => screen.getByRole('dialog', { name: 'Chargement de Terres de Test' });
/** Un élément de la page, qui doit y être. */
function element(selecteur: string): HTMLElement {
  const trouve = document.querySelector<HTMLElement>(selecteur);
  if (!trouve) throw new Error(`« ${selecteur} » introuvable`);
  return trouve;
}
const barres = () => screen.queryAllByRole('progressbar');
const cartesAffichees = () =>
  [...document.querySelectorAll('.gallery__grid img')].map((img) => img.getAttribute('alt'));
const coupure = () => Object.assign(new Error('Scryfall demande de ralentir'), { status: 429 });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('galerie : premier chargement lent', () => {
  it('le texte, puis la barre à 0,4 s, puis la fenêtre à 1 s tant que l’écran est vide', async () => {
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(fakeProgress(), []);
    });
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
    expect(barres()).toHaveLength(0);
    expect(fenetre()).toBeNull();

    await attendre(400);
    expect(barres()).toHaveLength(1);
    expect(screen.getByRole('progressbar')).toHaveAccessibleName(
      'Chargement des cartes de Terres de Test',
    );
    expect(fenetre()).toBeNull();

    await attendre(600);
    const boite = fenetreOuverte();
    expect(boite).toBeVisible();
    // La barre est dans la fenêtre ; la barre fine lui laisse la place, la sienne reste vide.
    expect(barres()).toHaveLength(1);
    expect(within(boite).getByRole('progressbar')).toBeVisible();
    expect(within(boite).getByText('Chargement des cartes…')).toBeVisible();
    expect(within(boite).getByText('Le savais-tu ?')).toBeVisible();
    expect(document.querySelector('.chargement-fin__ligne')).toHaveAttribute('aria-hidden', 'true');
  });

  it('écran vide : la fenêtre ne se ferme pas, mais ne retient personne', async () => {
    const { fetches, router } = await galerie();
    act(() => {
      fetches[0]?.tell(fakeProgress(), []);
    });
    await attendre(1000);
    const boite = fenetreOuverte();
    expect(within(boite).queryByRole('button', { name: 'Fermer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fermer la fenêtre de chargement' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(fenetre()).toBeVisible();
    expect(boite).toHaveAttribute('aria-modal', 'false');
    // Les onglets, le retour et le menu de l'appli répondent : on quitte l'écran d'un toucher.
    // Le retour du bandeau et l'onglet du menu de l'appli.
    expect(screen.getAllByRole('link', { name: /Extensions/ }).length).toBeGreaterThanOrEqual(2);
    const onglets = element('.extension-onglets');
    fireEvent.click(within(onglets).getByRole('link', { name: 'Decks' }));
    await attendre();
    expect(router.state.location.pathname).toBe('/extensions/tst/decks');
    expect(fenetre()).toBeNull();
  });

  it('première page : les cartes derrière, la croix, puis la barre fine prend le relais', async () => {
    const { fetches } = await galerie();
    await attendre(1000);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    const boite = fenetreOuverte();
    expect(boite).toBeVisible();
    expect(cartesAffichees()).toEqual(['Card 1', 'Card 2']);
    expect(within(boite).getByText('Étape 1/2')).toBeVisible();
    expect(within(boite).getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Étape 1 sur 2, cartes en anglais : 2 reçues sur 6',
    );
    expect(boite.querySelectorAll('.petite-carte--recue')).toHaveLength(1);
    expect(boite.querySelectorAll('.petite-carte')).toHaveLength(3);
    // Le compteur dit que la liste n'est pas complète.
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    expect(screen.getByText('2 cartes')).toBeVisible();

    fireEvent.click(within(boite).getByRole('button', { name: 'Fermer' }));
    expect(fenetre()).toBeNull();
    // La barre fine : la même ligne, la même barre, sous les onglets.
    const fine = element('.chargement-fin');
    expect(within(fine).getByText('Étape 1/2')).toBeVisible();
    expect(within(fine).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '17');
    expect(screen.getByRole('link', { name: 'Galerie' })).toHaveFocus();

    // La suite arrive toute seule, la fenêtre ne revient pas.
    act(() => {
      fetches[0]?.tell(EN_2, page2);
    });
    await attendre(5000);
    expect(fenetre()).toBeNull();
    expect(cartesAffichees()).toHaveLength(4);
    expect(within(fine).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
  });

  it('dernière page reçue, les cartes pas encore rangées sur l’appareil : la barre est pleine, elle ne repart pas de zéro', async () => {
    // L'appareil met du temps à écrire : la liste est reçue, pas encore « prête ».
    const ecritures: (() => void)[] = [];
    const lent: CardStore = {
      ...appareil(),
      write: () =>
        new Promise<void>((resolve) => {
          ecritures.push(resolve);
        }),
    };
    const { fetches, cardsStore } = await galerie({}, lent);
    act(() => {
      fetches[0]?.tell(EN_3, page3);
    });
    await attendre(1500);
    fireEvent.keyDown(document, { key: 'Escape' });
    act(() => {
      fetches[0]?.tell(FR_1, completes);
    });
    expect(element('.chargement-fin__ligne')).toHaveTextContent(
      'En français : 2 cartes reçues sur 2',
    );

    await act(async () => {
      fetches[0]?.finish(completes);
      await vi.advanceTimersByTimeAsync(0);
    });
    // Entre la dernière réponse et la fin de l'écriture : ni « Chargement des cartes… », ni un
    // trait qui va et vient.
    expect(cardsStore.getState().bySet.tst?.status).toBe('loading');
    expect(element('.chargement-fin__ligne')).toHaveTextContent('✓ Toutes les cartes sont là');
    expect(element('.chargement-fin__ligne')).not.toHaveTextContent('Chargement des cartes');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(document.querySelector('.chargement__trait')).toBeNull();

    await act(async () => {
      for (const finir of ecritures) finir();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(cardsStore.getState().bySet.tst?.status).toBe('ready');
    expect(element('.chargement-fin__ligne')).toHaveTextContent('✓ Toutes les cartes sont là');
  });

  it('la carte française prend la place de sa jumelle dans la même tuile, sans la retirer de l’écran', async () => {
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_3, page3);
    });
    const tuiles = () => [...document.querySelectorAll('.gallery__grid > li')];
    const avant = tuiles();
    expect(cartesAffichees().slice(0, 2)).toEqual(['Card 1', 'Card 2']);
    // Le focus est sur la première carte quand sa version française arrive.
    const lien = avant[0]?.querySelector('a');
    lien?.focus();

    act(() => {
      fetches[0]?.tell(FR_1, completes);
    });
    expect(cartesAffichees().slice(0, 2)).toEqual(['Carte 1', 'Carte 2']);
    // Les mêmes éléments de la page : rien n'a été retiré puis remis (l'animation d'arrivée ne
    // rejoue pas), et le focus est resté sur la carte.
    const apres = tuiles();
    expect(apres).toHaveLength(6);
    apres.forEach((tuile, rang) => {
      expect(tuile).toBe(avant[rang]);
    });
    expect(document.activeElement).toBe(lien);
  });

  it('cartes bonus arrivées les premières : celles de l’extension se rangent à la suite, puis l’ordre définitif', async () => {
    // Le code du bonus (« abc ») passe avant celui de l'extension (« tst ») : Scryfall envoie
    // ses cartes d'abord.
    const bonus = (n: number) =>
      makeCard({
        id: `abc-en-${String(n)}`,
        set: 'abc',
        collectorNumber: String(n),
        name: `Bonus ${String(n)}`,
      });
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(fakeProgress(fakeStage(2, 4, 1, 2)), [bonus(1), bonus(2)]);
    });
    expect(cartesAffichees()).toEqual(['Bonus 1', 'Bonus 2']);
    const premiere = document.querySelector('.gallery__grid > li');

    // Le catalogue range déjà l'extension devant ; à l'écran, les cartes montrées ne sont pas
    // poussées vers le bas par celles qui arrivent.
    const toutes = [en(1), en(2), bonus(1), bonus(2)];
    act(() => {
      fetches[0]?.tell(fakeProgress(fakeStage(4, 4, 2, 2)), toutes);
    });
    expect(cartesAffichees()).toEqual(['Bonus 1', 'Bonus 2', 'Card 1', 'Card 2']);
    expect(document.querySelector('.gallery__grid > li')).toBe(premiere);

    // La liste complète : l'extension d'abord, comme toujours.
    await act(async () => {
      fetches[0]?.finish(toutes);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(cartesAffichees()).toEqual(['Card 1', 'Card 2', 'Bonus 1', 'Bonus 2']);
  });

  it('un clic en dehors ferme la fenêtre sans ouvrir la carte touchée', async () => {
    const { fetches, router } = await galerie();
    await attendre(1000);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    const voile = screen.getByRole('button', { name: 'Fermer la fenêtre de chargement' });
    // Le voile ne se prend pas au clavier (la croix et Échap sont là), et ne cache rien.
    expect(voile).toHaveAttribute('tabindex', '-1');
    fireEvent.click(voile);
    expect(fenetre()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fermer la fenêtre de chargement' })).toBeNull();
    expect(router.state.location.pathname).toBe('/extensions/tst');
    expect(cartesAffichees()).toHaveLength(2);
  });

  it('Échap ferme la fenêtre dès que des cartes sont là', async () => {
    const { fetches } = await galerie();
    await attendre(1000);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(1);
  });

  it('à la fin : la fenêtre se ferme seule, la barre pleine 0,9 s, puis sa place reste', async () => {
    const { fetches } = await galerie();
    await attendre(1000);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.tell(EN_2, page2);
      fetches[0]?.tell(EN_3, page3);
    });
    // Étape 2 : toutes les cartes sont là, mais la liste n'est pas encore la définitive.
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    expect(screen.getByText('6 cartes')).toBeVisible();
    expect(screen.queryByText('6 cartes sur 6')).toBeNull();
    expect(within(fenetreOuverte()).getByText('Étape 2/2')).toBeVisible();
    act(() => {
      fetches[0]?.tell(FR_1, completes);
      fetches[0]?.finish(completes);
    });
    await attendre(600);
    expect(fenetre()).toBeNull();
    expect(screen.getByText('✓ Toutes les cartes sont là')).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByRole('status')).toHaveTextContent('Chargement terminé.');
    expect(cartesAffichees()).toEqual([
      'Carte 1',
      'Carte 2',
      'Card 3',
      'Card 4',
      'Card 5',
      'Card 6',
    ]);

    await attendre(900 + 400);
    expect(barres()).toHaveLength(0);
    expect(screen.queryByText('✓ Toutes les cartes sont là')).toBeNull();
    // La place de la barre reste : la grille ne remonte pas.
    expect(document.querySelector('.chargement-fin--gone .chargement-fin__barre')).not.toBeNull();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
  });
});

describe('galerie : quand rien ne doit clignoter', () => {
  it('bon réseau : les cartes avant 1 s, jamais de fenêtre, seulement la barre fine', async () => {
    const { fetches } = await galerie();
    await attendre(300);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    await attendre(5000);
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(1);
    expect(cartesAffichees()).toHaveLength(2);
  });

  it('tout arrive avant 0,4 s : ni barre, ni fenêtre, ni place vide', async () => {
    const { fetches } = await galerie();
    await attendre(200);
    act(() => {
      fetches[0]?.finish(completes);
    });
    await attendre(5000);
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(0);
    expect(document.querySelector('.chargement-fin')).toBeNull();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
  });

  it('cartes déjà sur l’appareil : aucune barre, aucune requête', async () => {
    const { fetches } = await galerie({
      tst: { cards: completes, fetchedAt: maintenant, format: CARDS_FORMAT },
    });
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
    await attendre(5000);
    expect(fetches).toHaveLength(0);
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(0);
    expect(document.querySelector('.chargement-fin')).toBeNull();
    expect(screen.queryByText(/Toutes les cartes sont là/)).toBeNull();
  });

  it('cartes de l’appareil périmées : renouvelées derrière, sans barre ni fenêtre', async () => {
    const ancien = new Date(maintenant.getTime() - 8 * 24 * 60 * 60 * 1000);
    const { fetches } = await galerie({
      tst: { cards: page3, fetchedAt: ancien, format: CARDS_FORMAT },
    });
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
    expect(fetches).toHaveLength(1);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    await attendre(5000);
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(0);
    expect(document.querySelector('.chargement-fin')).toBeNull();
    expect(cartesAffichees()).toHaveLength(6);
  });
});

describe('galerie : recherche pendant le chargement', () => {
  it('la loupe sert dès la première page, et dit que le résultat est partiel', async () => {
    const { fetches } = await galerie();
    const loupe = screen.getByRole('button', { name: 'Recherche et filtres' });
    expect(loupe).toBeDisabled();
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    expect(loupe).toBeEnabled();
    fireEvent.click(loupe);
    expect(
      screen.getByText(
        'Recherche parmi les 2 cartes déjà reçues. Les suivantes s’ajoutent toutes seules.',
      ),
    ).toBeVisible();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Card 2' } });
    expect(cartesAffichees()).toEqual(['Card 2']);
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    expect(screen.getByText('1 carte sur 2')).toBeVisible();
    // Le compteur partiel ne s'annonce pas à chaque page.
    expect(document.querySelector('.gallery__count--partiel')).not.toHaveAttribute('aria-live');

    // Une page de plus : la recherche tient, le total suit.
    act(() => {
      fetches[0]?.tell(EN_2, page2);
    });
    expect(cartesAffichees()).toEqual(['Card 2']);
    expect(screen.getByText('1 carte sur 4')).toBeVisible();

    // Étape 2 : toutes les cartes sont là, certaines encore sous leur nom anglais.
    act(() => {
      fetches[0]?.tell(EN_3, page3);
    });
    expect(screen.queryByText(/Recherche parmi/)).toBeNull();
    expect(
      screen.getByText('Certaines cartes sont encore en anglais : leur nom français arrive.'),
    ).toBeVisible();
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    expect(screen.getByText('1 carte sur 6')).toBeVisible();

    // La fin : le compte s'annonce de nouveau, les précisions s'en vont.
    act(() => {
      fetches[0]?.tell(FR_1, completes);
      fetches[0]?.finish(completes);
    });
    await attendre();
    expect(screen.queryByText(/encore en anglais/)).toBeNull();
    expect(screen.queryByText('Pour l’instant')).toBeNull();
    expect(screen.getByText('1 carte sur 6')).toHaveAttribute('aria-live', 'polite');
    expect(cartesAffichees()).toEqual(['Carte 2']);
  });
});

describe('galerie : arrêt en route', () => {
  it('pendant l’étape 1 : les cartes restent, la barre se fige, « Réessayer » ne redemande que la suite', async () => {
    const { fetches } = await galerie();
    await attendre(1000);
    act(() => {
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.tell(EN_2, page2);
    });
    await act(async () => {
      fetches[0]?.fail(coupure());
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(fenetre()).toBeNull();
    const alerte = screen.getByRole('alert');
    expect(alerte).toHaveTextContent('Le chargement s’est arrêté en route');
    expect(alerte).toHaveTextContent('demande de ralentir');
    expect(alerte).toHaveTextContent('Les 4 cartes déjà affichées restent là.');
    expect(alerte).toHaveTextContent('Patiente une minute avant de réessayer.');
    expect(cartesAffichees()).toHaveLength(4);
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    const barre = screen.getByRole('progressbar');
    expect(barre).toHaveAttribute('aria-valuetext', 'Chargement arrêté : 4 cartes reçues sur 6');
    expect(document.querySelector('.chargement__piste--stopped')).not.toBeNull();
    // Aucun nouvel essai tout seul.
    await attendre(120_000);
    expect(fetches).toHaveLength(1);

    fireEvent.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    await attendre();
    expect(fetches).toHaveLength(2);
    // Les cartes ne quittent pas l'écran pendant le nouvel essai, et la fenêtre ne revient pas.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(cartesAffichees()).toHaveLength(4);
    await attendre(2000);
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(1);
    act(() => {
      fetches[1]?.tell(EN_3, page3);
      fetches[1]?.finish(completes);
    });
    await attendre();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
    expect(screen.getByText('✓ Toutes les cartes sont là')).toBeVisible();
  });

  it('pendant l’étape 2 : toutes les cartes sont là, un simple avis, pas une alerte', async () => {
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_3, page3);
      fetches[0]?.tell(FR_1, completes);
    });
    await act(async () => {
      fetches[0]?.fail(coupure());
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByRole('alert')).toBeNull();
    const avis = element('.chargement-arret--avis');
    expect(avis).toHaveAttribute('role', 'status');
    expect(avis).toHaveTextContent('Les cartes en français n’ont pas toutes pu être chargées');
    expect(avis).toHaveTextContent('certaines restent en anglais en attendant');
    expect(within(avis).getByRole('button', { name: 'Réessayer' })).toBeVisible();
    // Le compteur est le vrai, la recherche ne dit pas « partiel ».
    expect(screen.queryByText('Pour l’instant')).toBeNull();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Cartes en français : chargement arrêté',
    );
  });

  it('arrêtée à l’étape 1, puis un autre écran s’arrête à l’étape 2 : la galerie dit toujours qu’il manque des cartes', async () => {
    const { fetches, charger } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    await act(async () => {
      fetches[0]?.fail(coupure());
      await vi.advanceTimersByTimeAsync(0);
    });
    // Le scellé simulé reprend le téléchargement de son côté, et s'arrête pendant les françaises.
    const ailleurs = charger('tst').catch(() => undefined);
    await attendre();
    await act(async () => {
      fetches[1]?.tell(EN_3, page3);
      fetches[1]?.fail(coupure());
      await ailleurs;
    });
    // Deux cartes sur six à l'écran : c'est toujours l'alerte de l'étape 1, pas « toutes les
    // cartes de l'extension sont là ».
    expect(cartesAffichees()).toHaveLength(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Le chargement s’est arrêté en route');
    expect(document.querySelector('.chargement-arret--avis')).toBeNull();
    expect(screen.getByText('Pour l’instant')).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Chargement arrêté : 2 cartes reçues sur 6',
    );
  });

  it('arrêtée à l’étape 2, puis un nouvel essai coupé à la première page : rien ne manque, et l’écran ne dit pas le contraire', async () => {
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_3, page3);
    });
    await act(async () => {
      fetches[0]?.fail(coupure());
      await vi.advanceTimersByTimeAsync(0);
    });
    const barreArretee = screen.getByRole('progressbar').getAttribute('aria-valuetext');
    expect(barreArretee).toBe('Cartes en français : chargement arrêté');

    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    await attendre();
    // Trop tard pour reprendre : tout repart de la première page, et le réseau retombe.
    act(() => {
      fetches[1]?.tell(EN_1, page1);
    });
    await act(async () => {
      fetches[1]?.fail(coupure());
      await vi.advanceTimersByTimeAsync(0);
    });
    // Les six cartes sont toujours à l'écran : l'avis de l'étape 2, pas « 2 cartes sur 6 ».
    expect(cartesAffichees()).toHaveLength(6);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.querySelector('.chargement-arret--avis')).not.toBeNull();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', barreArretee);
    expect(screen.queryByText('Pour l’instant')).toBeNull();
    expect(screen.getByText('6 cartes sur 6')).toBeVisible();
  });

  it('hors ligne en route : le message parle de la connexion', async () => {
    const { fetches } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await act(async () => {
      fetches[0]?.fail(new TypeError('Failed to fetch'));
      await vi.advanceTimersByTimeAsync(0);
    });
    const alerte = screen.getByRole('alert');
    expect(alerte).toHaveTextContent('la connexion a été perdue');
    expect(alerte).toHaveTextContent('Les 2 cartes déjà affichées restent là.');
    expect(alerte).not.toHaveTextContent('Patiente une minute');
  });

  it('hors ligne sans aucune carte : le message habituel, sans barre ni fenêtre', async () => {
    const { fetches } = await galerie();
    await attendre(1000);
    expect(fenetre()).toBeVisible();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await act(async () => {
      fetches[0]?.fail(new TypeError('Failed to fetch'));
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(fenetre()).toBeNull();
    expect(barres()).toHaveLength(0);
    expect(document.querySelector('.chargement-fin')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(/hors ligne|connexion/i);
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });
});

describe('fiche d’une carte pendant le chargement', () => {
  it('une carte déjà reçue s’ouvre sans attendre les autres', async () => {
    const { fetches, router } = await galerie();
    act(() => {
      fetches[0]?.tell(EN_1, page1);
    });
    await act(async () => {
      await router.navigate('/extensions/tst/cartes/2');
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole('heading', { level: 2, name: 'Card 2, en anglais' })).toBeVisible();
  });
});
