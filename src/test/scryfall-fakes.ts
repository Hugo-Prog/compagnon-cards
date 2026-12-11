/**
 * Réponses Scryfall simulées, écrites à la main pour les tests. Elles reprennent la
 * forme des objets de l'API avec des valeurs fictives : aucune donnée réelle copiée.
 */

export function fakeScryfallSet(overrides: Record<string, unknown> = {}) {
  return {
    object: 'set',
    id: '00000000-0000-0000-0000-000000000001',
    code: 'tst',
    name: 'Extension de test',
    released_at: '2025-01-10',
    set_type: 'expansion',
    card_count: 250,
    digital: false,
    icon_svg_uri: 'https://svgs.example.test/sets/tst.svg',
    champ_ignore: 'zod ne garde pas les champs inconnus',
    ...overrides,
  };
}

export function fakeList(data: unknown[], nextPage?: string) {
  return {
    object: 'list',
    has_more: nextPage !== undefined,
    ...(nextPage === undefined ? {} : { next_page: nextPage }),
    data,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Carte Scryfall fictive (impression anglaise par défaut). */
export function fakeScryfallCard(overrides: Record<string, unknown> = {}) {
  const number = typeof overrides.collector_number === 'string' ? overrides.collector_number : '1';
  const lang = typeof overrides.lang === 'string' ? overrides.lang : 'en';
  return {
    object: 'card',
    id: `id-${lang}-${number}`,
    oracle_id: `oracle-${number}`,
    lang,
    set: 'tst',
    collector_number: number,
    name: 'Test Bear',
    mana_cost: '{1}{G}',
    cmc: 2,
    colors: ['G'],
    color_identity: ['G'],
    type_line: 'Creature — Bear',
    oracle_text: 'Vigilance',
    power: '2',
    toughness: '2',
    keywords: ['Vigilance'],
    rarity: 'common',
    booster: true,
    artist: 'Artiste Fictif',
    layout: 'normal',
    image_status: 'highres_scan',
    image_uris: {
      small: `https://cards.example.test/small/${lang}/${number}.jpg`,
      normal: `https://cards.example.test/normal/${lang}/${number}.jpg`,
      large: `https://cards.example.test/large/${lang}/${number}.jpg`,
      art_crop: `https://cards.example.test/art_crop/${lang}/${number}.jpg`,
    },
    ...overrides,
  };
}

/** Variante française d'une carte fictive. */
export function fakeFrenchCard(overrides: Record<string, unknown> = {}) {
  return fakeScryfallCard({
    lang: 'fr',
    printed_name: 'Ours de test',
    printed_type_line: 'Créature : ours',
    printed_text: 'Vigilance',
    ...overrides,
  });
}
