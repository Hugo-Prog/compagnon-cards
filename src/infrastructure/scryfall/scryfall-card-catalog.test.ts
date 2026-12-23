import { describe, expect, it, vi } from 'vitest';
import { CARDS_FORMAT, createLoadSetCards } from '../../application/cards/load-set-cards';
import type { CachedCards } from '../../application/ports/card-store';
import { makeCard } from '../../test/fixtures';
import {
  fakeFrenchCard,
  fakeJpegImageUris,
  fakeList,
  fakeScryfallCard,
  fakeWebpImageUris,
} from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { ScryfallCardCatalog } from './scryfall-card-catalog';
import { cardBackImage } from './mappers';
import { ScryfallError } from './scryfall-error';

const introuvable = new ScryfallError('http', 'Aucune carte', 404);

/** Faux client : chaque appel renvoie (ou lève) l'élément suivant de la liste. */
function fakeClient(...answers: unknown[]) {
  const getJson = vi.fn<(url: string) => Promise<unknown>>();
  for (const a of answers) {
    if (a instanceof Error) getJson.mockRejectedValueOnce(a);
    else getJson.mockResolvedValueOnce(a);
  }
  return { catalog: new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient), getJson };
}

const query = (url: string | undefined) => new URL(url ?? '', 'https://api.test').searchParams;

describe('ScryfallCardCatalog', () => {
  it('cherche les impressions anglaises puis françaises de l’extension', async () => {
    const { catalog, getJson } = fakeClient(fakeList([fakeScryfallCard()]), introuvable);
    await catalog.fetchSetCards('tst');

    expect(query(getJson.mock.calls[0]?.[0]).get('q')).toBe('set:tst lang:en game:paper');
    expect(query(getJson.mock.calls[1]?.[0]).get('q')).toBe('set:tst lang:fr game:paper');
    expect(query(getJson.mock.calls[0]?.[0]).get('unique')).toBe('prints');
  });

  it('cherche aussi les extensions bonus et distingue les numéros identiques', async () => {
    const { catalog, getJson } = fakeClient(
      fakeList([
        fakeScryfallCard({ set: 'bon', collector_number: '1', id: 'bon-1', name: 'Bonus' }),
        fakeScryfallCard({ collector_number: '1' }),
      ]),
      fakeList([fakeFrenchCard({ collector_number: '1' })]),
    );
    const cards = await catalog.fetchSetCards('tst', ['bon']);

    expect(query(getJson.mock.calls[0]?.[0]).get('q')).toBe(
      '(set:tst or set:bon) lang:en game:paper',
    );
    expect(cards.map((c) => [c.set, c.collectorNumber, c.lang])).toEqual([
      ['tst', '1', 'fr'],
      ['bon', '1', 'en'],
    ]);
  });

  it('garde le nom de collection, celui de l’anglaise si la française n’en a pas', async () => {
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard({ collector_number: '1', flavor_name: 'Armed Octopus' }),
        fakeScryfallCard({ collector_number: '2', flavor_name: 'Other Octopus' }),
      ]),
      fakeList([
        fakeFrenchCard({ collector_number: '1', flavor_name: 'Pieuvre armée' }),
        fakeFrenchCard({ collector_number: '2' }),
      ]),
    );
    const cards = await catalog.fetchSetCards('tst');

    expect(cards.map((c) => c.flavorName)).toEqual(['Pieuvre armée', 'Other Octopus']);
  });

  it('préfère l’impression française et garde l’anglaise sinon', async () => {
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard({ collector_number: '1' }),
        fakeScryfallCard({ collector_number: '2', name: 'Other' }),
      ]),
      fakeList([fakeFrenchCard({ collector_number: '1' })]),
    );
    const cards = await catalog.fetchSetCards('tst');

    expect(cards.map((c) => [c.collectorNumber, c.lang, c.printedName])).toEqual([
      ['1', 'fr', 'Ours de test'],
      ['2', 'en', undefined],
    ]);
    expect(cards[0]?.name).toBe('Test Bear');
    expect(cards[0]?.images?.normal).toContain('/fr/');
  });

  it('prend les images anglaises quand la française n’est pas scannée', async () => {
    const { catalog } = fakeClient(
      fakeList([fakeScryfallCard()]),
      fakeList([fakeFrenchCard({ image_status: 'placeholder' })]),
    );
    const [card] = await catalog.fetchSetCards('tst');

    expect(card?.printedName).toBe('Ours de test');
    expect(card?.images?.normal).toContain('/en/');
  });

  it('marque « dans les boosters » une carte dont l’une des deux impressions l’est', async () => {
    // La marque appartient à l'emplacement de collection, pas à la langue : il suffit qu'une
    // des deux impressions la porte.
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard({ collector_number: '1', booster: true }),
        fakeScryfallCard({ collector_number: '2', booster: false }),
        fakeScryfallCard({ collector_number: '3', booster: false }),
        fakeScryfallCard({ collector_number: '4', booster: true }),
        fakeScryfallCard({ collector_number: '5', booster: false }),
      ]),
      fakeList([
        fakeFrenchCard({ collector_number: '1', booster: false }),
        fakeFrenchCard({ collector_number: '2', booster: true }),
        fakeFrenchCard({ collector_number: '3', booster: false }),
        // Sans image française : les images anglaises, et toujours la marque réunie.
        fakeFrenchCard({ collector_number: '4', booster: false, image_status: 'placeholder' }),
        // Sans impression anglaise : la marque de la française seule.
        fakeFrenchCard({ collector_number: '6', booster: false }),
        fakeFrenchCard({ collector_number: '7', booster: true }),
      ]),
    );
    const cards = await catalog.fetchSetCards('tst');

    expect(cards.map((c) => [c.collectorNumber, c.lang, c.booster])).toEqual([
      ['1', 'fr', true],
      ['2', 'fr', true],
      ['3', 'fr', false],
      ['4', 'fr', true],
      ['5', 'en', false],
      ['6', 'fr', false],
      ['7', 'fr', true],
    ]);
    expect(cards[3]?.images?.normal).toContain('/en/');
  });

  it('garde la grande image quand Scryfall la donne, et s’en passe sinon', async () => {
    const webp = fakeWebpImageUris();
    const deux = fakeWebpImageUris('en', '2');
    const sansGrande = { thumb: deux.thumb, grid: deux.grid, art: deux.art, jpeg: deux.jpeg };
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard(),
        fakeScryfallCard({ collector_number: '2', name: 'Other', image_uris: sansGrande }),
      ]),
      fakeList([]),
    );
    const [avec, sans] = await catalog.fetchSetCards('tst');

    // La grande image est la version WebP `display` (672 × 936), qui remplace le JPEG `large`.
    expect(avec?.images).toEqual({
      small: webp.thumb,
      normal: webp.grid,
      large: webp.display,
      artCrop: webp.art,
    });
    expect(sans?.images).toEqual({
      small: sansGrande.thumb,
      normal: sansGrande.grid,
      artCrop: sansGrande.art,
    });
  });

  it('garde la marque de sécurité, la bordure et l’identifiant d’illustration', async () => {
    const carte = fakeScryfallCard({
      security_stamp: 'triangle',
      border_color: 'borderless',
      full_art: true,
      illustration_id: 'illu-1',
    });
    const { catalog } = fakeClient(fakeList([carte]), introuvable);
    const [card] = await catalog.fetchSetCards('tst');
    expect(card).toMatchObject({
      securityStamp: 'triangle',
      borderColor: 'borderless',
      fullArt: true,
      illustrationId: 'illu-1',
    });
  });

  it('garde ce qui distingue les versions : cadre, effets, sans texte, numéros d’attraction', async () => {
    const vitrine = fakeScryfallCard({
      collector_number: '1',
      frame: '2015',
      frame_effects: ['legendary', 'showcase'],
      textless: true,
      attraction_lights: [2, 6],
    });
    const courante = fakeScryfallCard({ collector_number: '2', frame: '1997', textless: false });
    const { catalog } = fakeClient(fakeList([vitrine, courante]), introuvable);
    const cards = await catalog.fetchSetCards('tst');

    expect(cards[0]).toMatchObject({
      frame: '2015',
      frameEffects: ['legendary', 'showcase'],
      textless: true,
      attractionLights: [2, 6],
    });
    expect(cards[1]).toMatchObject({ frame: '1997', textless: false });
    // Une carte sans effet de cadre n'en invente pas.
    expect(cards[1]?.frameEffects).toBeUndefined();
    expect(cards[1]?.attractionLights).toBeUndefined();
  });

  it('garde une carte dont un de ces champs a une forme inattendue, sans le champ', async () => {
    const bizarre = fakeScryfallCard({
      frame: 2015,
      frame_effects: 'showcase',
      textless: 'non',
      attraction_lights: ['deux'],
    });
    const { catalog } = fakeClient(fakeList([bizarre]), introuvable);
    const cards = await catalog.fetchSetCards('tst');

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ collectorNumber: '1', name: 'Test Bear' });
    expect(cards[0]?.frame).toBeUndefined();
    expect(cards[0]?.frameEffects).toBeUndefined();
    expect(cards[0]?.textless).toBeUndefined();
    expect(cards[0]?.attractionLights).toBeUndefined();
  });

  it('donne à l’impression française l’illustration et le cadre de son impression anglaise', async () => {
    // L'aspect d'une carte se lit sur sa fiche anglaise, en bloc (voir
    // `french-english-pairs.test.ts`) : ce que la fiche française en dit n'est pas gardé.
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard({
          collector_number: '1',
          illustration_id: 'illu-en-1',
          frame: '2015',
          frame_effects: ['showcase'],
        }),
        fakeScryfallCard({
          collector_number: '2',
          illustration_id: 'illu-en-2',
          frame: '2015',
          frame_effects: ['legendary'],
        }),
        // La même œuvre que le n° 1, en impression brillante qui n'existe qu'en anglais.
        fakeScryfallCard({ collector_number: '9', illustration_id: 'illu-en-1', frame: '2015' }),
      ]),
      fakeList([
        // Une impression française pas encore scannée n'a pas toujours son illustration.
        fakeFrenchCard({ collector_number: '1', image_status: 'placeholder' }),
        fakeFrenchCard({
          collector_number: '2',
          illustration_id: 'illu-fr-2',
          frame: '1997',
          frame_effects: ['extendedart'],
        }),
      ]),
    );
    const cards = await catalog.fetchSetCards('tst');

    expect(cards.map((c) => [c.collectorNumber, c.lang, c.illustrationId, c.frame])).toEqual([
      ['1', 'fr', 'illu-en-1', '2015'],
      ['2', 'fr', 'illu-en-2', '2015'],
      ['9', 'en', 'illu-en-1', '2015'],
    ]);
    expect(cards.map((c) => c.frameEffects)).toEqual([['showcase'], ['legendary'], undefined]);
  });

  it('donne à une recto verso française l’illustration de sa face avant anglaise', async () => {
    const faces = (lang: string, illustration: string | undefined) => [
      {
        name: 'Day',
        type_line: 'Creature',
        illustration_id: illustration,
        image_uris: fakeScryfallCard({ lang }).image_uris,
      },
      { name: 'Night', type_line: 'Creature', image_uris: fakeScryfallCard({ lang }).image_uris },
    ];
    const recto = { layout: 'transform', image_uris: undefined };
    const { catalog } = fakeClient(
      fakeList([fakeScryfallCard({ ...recto, card_faces: faces('en', 'illu-jour') })]),
      fakeList([fakeFrenchCard({ ...recto, card_faces: faces('fr', undefined) })]),
    );
    const [card] = await catalog.fetchSetCards('tst');

    expect(card?.lang).toBe('fr');
    expect(card?.illustrationId).toBe('illu-jour');
    // Ses propres images restent les siennes.
    expect(card?.faces?.[0]?.images?.normal).toContain('/fr/');
  });

  it('donne l’adresse de l’image du dos, rangée par les deux premiers caractères', async () => {
    // Identifiant fictif, écrit à la main.
    const carte = fakeScryfallCard({ card_back_id: 'ABCDEF01-2345-4678-9abc-def012345678' });
    const sansDos = fakeScryfallCard({ id: 'sans-dos', collector_number: '2' });
    const { catalog } = fakeClient(fakeList([carte, sansDos]), introuvable);
    const cards = await catalog.fetchSetCards('tst');
    expect(cards.find((c) => c.id !== 'sans-dos')?.backImage).toBe(
      'https://backs.scryfall.io/large/a/b/abcdef01-2345-4678-9abc-def012345678.jpg',
    );
    expect(cards.find((c) => c.id === 'sans-dos')?.backImage).toBeUndefined();
  });

  it('n’écrit aucune adresse de dos à partir d’un identifiant inattendu', () => {
    expect(cardBackImage('../../ailleurs')).toBeUndefined();
    expect(cardBackImage(undefined)).toBeUndefined();
  });

  it('convertit une carte recto verso, images et couleurs par face', async () => {
    const face = (name: string, colors: string[], lang = 'en') => ({
      name,
      mana_cost: '{U}',
      type_line: 'Creature — Human',
      oracle_text: 'Flying',
      colors,
      illustration_id: `illu-${name}`,
      image_uris: fakeScryfallCard({ lang, collector_number: name }).image_uris,
    });
    const recto = fakeScryfallCard({
      name: 'Day // Night',
      layout: 'transform',
      colors: undefined,
      type_line: undefined,
      cmc: undefined,
      image_uris: undefined,
      card_faces: [face('Day', ['U']), face('Night', ['B'])],
    });
    const { catalog } = fakeClient(fakeList([recto]), introuvable);
    const [card] = await catalog.fetchSetCards('tst');

    expect(card?.images).toBeUndefined();
    expect(card?.faces?.map((f) => f.name)).toEqual(['Day', 'Night']);
    expect(card?.faces?.[1]?.images?.normal).toContain('Night');
    expect(card?.colors).toEqual(['U', 'B']);
    expect(card?.typeLine).toBe('Creature — Human // Creature — Human');
    expect(card?.cmc).toBe(0);
    // L'illustration de la face visible.
    expect(card?.illustrationId).toBe('illu-Day');
  });

  it('garde les textes français d’une recto verso sans images françaises', async () => {
    const faces = (lang: string) => [
      {
        name: 'Day',
        printed_name: lang === 'fr' ? 'Jour' : undefined,
        type_line: 'Creature',
        image_uris: fakeScryfallCard({ lang }).image_uris,
      },
      { name: 'Night', type_line: 'Creature', image_uris: fakeScryfallCard({ lang }).image_uris },
    ];
    const en = fakeScryfallCard({
      layout: 'transform',
      image_uris: undefined,
      card_faces: faces('en'),
    });
    const fr = fakeFrenchCard({
      layout: 'transform',
      image_status: 'missing',
      image_uris: undefined,
      card_faces: faces('fr').map((f) => ({ ...f, image_uris: undefined })),
    });
    const { catalog } = fakeClient(fakeList([en]), fakeList([fr]));
    const [card] = await catalog.fetchSetCards('tst');

    expect(card?.faces?.[0]?.printedName).toBe('Jour');
    expect(card?.faces?.[0]?.images?.normal).toContain('/en/');
  });

  describe('images WebP, avec repli sur les anciennes images JPEG', () => {
    /** Images de la seule carte anglaise renvoyée, telle que l'appli la garde. */
    async function imagesOf(image_uris: unknown) {
      const { catalog } = fakeClient(fakeList([fakeScryfallCard({ image_uris })]), introuvable);
      const cards = await catalog.fetchSetCards('tst');
      expect(cards).toHaveLength(1);
      return cards[0]?.images;
    }
    const webp = fakeWebpImageUris();
    const jpeg = fakeJpegImageUris();

    it('préfère les images WebP quand la carte porte les deux jeux de clés', async () => {
      expect(await imagesOf({ ...jpeg, ...webp })).toEqual({
        small: webp.thumb,
        normal: webp.grid,
        large: webp.display,
        artCrop: webp.art,
      });
    });

    it('accepte une carte qui n’a que les nouvelles clés (après le 1er janvier 2027)', async () => {
      expect(await imagesOf(webp)).toEqual({
        small: webp.thumb,
        normal: webp.grid,
        large: webp.display,
        artCrop: webp.art,
      });
    });

    it('accepte une carte qui n’a que les anciennes clés', async () => {
      expect(await imagesOf(jpeg)).toEqual({
        small: jpeg.small,
        normal: jpeg.normal,
        large: jpeg.large,
        artCrop: jpeg.art_crop,
      });
    });

    it('se replie sur « jpeg », le nouveau nom de « normal », sans image WebP de la carte', async () => {
      const images = await imagesOf({ thumb: webp.thumb, jpeg: webp.jpeg, normal: jpeg.normal });
      expect(images).toEqual({ small: webp.thumb, normal: webp.jpeg, artCrop: undefined });
    });

    it('remplace une taille manquante par l’autre plutôt que de perdre l’image', async () => {
      expect(await imagesOf({ jpeg: webp.jpeg })).toMatchObject({
        small: webp.jpeg,
        normal: webp.jpeg,
      });
      expect(await imagesOf({ thumb: webp.thumb })).toMatchObject({
        small: webp.thumb,
        normal: webp.thumb,
      });
    });

    it('ignore une adresse illisible sans refuser la carte', async () => {
      const images = await imagesOf({ ...webp, thumb: null, art: 'pas une adresse', png: 12 });
      expect(images).toEqual({
        small: webp.grid,
        normal: webp.grid,
        large: webp.display,
        artCrop: undefined,
      });
    });

    it('garde sans image une carte dont aucune adresse n’est utilisable', async () => {
      expect(await imagesOf({})).toBeUndefined();
      expect(await imagesOf({ art: webp.art, png: 'https://cards.example.test/png/1.png' })).toBe(
        undefined,
      );
      expect(await imagesOf(undefined)).toBeUndefined();
    });

    it('prend les images anglaises quand la française n’a aucune adresse utilisable', async () => {
      const { catalog } = fakeClient(
        fakeList([fakeScryfallCard({ image_uris: webp })]),
        fakeList([fakeFrenchCard({ image_uris: {} })]),
      );
      const [card] = await catalog.fetchSetCards('tst');

      expect(card?.printedName).toBe('Ours de test');
      expect(card?.images?.small).toBe(webp.thumb);
    });

    it('lit les images WebP de chaque face d’une carte recto verso', async () => {
      const recto = fakeScryfallCard({
        layout: 'transform',
        image_uris: undefined,
        card_faces: [
          { name: 'Day', image_uris: fakeWebpImageUris('en', 'day') },
          { name: 'Night', image_uris: fakeJpegImageUris('en', 'night') },
        ],
      });
      const { catalog } = fakeClient(fakeList([recto]), introuvable);
      const [card] = await catalog.fetchSetCards('tst');

      expect(card?.faces?.[0]?.images?.small).toBe(fakeWebpImageUris('en', 'day').thumb);
      expect(card?.faces?.[1]?.images?.normal).toBe(fakeJpegImageUris('en', 'night').normal);
    });
  });

  it('suit la pagination et ignore une carte inattendue', async () => {
    const suite = 'https://api.scryfall.com/cards/search?page=2';
    const { catalog, getJson } = fakeClient(
      fakeList(
        [fakeScryfallCard({ collector_number: '1' }), { object: 'card', bizarre: true }],
        suite,
      ),
      fakeList([fakeScryfallCard({ collector_number: '2' })]),
      introuvable,
    );
    const cards = await catalog.fetchSetCards('tst');

    expect(cards.map((c) => c.collectorNumber)).toEqual(['1', '2']);
    expect(getJson).toHaveBeenNthCalledWith(2, suite);
  });

  it('renvoie une liste vide pour une extension sans carte', async () => {
    const { catalog } = fakeClient(introuvable, introuvable);
    await expect(catalog.fetchSetCards('vide')).resolves.toEqual([]);
  });

  it('fait remonter les autres erreurs', async () => {
    const { catalog } = fakeClient(new ScryfallError('network', 'hors ligne'));
    await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'network' });
  });

  it('refuse une page qui n’est pas une liste', async () => {
    const { catalog } = fakeClient({ object: 'error' });
    await expect(catalog.fetchSetCards('tst')).rejects.toMatchObject({ kind: 'invalid-response' });
  });

  it('s’arrête sur une pagination sans fin', async () => {
    const boucle = fakeList([], 'https://api.scryfall.com/cards/search?page=2');
    const getJson = vi.fn(() => Promise.resolve(boucle));
    const catalog = new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient);
    await expect(catalog.fetchSetCards('tst')).rejects.toThrow('Trop de pages');
  });
});

/**
 * Deux façons de ne garder aucune carte, que le catalogue ne confond pas. Scryfall change la
 * forme de ses fiches : le schéma les refuse une à une, et ce n'est pas une extension vide mais
 * une réponse illisible, donc une erreur ; le cas d'usage ne garde rien et ne touche pas aux
 * cartes de l'appareil. Scryfall ne trouve rien (deux réponses 404) : l'extension est vide, et
 * cette liste vide se garde 7 jours comme une autre.
 */
describe('aucune carte gardée : fiches toutes refusées, ou extension sans carte', () => {
  const maintenant = new Date('2026-12-23T10:00:00Z');
  const ilYaHuitJours = new Date(maintenant.getTime() - 8 * 24 * 60 * 60 * 1000);
  // La forme d'une fiche que le schéma ne connaît pas : l'identifiant a changé de nom.
  const inconnue = (n: number) => {
    const { id, ...reste } = fakeScryfallCard({ collector_number: String(n) });
    return { ...reste, uuid: id };
  };
  const toutesRefusees = [
    fakeList([inconnue(1), inconnue(2), inconnue(3)]),
    fakeList([inconnue(1)]),
  ];

  function setup(answers: unknown[], entry?: CachedCards) {
    const { catalog, getJson } = fakeClient(...answers);
    const write = vi.fn(() => Promise.resolve());
    const charger = createLoadSetCards({
      catalog,
      store: {
        read: () => Promise.resolve(entry ?? null),
        list: () => Promise.resolve([]),
        write,
        readAll: () => Promise.resolve(entry?.cards ?? []),
      },
      clock: { now: () => maintenant },
    });
    return { catalog, charger, write, getJson };
  }

  it('fiches toutes refusées : une erreur « invalid-response », pas une liste vide', async () => {
    const { catalog } = setup(toutesRefusees);
    const erreur: unknown = await catalog.fetchSetCards('tst').catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(ScryfallError);
    expect(erreur).toMatchObject({ kind: 'invalid-response' });
    expect((erreur as ScryfallError).message).toContain('4 fiches reçues');
  });

  it('fiches toutes refusées, sans cache : le chargement échoue et rien n’est gardé', async () => {
    const { charger, write, getJson } = setup(toutesRefusees);
    await expect(charger('tst')).rejects.toMatchObject({ kind: 'invalid-response' });
    expect(getJson).toHaveBeenCalledTimes(2);
    expect(write).not.toHaveBeenCalled();
  });

  it('fiches toutes refusées, avec un cache de plus de 7 jours : ses cartes restent', async () => {
    const gardee = makeCard({ id: 'gardee' });
    const { charger, write } = setup(toutesRefusees, {
      cards: [gardee],
      fetchedAt: ilYaHuitJours,
      format: CARDS_FORMAT,
    });
    await expect(charger('tst')).resolves.toEqual({
      cards: [gardee],
      fetchedAt: ilYaHuitJours,
      source: 'stale-cache',
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('fiches toutes refusées, avec une liste vide de plus de 7 jours : l’erreur remonte', async () => {
    // L'extension était vide (ou illisible) à la dernière visite : cette liste vide ne sauve
    // aucune carte, et la servir cacherait que les fiches sont devenues illisibles.
    const { charger, write } = setup(toutesRefusees, {
      cards: [],
      fetchedAt: ilYaHuitJours,
      format: CARDS_FORMAT,
    });
    await expect(charger('tst')).rejects.toMatchObject({ kind: 'invalid-response' });
    expect(write).not.toHaveBeenCalled();
  });

  it('une seule fiche lisible suffit : les autres sont ignorées, sans erreur', async () => {
    // Les anglaises toutes refusées, une française lisible : l'extension n'est pas illisible.
    const { catalog } = setup([
      fakeList([inconnue(1), inconnue(2)]),
      fakeList([fakeFrenchCard({ collector_number: '1' })]),
    ]);
    const cards = await catalog.fetchSetCards('tst');
    expect(cards.map((c) => [c.collectorNumber, c.lang])).toEqual([['1', 'fr']]);
  });

  it('refus partiel : les fiches lisibles remplacent un cache de plus de 7 jours (limite connue)', async () => {
    // La règle ne voit que le refus complet. Ici toutes les anglaises sont refusées et une
    // seule française est lisible : elle remplace les trois cartes gardées, sans erreur. Ce
    // n'est pas le comportement souhaité à terme, c'est la limite écrite dans
    // `docs/versions/v0.5.0.md` (points ouverts, « Cartes refusées par le schéma ») : ce test la
    // fixe pour qu'elle ne change pas sans décision.
    const gardees = [1, 2, 3].map((n) => makeCard({ id: `gardee-${String(n)}` }));
    const { charger, write } = setup(
      [
        fakeList([inconnue(1), inconnue(2), inconnue(3)]),
        fakeList([fakeFrenchCard({ collector_number: '1' })]),
      ],
      { cards: gardees, fetchedAt: ilYaHuitJours, format: CARDS_FORMAT },
    );
    const result = await charger('tst');
    expect(result.source).toBe('network');
    expect(result.cards.map((c) => [c.collectorNumber, c.lang])).toEqual([['1', 'fr']]);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('rien trouvé chez Scryfall (deux réponses 404) : une liste vide, gardée 7 jours', async () => {
    const { charger, write, getJson } = setup([introuvable, introuvable]);
    await expect(charger('tst')).resolves.toEqual({
      cards: [],
      fetchedAt: maintenant,
      source: 'network',
    });
    expect(getJson).toHaveBeenCalledTimes(2);
    expect(write).toHaveBeenCalledWith(
      'tst',
      expect.objectContaining({ cards: [], fetchedAt: maintenant, format: CARDS_FORMAT }),
    );
  });

  it('rien trouvé, avec des cartes sur l’appareil : elles ne sont pas remplacées', async () => {
    const gardee = makeCard({ id: 'gardee' });
    const { charger, write } = setup([introuvable, introuvable], {
      cards: [gardee],
      fetchedAt: ilYaHuitJours,
      format: CARDS_FORMAT,
    });
    await expect(charger('tst')).resolves.toMatchObject({
      cards: [gardee],
      source: 'stale-cache',
    });
    expect(write).not.toHaveBeenCalled();
  });

  it('une page de recherche vide n’est pas une réponse illisible', async () => {
    const { catalog } = setup([fakeList([]), fakeList([])]);
    await expect(catalog.fetchSetCards('tst')).resolves.toEqual([]);
  });
});
