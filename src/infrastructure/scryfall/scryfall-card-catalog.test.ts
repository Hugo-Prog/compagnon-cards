import { describe, expect, it, vi } from 'vitest';
import { fakeFrenchCard, fakeList, fakeScryfallCard } from '../../test/scryfall-fakes';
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

  it('garde la grande image quand Scryfall la donne, et s’en passe sinon', async () => {
    const sansGrande = fakeScryfallCard({ collector_number: '2', name: 'Other' });
    const { catalog } = fakeClient(
      fakeList([
        fakeScryfallCard(),
        {
          ...sansGrande,
          image_uris: {
            small: sansGrande.image_uris.small,
            normal: sansGrande.image_uris.normal,
            art_crop: sansGrande.image_uris.art_crop,
          },
        },
      ]),
      fakeList([]),
    );
    const [avec, sans] = await catalog.fetchSetCards('tst');

    expect(avec?.images).toEqual({
      small: 'https://cards.example.test/small/en/1.jpg',
      normal: 'https://cards.example.test/normal/en/1.jpg',
      large: 'https://cards.example.test/large/en/1.jpg',
      artCrop: 'https://cards.example.test/art_crop/en/1.jpg',
    });
    expect(sans?.images).toEqual({
      small: 'https://cards.example.test/small/en/2.jpg',
      normal: 'https://cards.example.test/normal/en/2.jpg',
      artCrop: 'https://cards.example.test/art_crop/en/2.jpg',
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
