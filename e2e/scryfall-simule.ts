/**
 * Scryfall simulé pour les tests de bout en bout : une extension fictive de 8 cartes,
 * écrite à la main, avec de fausses images en SVG. Aucune donnée réelle de Scryfall.
 */
import type { BrowserContext } from '@playwright/test';

const CORS = { 'access-control-allow-origin': '*' };

const NOMS = [
  'Bête des Cendres',
  'Éclair Fictif',
  'Ours des Brumes',
  'Sphinx de Test',
  'Loup Gris',
  'Élan Vif',
  'Golem Brut',
  'Faucon Clair',
];
const COULEURS = ['W', 'U', 'B', 'R', 'G'] as const;
const SYMBOLES = ['W', 'U', 'B', 'R', 'G', 'C', 'T', '1', '2', '3', '4', '5'];

export const EXTENSION = { code: 'aaa', nom: 'Aube des Cendres', cartes: NOMS.length };

/** Nom anglais fictif : le nom français sans accents. */
const sansAccents = (texte: string) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '');

function carte(n: number) {
  const couleur = COULEURS[(n - 1) % COULEURS.length] ?? 'W';
  const creature = n % 3 !== 0;
  return {
    object: 'card',
    id: `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`,
    lang: 'en',
    set: EXTENSION.code,
    collector_number: String(n),
    name: sansAccents(NOMS[n - 1] ?? ''),
    mana_cost: `{${String((n % 4) + 1)}}{${couleur}}`,
    cmc: (n % 4) + 2,
    colors: [couleur],
    color_identity: [couleur],
    type_line: creature ? 'Creature — Beast' : 'Instant',
    oracle_text: creature ? `Flying\n{T}: Add {${couleur}}.` : 'Deal 3 damage.',
    ...(creature ? { power: '3', toughness: '3' } : {}),
    keywords: creature ? ['Flying'] : [],
    rarity: ['common', 'uncommon', 'rare', 'mythic'][n % 4],
    booster: true,
    artist: 'Artiste Fictif',
    layout: 'normal',
    image_status: 'highres_scan',
    image_uris: {
      small: `https://cards.scryfall.io/small/${String(n)}.svg`,
      normal: `https://cards.scryfall.io/normal/${String(n)}.svg`,
      art_crop: `https://cards.scryfall.io/art_crop/${String(n)}.svg`,
    },
  };
}

const CARTES_EN = NOMS.map((_, i) => carte(i + 1));
/** La première carte existe aussi en français. */
const CARTES_FR = [
  {
    ...CARTES_EN[0],
    id: '00000000-0000-0000-0000-0000000000f1',
    lang: 'fr',
    printed_name: 'Bête des Cendres',
    printed_type_line: 'Créature : bête',
    printed_text: 'Vol\n{T} : ajoutez {W}.',
  },
];

const liste = (data: unknown[]) => ({ object: 'list', has_more: false, data });

function reponseApi(url: URL): unknown {
  switch (url.pathname) {
    case '/sets':
      return liste([
        {
          object: 'set',
          code: EXTENSION.code,
          name: EXTENSION.nom,
          released_at: '2026-11-14',
          set_type: 'expansion',
          card_count: EXTENSION.cartes,
          digital: false,
          icon_svg_uri: `https://svgs.scryfall.io/sets/${EXTENSION.code}.svg`,
        },
      ]);
    case '/symbology':
      return liste(
        SYMBOLES.map((c) => ({
          object: 'card_symbol',
          symbol: `{${c}}`,
          svg_uri: `https://svgs.scryfall.io/card-symbols/${c}.svg`,
        })),
      );
    case '/cards/search':
      return liste(url.searchParams.get('q')?.includes('lang:fr') ? CARTES_FR : CARTES_EN);
    default:
      return { object: 'error', status: 404 };
  }
}

const fausseIcone = (texte: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="#ccc"/><text x="5" y="7" font-size="5" text-anchor="middle">${texte}</text></svg>`;

const fausseImage = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#222"/><rect x="24" y="24" width="440" height="632" rx="12" fill="hsl(${String(n * 45)},45%,60%)"/><text x="244" y="640" font-size="18" text-anchor="middle">Fausse image de test n° ${String(n)}</text></svg>`;

/**
 * Branche Scryfall simulé sur tout le contexte : les requêtes de la page et celles du
 * service worker. Renvoie la liste des images servies, pour vérifier le hors ligne.
 */
export async function simulerScryfall(context: BrowserContext): Promise<string[]> {
  const imagesServies: string[] = [];
  await context.route('https://api.scryfall.com/**', (route) =>
    route.fulfill({ json: reponseApi(new URL(route.request().url())), headers: CORS }),
  );
  await context.route('https://svgs.scryfall.io/**', (route) => {
    const nom = route.request().url().split('/').pop()?.replace('.svg', '') ?? '';
    return route.fulfill({ body: fausseIcone(nom), contentType: 'image/svg+xml', headers: CORS });
  });
  await context.route('https://cards.scryfall.io/**', (route) => {
    imagesServies.push(route.request().url());
    const n = Number(route.request().url().split('/').pop()?.replace('.svg', ''));
    return route.fulfill({ body: fausseImage(n), contentType: 'image/svg+xml', headers: CORS });
  });
  return imagesServies;
}
