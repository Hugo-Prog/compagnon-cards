import { describe, expect, it, vi } from 'vitest';
import { CARDS_FORMAT, createLoadSetCards } from '../../application/cards/load-set-cards';
import type { CachedCards, CardStore } from '../../application/ports/card-store';
import { makeCard } from '../../test/fixtures';
import { fakeProgress, fakeStage, manualCatalog } from '../../test/manual-catalog';
import {
  CARDS_BUSY_MESSAGE,
  CARDS_OFFLINE_MESSAGE,
  createCardsStore,
  downloadOf,
  type CardsStore,
} from './cards-store';

/*
 * Le store des cartes pendant un téléchargement au fil des pages : ce que l'écran peut montrer
 * (cartes déjà reçues, avancement), la fin, l'arrêt en route et le nouvel essai. Branché sur le
 * vrai cas d'usage ; le catalogue est mené à la main, les cartes sont fictives.
 */

const maintenant = new Date('2026-12-24T09:00:00Z');
const clock = { now: () => maintenant };
const JOUR = 24 * 60 * 60 * 1000;

const en = (n: number, set = 'tst') =>
  makeCard({ id: `${set}-en-${String(n)}`, set, collectorNumber: String(n) });
const fr = (n: number, set = 'tst') =>
  makeCard({
    id: `${set}-fr-${String(n)}`,
    set,
    collectorNumber: String(n),
    lang: 'fr',
    englishId: `${set}-en-${String(n)}`,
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

/** Le store, le cas d'usage et le catalogue branchés comme dans l'appli. */
function magasin(initial: Record<string, CachedCards> = {}, { relie = true } = {}) {
  const reseau = manualCatalog();
  const charger = createLoadSetCards({
    catalog: reseau.catalog,
    store: appareil(initial),
    clock,
    // Comme la racine de composition : tout téléchargement est noté dans le store.
    ...(relie
      ? {
          onDownloadProgress: (code, progress) => {
            store.getState().noteDownload(code, progress);
          },
        }
      : {}),
  });
  const store: CardsStore = createCardsStore(charger);
  return {
    store,
    charger,
    ...reseau,
    de: (code: string) => store.getState().bySet[code],
    avancement: (code: string) => downloadOf(store.getState(), code),
  };
}

/** Laisse passer les lectures du cache : le catalogue est alors appelé. */
const unInstant = () => new Promise((resolve) => setTimeout(resolve, 0));
const coupure = () => Object.assign(new Error('Scryfall demande de ralentir'), { status: 429 });

describe('createCardsStore : premier téléchargement, au fil des pages', () => {
  it('les cartes arrivent dès la première page ; l’extension reste « en chargement » jusqu’à la dernière', async () => {
    const { store, fetches, de, avancement } = magasin();
    const chargement = store.getState().load('tst');
    await unInstant();
    const [reseau] = fetches;

    // Avant la première réponse : rien à montrer, et un téléchargement dont on ne sait rien.
    reseau?.tell(fakeProgress(), []);
    expect(de('tst')).toMatchObject({ status: 'loading', cards: [], incomplete: false });
    expect(avancement('tst')).toMatchObject({
      state: 'running',
      stage: 'english',
      english: { status: 'waiting', cardsExpected: undefined },
    });

    reseau?.tell(EN_1, page1);
    expect(de('tst')).toMatchObject({ status: 'loading', cards: page1, incomplete: true });
    expect(avancement('tst')).toMatchObject({
      state: 'running',
      stage: 'english',
      english: { cardsReceived: 2, cardsExpected: 6, pagesReceived: 1, pagesExpected: 3 },
    });

    reseau?.tell(EN_2, page2);
    reseau?.tell(EN_3, page3);
    expect(de('tst')).toMatchObject({ status: 'loading', cards: page3, incomplete: true });
    expect(avancement('tst')).toMatchObject({ stage: 'french', english: { status: 'done' } });

    // Les françaises prennent la place de leurs jumelles.
    reseau?.tell(FR_1, completes);
    expect(de('tst')?.cards.map((c) => c.id)).toEqual(completes.map((c) => c.id));
    expect(de('tst')).toMatchObject({ status: 'loading', incomplete: true });

    reseau?.finish(completes);
    await chargement;
    expect(de('tst')).toEqual({
      status: 'ready',
      cards: completes,
      incomplete: false,
      fetchedAt: maintenant,
      source: 'network',
      refreshing: false,
      errorMessage: null,
    });
    expect(avancement('tst')).toMatchObject({ state: 'done', french: { status: 'done' } });
  });

  it('la liste montrée ne rétrécit jamais, et n’est « prête » qu’une fois complète', async () => {
    const { store, fetches } = magasin();
    const vues: string[] = [];
    store.subscribe((state, avant) => {
      const entry = state.bySet.tst;
      if (entry && entry !== avant.bySet.tst) {
        vues.push(
          `${entry.status} ${String(entry.cards.length)}${entry.incomplete ? ' (partielle)' : ''}`,
        );
      }
    });
    const chargement = store.getState().load('tst');
    await unInstant();
    fetches[0]?.tell(fakeProgress(), []);
    fetches[0]?.tell(EN_1, page1);
    fetches[0]?.tell(EN_2, page2);
    fetches[0]?.tell(EN_3, page3);
    fetches[0]?.tell(FR_1, completes);
    fetches[0]?.finish(completes);
    await chargement;

    expect(vues).toEqual([
      'loading 0',
      'loading 2 (partielle)',
      'loading 4 (partielle)',
      'loading 6 (partielle)',
      'loading 6 (partielle)',
      'ready 6',
    ]);
  });

  it('une liste complète posée entre-temps n’est jamais remplacée par les cartes d’une page', async () => {
    const { store, fetches, de, avancement } = magasin();
    const chargement = store.getState().load('tst');
    await unInstant();
    fetches[0]?.tell(EN_1, page1);
    // L'entrée devient « prête » pendant que le téléchargement court encore (les cartes relues
    // sur l'appareil après un téléchargement pour le hors ligne, par exemple).
    const pretes = [en(1), en(2)];
    store.setState((s) => ({
      bySet: {
        ...s.bySet,
        tst: {
          status: 'ready',
          cards: pretes,
          incomplete: false,
          fetchedAt: maintenant,
          source: 'cache',
          refreshing: false,
          errorMessage: null,
        },
      },
    }));

    // Une page de plus : plus de cartes que la liste prête, qui reste pourtant en place.
    fetches[0]?.tell(EN_2, page2);
    expect(de('tst')).toMatchObject({ status: 'ready', cards: pretes, incomplete: false });
    // L'avancement, lui, suit toujours le téléchargement.
    expect(avancement('tst')).toMatchObject({ state: 'running', english: { cardsReceived: 4 } });

    fetches[0]?.finish(completes);
    await chargement;
    expect(de('tst')).toMatchObject({ status: 'ready', cards: completes, incomplete: false });
  });

  it('depuis un cache valide : aucun avancement, donc aucune barre à montrer', async () => {
    const { store, fetchSetCards, de, avancement } = magasin({
      tst: {
        cards: completes,
        fetchedAt: new Date(maintenant.getTime() - JOUR),
        format: CARDS_FORMAT,
      },
    });

    await store.getState().load('tst');

    expect(de('tst')).toMatchObject({ status: 'ready', source: 'cache', incomplete: false });
    expect(avancement('tst')).toBeUndefined();
    expect(store.getState().downloads).toEqual({});
    expect(fetchSetCards).not.toHaveBeenCalled();
  });

  it('des cartes sur l’appareil, périmées : elles restent à l’écran pendant tout le téléchargement, jamais une liste partielle', async () => {
    const gardees = [
      makeCard({ id: 'gardee-1' }),
      makeCard({ id: 'gardee-2' }),
      makeCard({ id: 'gardee-3' }),
    ];
    const { store, fetches, de, avancement } = magasin({
      tst: {
        cards: gardees,
        fetchedAt: new Date(maintenant.getTime() - 8 * JOUR),
        format: CARDS_FORMAT,
      },
    });
    const chargement = store.getState().load('tst');
    await unInstant();

    fetches[0]?.tell(EN_1, page1);
    fetches[0]?.tell(EN_2, page2);
    expect(de('tst')).toMatchObject({
      status: 'ready',
      cards: gardees,
      incomplete: false,
      refreshing: true,
    });
    // Le téléchargement est suivi quand même : un écran qui l'attend (scellé simulé) peut le
    // montrer. La galerie, elle, a ses cartes : `refreshing` lui dit de ne pas montrer de barre.
    expect(avancement('tst')).toMatchObject({ state: 'running', english: { cardsReceived: 4 } });

    fetches[0]?.finish(completes);
    await chargement;
    expect(de('tst')).toMatchObject({ status: 'ready', cards: completes, refreshing: false });
  });

  describe('arrêt en route', () => {
    it('les cartes déjà reçues restent affichables, et l’état dit que la liste est incomplète', async () => {
      const { store, fetches, de, avancement } = magasin();
      const chargement = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.tell(EN_2, page2);

      fetches[0]?.fail(coupure());
      await chargement;

      expect(de('tst')).toEqual({
        status: 'error',
        cards: page2,
        incomplete: true,
        fetchedAt: null,
        source: null,
        refreshing: false,
        errorMessage: CARDS_BUSY_MESSAGE,
        // L'entrée garde l'endroit de son propre arrêt.
        stopped: { ...EN_2, state: 'stopped' },
      });
      // L'avancement s'est figé là où le téléchargement s'est arrêté.
      expect(avancement('tst')).toEqual({ ...EN_2, state: 'stopped' });
    });

    it('un autre écran reprend le téléchargement et s’arrête plus loin : l’entrée garde son propre arrêt', async () => {
      const { store, charger, fetches, de, avancement } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.fail(coupure());
      await premier;

      // Le scellé simulé redemande l'extension sans passer par le store, et s'arrête pendant
      // les françaises : l'avancement commun le dit, les cartes montrées n'ont pas changé.
      const ailleurs = charger('tst').catch(() => undefined);
      await unInstant();
      fetches[1]?.tell(EN_3, page3);
      fetches[1]?.fail(coupure());
      await ailleurs;

      expect(avancement('tst')).toMatchObject({ state: 'stopped', stage: 'french' });
      expect(de('tst')).toMatchObject({
        status: 'error',
        cards: page1,
        incomplete: true,
        stopped: { ...EN_1, state: 'stopped' },
      });
    });

    it('un nouvel essai efface l’arrêt d’avant', async () => {
      const { store, fetches, de } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.fail(coupure());
      await premier;
      expect(de('tst')?.stopped).toBeDefined();

      void store.getState().load('tst');
      expect(de('tst')).toMatchObject({ status: 'loading', cards: page1 });
      expect(de('tst')?.stopped).toBeUndefined();
    });

    it('arrêté pendant les françaises : toutes les cartes sont là, certaines encore en anglais', async () => {
      const enLigne = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
      const { store, fetches, de, avancement } = magasin();
      const chargement = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_3, page3);

      fetches[0]?.fail(new Error('réseau coupé'));
      await chargement;

      expect(de('tst')).toMatchObject({
        status: 'error',
        cards: page3,
        incomplete: true,
        errorMessage: CARDS_OFFLINE_MESSAGE,
      });
      expect(avancement('tst')).toMatchObject({
        state: 'stopped',
        stage: 'french',
        english: { status: 'done', cardsReceived: 6 },
        french: { status: 'waiting' },
      });
      enLigne.mockRestore();
    });

    it('arrêté avant la première page : une erreur comme avant, sans carte ni liste partielle', async () => {
      const { store, fetches, de, avancement } = magasin();
      const chargement = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(fakeProgress(), []);
      fetches[0]?.fail(coupure());
      await chargement;

      expect(de('tst')).toMatchObject({ status: 'error', cards: [], incomplete: false });
      expect(avancement('tst')).toMatchObject({
        state: 'stopped',
        english: { status: 'waiting', pagesReceived: 0 },
      });
    });

    it('« Réessayer » : les cartes reçues restent à l’écran, la suite s’y ajoute, puis l’extension est prête', async () => {
      const { store, fetches, de, avancement } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_2, page2);
      fetches[0]?.fail(coupure());
      await premier;

      const second = store.getState().load('tst');
      // Dès le clic : en chargement, sans message, et les cartes d'avant toujours là.
      expect(de('tst')).toMatchObject({
        status: 'loading',
        cards: page2,
        incomplete: true,
        errorMessage: null,
      });
      await unInstant();
      expect(fetches).toHaveLength(2);
      // Le catalogue reprend où il s'était arrêté, et le redit.
      fetches[1]?.tell(EN_2, page2);
      expect(avancement('tst')).toMatchObject({ state: 'running', english: { cardsReceived: 4 } });
      fetches[1]?.tell(EN_3, page3);
      expect(de('tst')).toMatchObject({ status: 'loading', cards: page3, incomplete: true });
      fetches[1]?.finish(completes);
      await second;

      expect(de('tst')).toMatchObject({ status: 'ready', cards: completes, incomplete: false });
      expect(avancement('tst')?.state).toBe('done');
    });

    it('un nouvel essai reparti de la première page ne retire aucune carte de l’écran', async () => {
      const { store, fetches, de } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_2, page2);
      fetches[0]?.fail(coupure());
      await premier;

      const second = store.getState().load('tst');
      await unInstant();
      // Trop tard pour reprendre : le catalogue repart de zéro.
      fetches[1]?.tell(fakeProgress(), []);
      expect(de('tst')?.cards).toBe(page2);
      fetches[1]?.tell(EN_1, page1);
      // Deux cartes reçues, quatre à l'écran : celles d'avant restent.
      expect(de('tst')).toMatchObject({ status: 'loading', cards: page2, incomplete: true });
      fetches[1]?.tell(EN_2, [...page2]);
      fetches[1]?.tell(EN_3, page3);
      expect(de('tst')?.cards).toBe(page3);
      fetches[1]?.finish(completes);
      await second;
      expect(de('tst')).toMatchObject({ status: 'ready', cards: completes });
    });

    it('un nouvel essai reparti de la première page ne remet pas en anglais les cartes passées en français', async () => {
      // Deux pages françaises : l'arrêt tombe après la première.
      const FR_A = fakeProgress(fakeStage(6, 6, 3, 3), fakeStage(1, 2, 1, 2));
      const mixtes = [fr(1), en(2), en(3), en(4), en(5), en(6)];
      const { store, fetches, de } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_3, page3);
      fetches[0]?.tell(FR_A, mixtes);
      fetches[0]?.fail(coupure());
      await premier;
      expect(de('tst')?.cards).toBe(mixtes);

      const second = store.getState().load('tst');
      await unInstant();
      // Trop tard pour reprendre : le catalogue repart de la première page, tout en anglais.
      fetches[1]?.tell(EN_1, page1);
      fetches[1]?.tell(EN_3, page3);
      // Autant de cartes, mais aucune en français : la carte déjà en français le reste.
      expect(de('tst')?.cards.map((c) => c.id)).toEqual(mixtes.map((c) => c.id));
      // Les françaises rattrapées, puis dépassées : la liste reçue reprend la main.
      const rattrapees = [...mixtes];
      fetches[1]?.tell(FR_A, rattrapees);
      expect(de('tst')?.cards).toBe(rattrapees);
      fetches[1]?.finish(completes);
      await second;
      expect(de('tst')).toMatchObject({ status: 'ready', cards: completes });
    });

    it('un second arrêt garde les cartes du nouvel essai', async () => {
      const { store, fetches, de } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.fail(coupure());
      await premier;
      const second = store.getState().load('tst');
      await unInstant();
      fetches[1]?.tell(EN_3, page3);
      fetches[1]?.fail(coupure());
      await second;

      expect(de('tst')).toMatchObject({ status: 'error', cards: page3, incomplete: true });
    });

    it('un second arrêt avant d’avoir rattrapé les cartes montrées : l’entrée garde l’arrêt qui va avec elles', async () => {
      const { store, fetches, de, avancement } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_3, page3);
      fetches[0]?.fail(coupure());
      await premier;
      expect(de('tst')?.stopped).toEqual({ ...EN_3, state: 'stopped' });

      // Trop tard pour reprendre : le catalogue repart de la première page, et s'arrête après.
      const second = store.getState().load('tst');
      await unInstant();
      fetches[1]?.tell(EN_1, page1);
      fetches[1]?.fail(coupure());
      await second;
      // Les six cartes d'avant sont toujours là : l'entrée dit leur arrêt, pas « 2 sur 6 ».
      expect(de('tst')).toMatchObject({
        status: 'error',
        cards: page3,
        stopped: { ...EN_3, state: 'stopped' },
      });
      // L'avancement commun, lui, dit où en est le téléchargement.
      expect(avancement('tst')).toMatchObject({ english: { cardsReceived: 2 } });

      // Un troisième, coupé avant même la première page : toujours l'arrêt des cartes montrées.
      const troisieme = store.getState().load('tst');
      await unInstant();
      fetches[2]?.tell(fakeProgress(), []);
      fetches[2]?.fail(coupure());
      await troisieme;
      expect(de('tst')).toMatchObject({
        cards: page3,
        stopped: { ...EN_3, state: 'stopped' },
      });
    });

    it('un second arrêt après avoir rattrapé les cartes montrées : l’entrée prend le nouvel arrêt', async () => {
      const { store, fetches, de } = magasin();
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.fail(coupure());
      await premier;
      const second = store.getState().load('tst');
      await unInstant();
      fetches[1]?.tell(EN_1, [...page1]);
      fetches[1]?.tell(EN_2, page2);
      fetches[1]?.fail(coupure());
      await second;

      expect(de('tst')).toMatchObject({
        cards: page2,
        stopped: { ...EN_2, state: 'stopped' },
      });
    });

    it('servie par le cache au nouvel essai (un autre écran a fini le téléchargement) : plus d’avancement « arrêté »', async () => {
      // Sans le branchement de la racine de composition : le store ne suit que ses demandes.
      const { store, charger, fetches, de, avancement } = magasin({}, { relie: false });
      const premier = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);
      fetches[0]?.fail(coupure());
      await premier;
      expect(avancement('tst')?.state).toBe('stopped');

      // Le scellé simulé redemande l'extension, et son téléchargement va au bout.
      const ailleurs = charger('tst');
      await unInstant();
      fetches[1]?.finish(completes);
      await ailleurs;

      await store.getState().load('tst');
      expect(de('tst')).toMatchObject({ status: 'ready', source: 'cache', cards: completes });
      expect(avancement('tst')).toBeUndefined();
    });
  });

  describe('quitter l’écran ou changer d’extension en plein téléchargement', () => {
    it('deux extensions en cours : chacune garde ses cartes et son avancement, rien ne se mêle', async () => {
      const { store, fetches, de, avancement } = magasin();
      const a = store.getState().load('tst');
      // L'écran de « tst » est quitté pour « aut » avant la fin.
      const b = store.getState().load('aut');
      await unInstant();
      const pour = (code: string) => fetches.find((f) => f.setCode === code);
      const autres = [en(1, 'aut')];

      pour('tst')?.tell(EN_1, page1);
      pour('aut')?.tell(fakeProgress(fakeStage(1, 1, 1, 1)), autres);
      pour('tst')?.tell(EN_2, page2);

      expect(de('tst')).toMatchObject({ status: 'loading', cards: page2 });
      expect(de('aut')).toMatchObject({ status: 'loading', cards: autres });
      expect(avancement('tst')?.english.cardsReceived).toBe(4);
      expect(avancement('aut')?.english.cardsReceived).toBe(1);

      // Le téléchargement quitté va quand même au bout : l'extension est prête au retour.
      pour('aut')?.finish(autres);
      pour('tst')?.finish(completes);
      await Promise.all([a, b]);
      expect(de('tst')).toMatchObject({ status: 'ready', cards: completes });
      expect(de('aut')).toMatchObject({ status: 'ready', cards: autres });
    });

    it('revenir sur l’extension pendant son téléchargement n’en lance pas un second', async () => {
      const { store, fetches, fetchSetCards, de } = magasin();
      const chargement = store.getState().load('tst');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);

      // L'écran est remonté : il redemande l'extension, et retrouve ses cartes déjà reçues.
      await store.getState().load('tst');
      expect(de('tst')).toMatchObject({ status: 'loading', cards: page1, incomplete: true });
      expect(fetchSetCards).toHaveBeenCalledOnce();

      fetches[0]?.finish(completes);
      await chargement;
      expect(de('tst')?.status).toBe('ready');
    });
  });

  describe('les téléchargements lancés par d’autres écrans', () => {
    it('sont suivis au même endroit, sans créer d’entrée de cartes ni toucher celles des autres', async () => {
      const { store, charger, fetches, de, avancement } = magasin();

      // Comme le scellé simulé ou « Garder hors ligne » : le cas d'usage, sans passer par le store.
      const scelle = charger('TST');
      await unInstant();
      fetches[0]?.tell(EN_1, page1);

      expect(avancement('tst')).toMatchObject({ state: 'running', english: { cardsReceived: 2 } });
      // La casse du code ne compte pas.
      expect(downloadOf(store.getState(), 'TST')).toBe(avancement('tst'));
      expect(de('tst')).toBeUndefined();

      fetches[0]?.fail(coupure());
      await expect(scelle).rejects.toThrow();
      expect(avancement('tst')?.state).toBe('stopped');
      expect(de('tst')).toBeUndefined();
    });

    it('le même pas noté par deux chemins ne prévient les écrans qu’une fois', () => {
      const { store } = magasin();
      const pas = { ...EN_1, state: 'running' as const };
      const prevenus = vi.fn();
      store.subscribe(prevenus);

      store.getState().noteDownload('tst', pas);
      store.getState().noteDownload('TST', pas);

      expect(prevenus).toHaveBeenCalledOnce();
      expect(store.getState().downloads).toEqual({ tst: pas });
    });
  });
});
