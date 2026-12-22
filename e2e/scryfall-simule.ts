/**
 * Scryfall simulé pour les tests de bout en bout, avec de fausses images (un dessin SVG,
 * servi sous des adresses à la forme de celles de Scryfall) :
 * - « Aube des Cendres » (aaa), 8 cartes écrites à la main ;
 * - « Brumes de Test » (bbb), 60 cartes fabriquées, assez pour proposer des decks,
 *   et son extension bonus « Bonus des Brumes » (bbx), 2 cartes ;
 * - « Invités des Brumes » (inv), 3 cartes, rattachée à aucune extension.
 * « Aube des Cendres » porte les deux jeux d'images, comme l'API depuis le 14 octobre 2026
 * (anciennes clés JPEG et nouvelles clés WebP) ; les autres extensions n'ont que ce qui
 * reste après le 1er janvier 2027 (clés WebP, et `jpeg`).
 * Aucune donnée réelle de Scryfall.
 */
import type { BrowserContext, Page } from '@playwright/test';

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

/** Adresse d'image fictive : « https://cards.scryfall.io/thumb/front/a/a/aaa-1.webp?1700000000 ». */
const adresseImage = (version: string, fichier: string, extension: 'webp' | 'jpg') =>
  `https://cards.scryfall.io/${version}/front/a/a/${fichier}.${extension}?1700000000`;

/** Images WebP, et `jpeg` : l'ancienne image `normal`, seul JPEG gardé par Scryfall. */
const imagesWebp = (fichier: string) => ({
  thumb: adresseImage('thumb', fichier, 'webp'),
  grid: adresseImage('grid', fichier, 'webp'),
  display: adresseImage('display', fichier, 'webp'),
  art: adresseImage('art', fichier, 'webp'),
  jpeg: adresseImage('normal', fichier, 'jpg'),
});

/** Anciennes images JPEG, retirées par Scryfall après le 1er janvier 2027. */
const imagesJpeg = (fichier: string) => ({
  small: adresseImage('small', fichier, 'jpg'),
  normal: adresseImage('normal', fichier, 'jpg'),
  large: adresseImage('large', fichier, 'jpg'),
  art_crop: adresseImage('art_crop', fichier, 'jpg'),
});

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
      ...imagesJpeg(`${EXTENSION.code}-${String(n)}`),
      ...imagesWebp(`${EXTENSION.code}-${String(n)}`),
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

export const GRANDE_EXTENSION = { code: 'bbb', nom: 'Brumes de Test', cartes: 60 };
export const EXTENSION_BONUS = { code: 'bbx', nom: 'Bonus des Brumes', cartes: 2 };
/** Extension d'invités partagée, rattachée à aucune autre : à ajouter au lot à la main. */
export const EXTENSION_INVITES = { code: 'inv', nom: 'Invités des Brumes', cartes: 3 };

const NOMS_GRANDE = [
  'Braise Vive',
  'Loup des Brumes',
  'Golem de Pierre',
  'Druide Sauvage',
  'Faucon Clair',
  'Sphinx Rêveur',
  'Goule Patiente',
  'Dragonnet',
  'Sylve Ancienne',
  'Héraut Céleste',
];
const COULEURS_GRANDE = ['R', 'G', 'R', 'G', 'W', 'U', 'B', 'R', 'G', 'W'] as const;

/** Carte fabriquée de « Brumes de Test » ou de son extension bonus. */
function carteFabriquee(set: string, n: number) {
  const couleur = COULEURS_GRANDE[n % COULEURS_GRANDE.length] ?? 'R';
  const cmc = (n % 5) + 1;
  const creature = n % 4 !== 0;
  const nom = `${NOMS_GRANDE[n % NOMS_GRANDE.length] ?? ''} ${set.toUpperCase()}-${String(n)}`;
  return {
    object: 'card',
    id: `${set}-0000-0000-0000-${String(n).padStart(12, '0')}`,
    lang: 'en',
    set,
    collector_number: String(n),
    name: sansAccents(nom),
    mana_cost: cmc === 1 ? `{${couleur}}` : `{${String(cmc - 1)}}{${couleur}}`,
    cmc,
    colors: [couleur],
    color_identity: [couleur],
    type_line: creature ? 'Creature — Beast' : 'Instant',
    oracle_text: creature ? (n % 3 === 0 ? 'Flying' : '') : 'Deal 3 damage to any target.',
    ...(creature ? { power: String(cmc + (n % 2)), toughness: String(cmc) } : {}),
    keywords: creature && n % 3 === 0 ? ['Flying'] : [],
    rarity: ['common', 'common', 'uncommon', 'rare'][n % 4],
    booster: true,
    artist: 'Artiste Fictif',
    layout: 'normal',
    image_status: 'highres_scan',
    image_uris: imagesWebp(`${set}-${String(n)}`),
  };
}

const fabriquer = (set: string, nombre: number) =>
  Array.from({ length: nombre }, (_, i) => carteFabriquee(set, i + 1));

/** Cartes anglaises de chaque extension simulée. */
const CARTES_PAR_EXTENSION: Record<string, unknown[]> = {
  [EXTENSION.code]: CARTES_EN,
  [GRANDE_EXTENSION.code]: fabriquer(GRANDE_EXTENSION.code, GRANDE_EXTENSION.cartes),
  [EXTENSION_BONUS.code]: fabriquer(EXTENSION_BONUS.code, EXTENSION_BONUS.cartes),
  [EXTENSION_INVITES.code]: fabriquer(EXTENSION_INVITES.code, EXTENSION_INVITES.cartes),
};

/** Recherche « (set:bbb or set:bbx) lang:en » : les cartes des extensions demandées. */
function rechercher(q: string): unknown[] {
  if (q.includes('lang:fr')) return q.includes(`set:${EXTENSION.code}`) ? CARTES_FR : [];
  return [...q.matchAll(/set:(\w+)/g)].flatMap(
    ([, code]) => CARTES_PAR_EXTENSION[code ?? ''] ?? [],
  );
}

const extension = (
  code: string,
  name: string,
  card_count: number,
  autres: Record<string, unknown> = {},
) => ({
  object: 'set',
  code,
  name,
  released_at: '2026-11-14',
  set_type: 'expansion',
  card_count,
  digital: false,
  icon_svg_uri: `https://svgs.scryfall.io/sets/${code}.svg`,
  ...autres,
});

const liste = (data: unknown[]) => ({ object: 'list', has_more: false, data });

function reponseApi(url: URL): unknown {
  switch (url.pathname) {
    case '/sets':
      return liste([
        extension(EXTENSION.code, EXTENSION.nom, EXTENSION.cartes),
        extension(GRANDE_EXTENSION.code, GRANDE_EXTENSION.nom, GRANDE_EXTENSION.cartes),
        extension(EXTENSION_BONUS.code, EXTENSION_BONUS.nom, EXTENSION_BONUS.cartes, {
          set_type: 'masterpiece',
          parent_set_code: GRANDE_EXTENSION.code,
        }),
        extension(EXTENSION_INVITES.code, EXTENSION_INVITES.nom, EXTENSION_INVITES.cartes, {
          set_type: 'masterpiece',
        }),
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
      return liste(rechercher(url.searchParams.get('q') ?? ''));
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
    const n = Number(/(\d+)\.(?:webp|jpg)\?/.exec(route.request().url())?.[1] ?? 0);
    return route.fulfill({ body: fausseImage(n), contentType: 'image/svg+xml', headers: CORS });
  });
  return imagesServies;
}

/** Vrai pour chaque image du sélecteur qui est bien affichée. */
export async function imagesAffichees(page: Page, selecteur: string): Promise<boolean[]> {
  return page.locator(selecteur).evaluateAll(async (images: HTMLImageElement[]) => {
    for (const image of images) {
      image.loading = 'eager';
      await image.decode().catch(() => undefined);
    }
    return images.map((image) => image.naturalWidth > 0);
  });
}
