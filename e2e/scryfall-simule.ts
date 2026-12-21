/**
 * Scryfall simulé pour les tests de bout en bout, avec de fausses images en SVG :
 * - « Aube des Cendres » (aaa), 8 cartes écrites à la main ;
 * - « Brumes de Test » (bbb), 60 cartes fabriquées, assez pour proposer des decks,
 *   et son extension bonus « Bonus des Brumes » (bbx), 2 cartes ;
 * - « Invités des Brumes » (inv), 3 cartes, rattachée à aucune extension ;
 * - « Contrée Scellée », 40 cartes fabriquées, sous le code d'une extension dont l'appli décrit
 *   les boosters (hob) : de quoi simuler un scellé avec des cartes fictives. Ses cartes ont un
 *   dos (fausse image servie à la place de backs.scryfall.io), et cinq de ses communes sont
 *   recto verso. Elle existe aussi en français, et ses impressions françaises ne sont pas
 *   marquées « dans les boosters » : ses boosters doivent s'ouvrir pleins quand même.
 * Aucune donnée réelle de Scryfall.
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

export const GRANDE_EXTENSION = { code: 'bbb', nom: 'Brumes de Test', cartes: 60 };
export const EXTENSION_BONUS = { code: 'bbx', nom: 'Bonus des Brumes', cartes: 2 };
/** Extension d'invités partagée, rattachée à aucune autre : à ajouter au lot à la main. */
export const EXTENSION_INVITES = { code: 'inv', nom: 'Invités des Brumes', cartes: 3 };

/**
 * Extension fictive rangée sous le code « hob », qui a un profil de booster livré avec l'appli
 * (`booster-profiles/hob.json`) : le scellé simulé s'y ouvre. Noms et cartes inventés.
 */
export const EXTENSION_SCELLEE = { code: 'hob', nom: 'Contrée Scellée', cartes: 40 };

/** Identifiant du dos (fictif) des cartes de « Contrée Scellée ». */
export const DOS_SIMULE = 'd05d05d0-0000-4000-8000-00000000d05e';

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
  const image = (format: string) => `https://cards.scryfall.io/${format}/${set}-${String(n)}.svg`;
  const carte = {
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
    image_uris: { small: image('small'), normal: image('normal'), art_crop: image('art_crop') },
  };
  if (set !== EXTENSION_SCELLEE.code) return carte;
  if (n % 8 !== 1) return { ...carte, card_back_id: DOS_SIMULE };
  // Une commune recto verso de « Contrée Scellée » : une image par face, pas de dos à elle.
  const { mana_cost, oracle_text, power, toughness, ...reste } = carte;
  const face = (f: number, nomFace: string) => {
    const imageFace = (format: string) =>
      `https://cards.scryfall.io/${format}/${set}-${String(n * 100 + f)}.svg`;
    return {
      name: nomFace,
      ...(f === 1 ? { mana_cost, oracle_text, power, toughness } : { mana_cost: '' }),
      type_line: carte.type_line,
      image_uris: {
        small: imageFace('small'),
        normal: imageFace('normal'),
        art_crop: imageFace('art_crop'),
      },
    };
  };
  return {
    ...reste,
    image_uris: undefined,
    name: `${carte.name} // Revers ${String(n)}`,
    type_line: `${carte.type_line} // ${carte.type_line}`,
    layout: 'transform',
    card_faces: [face(1, carte.name), face(2, `Revers ${String(n)}`)],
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
  [EXTENSION_SCELLEE.code]: fabriquer(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.cartes),
};

/**
 * Impressions françaises de « Contrée Scellée », une par carte. Elles ne sont pas marquées
 * « dans les boosters », alors que les anglaises le sont (ce que Scryfall semble faire pour des
 * extensions récentes) : l'appli doit quand même ouvrir des boosters pleins.
 */
const CARTES_FR_SCELLEE = fabriquer(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.cartes).map(
  (carte, i) => ({
    ...carte,
    id: `${EXTENSION_SCELLEE.code}-00fr-0000-0000-${String(i + 1).padStart(12, '0')}`,
    lang: 'fr',
    printed_name: `${carte.name} (VF)`,
    booster: false,
  }),
);

/** Recherche « (set:bbb or set:bbx) lang:en » : les cartes des extensions demandées. */
function rechercher(q: string): unknown[] {
  if (q.includes('lang:fr')) {
    if (q.includes(`set:${EXTENSION.code}`)) return CARTES_FR;
    return q.includes(`set:${EXTENSION_SCELLEE.code}`) ? CARTES_FR_SCELLEE : [];
  }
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
        extension(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.nom, EXTENSION_SCELLEE.cartes),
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

/** Un faux dos de carte, dessiné pour les tests (jamais le dos officiel). */
const fauxDos = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#3a2a1a"/><ellipse cx="244" cy="340" rx="170" ry="240" fill="#6b4a2a"/><text x="244" y="350" font-size="40" text-anchor="middle" fill="#e8d8b8">DOS DE TEST</text></svg>`;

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
  await context.route('https://backs.scryfall.io/**', (route) =>
    route.fulfill({ body: fauxDos, contentType: 'image/svg+xml', headers: CORS }),
  );
  await context.route('https://cards.scryfall.io/**', (route) => {
    imagesServies.push(route.request().url());
    const n = Number(/(\d+)\.svg$/.exec(route.request().url())?.[1] ?? 0);
    return route.fulfill({ body: fausseImage(n), contentType: 'image/svg+xml', headers: CORS });
  });
  return imagesServies;
}
