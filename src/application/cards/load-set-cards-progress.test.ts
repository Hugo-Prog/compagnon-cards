import { describe, expect, it, vi } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
import { fakeProgress, fakeStage, manualCatalog } from '../../test/manual-catalog';
import type { CachedCards, CardStore } from '../ports/card-store';
import {
  CARDS_FORMAT,
  createLoadSetCards,
  type LoadSetCardsDependencies,
  type SetCardsLoading,
  type SetCardsProgress,
} from './load-set-cards';

/*
 * Le cas d'usage au fil des pages : ce qu'il remet pendant un téléchargement (avancement,
 * cartes déjà affichables), sa fin, son arrêt en route, et ce que devient le cache.
 * Catalogue simulé, mené à la main ; cartes fictives.
 */

const JOUR = 24 * 60 * 60 * 1000;
const maintenant = new Date('2026-12-24T09:00:00Z');
const clock = { now: () => maintenant };

const en1 = makeCard({ id: 'en-1', collectorNumber: '1' });
const en2 = makeCard({ id: 'en-2', collectorNumber: '2' });
const fr1 = makeCard({ id: 'fr-1', collectorNumber: '1', lang: 'fr', englishId: 'en-1' });
const gardee = makeCard({ id: 'gardee' });

/** Deux pages anglaises, une française. */
const PAGE_EN_1 = fakeProgress(fakeStage(1, 2, 1, 2));
const PAGE_EN_2 = fakeProgress(fakeStage(2, 2, 2, 2));
const PAGE_FR_1 = fakeProgress(fakeStage(2, 2, 2, 2), fakeStage(1, 1, 1, 1));

function appareil(initial: Record<string, CachedCards> = {}) {
  const entries = { ...initial };
  const write = vi.fn((code: string, entry: CachedCards) => {
    entries[code] = entry;
    return Promise.resolve();
  });
  const store: CardStore = {
    read: (code) => Promise.resolve(entries[code] ?? null),
    list: () => Promise.resolve([]),
    write,
    readAll: () => Promise.resolve([]),
  };
  return { store, entries, write };
}

function installer(
  initial: Record<string, CachedCards> = {},
  autres: Partial<LoadSetCardsDependencies> = {},
) {
  const reseau = manualCatalog();
  const cache = appareil(initial);
  const load = createLoadSetCards({
    catalog: reseau.catalog,
    store: cache.store,
    clock,
    ...autres,
  });
  return { load, ...reseau, ...cache };
}

/** Un suivi : chaque état remis, résumé en une ligne. */
function suivi() {
  const etats: SetCardsLoading[] = [];
  const lignes: string[] = [];
  const onProgress = (loading: SetCardsLoading) => {
    etats.push(loading);
    const { state, stage, english, french } = loading.progress;
    const cartes = loading.cards
      ? loading.cards.map((c) => c.id).join(' ')
      : 'cartes de l’appareil';
    lignes.push(
      `${state} ${stage} en ${String(english.cardsReceived)} fr ${String(french.cardsReceived)} | ${cartes}`,
    );
  };
  return { etats, lignes, onProgress };
}

/** Laisse passer les lectures du cache : le catalogue est alors appelé. */
const unInstant = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createLoadSetCards, au fil des pages', () => {
  it('remet l’avancement et les cartes déjà affichables à chaque page, puis la fin, puis le résultat', async () => {
    const { load, fetches, entries } = installer();
    const { lignes, etats, onProgress } = suivi();
    const chargement = load('TST', { onProgress });
    await unInstant();
    const [reseau] = fetches;

    reseau?.tell(fakeProgress(), []);
    reseau?.tell(PAGE_EN_1, [en1]);
    reseau?.tell(PAGE_EN_2, [en1, en2]);
    reseau?.tell(PAGE_FR_1, [fr1, en2]);
    // Rien n'entre dans le cache avant la fin.
    expect(entries).toEqual({});
    reseau?.finish([fr1, en2]);
    const resultat = await chargement;

    expect(lignes).toEqual([
      'running english en 0 fr 0 | ',
      'running english en 1 fr 0 | en-1',
      'running french en 2 fr 0 | en-1 en-2',
      'running french en 2 fr 1 | fr-1 en-2',
      'done french en 2 fr 1 | fr-1 en-2',
    ]);
    // La fin remet les cartes du résultat lui-même.
    expect(etats.at(-1)?.cards).toBe(resultat.cards);
    expect(resultat).toMatchObject({ source: 'network', cards: [fr1, en2] });
    expect(entries.tst).toMatchObject({ cards: [fr1, en2], format: CARDS_FORMAT });
  });

  it('depuis un cache valide : aucun avancement, aucune requête', async () => {
    const onDownloadProgress = vi.fn();
    const { load, fetchSetCards } = installer(
      {
        tst: {
          cards: [gardee],
          fetchedAt: new Date(maintenant.getTime() - JOUR),
          format: CARDS_FORMAT,
        },
      },
      { onDownloadProgress },
    );
    const onProgress = vi.fn();
    const onDeviceCards = vi.fn();

    const resultat = await load('tst', { onProgress, onDeviceCards });

    expect(resultat).toMatchObject({ source: 'cache', cards: [gardee] });
    expect(onDeviceCards).toHaveBeenCalledOnce();
    expect(onProgress).not.toHaveBeenCalled();
    expect(onDownloadProgress).not.toHaveBeenCalled();
    expect(fetchSetCards).not.toHaveBeenCalled();
  });

  it('une extension non proposée : aucun avancement non plus', async () => {
    const { load, fetchSetCards } = installer();
    const onProgress = vi.fn();

    await expect(load('plst', { onProgress })).rejects.toThrow();
    expect(onProgress).not.toHaveBeenCalled();
    expect(fetchSetCards).not.toHaveBeenCalled();
  });

  describe('arrêt en route', () => {
    const coupure = Object.assign(new Error('Scryfall demande de ralentir'), { status: 429 });

    it('sans carte sur l’appareil : l’état dit l’arrêt, les cartes reçues restent, rien n’entre dans le cache', async () => {
      const { load, fetches, write, entries } = installer();
      const { lignes, etats, onProgress } = suivi();
      const chargement = load('tst', { onProgress });
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);

      fetches[0]?.fail(coupure);

      await expect(chargement).rejects.toBe(coupure);
      expect(lignes).toEqual([
        'running english en 1 fr 0 | en-1',
        // Les nombres et les cartes du moment de l'arrêt, et la recherche où il a eu lieu.
        'stopped english en 1 fr 0 | en-1',
      ]);
      expect(etats.at(-1)?.progress).toEqual({ ...PAGE_EN_1, state: 'stopped' });
      expect(write).not.toHaveBeenCalled();
      expect(entries).toEqual({});
    });

    it('la demande suivante relance le catalogue, et seule sa liste complète entre dans le cache', async () => {
      const { load, fetches, write, entries } = installer();
      const premier = load('tst');
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.fail(coupure);
      await expect(premier).rejects.toBe(coupure);

      const second = load('tst');
      await unInstant();
      expect(fetches).toHaveLength(2);
      expect(write).not.toHaveBeenCalled();
      fetches[1]?.finish([fr1, en2]);

      await expect(second).resolves.toMatchObject({ source: 'network', cards: [fr1, en2] });
      expect(write).toHaveBeenCalledOnce();
      expect(entries.tst?.cards).toEqual([fr1, en2]);
    });

    it('un cache périmé mais complet n’est jamais remplacé par une demi-liste : il reste servi, intact', async () => {
      const ilYaHuitJours = new Date(maintenant.getTime() - 8 * JOUR);
      const avant: CachedCards = {
        cards: [gardee],
        fetchedAt: ilYaHuitJours,
        format: CARDS_FORMAT,
      };
      const { load, fetches, write, entries } = installer({ tst: avant });
      const { lignes, onProgress } = suivi();
      const onDeviceCards = vi.fn();
      const chargement = load('tst', { onProgress, onDeviceCards });
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.tell(PAGE_EN_2, [en1, en2]);

      fetches[0]?.fail(coupure);

      await expect(chargement).resolves.toEqual({
        cards: [gardee],
        fetchedAt: ilYaHuitJours,
        source: 'stale-cache',
      });
      expect(onDeviceCards).toHaveBeenCalledExactlyOnceWith({
        cards: [gardee],
        fetchedAt: ilYaHuitJours,
      });
      // L'avancement est dit, mais aucune liste partielle n'est remise à la place des cartes
      // de l'appareil.
      expect(lignes).toEqual([
        'running english en 1 fr 0 | cartes de l’appareil',
        'running french en 2 fr 0 | cartes de l’appareil',
        'stopped french en 2 fr 0 | cartes de l’appareil',
      ]);
      expect(write).not.toHaveBeenCalled();
      expect(entries.tst).toBe(avant);
    });

    it('un cache d’un ancien format non plus', async () => {
      const hier = new Date(maintenant.getTime() - JOUR);
      const avant: CachedCards = { cards: [gardee], fetchedAt: hier, format: CARDS_FORMAT - 1 };
      const { load, fetches, write, entries } = installer({ tst: avant });
      const chargement = load('tst');
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.fail(coupure);

      await expect(chargement).resolves.toMatchObject({
        source: 'stale-cache',
        cards: [gardee],
        outdated: true,
      });
      expect(write).not.toHaveBeenCalled();
      expect(entries.tst).toBe(avant);
    });

    it('une liste vide gardée, périmée : les cartes des pages reçues sont remises, comme sans cache', async () => {
      const vide: CachedCards = {
        cards: [],
        fetchedAt: new Date(maintenant.getTime() - 8 * JOUR),
        format: CARDS_FORMAT,
      };
      const { load, fetches, entries } = installer({ tst: vide });
      const { lignes, onProgress } = suivi();
      const chargement = load('tst', { onProgress });
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.fail(coupure);

      await expect(chargement).rejects.toBe(coupure);
      expect(lignes).toEqual([
        'running english en 1 fr 0 | en-1',
        'stopped english en 1 fr 0 | en-1',
      ]);
      expect(entries.tst).toBe(vide);
    });
  });

  describe('un seul téléchargement par extension, suivi par tous ceux qui l’attendent', () => {
    it('qui rejoint un téléchargement en cours reçoit aussitôt son état, puis la suite', async () => {
      const { load, fetches, fetchSetCards } = installer();
      const galerie = suivi();
      const premier = load('tst', { onProgress: galerie.onProgress });
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);

      // Le scellé simulé demande la même extension pendant qu'elle se télécharge.
      const scelle = suivi();
      const second = load('tst', { onProgress: scelle.onProgress });
      await unInstant();
      expect(scelle.lignes).toEqual(['running english en 1 fr 0 | en-1']);

      fetches[0]?.tell(PAGE_EN_2, [en1, en2]);
      fetches[0]?.finish([en1, en2]);
      const [a, b] = await Promise.all([premier, second]);

      expect(fetchSetCards).toHaveBeenCalledOnce();
      expect(a.cards).toBe(b.cards);
      expect(scelle.lignes).toEqual([
        'running english en 1 fr 0 | en-1',
        'running french en 2 fr 0 | en-1 en-2',
        'done french en 2 fr 0 | en-1 en-2',
      ]);
      expect(galerie.lignes.slice(1)).toEqual(scelle.lignes.slice(1));
    });

    it('`onDownloadProgress` suit tout téléchargement, même demandé sans rappel, sous le code en minuscules', async () => {
      const journal: string[] = [];
      const onDownloadProgress = (code: string, progress: SetCardsProgress) => {
        journal.push(`${code} ${progress.state} ${String(progress.english.cardsReceived)}`);
      };
      const { load, fetches } = installer({}, { onDownloadProgress });

      // Comme le scellé simulé ou « Garder hors ligne » : aucun rappel.
      const chargement = load('TST');
      await unInstant();
      fetches[0]?.tell(fakeProgress(), []);
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.finish([en1]);
      await chargement;

      expect(journal).toEqual(['tst running 0', 'tst running 1', 'tst done 1']);
    });

    it('avec ses extensions bonus : un seul avancement, sous le code de l’extension', async () => {
      const journal: string[] = [];
      const { load, fetches } = installer(
        {},
        {
          listSets: () =>
            Promise.resolve([
              makeSet(),
              makeSet({ code: 'bon', setType: 'masterpiece', parentSetCode: 'tst' }),
            ]),
          onDownloadProgress: (code, progress) => journal.push(`${code} ${progress.state}`),
        },
      );
      const chargement = load('tst');
      await unInstant();
      expect(fetches[0]?.bonus).toEqual(['bon']);
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.finish([en1]);
      await chargement;

      expect(journal).toEqual(['tst running', 'tst done']);
    });

    it('un rappel qui échoue ne fait pas échouer le téléchargement, ni taire les autres', async () => {
      const journal: string[] = [];
      const { load, fetches } = installer(
        {},
        {
          onDownloadProgress: () => {
            throw new Error('store indisponible');
          },
        },
      );
      const casse = load('tst', {
        onProgress: () => {
          throw new Error('écran démonté');
        },
      });
      const sain = load('tst', { onProgress: ({ progress }) => journal.push(progress.state) });
      await unInstant();
      fetches[0]?.tell(PAGE_EN_1, [en1]);
      fetches[0]?.finish([en1]);

      await expect(casse).resolves.toMatchObject({ source: 'network' });
      await expect(sain).resolves.toMatchObject({ source: 'network' });
      expect(journal).toContain('done');
    });

    it('un téléchargement fini n’est plus suivi : le suivant repart de zéro', async () => {
      const { load, fetches } = installer({}, { maxAgeMs: 0 });
      const premier = suivi();
      const a = load('tst', { onProgress: premier.onProgress });
      await unInstant();
      fetches[0]?.finish([en1]);
      await a;
      const second = suivi();
      const b = load('tst', { onProgress: second.onProgress });
      await unInstant();
      fetches[1]?.tell(PAGE_EN_1, [en2]);
      fetches[1]?.finish([en2]);
      await b;

      expect(premier.lignes).toEqual(['done english en 0 fr 0 | en-1']);
      // L'appareil a maintenant des cartes : elles restent montrées pendant le renouvellement.
      expect(second.lignes).toEqual([
        'running english en 1 fr 0 | cartes de l’appareil',
        'done english en 1 fr 0 | cartes de l’appareil',
      ]);
    });
  });
});
