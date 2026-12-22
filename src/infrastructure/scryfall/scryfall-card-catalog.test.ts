import { describe, expect, it, vi } from 'vitest';
import {
  fakeFrenchCard,
  fakeJpegImageUris,
  fakeList,
  fakeScryfallCard,
  fakeWebpImageUris,
} from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { ScryfallCardCatalog } from './scryfall-card-catalog';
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
        artCrop: webp.art,
      });
    });

    it('accepte une carte qui n’a que les nouvelles clés (après le 1er janvier 2027)', async () => {
      expect(await imagesOf(webp)).toEqual({
        small: webp.thumb,
        normal: webp.grid,
        artCrop: webp.art,
      });
    });

    it('accepte une carte qui n’a que les anciennes clés', async () => {
      expect(await imagesOf(jpeg)).toEqual({
        small: jpeg.small,
        normal: jpeg.normal,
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
      expect(images).toEqual({ small: webp.grid, normal: webp.grid, artCrop: undefined });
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
