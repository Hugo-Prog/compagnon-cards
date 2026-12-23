import { describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/cards/card';
import { hiddenVersions } from '../../domain/cards/card-versions';
import {
  fakeFrenchCard,
  fakeList,
  fakeScryfallCard,
  fakeWebpImageUris,
} from '../../test/scryfall-fakes';
import type { ScryfallClient } from './scryfall-client';
import { ScryfallCardCatalog } from './scryfall-card-catalog';

/*
 * « L'aspect d'une impression se lit sur sa fiche anglaise ; la fiche française ne donne que la
 * langue. » Les cartes sont fictives, écrites à la main ; elles reproduisent les écarts relevés
 * entre fiches françaises et anglaises (effet de cadre absent, bordure fausse, illustration
 * intégrale dite à tort, numéro « † », artiste vide…).
 */

/** Une impression anglaise fictive, avec tout ce qu'il faut pour reconnaître sa version. */
function anglaise(numero: string, overrides: Record<string, unknown> = {}) {
  return fakeScryfallCard({
    collector_number: numero,
    illustration_id: `illu-${numero}`,
    frame: '2015',
    border_color: 'black',
    full_art: false,
    textless: false,
    ...overrides,
  });
}

/** Une impression française fictive, telle que Scryfall la décrit : souvent sans effet de cadre. */
function francaise(numero: string, overrides: Record<string, unknown> = {}) {
  return fakeFrenchCard({
    collector_number: numero,
    illustration_id: `illu-${numero}`,
    frame: '2015',
    border_color: 'black',
    full_art: false,
    textless: false,
    ...overrides,
  });
}

/** Les cartes de l'extension, telles que l'appli les garde. */
async function charger(english: unknown[], french: unknown[], bonus: string[] = []) {
  const getJson = vi.fn<(url: string) => Promise<unknown>>();
  getJson.mockResolvedValueOnce(fakeList(english)).mockResolvedValueOnce(fakeList(french));
  const catalog = new ScryfallCardCatalog({ getJson } as unknown as ScryfallClient);
  return catalog.fetchSetCards('tst', bonus);
}

const emplacements = (cards: readonly Card[]) => cards.map((c) => `${c.collectorNumber} ${c.lang}`);

/** Ce que la galerie montre par défaut : une impression par version. */
function montrees(cards: readonly Card[]) {
  const masquees = hiddenVersions(cards);
  return emplacements(cards.filter((c) => !masquees.has(c.id)));
}

const numero = (cards: readonly Card[], n: string) => {
  const card = cards.find((c) => c.collectorNumber === n);
  if (!card) throw new Error(`carte ${n} absente`);
  return card;
};

describe('doublons français / anglais : l’aspect se lit sur la fiche anglaise', () => {
  it('la brillante anglaise seule est masquée derrière la française, malgré l’effet « inverted » que sa fiche oublie', async () => {
    // Le cas de la capture de Hugo : la carte existe en français et en anglais au n° 49, et en
    // anglais seul (brillante) au n° 89. Les anglaises disent « legendary » et « inverted », la
    // française « legendary » seulement.
    const meme = { oracle_id: 'oracle-cite', illustration_id: 'illu-cite' };
    const cards = await charger(
      [
        anglaise('49', { ...meme, frame_effects: ['legendary', 'inverted'] }),
        anglaise('89', { ...meme, frame_effects: ['legendary', 'inverted'] }),
      ],
      [francaise('49', { ...meme, frame_effects: ['legendary'] })],
    );

    expect(emplacements(cards)).toEqual(['49 fr', '89 en']);
    expect(numero(cards, '49').frameEffects).toEqual(['legendary', 'inverted']);
    expect(montrees(cards)).toEqual(['49 fr']);
  });

  it('la française prend la bordure et les effets de l’anglaise quand sa fiche les dit faux', async () => {
    // Vitrine sans bordure : la fiche française dit « black » et aucun effet.
    const meme = { oracle_id: 'oracle-dragon', illustration_id: 'illu-dragon' };
    const vitrine = { ...meme, border_color: 'borderless', frame_effects: ['showcase'] };
    const cards = await charger(
      [anglaise('214', vitrine), anglaise('250', vitrine)],
      [francaise('214', { ...meme, border_color: 'black' })],
    );

    expect(numero(cards, '214')).toMatchObject({
      lang: 'fr',
      borderColor: 'borderless',
      frameEffects: ['showcase'],
    });
    expect(montrees(cards)).toEqual(['214 fr']);
  });

  it('une vraie variante à cadre étendu reste une carte à part, même si sa fiche française l’oublie', async () => {
    // La carte de base (n° 14) et son cadre étendu (n° 286), toutes deux en français et en
    // anglais, même illustration. La fiche française du 286 ne dit pas « extendedart ».
    const meme = { oracle_id: 'oracle-roi', illustration_id: 'illu-roi' };
    const cards = await charger(
      [
        anglaise('14', { ...meme, frame_effects: ['legendary'] }),
        anglaise('286', { ...meme, frame_effects: ['legendary', 'extendedart'] }),
      ],
      [
        francaise('14', { ...meme, frame_effects: ['legendary'] }),
        francaise('286', { ...meme, frame_effects: ['legendary'] }),
      ],
    );

    expect(numero(cards, '286').frameEffects).toEqual(['legendary', 'extendedart']);
    expect(montrees(cards)).toEqual(['14 fr', '286 fr']);
  });

  it('l’illustration intégrale dite à tort par la française est celle de l’anglaise', async () => {
    const meme = { oracle_id: 'oracle-cristal', illustration_id: 'illu-cristal' };
    const cards = await charger(
      [anglaise('30', { ...meme, full_art: false }), anglaise('330', { ...meme, full_art: false })],
      [francaise('30', { ...meme, full_art: true })],
    );

    expect(numero(cards, '30')).toMatchObject({ lang: 'fr', fullArt: false });
    expect(montrees(cards)).toEqual(['30 fr']);
  });

  it('en bloc : sans effet de cadre anglais, la carte n’en a aucun, quoi qu’en dise la française', async () => {
    const meme = { oracle_id: 'oracle-autel', illustration_id: 'illu-autel' };
    const cards = await charger(
      [anglaise('7', meme), anglaise('407', meme)],
      [francaise('7', { ...meme, frame_effects: ['enchantment'] })],
    );

    expect(numero(cards, '7').lang).toBe('fr');
    expect(numero(cards, '7').frameEffects).toBeUndefined();
    expect(montrees(cards)).toEqual(['7 fr']);
  });

  it('prend aussi le cadre, « sans texte » et les numéros allumés de l’anglaise', async () => {
    const cards = await charger(
      [anglaise('200a', { frame: '1997', textless: true, attraction_lights: [2, 6] })],
      [francaise('200a', { frame: '2015', textless: false, attraction_lights: undefined })],
    );

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      lang: 'fr',
      frame: '1997',
      textless: true,
      attractionLights: [2, 6],
    });
  });

  it('une illustration contradictoire est celle de l’anglaise', async () => {
    // La française du n° 204 a un autre identifiant d'illustration que l'anglaise 204 ; le
    // cadre étendu anglais (n° 368), même illustration, reste une carte à part.
    const cards = await charger(
      [
        anglaise('204', { oracle_id: 'oracle-fee', illustration_id: 'illu-fee' }),
        anglaise('368', {
          oracle_id: 'oracle-fee',
          illustration_id: 'illu-fee',
          frame_effects: ['extendedart'],
        }),
      ],
      [francaise('204', { oracle_id: 'oracle-fee', illustration_id: 'illu-fee-autre' })],
    );

    expect(numero(cards, '204')).toMatchObject({ lang: 'fr', illustrationId: 'illu-fee' });
    expect(montrees(cards)).toEqual(['204 fr', '368 en']);
  });

  it('garde l’illustration de la française quand l’anglaise n’en a pas (pas encore scannée)', async () => {
    const cards = await charger(
      [anglaise('5', { illustration_id: undefined, frame_effects: ['showcase'] })],
      [francaise('5', { illustration_id: 'illu-fr-5' })],
    );

    // Seule l'illustration fait exception : le reste de l'aspect vient toujours de l'anglaise.
    expect(cards[0]).toMatchObject({
      lang: 'fr',
      illustrationId: 'illu-fr-5',
      frameEffects: ['showcase'],
    });
  });

  it('une recto verso française reçoit l’illustration de chaque face de l’anglaise', async () => {
    const faces = (lang: string, jour: string | undefined, nuit: string | undefined) => [
      {
        name: 'Day',
        type_line: 'Creature',
        illustration_id: jour,
        image_uris: fakeScryfallCard({ lang }).image_uris,
      },
      {
        name: 'Night',
        type_line: 'Creature',
        illustration_id: nuit,
        image_uris: fakeScryfallCard({ lang }).image_uris,
      },
    ];
    const recto = { layout: 'transform', image_uris: undefined, illustration_id: undefined };
    const cards = await charger(
      [
        anglaise('60', { ...recto, card_faces: faces('en', 'illu-jour', 'illu-nuit') }),
        // Le cadre étendu, en anglais seul : une carte à part.
        anglaise('360', {
          ...recto,
          oracle_id: 'oracle-60',
          frame_effects: ['extendedart'],
          card_faces: faces('en', 'illu-jour', 'illu-nuit'),
        }),
      ],
      [francaise('60', { ...recto, card_faces: faces('fr', 'illu-jour-fr', undefined) })],
    );

    expect(numero(cards, '60')).toMatchObject({ lang: 'fr', illustrationId: 'illu-jour' });
    // Ses propres images restent les siennes.
    expect(numero(cards, '60').faces?.[0]?.images?.normal).toContain('/fr/');
    expect(montrees(cards)).toEqual(['60 fr', '360 en']);
  });

  it('la française garde son identifiant, sa langue, ses textes imprimés et ses images', async () => {
    const cards = await charger(
      [anglaise('1', { frame_effects: ['showcase'], border_color: 'borderless' })],
      [francaise('1')],
    );

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      id: 'id-fr-1',
      lang: 'fr',
      name: 'Test Bear',
      printedName: 'Ours de test',
      printedTypeLine: 'Créature : ours',
      printedText: 'Vigilance',
      borderColor: 'borderless',
    });
    expect(cards[0]?.images?.normal).toContain('/fr/');
  });

  describe('numéro à signe final (« 177† »)', () => {
    const meme = { oracle_id: 'oracle-sonde', illustration_id: 'illu-sonde' };

    it('apparie la française « 177† » à l’anglaise « 177 » : un seul emplacement, l’aspect anglais', async () => {
      const cards = await charger(
        [
          anglaise('176'),
          anglaise('177', { ...meme, frame_effects: ['showcase'], booster: true }),
          anglaise('178'),
          // Une brillante seule, mêmes caractéristiques.
          anglaise('300', { ...meme, frame_effects: ['showcase'], booster: false }),
        ],
        [francaise('176'), francaise('177†', { ...meme, booster: false }), francaise('178')],
      );

      // L'anglaise 177 n'est pas rendue à part ; la française prend sa place dans l'ordre.
      expect(emplacements(cards)).toEqual(['176 fr', '177† fr', '178 fr', '300 en']);
      expect(numero(cards, '177†')).toMatchObject({
        id: 'id-fr-177†',
        frameEffects: ['showcase'],
        // La marque « dans les boosters » de l'emplacement : française ou anglaise.
        booster: true,
      });
      expect(montrees(cards)).toEqual(['176 fr', '177† fr', '178 fr']);
      // L'anglaise absorbée laisse son identifiant : un lot qui la tenait retrouve sa carte.
      expect(numero(cards, '177†').englishId).toBe('id-en-177');
    });

    it('ne retire jamais une lettre : « 551a » n’est pas la jumelle de « 551 »', async () => {
      const cards = await charger(
        [anglaise('551', { oracle_id: 'oracle-epee', frame_effects: ['showcase'] })],
        [francaise('551a', { oracle_id: 'oracle-epee' })],
      );

      expect(emplacements(cards)).toEqual(['551 en', '551a fr']);
      // La française sans jumelle garde ses propres champs.
      expect(numero(cards, '551a').frameEffects).toBeUndefined();
    });

    it('ne s’applique pas si une française porte déjà le numéro sans signe', async () => {
      const cards = await charger(
        [anglaise('20', { ...meme, frame_effects: ['showcase'] })],
        [francaise('20', meme), francaise('20†', meme)],
      );

      expect(emplacements(cards)).toEqual(['20 fr', '20† fr']);
      expect(numero(cards, '20').frameEffects).toEqual(['showcase']);
      expect(numero(cards, '20†').frameEffects).toBeUndefined();
    });

    it('ne s’applique pas à une autre carte (oracle_id différent) : les deux restent', async () => {
      const cards = await charger(
        [anglaise('40', { oracle_id: 'oracle-a', frame_effects: ['showcase'] })],
        [francaise('40†', { oracle_id: 'oracle-b' })],
      );

      expect(emplacements(cards)).toEqual(['40 en', '40† fr']);
      expect(numero(cards, '40†').frameEffects).toBeUndefined();
    });

    it('ne franchit pas les extensions : le même numéro d’une extension bonus n’est pas une jumelle', async () => {
      const cards = await charger(
        [anglaise('9', { ...meme, set: 'bon', frame_effects: ['showcase'] })],
        [francaise('9†', meme)],
        ['bon'],
      );

      expect(cards.map((c) => [c.set, c.collectorNumber, c.lang])).toEqual([
        ['tst', '9†', 'fr'],
        ['bon', '9', 'en'],
      ]);
      expect(cards[0]?.frameEffects).toBeUndefined();
    });
  });

  it('garde-fou : même numéro mais autre carte (oracle_id différent), la française garde ses champs', async () => {
    const cards = await charger(
      [
        anglaise('12', {
          oracle_id: 'oracle-a',
          border_color: 'borderless',
          frame_effects: ['showcase'],
          flavor_name: 'Other Name',
        }),
      ],
      [francaise('12', { oracle_id: 'oracle-b', frame_effects: ['legendary'] })],
    );

    // Un numéro de collection ne désigne qu'une carte : un seul emplacement, le français.
    expect(emplacements(cards)).toEqual(['12 fr']);
    expect(cards[0]).toMatchObject({
      oracleId: 'oracle-b',
      borderColor: 'black',
      frameEffects: ['legendary'],
    });
    expect(cards[0]?.flavorName).toBeUndefined();
  });

  describe('anglaise réversible, française ordinaire', () => {
    // La forme relevée sur 9 paires réelles : l'anglaise est une carte réversible, sans
    // `oracle_id`, illustration ni images à la racine (tout est sur ses deux faces) ; la
    // française est une fiche « normal », qui porte tout à la racine.
    const reversible = (overrides: Record<string, unknown> = {}) => {
      const face = (cote: string) => ({
        name: 'Test Bear',
        oracle_id: 'oracle-ours',
        illustration_id: `illu-ours-${cote}`,
        image_uris: fakeWebpImageUris('en', `21-${cote}`),
      });
      return {
        ...anglaise('21', {
          layout: 'reversible_card',
          border_color: 'borderless',
          frame_effects: ['showcase'],
          card_faces: [face('recto'), face('verso')],
          ...overrides,
        }),
        oracle_id: undefined,
        illustration_id: undefined,
        image_uris: undefined,
      };
    };

    it('est appariée par l’oracle_id de sa première face : l’aspect se lit sur elle', async () => {
      const cards = await charger(
        [reversible()],
        [francaise('21', { oracle_id: 'oracle-ours', illustration_id: 'illu-fr' })],
      );

      expect(emplacements(cards)).toEqual(['21 fr']);
      expect(cards[0]).toMatchObject({
        id: 'id-fr-21',
        layout: 'normal',
        oracleId: 'oracle-ours',
        borderColor: 'borderless',
        frameEffects: ['showcase'],
        // L'illustration de la première face de l'anglaise, pas une illustration perdue.
        illustrationId: 'illu-ours-recto',
      });
      // La française garde ses images.
      expect(cards[0]?.images?.normal).toContain('/fr/');
    });

    it('la française pas encore scannée, ou sans artiste, prend l’image et l’artiste de l’anglaise', async () => {
      const cards = await charger(
        [reversible({ artist: 'Artiste Anglais' })],
        [
          francaise('21', {
            oracle_id: 'oracle-ours',
            artist: '',
            image_status: 'placeholder',
          }),
        ],
      );

      expect(cards).toHaveLength(1);
      expect(cards[0]?.artist).toBe('Artiste Anglais');
      expect(cards[0]?.images?.normal).toContain('/en/21-recto');
    });

    it('une autre carte au même numéro (autre oracle_id sur la face) n’est toujours pas sa jumelle', async () => {
      const cards = await charger(
        [reversible()],
        [francaise('21', { oracle_id: 'oracle-autre', frame_effects: ['legendary'] })],
      );

      expect(emplacements(cards)).toEqual(['21 fr']);
      expect(cards[0]).toMatchObject({ borderColor: 'black', frameEffects: ['legendary'] });
    });
  });

  it('la française garde l’identifiant de sa jumelle anglaise, et elle seule', async () => {
    const cards = await charger(
      [anglaise('1'), anglaise('2'), anglaise('12', { oracle_id: 'oracle-a' })],
      [francaise('1'), francaise('12', { oracle_id: 'oracle-b' }), francaise('99')],
    );

    expect(cards.map((c) => [c.id, c.englishId])).toEqual([
      ['id-fr-1', 'id-en-1'],
      // Une anglaise seule n'a pas de jumelle.
      ['id-en-2', undefined],
      // Même numéro mais autre carte : ce n'est pas sa jumelle.
      ['id-fr-12', undefined],
      ['id-fr-99', undefined],
    ]);
  });

  it('sans jumelle anglaise, la française garde ses propres champs et reste montrée', async () => {
    const cards = await charger(
      [anglaise('1')],
      [
        francaise('1'),
        francaise('99', { border_color: 'borderless', frame_effects: ['showcase'] }),
      ],
    );

    expect(numero(cards, '99')).toMatchObject({
      lang: 'fr',
      borderColor: 'borderless',
      frameEffects: ['showcase'],
      illustrationId: 'illu-99',
    });
    expect(montrees(cards)).toEqual(['1 fr', '99 fr']);
  });

  it('deux françaises de même version (base et brillante) : la plus petite reste montrée', async () => {
    const meme = { oracle_id: 'oracle-mage', illustration_id: 'illu-mage' };
    const cards = await charger(
      [anglaise('120', meme), anglaise('520', meme)],
      // La fiche française de la brillante dit une illustration intégrale à tort.
      [francaise('120', meme), francaise('520', { ...meme, full_art: true })],
    );

    expect(montrees(cards)).toEqual(['120 fr']);
  });

  it('sans aucune française, rien ne change : la brillante seule est masquée derrière la carte de base', async () => {
    const meme = { oracle_id: 'oracle-loup', illustration_id: 'illu-loup' };
    const cards = await charger(
      [
        anglaise('1', meme),
        anglaise('131', meme),
        anglaise('131z', { ...meme, illustration_id: 'illu-loup-numerotee' }),
      ],
      [],
    );

    expect(montrees(cards)).toEqual(['1 en', '131z en']);
  });

  describe('artiste', () => {
    it('prend l’artiste de l’anglaise quand celui de la française est vide ou absent', async () => {
      const cards = await charger(
        [
          anglaise('1', { artist: 'Peintre Un' }),
          anglaise('2', { artist: 'Peintre Deux' }),
          anglaise('3', { artist: 'Peintre Trois' }),
          anglaise('4', { artist: 'Peintre Quatre' }),
        ],
        [
          francaise('1', { artist: '' }),
          francaise('2', { artist: undefined }),
          francaise('3', { artist: '   ' }),
          // Ce que la fiche française dit elle-même est gardé.
          francaise('4', { artist: 'Peintre Français' }),
        ],
      );

      expect(cards.map((c) => c.artist)).toEqual([
        'Peintre Un',
        'Peintre Deux',
        'Peintre Trois',
        'Peintre Français',
      ]);
    });

    it('un artiste vide vaut absence, avec ou sans jumelle', async () => {
      const cards = await charger(
        [anglaise('1', { artist: '' }), anglaise('2', { artist: '' })],
        [francaise('1', { artist: '' }), francaise('9', { artist: '' })],
      );

      expect(cards.map((c) => [c.collectorNumber, c.artist])).toEqual([
        ['1', undefined],
        ['2', undefined],
        ['9', undefined],
      ]);
    });
  });
});
