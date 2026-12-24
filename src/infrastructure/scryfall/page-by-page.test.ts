import { describe, expect, it, vi } from 'vitest';
import type { CardFetchProgress } from '../../application/ports/card-catalog';
import type { Card } from '../../domain/cards/card';
import {
  fakeFrenchCard,
  fakeScryfallCard,
  fakeSearch,
  type FakeSetPrints,
} from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { RESUME_MAX_AGE_MS, ScryfallCardCatalog } from './scryfall-card-catalog';
import { ScryfallError } from './scryfall-error';

/*
 * Le téléchargement des cartes d'une extension au fil des pages : ce que le catalogue dit après
 * chaque page (avancement, cartes déjà affichables), et ce qu'il devient s'il s'arrête en
 * route. Fiches fictives, écrites à la main ; le client est simulé.
 */

const en = (number: string, overrides: Record<string, unknown> = {}) =>
  fakeScryfallCard({ collector_number: number, ...overrides });
const fr = (number: string, overrides: Record<string, unknown> = {}) =>
  fakeFrenchCard({ collector_number: number, ...overrides });

/** Une panne à servir une fois, à la place d'une page. */
interface Panne {
  lang: 'en' | 'fr';
  page: number;
  erreur: Error;
}

/**
 * Un catalogue sur un faux client qui sert la recherche page par page. `pannes` : les erreurs à
 * lever une fois chacune, à la place de la page dite. `demandes` : « en 1 », « fr 2 »… dans
 * l'ordre où les pages sont demandées.
 */
function catalogue(
  sets: Record<string, FakeSetPrints>,
  taillePage: number,
  pannes: Panne[] = [],
  now: () => number = () => 0,
) {
  const servir = fakeSearch(sets, taillePage);
  const demandes: string[] = [];
  const getJson = vi.fn((adresse: string) => {
    const url = new URL(adresse, 'https://api.scryfall.com');
    const lang = (url.searchParams.get('q') ?? '').includes('lang:fr') ? 'fr' : 'en';
    const page = Number(url.searchParams.get('page') ?? '1');
    demandes.push(`${lang} ${String(page)}`);
    const panne = pannes.findIndex((p) => p.lang === lang && p.page === page);
    if (panne >= 0) return Promise.reject(pannes.splice(panne, 1)[0]?.erreur ?? new Error());
    const { status, body } = servir(url.href);
    return status === 200
      ? Promise.resolve(body)
      : Promise.reject(new ScryfallError('http', 'Aucune carte', status));
  });
  return {
    catalog: new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient, now),
    demandes,
  };
}

/** Une ligne par appel de `onProgress` : la recherche en cours, les deux états, les cartes. */
function journal() {
  const lignes: string[] = [];
  const listes: Card[][] = [];
  const etat = (s: CardFetchProgress['english']) =>
    `${s.status} ${String(s.cardsReceived)}/${String(s.cardsExpected ?? '?')} p${String(s.pagesReceived)}/${String(s.pagesExpected ?? '?')}`;
  const onProgress = (progress: CardFetchProgress, cards: Card[]) => {
    listes.push(cards);
    lignes.push(
      `${progress.stage} | en ${etat(progress.english)} | fr ${etat(progress.french)} | ${cards.map((c) => c.id.replace('id-', '')).join(' ')}`,
    );
  };
  return { lignes, listes, onProgress };
}

/** La carte, quelle que soit la langue où elle est montrée : l'identifiant de son anglaise. */
const cle = (card: Card) => card.englishId ?? card.id;

/** Vrai si les cartes présentes dans les deux listes y sont dans le même ordre. */
function memeOrdre(avant: Card[], apres: Card[]): boolean {
  const dansApres = new Set(apres.map(cle));
  const dansAvant = new Set(avant.map(cle));
  const communesAvant = avant.map(cle).filter((k) => dansApres.has(k));
  const communesApres = apres.map(cle).filter((k) => dansAvant.has(k));
  return communesAvant.join() === communesApres.join();
}

const PANNE_RESEAU = () => new ScryfallError('network', 'Scryfall est injoignable');
const TROP_DE_REQUETES = () =>
  new ScryfallError('http', 'Scryfall demande de ralentir', 429, { retryAfterMs: 30_000 });

describe('ScryfallCardCatalog, au fil des pages', () => {
  // Cinq cartes en anglais (trois pages de deux), quatre en français (deux pages) : trois
  // jumelles et une carte qui n'existe qu'en français.
  const tst: FakeSetPrints = {
    english: ['1', '2', '3', '4', '5'].map((n) => en(n)),
    french: ['1', '2', '4', '6'].map((n) => fr(n)),
  };

  it('dit où il en est avant la première requête, puis après chaque page, et remet les cartes déjà affichables', async () => {
    const { catalog } = catalogue({ tst }, 2);
    const { lignes, onProgress } = journal();

    const cards = await catalog.fetchSetCards('tst', [], { onProgress });

    expect(lignes).toEqual([
      'english | en waiting 0/? p0/? | fr waiting 0/? p0/? | ',
      'english | en running 2/5 p1/3 | fr waiting 0/? p0/? | en-1 en-2',
      'english | en running 4/5 p2/3 | fr waiting 0/? p0/? | en-1 en-2 en-3 en-4',
      // Les anglaises sont toutes là : la recherche en cours devient celle des françaises.
      'french | en done 5/5 p3/3 | fr waiting 0/? p0/? | en-1 en-2 en-3 en-4 en-5',
      // Chaque française prend la place de sa jumelle.
      'french | en done 5/5 p3/3 | fr running 2/4 p1/2 | fr-1 fr-2 en-3 en-4 en-5',
      'french | en done 5/5 p3/3 | fr done 4/4 p2/2 | fr-1 fr-2 en-3 fr-4 en-5 fr-6',
    ]);
    // Le dernier appel remet les cartes du résultat.
    expect(cards.map((c) => c.id)).toEqual([
      'id-fr-1',
      'id-fr-2',
      'id-en-3',
      'id-fr-4',
      'id-en-5',
      'id-fr-6',
    ]);
    expect(cards.map((c) => c.englishId)).toEqual([
      'id-en-1',
      'id-en-2',
      undefined,
      'id-en-4',
      undefined,
      undefined,
    ]);
  });

  it('n’envoie ni une requête de plus ni dans un autre ordre, et rend le même résultat que sans suivi', async () => {
    const suivi = catalogue({ tst }, 2);
    const sans = catalogue({ tst }, 2);

    const avec = await suivi.catalog.fetchSetCards('tst', [], { onProgress: journal().onProgress });
    const resultat = await sans.catalog.fetchSetCards('tst');

    expect(suivi.demandes).toEqual(['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2']);
    expect(sans.demandes).toEqual(suivi.demandes);
    expect(avec).toEqual(resultat);
  });

  it('un rappel par page reçue, et les nombres attendus suivent le total annoncé', async () => {
    const grande: FakeSetPrints = {
      english: Array.from({ length: 11 }, (_, i) => en(String(i + 1))),
      french: Array.from({ length: 7 }, (_, i) => fr(String(i + 1))),
    };
    const { catalog } = catalogue({ tst: grande }, 4);
    const pas: CardFetchProgress[] = [];

    await catalog.fetchSetCards('tst', [], { onProgress: (progress) => pas.push(progress) });

    // Un appel avant la première requête, puis un par page : 3 anglaises, 2 françaises.
    expect(pas).toHaveLength(1 + 3 + 2);
    expect(pas.map((p) => [p.english.pagesReceived, p.english.pagesExpected])).toEqual([
      [0, undefined],
      [1, 3],
      [2, 3],
      [3, 3],
      [3, 3],
      [3, 3],
    ]);
    expect(pas.map((p) => [p.french.cardsReceived, p.french.cardsExpected])).toEqual([
      [0, undefined],
      [0, undefined],
      [0, undefined],
      [0, undefined],
      [4, 7],
      [7, 7],
    ]);
  });

  it('une extension seulement en anglais : la recherche française finit sans une fiche', async () => {
    const { catalog, demandes } = catalogue({ tst: { english: [en('1'), en('2'), en('3')] } }, 2);
    const { lignes, onProgress } = journal();

    const cards = await catalog.fetchSetCards('tst', [], { onProgress });

    expect(demandes).toEqual(['en 1', 'en 2', 'fr 1']);
    expect(lignes.at(-1)).toBe('french | en done 3/3 p2/2 | fr done 0/0 p0/0 | en-1 en-2 en-3');
    expect(cards.map((c) => c.lang)).toEqual(['en', 'en', 'en']);
  });

  it('une extension sans aucune carte : deux recherches finies, une liste vide', async () => {
    const { catalog } = catalogue({}, 2);
    const { lignes, onProgress } = journal();

    await expect(catalog.fetchSetCards('tst', [], { onProgress })).resolves.toEqual([]);
    expect(lignes).toEqual([
      'english | en waiting 0/? p0/? | fr waiting 0/? p0/? | ',
      'french | en done 0/0 p0/0 | fr waiting 0/? p0/? | ',
      'french | en done 0/0 p0/0 | fr done 0/0 p0/0 | ',
    ]);
  });

  it('sans total annoncé, les nombres attendus restent inconnus jusqu’à la fin de la recherche', async () => {
    const page = (data: unknown[], next?: string) => ({
      object: 'list',
      has_more: next !== undefined,
      ...(next === undefined ? {} : { next_page: next }),
      data,
    });
    const getJson = vi
      .fn<(url: string) => Promise<unknown>>()
      .mockResolvedValueOnce(page([en('1')], 'https://api.scryfall.com/cards/search?page=2'))
      // Un total illisible ne fait pas refuser la page : il est ignoré.
      .mockResolvedValueOnce({ ...page([en('2')]), total_cards: 'beaucoup' })
      .mockRejectedValueOnce(new ScryfallError('http', 'Aucune carte', 404));
    const { lignes, onProgress } = journal();

    await new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient).fetchSetCards(
      'tst',
      [],
      { onProgress },
    );

    expect(lignes.slice(1)).toEqual([
      'english | en running 1/? p1/? | fr waiting 0/? p0/? | en-1',
      'french | en done 2/2 p2/2 | fr waiting 0/? p0/? | en-1 en-2',
      'french | en done 2/2 p2/2 | fr done 0/0 p0/0 | en-1 en-2',
    ]);
  });

  it('un total annoncé trop petit n’est jamais dépassé à l’écran : il suit ce qui est reçu', async () => {
    const page = (data: unknown[], total: number, next?: string) => ({
      object: 'list',
      total_cards: total,
      has_more: next !== undefined,
      ...(next === undefined ? {} : { next_page: next }),
      data,
    });
    const suite = 'https://api.scryfall.com/cards/search?page=';
    const getJson = vi
      .fn<(url: string) => Promise<unknown>>()
      .mockResolvedValueOnce(page([en('1'), en('2')], 3, `${suite}2`))
      .mockResolvedValueOnce(page([en('3'), en('4')], 3, `${suite}3`))
      .mockResolvedValueOnce(page([en('5')], 3))
      .mockRejectedValueOnce(new ScryfallError('http', 'Aucune carte', 404));
    const pas: CardFetchProgress[] = [];

    await new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient).fetchSetCards(
      'tst',
      [],
      { onProgress: (progress) => pas.push(progress) },
    );

    for (const { english } of pas.slice(1)) {
      expect(english.cardsExpected).toBeGreaterThanOrEqual(english.cardsReceived);
      expect(english.pagesExpected).toBeGreaterThanOrEqual(english.pagesReceived);
    }
    // Tant qu'une page est attendue, la recherche n'est pas dite finie.
    expect(pas[2]?.english).toEqual({
      status: 'running',
      cardsReceived: 4,
      cardsExpected: 4,
      pagesReceived: 2,
      pagesExpected: 3,
    });
    expect(pas.at(-1)?.english).toMatchObject({
      status: 'done',
      cardsExpected: 5,
      pagesExpected: 3,
    });
  });

  describe('l’ordre des cartes pendant le téléchargement', () => {
    // Une extension et son bonus, cherchés ensemble. Scryfall range par code d'extension : les
    // cartes du bonus « bon » arrivent avant celles de « tst ».
    const bonus = (n: string, o: Record<string, unknown> = {}) =>
      en(n, { set: 'bon', id: `id-bon-${n}`, oracle_id: `bonus-${n}`, ...o });
    const melee: FakeSetPrints = {
      english: [
        bonus('1'),
        bonus('2'),
        en('1'),
        en('2'),
        en('3'),
        en('4'),
        en('5'),
        en('177'),
        en('178'),
      ],
      french: [
        fakeFrenchCard({
          set: 'bon',
          collector_number: '2',
          id: 'id-bonfr-2',
          oracle_id: 'bonus-2',
        }),
        fr('1'),
        // Même numéro, autre carte : la française remplace l'anglaise, sans en garder l'identifiant.
        fr('3', { oracle_id: 'autre-carte' }),
        fr('5'),
        // N'existe qu'en français.
        fr('90'),
        // La jumelle de l'anglaise n° 177, sous un numéro au signe typographique.
        fr('177†', { oracle_id: 'oracle-177' }),
        fr('178'),
      ],
    };

    it('deux cartes déjà montrées ne changent jamais de place l’une par rapport à l’autre', async () => {
      const { catalog } = catalogue({ tst: melee }, 2);
      const { listes, onProgress } = journal();

      const cards = await catalog.fetchSetCards('tst', ['bon'], { onProgress });

      expect(listes.length).toBeGreaterThan(8);
      for (let i = 1; i < listes.length; i++) {
        expect(memeOrdre(listes[i - 1] ?? [], listes[i] ?? [])).toBe(true);
        // Aucune carte ne disparaît d'une page à la suivante, sauf une anglaise que remplace
        // la française d'une autre carte au même numéro.
        expect((listes[i] ?? []).length).toBeGreaterThanOrEqual((listes[i - 1] ?? []).length);
      }
      // À la fin : l'extension d'abord, puis son bonus ; les françaises seules en queue.
      expect(cards.map((c) => `${c.set} ${c.collectorNumber} ${c.lang}`)).toEqual([
        'tst 1 fr',
        'tst 2 en',
        'tst 3 fr',
        'tst 4 en',
        'tst 5 fr',
        'tst 177† fr',
        'tst 178 fr',
        'tst 90 fr',
        'bon 1 en',
        'bon 2 fr',
      ]);
      expect(listes.at(-1)).toEqual(cards);
    });

    it('les cartes de l’extension passent devant celles de son bonus dès qu’elles arrivent', async () => {
      const { catalog } = catalogue({ tst: melee }, 2);
      const { listes, onProgress } = journal();

      await catalog.fetchSetCards('tst', ['bon'], { onProgress });

      // Première page : les deux cartes du bonus. Deuxième : deux cartes de l'extension, rangées
      // devant, comme dans le résultat ; celles du bonus gardent leur ordre.
      expect(listes[1]?.map((c) => c.id)).toEqual(['id-bon-1', 'id-bon-2']);
      expect(listes[2]?.map((c) => c.id)).toEqual(['id-en-1', 'id-en-2', 'id-bon-1', 'id-bon-2']);
    });

    it('la française au signe typographique attend la fin : l’anglaise garde sa place jusque-là', async () => {
      const { catalog } = catalogue({ tst: melee }, 2);
      const { listes, onProgress } = journal();

      const cards = await catalog.fetchSetCards('tst', ['bon'], { onProgress });

      // Tant que des françaises sont attendues, « 177† » n'est montrée nulle part : la n° 177
      // française pourrait encore arriver. L'anglaise reste, sans que rien ne la dise remplacée.
      const partielles = listes.slice(0, -1);
      expect(partielles.some((liste) => liste.some((c) => c.collectorNumber === '177†'))).toBe(
        false,
      );
      for (const liste of partielles.filter((l) => l.some((c) => c.set === 'tst'))) {
        expect(liste.some((c) => c.englishId === 'id-en-177')).toBe(false);
      }
      expect(partielles.at(-1)?.find((c) => c.collectorNumber === '177')?.id).toBe('id-en-177');
      // À la fin, elle prend la place de sa jumelle.
      const finale = cards.find((c) => c.collectorNumber === '177†');
      expect(finale).toMatchObject({ id: 'id-fr-177†', englishId: 'id-en-177' });
      const place = (liste: Card[], numero: string) =>
        liste.filter((c) => c.set === 'tst').findIndex((c) => c.collectorNumber === numero);
      expect(place(cards, '177†')).toBe(place(partielles.at(-1) ?? [], '177'));
    });

    it('si la n° 177 française arrive après « 177† », aucun lot n’a pris le mauvais identifiant entre-temps', async () => {
      const piege: FakeSetPrints = {
        english: [en('176'), en('177')],
        // « 177† » sur la première page, la vraie jumelle « 177 » sur la seconde.
        french: [fr('176'), fr('177†', { oracle_id: 'oracle-177' }), fr('177')],
      };
      const { catalog } = catalogue({ tst: piege }, 2);
      const { listes, onProgress } = journal();

      const cards = await catalog.fetchSetCards('tst', [], { onProgress });

      // Jamais, à aucun moment, « 177† » n'a été dite la remplaçante de l'anglaise n° 177.
      for (const liste of listes) {
        expect(liste.find((c) => c.englishId === 'id-en-177')?.id ?? 'id-fr-177').toBe('id-fr-177');
      }
      expect(cards.map((c) => [c.id, c.englishId])).toEqual([
        ['id-fr-176', 'id-en-176'],
        ['id-fr-177', 'id-en-177'],
        ['id-fr-177†', undefined],
      ]);
    });

    it('ce que dit une liste partielle sur les identifiants remplacés reste vrai dans le résultat', async () => {
      const { catalog } = catalogue({ tst: melee }, 3);
      const { listes, onProgress } = journal();

      const cards = await catalog.fetchSetCards('tst', ['bon'], { onProgress });

      const remplaces = (liste: Card[]) =>
        liste.flatMap((c) => (c.englishId === undefined ? [] : [`${c.englishId} → ${c.id}`]));
      const finales = new Set(remplaces(cards));
      for (const liste of listes) {
        for (const paire of remplaces(liste)) expect(finales.has(paire)).toBe(true);
      }
    });
  });

  describe('arrêt en route', () => {
    it('l’erreur remonte, après que les cartes des pages reçues ont été remises', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 3, erreur: PANNE_RESEAU() },
      ]);
      const { lignes, onProgress } = journal();

      await expect(catalog.fetchSetCards('tst', [], { onProgress })).rejects.toMatchObject({
        kind: 'network',
      });

      expect(demandes).toEqual(['en 1', 'en 2', 'en 3']);
      expect(lignes.at(-1)).toBe(
        'english | en running 4/5 p2/3 | fr waiting 0/? p0/? | en-1 en-2 en-3 en-4',
      );
    });

    it('la demande suivante ne redemande que la suite, et rend la liste complète', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 3, erreur: TROP_DE_REQUETES() },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ status: 429 });
      demandes.length = 0;
      const { lignes, onProgress } = journal();

      const cards = await catalog.fetchSetCards('tst', [], { onProgress });

      // Ni la page 1 ni la page 2 des anglaises ne sont redemandées.
      expect(demandes).toEqual(['en 3', 'fr 1', 'fr 2']);
      // Le premier appel redit où en était le téléchargement, avec ses cartes.
      expect(lignes[0]).toBe(
        'english | en running 4/5 p2/3 | fr waiting 0/? p0/? | en-1 en-2 en-3 en-4',
      );
      expect(cards.map((c) => c.id)).toEqual(
        (await catalogue({ tst }, 2).catalog.fetchSetCards('tst')).map((c) => c.id),
      );
    });

    it('une reprise menée au bout n’est pas resservie de mémoire : la demande d’après refait ses requêtes', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 3, erreur: TROP_DE_REQUETES() },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ status: 429 });
      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      demandes.length = 0;

      // Dans le quart d'heure : le téléchargement repris est fini, il n'y a plus rien à
      // reprendre. Le cache de l'appareil décide s'il faut redemander, pas cette mémoire.
      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes).toEqual(['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2']);
    });

    it('arrêté pendant les françaises : les anglaises ne sont pas redemandées', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'fr', page: 2, erreur: PANNE_RESEAU() },
      ]);
      const premier = journal();
      await expect(
        catalog.fetchSetCards('tst', [], { onProgress: premier.onProgress }),
      ).rejects.toMatchObject({ kind: 'network' });
      // Toutes les cartes sont là, certaines encore en anglais.
      expect(premier.lignes.at(-1)).toBe(
        'french | en done 5/5 p3/3 | fr running 2/4 p1/2 | fr-1 fr-2 en-3 en-4 en-5',
      );
      demandes.length = 0;
      const second = journal();

      const cards = await catalog.fetchSetCards('tst', [], { onProgress: second.onProgress });

      expect(demandes).toEqual(['fr 2']);
      expect(second.lignes).toEqual([
        'french | en done 5/5 p3/3 | fr running 2/4 p1/2 | fr-1 fr-2 en-3 en-4 en-5',
        'french | en done 5/5 p3/3 | fr done 4/4 p2/2 | fr-1 fr-2 en-3 fr-4 en-5 fr-6',
      ]);
      expect(cards).toHaveLength(6);
    });

    it('pendant l’arrêt des appels, redemander ne perd rien de ce qui était reçu', async () => {
      const aLArret = () =>
        new ScryfallError('paused', 'Appels à Scryfall à l’arrêt', undefined, {
          retryAfterMs: 20_000,
        });
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 2, erreur: TROP_DE_REQUETES() },
        { lang: 'en', page: 2, erreur: aLArret() },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ status: 429 });
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'paused' });
      demandes.length = 0;

      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes).toEqual(['en 2', 'en 3', 'fr 1', 'fr 2']);
    });

    it('rien de reçu avant la panne : la demande suivante repart du début', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 1, erreur: PANNE_RESEAU() },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });

      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes).toEqual(['en 1', 'en 1', 'en 2', 'en 3', 'fr 1', 'fr 2']);
    });

    it('passé un quart d’heure, la demande suivante repart de la première page', async () => {
      let heure = 1_000_000;
      const { catalog, demandes } = catalogue(
        { tst },
        2,
        [{ lang: 'en', page: 3, erreur: PANNE_RESEAU() }],
        () => heure,
      );
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });
      demandes.length = 0;
      heure += RESUME_MAX_AGE_MS;
      const { lignes, onProgress } = journal();

      await expect(catalog.fetchSetCards('tst', [], { onProgress })).resolves.toHaveLength(6);

      expect(demandes).toEqual(['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2']);
      expect(lignes[0]).toBe('english | en waiting 0/? p0/? | fr waiting 0/? p0/? | ');
    });

    it('juste avant le quart d’heure, il est encore repris ; une horloge qui recule ne le reprend pas', async () => {
      let heure = 1_000_000;
      const pannes = [
        { lang: 'en' as const, page: 3, erreur: PANNE_RESEAU() },
        { lang: 'fr' as const, page: 1, erreur: PANNE_RESEAU() },
      ];
      const { catalog, demandes } = catalogue({ tst }, 2, pannes, () => heure);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });
      demandes.length = 0;
      heure += RESUME_MAX_AGE_MS - 1;
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });
      expect(demandes).toEqual(['en 3', 'fr 1']);

      // L'horloge de l'appareil a reculé : l'âge du téléchargement n'a plus de sens.
      demandes.length = 0;
      heure = 0;
      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes).toEqual(['en 1', 'en 2', 'en 3', 'fr 1', 'fr 2']);
    });

    it('une réponse illisible n’est pas une coupure : rien n’est gardé pour la suite', async () => {
      const { catalog, demandes } = catalogue({ tst }, 2, [
        {
          lang: 'en',
          page: 2,
          erreur: new ScryfallError('invalid-response', 'Réponse Scryfall illisible'),
        },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({
        kind: 'invalid-response',
      });
      demandes.length = 0;

      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes[0]).toBe('en 1');
    });

    it('une page introuvable en cours de route est une coupure, pas la fin de la liste', async () => {
      // Scryfall répond 404 à une recherche sans résultat : vrai pour la première page
      // seulement. Plus loin, c'est une page qui manque, et la liste serait tronquée.
      const { catalog, demandes } = catalogue({ tst }, 2, [
        { lang: 'en', page: 2, erreur: new ScryfallError('http', 'Page introuvable', 404) },
      ]);
      const { lignes, onProgress } = journal();

      await expect(catalog.fetchSetCards('tst', [], { onProgress })).rejects.toMatchObject({
        kind: 'http',
        status: 404,
      });
      // Les françaises ne sont pas demandées derrière une liste anglaise incomplète.
      expect(demandes).toEqual(['en 1', 'en 2']);
      expect(lignes.at(-1)).toBe('english | en running 2/5 p1/3 | fr waiting 0/? p0/? | en-1 en-2');

      // La demande suivante reprend à la page qui manquait.
      demandes.length = 0;
      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes).toEqual(['en 2', 'en 3', 'fr 1', 'fr 2']);
    });

    it('une recherche qui finit avec moins de fiches qu’annoncé n’est pas rendue comme complète', async () => {
      // Cinq fiches annoncées ; la deuxième page dit qu'il n'y en a plus, à quatre.
      const adresse = 'https://api.scryfall.com/cards/search?q=set%3Atst+lang%3Aen&page=2';
      const pages: Record<string, unknown> = {
        'en 1': {
          object: 'list',
          total_cards: 5,
          has_more: true,
          next_page: adresse,
          data: [en('1'), en('2')],
        },
        'en 2': { object: 'list', total_cards: 5, has_more: false, data: [en('3'), en('4')] },
      };
      const demandes: string[] = [];
      const getJson = vi.fn((url: string) => {
        const { searchParams } = new URL(url, 'https://api.scryfall.com');
        const lang = (searchParams.get('q') ?? '').includes('lang:fr') ? 'fr' : 'en';
        const cle = `${lang} ${searchParams.get('page') ?? '1'}`;
        demandes.push(cle);
        return cle in pages
          ? Promise.resolve(pages[cle])
          : Promise.reject(new ScryfallError('http', 'Aucune carte', 404));
      });
      const catalog = new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient);

      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({
        kind: 'invalid-response',
        message: expect.stringContaining('4 fiches reçues sur 5') as unknown,
      });
      expect(demandes).toEqual(['en 1', 'en 2']);

      // Rien à reprendre : la demande suivante repart de la première page.
      demandes.length = 0;
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({
        kind: 'invalid-response',
      });
      expect(demandes).toEqual(['en 1', 'en 2']);
    });

    describe('le total annoncé change d’une page à l’autre', () => {
      /** Un catalogue dont les deux pages anglaises annoncent chacune leur total. */
      const deuxPages = (premier: number, second: number | undefined) => {
        const getJson = vi
          .fn<(url: string) => Promise<unknown>>()
          .mockResolvedValueOnce({
            object: 'list',
            total_cards: premier,
            has_more: true,
            next_page: 'https://api.scryfall.com/cards/search?page=2',
            data: [en('1'), en('2')],
          })
          .mockResolvedValueOnce({
            object: 'list',
            ...(second === undefined ? {} : { total_cards: second }),
            has_more: false,
            data: [en('3')],
          })
          .mockRejectedValue(new ScryfallError('http', 'Aucune carte', 404));
        return new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient);
      };

      it('il baisse (une carte retirée entre-temps) : le dernier fait foi, la liste est complète', async () => {
        await expect(deuxPages(4, 3).fetchSetCards('tst')).resolves.toHaveLength(3);
      });

      it('la dernière page ne le redonne pas : celui d’avant sert encore, une fiche manquante se voit', async () => {
        await expect(deuxPages(4, undefined).fetchSetCards('tst')).rejects.toMatchObject({
          kind: 'invalid-response',
          message: expect.stringContaining('3 fiches reçues sur 4') as unknown,
        });
      });
    });

    it('chaque extension garde sa propre reprise, et une autre liste de bonus repart du début', async () => {
      const autre: FakeSetPrints = { english: [en('1', { set: 'aut' }), en('2', { set: 'aut' })] };
      const { catalog, demandes } = catalogue({ tst, aut: autre }, 1, [
        { lang: 'en', page: 2, erreur: PANNE_RESEAU() },
      ]);
      await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });
      demandes.length = 0;

      // Une autre extension : rien de « tst » ne s'y mêle.
      const cartes = await catalog.fetchSetCards('aut');
      expect(cartes.map((c) => c.set)).toEqual(['aut', 'aut']);
      expect(demandes).toEqual(['en 1', 'en 2', 'fr 1']);

      // La même extension, demandée avec un bonus : une autre recherche, depuis la page 1.
      demandes.length = 0;
      await catalog.fetchSetCards('tst', ['bon']);
      expect(demandes[0]).toBe('en 1');

      // Et demandée seule, comme la première fois : reprise à la page 2.
      demandes.length = 0;
      await expect(catalog.fetchSetCards('tst')).resolves.toHaveLength(6);
      expect(demandes[0]).toBe('en 2');
    });
  });
});
