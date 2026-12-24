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

/** Adresse d'image fictive, à la forme de celles de Scryfall (« …/thumb/front/en/1.webp?1700000000 »). */
const fakeImage = (version: string, lang: string, number: string, extension: string) =>
  `https://cards.example.test/${version}/front/${lang}/${number}.${extension}?1700000000`;

/** Anciennes images JPEG d'une carte fictive : celles que Scryfall retire après le 1er janvier 2027. */
export function fakeJpegImageUris(lang = 'en', number = '1') {
  return {
    small: fakeImage('small', lang, number, 'jpg'),
    normal: fakeImage('normal', lang, number, 'jpg'),
    large: fakeImage('large', lang, number, 'jpg'),
    art_crop: fakeImage('art_crop', lang, number, 'jpg'),
  };
}

/** Images d'une carte fictive après le 1er janvier 2027 : WebP, et `jpeg` (l'ancienne `normal`). */
export function fakeWebpImageUris(lang = 'en', number = '1') {
  return {
    thumb: fakeImage('thumb', lang, number, 'webp'),
    grid: fakeImage('grid', lang, number, 'webp'),
    display: fakeImage('display', lang, number, 'webp'),
    art: fakeImage('art', lang, number, 'webp'),
    jpeg: fakeImage('normal', lang, number, 'jpg'),
  };
}

/**
 * Carte Scryfall fictive (impression anglaise par défaut). Elle porte les deux jeux
 * d'images, comme l'API depuis le 14 octobre 2026 : anciennes clés JPEG et nouvelles clés WebP.
 */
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
    image_uris: { ...fakeJpegImageUris(lang, number), ...fakeWebpImageUris(lang, number) },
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

/** Les fiches fictives d'une extension : ses impressions anglaises, et ses françaises s'il y en a. */
export interface FakeSetPrints {
  english: unknown[];
  french?: unknown[];
}

/**
 * Une recherche de cartes fictive servie page par page, à la façon de Scryfall : chaque page
 * porte le total de la recherche (`total_cards`) et, s'il en reste, l'adresse de la suivante
 * (`next_page`, la même recherche avec `page=N`). Une recherche sans résultat répond 404.
 *
 * `sets` : les fiches par code d'extension, la première nommée dans la recherche (« set:tst »
 * ou « (set:tst or set:bon) ») ; ses extensions bonus sont à ranger avec elle.
 * Rend, pour l'adresse demandée, le code HTTP et le corps de la réponse.
 */
export function fakeSearch(sets: Record<string, FakeSetPrints>, pageSize: number) {
  return (address: string): { status: number; body: unknown } => {
    const url = new URL(address, 'https://api.scryfall.com');
    const q = url.searchParams.get('q') ?? '';
    const prints = sets[/set:(\w+)/.exec(q)?.[1] ?? ''];
    const all = (q.includes('lang:fr') ? prints?.french : prints?.english) ?? [];
    const page = Number(url.searchParams.get('page') ?? '1');
    const data = all.slice((page - 1) * pageSize, page * pageSize);
    if (data.length === 0) {
      return { status: 404, body: { object: 'error', status: 404, code: 'not_found' } };
    }
    const hasMore = page * pageSize < all.length;
    const next = new URL(url);
    next.searchParams.set('page', String(page + 1));
    return {
      status: 200,
      body: {
        object: 'list',
        total_cards: all.length,
        has_more: hasMore,
        ...(hasMore ? { next_page: next.href } : {}),
        data,
      },
    };
  };
}
