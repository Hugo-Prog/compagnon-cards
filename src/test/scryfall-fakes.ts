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
