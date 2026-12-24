/**
 * Scryfall simulé pour les tests de bout en bout, avec de fausses images (un dessin SVG,
 * servi sous des adresses à la forme de celles de Scryfall) :
 * - « Aube des Cendres » (aaa), 8 cartes écrites à la main ;
 * - « Brumes de Test » (bbb), 60 cartes fabriquées, assez pour proposer des decks,
 *   et son extension bonus « Bonus des Brumes » (bbx), 2 cartes ;
 * - « Invités des Brumes » (inv), 3 cartes, rattachée à aucune extension ;
 * - « Contrée Scellée », 40 cartes fabriquées, sous le code d'une extension dont l'appli décrit
 *   les boosters (hob) : de quoi simuler un scellé avec des cartes fictives. Ses cartes ont un
 *   dos (fausse image servie à la place de backs.scryfall.io), et cinq de ses communes sont
 *   recto verso. Elle existe aussi en français, et ses impressions françaises ne sont pas
 *   marquées « dans les boosters » : ses boosters doivent s'ouvrir pleins quand même ;
 * - « Reflets Jumeaux » (jum), 7 cartes écrites à la main, dont trois ne sont que le double
 *   brillant, en anglais seulement, d'une carte qui existe en français. Ses fiches françaises
 *   sont incomplètes, comme celles de Scryfall : l'aspect d'une carte se lit sur l'anglaise ;
 * - « Curiosités des Brumes » (cur), des cartes d'art fictives, décrites comme Scryfall décrit
 *   les siennes : deux faces du même nom, une illustration en paysage imprimée couchée au
 *   recto, et au verso une image de remplacement que l'appli ne doit jamais demander ; et cinq
 *   cartes jouables qui ne se lisent pas droites : une bataille recto verso, une carte
 *   partagée, un plan, une carte « flip » (sa seconde moitié à l'envers) et une carte à
 *   « Aftermath » (sa seconde moitié couchée dans l'autre sens).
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
/**
 * Une seconde extension bonus de « Brumes de Test », présente seulement avec l'option
 * `bonusDAbord` : son code passe avant celui de l'extension, et ses cartes arrivent donc les
 * premières (comme « clu » avant « mkm » ou « fca » avant « fin » chez Scryfall).
 */
export const BONUS_AVANT = { code: 'bba', nom: 'Avant-postes des Brumes' };
/** Extension d'invités partagée, rattachée à aucune autre : à ajouter au lot à la main. */
export const EXTENSION_INVITES = { code: 'inv', nom: 'Invités des Brumes', cartes: 3 };

/**
 * Extension fictive rangée sous le code « hob », qui a un profil de booster livré avec l'appli
 * (`booster-profiles/hob.json`) : le scellé simulé s'y ouvre. Noms et cartes inventés.
 */
export const EXTENSION_SCELLEE = { code: 'hob', nom: 'Contrée Scellée', cartes: 40 };

/** Identifiant du dos (fictif) des cartes de « Contrée Scellée ». */
export const DOS_SIMULE = 'd05d05d0-0000-4000-8000-00000000d05e';

/**
 * « Reflets Jumeaux » : deux plaines et une tour, en français, plus la variante « vitrine » de
 * la tour ; et, plus loin dans la numérotation, le double de chacune des trois premières : la
 * même carte, la même illustration, le même cadre, mais en anglais seulement et en finition
 * brillante. La galerie n'en montre qu'une par version (`versions`), sauf réglage contraire.
 * Les fiches françaises décrivent mal l'aspect, comme le font celles de Scryfall (un effet de
 * cadre oublié, une illustration intégrale dite à tort) : l'appli le lit sur la fiche anglaise.
 */
export const EXTENSION_VERSIONS = { code: 'jum', nom: 'Reflets Jumeaux', cartes: 7, versions: 4 };

/** Carte de « Reflets Jumeaux » : son numéro, et son illustration (3 : la tour). */
function carteJumelle(numero: number, oeuvre: number, autres: Record<string, unknown> = {}) {
  const tour = oeuvre === 3;
  // La fausse image ne dépend que de l'illustration : deux impressions de la même se ressemblent.
  const fichier = `jum-${String(numero)}-${String(oeuvre)}`;
  return {
    object: 'card',
    id: `jum-0000-0000-0000-${String(numero).padStart(12, '0')}`,
    oracle_id: tour ? 'jum-oracle-tour' : 'jum-oracle-plaine',
    illustration_id: `jum-oeuvre-${String(oeuvre)}`,
    lang: 'en',
    set: EXTENSION_VERSIONS.code,
    collector_number: String(numero),
    name: tour ? 'Silver Tower' : 'Plains',
    mana_cost: '',
    cmc: 0,
    colors: [],
    color_identity: tour ? [] : ['W'],
    type_line: tour ? 'Legendary Land' : 'Basic Land — Plains',
    oracle_text: tour ? '{T}: Add {C}.' : '({T}: Add {W}.)',
    keywords: [],
    rarity: tour ? 'rare' : 'common',
    // Les doubles (numéros 11 et suivants) n'existent qu'en finition brillante.
    booster: numero < 10,
    finishes: numero < 10 ? ['nonfoil', 'foil'] : ['foil'],
    artist: 'Artiste Fictif',
    layout: 'normal',
    frame: '2015',
    ...(tour ? { frame_effects: ['legendary', 'inverted'] } : {}),
    border_color: 'black',
    full_art: false,
    image_status: 'highres_scan',
    image_uris: imagesWebp(fichier),
    ...autres,
  };
}

const CARTES_JUMELLES = [
  carteJumelle(1, 1),
  carteJumelle(2, 2),
  carteJumelle(3, 3),
  // Une vraie variante visuelle de la tour (cadre « vitrine ») : elle reste dans la galerie.
  carteJumelle(4, 3, { frame_effects: ['legendary', 'inverted', 'showcase'] }),
  carteJumelle(11, 1),
  carteJumelle(12, 2),
  carteJumelle(13, 3),
];

/** Impression française d'une carte de « Reflets Jumeaux », au même numéro. */
const jumelleFrancaise = (numero: number, nom: string, autres: Record<string, unknown> = {}) => ({
  ...carteJumelle(numero, numero),
  id: `jum-00fr-0000-0000-${String(numero).padStart(12, '0')}`,
  lang: 'fr',
  printed_name: nom,
  ...autres,
});
const CARTES_FR_JUMELLES = [
  // Sa fiche française la dit à tort en illustration intégrale.
  jumelleFrancaise(1, 'Plaine', { full_art: true }),
  // Comme une impression pas encore scannée : son illustration n'est dite que par l'anglaise.
  jumelleFrancaise(2, 'Plaine', { illustration_id: undefined }),
  // Sa fiche française oublie l'effet « inverted » que disent les deux anglaises (n° 3 et 13).
  jumelleFrancaise(3, 'Tour Argentée', { frame_effects: ['legendary'] }),
];

/**
 * « Curiosités des Brumes » : des cartes d'art (extensions « Art Series » de Scryfall), dans
 * une extension de souvenirs que la liste des extensions ne montre qu'avec « toutes ».
 */
export const EXTENSION_CURIOSITES = { code: 'cur', nom: 'Curiosités des Brumes', cartes: 8 };

/**
 * Une carte d'art fictive : son illustration couchée au recto, un verso de remplacement du même
 * nom. Avec `verso`, le verso est une vraie face imprimée, d'un autre nom (une fiche, comme en
 * ont dix cartes d'art réelles) : son image est rangée sous « fiche-… ».
 */
function carteArt(numero: number, nom: string, verso?: string) {
  const fichier = `couchee-cur-${String(numero)}`;
  const face = (cote: 'front' | 'back') => ({
    object: 'card_face',
    name: cote === 'back' ? (verso ?? nom) : nom,
    mana_cost: '',
    type_line: 'Card',
    oracle_text: '',
    colors: [],
    artist: 'Artiste Fictif',
    image_uris: Object.fromEntries(
      Object.entries(
        imagesWebp(cote === 'back' && verso ? `fiche-cur-${String(numero)}` : fichier),
      ).map(([cle, url]) => [cle, url.replace('/front/', `/${cote}/`)]),
    ),
  });
  return {
    object: 'card',
    id: `cur-0000-0000-0000-${String(numero).padStart(12, '0')}`,
    lang: 'en',
    set: EXTENSION_CURIOSITES.code,
    collector_number: String(numero),
    name: `${nom} // ${verso ?? nom}`,
    cmc: 0,
    color_identity: [],
    type_line: 'Card // Card',
    keywords: [],
    rarity: 'common',
    booster: false,
    artist: 'Artiste Fictif',
    layout: 'art_series',
    border_color: 'borderless',
    frame: '2015',
    image_status: 'highres_scan',
    card_faces: [face('front'), face('back')],
  };
}

/** Le socle commun des cartes jouables de « Curiosités des Brumes ». */
const carteCouchee = (numero: number, autres: Record<string, unknown>) => ({
  object: 'card',
  id: `cur-0000-0000-0000-${String(numero).padStart(12, '0')}`,
  lang: 'en',
  set: EXTENSION_CURIOSITES.code,
  collector_number: String(numero),
  cmc: 3,
  colors: ['R'],
  color_identity: ['R'],
  keywords: [],
  rarity: 'uncommon',
  booster: true,
  artist: 'Artiste Fictif',
  image_status: 'highres_scan',
  ...autres,
});

/**
 * Une bataille fictive, comme Scryfall décrit les siennes : une carte `transform` dont la face
 * avant, de type « Battle », est imprimée couchée, et dont le verso est en portrait.
 */
const BATAILLE = carteCouchee(3, {
  name: 'Siege of the Mists // Mist Victor',
  type_line: 'Battle — Siege // Creature — Beast',
  layout: 'transform',
  card_faces: [
    {
      object: 'card_face',
      name: 'Siege of the Mists',
      mana_cost: '{2}{R}',
      type_line: 'Battle — Siege',
      oracle_text: 'When this battle enters, deal 2 damage to any target.',
      defense: '4',
      image_uris: imagesWebp('couchee-cur-301'),
    },
    {
      object: 'card_face',
      name: 'Mist Victor',
      mana_cost: '',
      type_line: 'Creature — Beast',
      oracle_text: 'Trample',
      power: '4',
      toughness: '4',
      image_uris: imagesWebp('cur-302'),
    },
  ],
});

/** Une carte partagée fictive : ses deux moitiés sur une seule image, couchées. */
const PARTAGEE = carteCouchee(4, {
  name: 'Mist // Ash',
  mana_cost: '{1}{R} // {2}{R}',
  type_line: 'Instant // Sorcery',
  layout: 'split',
  image_uris: imagesWebp('couchee-cur-4'),
  card_faces: [
    {
      object: 'card_face',
      name: 'Mist',
      mana_cost: '{1}{R}',
      type_line: 'Instant',
      oracle_text: 'Deal 2 damage to any target.',
    },
    {
      object: 'card_face',
      name: 'Ash',
      mana_cost: '{2}{R}',
      type_line: 'Sorcery',
      oracle_text: 'Deal 3 damage to target creature.',
    },
  ],
});

/** Les deux moitiés, sans image propre, d'une carte dont l'image porte les deux. */
const moities = (premiere: [string, string], seconde: [string, string]) =>
  [premiere, seconde].map(([name, type_line]) => ({
    object: 'card_face',
    name,
    mana_cost: '{1}{R}',
    type_line,
    oracle_text: 'Deal 1 damage to any target.',
  }));

/** Un plan fictif (disposition `planar`) : imprimé couché, comme tous les plans. */
const PLAN = carteCouchee(5, {
  name: 'Plateau of Mists',
  mana_cost: '',
  cmc: 0,
  colors: [],
  color_identity: [],
  type_line: 'Plane — Mist',
  oracle_text: 'Whenever chaos ensues, draw a card.',
  layout: 'planar',
  image_uris: imagesWebp('couchee-cur-5'),
});

/**
 * Une carte « flip » fictive, comme Scryfall décrit les siennes : une seule image en portrait,
 * deux moitiés sans image propre, la seconde imprimée à l'envers.
 */
const FLIP = carteCouchee(6, {
  name: 'Pupil of Mists // Master of Mists',
  mana_cost: '{1}{R}',
  type_line: 'Creature — Human Monk // Legendary Creature — Spirit',
  layout: 'flip',
  image_uris: imagesWebp('renversee-cur-6'),
  card_faces: moities(
    ['Pupil of Mists', 'Creature — Human Monk'],
    ['Master of Mists', 'Legendary Creature — Spirit'],
  ),
});

/**
 * Une carte à « Aftermath » fictive : une carte partagée dont la seconde moitié est couchée dans
 * l'autre sens (le haut à droite de l'image).
 */
const SUITE = carteCouchee(7, {
  name: 'Spark of Mists // Echo of Mists',
  mana_cost: '{1}{R} // {2}{R}',
  type_line: 'Instant // Sorcery',
  layout: 'split',
  keywords: ['Aftermath'],
  image_uris: imagesWebp('couchee-inverse-cur-7'),
  card_faces: moities(['Spark of Mists', 'Instant'], ['Echo of Mists', 'Sorcery']),
});

const CARTES_CURIOSITES = [
  carteArt(1, 'Mist Ponies'),
  carteArt(2, 'Ash Harbor'),
  BATAILLE,
  PARTAGEE,
  PLAN,
  FLIP,
  SUITE,
  // Une carte d'art à vrai verso : ses deux faces portent des noms différents.
  carteArt(8, 'Mist Watcher', 'Watcher'),
];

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
    image_uris: imagesWebp(`${set}-${String(n)}`),
  };
  if (set !== EXTENSION_SCELLEE.code) return carte;
  if (n % 8 !== 1) return { ...carte, card_back_id: DOS_SIMULE };
  // Une commune recto verso de « Contrée Scellée » : une image par face, pas de dos à elle.
  const { mana_cost, oracle_text, power, toughness, ...reste } = carte;
  const face = (f: number, nomFace: string) => ({
    name: nomFace,
    ...(f === 1 ? { mana_cost, oracle_text, power, toughness } : { mana_cost: '' }),
    type_line: carte.type_line,
    image_uris: imagesWebp(`${set}-${String(n * 100 + f)}`),
  });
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

/**
 * « Signes des Brumes » : trois cartes, en anglais et en français. La n° 177 n'existe en français
 * que sous le numéro « 177† » (un signe typographique en plus, comme Scryfall en range parfois) ;
 * c'est la même carte, et l'appli n'en montre qu'une, la française. Son extension bonus a elle
 * aussi un n° 177, une tout autre carte.
 */
/**
 * « The List », comme dans la liste des extensions de Scryfall : une extension de type
 * « masters », montrée d'office, trop grande pour que l'appli la charge (33 pages de recherche).
 * Le nombre de cartes est fictif.
 */
export const LA_LISTE = { code: 'plst', nom: 'The List', cartes: 5800 };
export const EXTENSION_SIGNES = { code: 'sig', nom: 'Signes des Brumes', cartes: 3 };
export const BONUS_SIGNES = { code: 'sgx', nom: 'Bonus des Signes', cartes: 1 };
/** La carte au signe : son numéro et ses noms, et l'identifiant de chacune de ses impressions. */
export const CARTE_AU_SIGNE = {
  numero: '177†',
  nom: 'Relais de sonde',
  nomAnglais: 'Probe Relay',
  anglaise: 'sig-0000-0000-0000-000000000177',
  francaise: 'sig-00fr-0000-0000-000000000177',
};
/** Sa voisine n° 176, en français, et la carte n° 177 de l'extension bonus. */
export const VOISINE_DU_SIGNE = { nom: 'Lanterne de nuit', id: 'sig-00fr-0000-0000-000000000176' };
export const BONUS_AU_MEME_NUMERO = { nom: 'Swarm Marsh' };

const NUMEROS_SIGNES = [176, 177, 178];
const NOMS_SIGNES: Record<number, [string, string]> = {
  176: ['Night Lantern', VOISINE_DU_SIGNE.nom],
  177: [CARTE_AU_SIGNE.nomAnglais, CARTE_AU_SIGNE.nom],
  178: ['Mist Warden', 'Gardien des brumes'],
};
const carteSigne = (n: number) => ({
  ...carteFabriquee(EXTENSION_SIGNES.code, n),
  oracle_id: `sig-oracle-${String(n)}`,
  name: NOMS_SIGNES[n]?.[0] ?? '',
});
const CARTES_SIGNES = NUMEROS_SIGNES.map(carteSigne);
const CARTES_FR_SIGNES = NUMEROS_SIGNES.map((n) => ({
  ...carteSigne(n),
  id: `sig-00fr-0000-0000-${String(n).padStart(12, '0')}`,
  lang: 'fr',
  collector_number: n === 177 ? CARTE_AU_SIGNE.numero : String(n),
  printed_name: NOMS_SIGNES[n]?.[1] ?? '',
}));
const CARTES_BONUS_SIGNES = [
  { ...carteFabriquee(BONUS_SIGNES.code, 177), name: BONUS_AU_MEME_NUMERO.nom },
];

/** Cartes anglaises de chaque extension simulée. */
const CARTES_PAR_EXTENSION: Record<string, unknown[]> = {
  [EXTENSION.code]: CARTES_EN,
  [GRANDE_EXTENSION.code]: fabriquer(GRANDE_EXTENSION.code, GRANDE_EXTENSION.cartes),
  [EXTENSION_BONUS.code]: fabriquer(EXTENSION_BONUS.code, EXTENSION_BONUS.cartes),
  [EXTENSION_INVITES.code]: fabriquer(EXTENSION_INVITES.code, EXTENSION_INVITES.cartes),
  [EXTENSION_SCELLEE.code]: fabriquer(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.cartes),
  [EXTENSION_VERSIONS.code]: CARTES_JUMELLES,
  [EXTENSION_CURIOSITES.code]: CARTES_CURIOSITES,
  [EXTENSION_SIGNES.code]: CARTES_SIGNES,
  [BONUS_SIGNES.code]: CARTES_BONUS_SIGNES,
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

/**
 * Un terrain de base fictif pour « Contrée Scellée », qui n'en a pas d'elle-même (ses boosters
 * simulés font 13 cartes : l'emplacement « Terrain » reste vide). Avec lui, ils en font 14,
 * comme les vrais Play Boosters.
 */
const TERRAIN_SCELLE = {
  ...carteFabriquee(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.cartes + 2),
  name: 'Forest',
  mana_cost: '',
  cmc: 0,
  colors: [],
  color_identity: ['G'],
  type_line: 'Basic Land — Forest',
  oracle_text: '({T}: Add {G}.)',
  power: undefined,
  toughness: undefined,
  keywords: [],
  rarity: 'common',
  full_art: false,
};
const TERRAIN_SCELLE_FR = {
  ...TERRAIN_SCELLE,
  id: `${EXTENSION_SCELLEE.code}-00fr-0000-0000-${String(EXTENSION_SCELLEE.cartes + 2).padStart(12, '0')}`,
  lang: 'fr',
  printed_name: 'Forêt',
  booster: false,
};

/** Ce qu'un test peut demander de particulier à Scryfall simulé. */
export interface OptionsSimulation {
  /**
   * « Contrée Scellée » reçoit un terrain de base : chaque booster du scellé simulé fait alors
   * 14 cartes (13 sans lui).
   */
  terrain?: boolean;
  /**
   * Les communes recto verso de « Contrée Scellée » deviennent des cartes ordinaires, comme le
   * sont presque toutes les cartes des extensions réelles : aucun bouton « autre face ».
   */
  sansRectoVerso?: boolean;
  /**
   * Les rares de « Contrée Scellée » deviennent des mythiques : chaque booster du scellé simulé
   * finit alors sur une mythique (l'extension n'en a pas d'elle-même).
   */
  mythiques?: boolean;
  /**
   * La liste des extensions contient aussi « The List » (code `plst`), que l'appli ne propose
   * pas : trop de cartes pour être chargée. Ses cartes ne doivent jamais être demandées.
   */
  laListe?: boolean;
  /**
   * Les recherches de cartes sont servies par pages de ce nombre de fiches, comme Scryfall le
   * fait par 175 : chaque page dit s'il en reste (`has_more`) et donne l'adresse de la suivante
   * (`next_page`, la même recherche avec `page=N`). Sans cette option, tout tient en une page.
   * Avec 15, « Contrée Scellée » se charge en trois pages anglaises puis trois françaises.
   */
  cartesParPage?: number;
  /**
   * Temps que met chaque recherche de cartes à répondre, en millisecondes : un réseau lent.
   * Les autres réponses (liste des extensions, symboles, images) restent immédiates.
   */
  delaiRechercheMs?: number;
  /**
   * Une recherche sans résultat répond 404, comme le fait le vrai Scryfall (par défaut, une
   * liste vide) : le cas d'une extension qui n'existe qu'en anglais.
   */
  sansResultat404?: boolean;
  /**
   * « Brumes de Test » reçoit une seconde extension bonus de ce nombre de cartes, « Avant-postes
   * des Brumes » (`bba`), et ses recherches sont servies comme le fait Scryfall (`order=set`) :
   * par code d'extension, puis par numéro. « bba » passe avant « bbb » : les cartes bonus
   * arrivent d'abord, celles de l'extension ensuite. Sans cette option, les cartes sont servies
   * dans l'ordre de la recherche, l'extension d'abord.
   */
  bonusDAbord?: number;
  /**
   * Journal des recherches de cartes reçues : le test donne un tableau, Scryfall simulé y
   * ajoute chaque recherche à son arrivée.
   */
  recherches?: RechercheSimulee[];
  /**
   * Pour faire échouer une recherche : si la fonction rend vrai, Scryfall simulé répond 429
   * (« trop de requêtes », `retry-after: 40`, lisible par la page) au lieu de servir la page.
   * `(r) => r.numero === 3` refuse la troisième recherche, une fois.
   */
  refuser?: (recherche: RechercheSimulee) => boolean;
}

/** Une recherche de cartes reçue par Scryfall simulé. */
export interface RechercheSimulee {
  /** Son rang parmi les recherches reçues depuis `simulerScryfall` ; la première porte le n° 1. */
  numero: number;
  /** Les extensions cherchées : « hob », ou « bbb bbx » avec une extension bonus. */
  extensions: string;
  langue: 'en' | 'fr';
  page: number;
  /** L'instant de son arrivée (millisecondes, horloge des tests). */
  recueA: number;
  /** L'instant où sa réponse est partie ; absent tant qu'elle attend. */
  repondueA?: number;
}

/** Recherche « (set:bbb or set:bbx) lang:en » : les cartes des extensions demandées. */
function rechercher(q: string, options: OptionsSimulation): unknown[] {
  const mythique = (carte: unknown) => {
    const c = carte as { set?: string; rarity?: string };
    return options.mythiques && c.set === EXTENSION_SCELLEE.code && c.rarity === 'rare'
      ? { ...c, rarity: 'mythic' }
      : carte;
  };
  // Une carte recto verso de « Contrée Scellée » réduite à sa face avant, sur une seule image.
  const ordinaire = (carte: unknown) => {
    const c = carte as {
      set?: string;
      card_faces?: { name: string; image_uris: unknown }[];
      type_line?: string;
    };
    const [recto] = c.card_faces ?? [];
    if (!options.sansRectoVerso || c.set !== EXTENSION_SCELLEE.code || !recto) return carte;
    return {
      ...c,
      ...recto,
      type_line: c.type_line?.split(' // ')[0],
      layout: 'normal',
      card_faces: undefined,
      card_back_id: DOS_SIMULE,
    };
  };
  const scellee = q.includes(`set:${EXTENSION_SCELLEE.code}`);
  if (q.includes('lang:fr')) {
    if (q.includes(`set:${EXTENSION.code}`)) return CARTES_FR;
    if (q.includes(`set:${EXTENSION_VERSIONS.code}`)) return CARTES_FR_JUMELLES;
    if (q.includes(`set:${EXTENSION_SIGNES.code}`)) return CARTES_FR_SIGNES.map(mythique);
    if (!scellee) return [];
    return [...CARTES_FR_SCELLEE, ...(options.terrain ? [TERRAIN_SCELLE_FR] : [])]
      .map(ordinaire)
      .map(mythique);
  }
  const parExtension: Record<string, unknown[]> = options.bonusDAbord
    ? {
        ...CARTES_PAR_EXTENSION,
        [BONUS_AVANT.code]: fabriquer(BONUS_AVANT.code, options.bonusDAbord),
      }
    : CARTES_PAR_EXTENSION;
  const trouvees = [
    ...[...q.matchAll(/set:(\w+)/g)].flatMap(([, code]) => parExtension[code ?? ''] ?? []),
    ...(scellee && options.terrain ? [TERRAIN_SCELLE] : []),
  ]
    .map(ordinaire)
    .map(mythique);
  if (!options.bonusDAbord) return trouvees;
  // Comme Scryfall : par code d'extension (le tri garde l'ordre des numéros de chacune).
  const code = (carte: unknown) => (carte as { set?: string }).set ?? '';
  return trouvees.sort((a, b) => code(a).localeCompare(code(b)));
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

/** Le numéro de page demandé par une recherche (1 sans paramètre `page`). */
const pageDemandee = (url: URL) => Number(url.searchParams.get('page') ?? '1');

/**
 * Une recherche de cartes, à la façon de Scryfall : le total de la recherche sur chaque page
 * (`total_cards`), et par pages si `cartesParPage` est donné.
 */
function pageDeRecherche(url: URL, options: OptionsSimulation): unknown {
  const toutes = rechercher(url.searchParams.get('q') ?? '', options);
  const taille = options.cartesParPage ?? Math.max(toutes.length, 1);
  const page = pageDemandee(url);
  const data = toutes.slice((page - 1) * taille, page * taille);
  if (data.length === 0 && options.sansResultat404) {
    return { object: 'error', status: 404, code: 'not_found', details: 'Fictif' };
  }
  const reste = page * taille < toutes.length;
  const suivante = new URL(url);
  suivante.searchParams.set('page', String(page + 1));
  return {
    object: 'list',
    total_cards: toutes.length,
    has_more: reste,
    ...(reste ? { next_page: suivante.href } : {}),
    data,
  };
}

function reponseApi(url: URL, options: OptionsSimulation): unknown {
  switch (url.pathname) {
    case '/sets':
      return liste([
        extension(EXTENSION.code, EXTENSION.nom, EXTENSION.cartes),
        extension(GRANDE_EXTENSION.code, GRANDE_EXTENSION.nom, GRANDE_EXTENSION.cartes),
        extension(EXTENSION_BONUS.code, EXTENSION_BONUS.nom, EXTENSION_BONUS.cartes, {
          set_type: 'masterpiece',
          parent_set_code: GRANDE_EXTENSION.code,
        }),
        ...(options.bonusDAbord
          ? [
              extension(BONUS_AVANT.code, BONUS_AVANT.nom, options.bonusDAbord, {
                set_type: 'masterpiece',
                parent_set_code: GRANDE_EXTENSION.code,
              }),
            ]
          : []),
        extension(EXTENSION_INVITES.code, EXTENSION_INVITES.nom, EXTENSION_INVITES.cartes, {
          set_type: 'masterpiece',
        }),
        extension(EXTENSION_SCELLEE.code, EXTENSION_SCELLEE.nom, EXTENSION_SCELLEE.cartes),
        extension(EXTENSION_VERSIONS.code, EXTENSION_VERSIONS.nom, EXTENSION_VERSIONS.cartes),
        extension(
          EXTENSION_CURIOSITES.code,
          EXTENSION_CURIOSITES.nom,
          EXTENSION_CURIOSITES.cartes,
          { set_type: 'memorabilia' },
        ),
        extension(EXTENSION_SIGNES.code, EXTENSION_SIGNES.nom, EXTENSION_SIGNES.cartes),
        extension(BONUS_SIGNES.code, BONUS_SIGNES.nom, BONUS_SIGNES.cartes, {
          set_type: 'masterpiece',
          parent_set_code: EXTENSION_SIGNES.code,
        }),
        ...(options.laListe
          ? [
              extension(LA_LISTE.code, LA_LISTE.nom, LA_LISTE.cartes, {
                set_type: 'masters',
                released_at: '2020-09-26',
              }),
            ]
          : []),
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
      return pageDeRecherche(url, options);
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
 * La fausse image d'une carte couchée : une image en portrait, comme toutes celles de Scryfall,
 * où un paysage est dessiné sur le côté, le haut à gauche (le sens des cartes d'art, partagées
 * et batailles réelles). Tournée d'un quart de tour vers la droite, elle se lit à l'endroit.
 */
const fausseImageCouchee = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#222"/><g transform="translate(0,680) rotate(-90)"><rect x="24" y="24" width="632" height="440" rx="12" fill="hsl(${String(n * 45 + 200)},45%,62%)"/><circle cx="540" cy="130" r="50" fill="#f6e27a"/><path d="M24 464 L24 330 L190 200 L330 320 L450 240 L656 380 L656 464 Z" fill="hsl(${String(n * 45 + 120)},35%,35%)"/><text x="340" y="440" font-size="22" text-anchor="middle" fill="#fff">Illustration couchée de test n° ${String(n)}</text></g></svg>`;

/** La moitié d'une fausse image : un bandeau de titre et un fond, dans un cadre de 440 × 300. */
const fausseMoitie = (teinte: number, titre: string) =>
  `<rect width="440" height="300" rx="12" fill="hsl(${String(teinte)},45%,62%)"/><rect x="12" y="12" width="416" height="44" rx="8" fill="#fff"/><text x="24" y="42" font-size="22">${titre}</text>`;

/**
 * La fausse image d'une carte « flip » : en portrait, la moitié du haut à l'endroit et celle du
 * bas à l'envers (elle se lit après un demi-tour), comme les cartes réelles de cette disposition.
 */
const fausseImageRenversee = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#222"/><g transform="translate(24,24)">${fausseMoitie(n * 45, `Moitié du haut n° ${String(n)}`)}</g><g transform="translate(464,656) rotate(180)">${fausseMoitie(n * 45 + 150, `Moitié du bas n° ${String(n)}`)}</g></svg>`;

/**
 * La fausse image d'une carte à « Aftermath » : la moitié du haut à l'endroit, celle du bas
 * couchée le haut à droite. Tournée d'un quart de tour vers la gauche, celle-ci se lit.
 */
const fausseImageCoucheeInverse = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#222"/><g transform="translate(24,24)">${fausseMoitie(n * 45, `Moitié droite n° ${String(n)}`)}</g><g transform="translate(464,348) rotate(90) scale(0.7)">${fausseMoitie(n * 45 + 150, `Moitié couchée n° ${String(n)}`)}</g></svg>`;

/** La fausse fiche imprimée au verso d'une carte d'art à vrai verso, en portrait. */
const fausseFiche = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#222"/><rect x="24" y="24" width="440" height="632" rx="12" fill="#e9e2cf"/><rect x="48" y="52" width="392" height="56" rx="8" fill="#7a2e22"/><text x="244" y="90" font-size="28" text-anchor="middle" fill="#fff">FICHE DE TEST n° ${String(n)}</text><g fill="#7a2e22">${[
    160, 210, 260, 310, 360, 410,
  ]
    .map(
      (y) =>
        `<rect x="60" y="${String(y)}" width="${String(y % 100 === 60 ? 368 : 300)}" height="14" rx="4"/>`,
    )
    .join('')}</g></svg>`;

/** Le faux verso d'une carte d'art : l'appli ne doit jamais le demander. */
const fauxVerso = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 680"><rect width="488" height="680" rx="22" fill="#6b6475"/><text x="244" y="350" font-size="30" text-anchor="middle" fill="#fff">VERSO DE TEST</text></svg>`;

/**
 * Branche Scryfall simulé sur tout le contexte : les requêtes de la page et celles du
 * service worker. Renvoie la liste des images servies, pour vérifier le hors ligne.
 */
export async function simulerScryfall(
  context: BrowserContext,
  options: OptionsSimulation = {},
): Promise<string[]> {
  const imagesServies: string[] = [];
  let recherches = 0;
  await context.route('https://api.scryfall.com/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== '/cards/search') {
      return route.fulfill({ json: reponseApi(url, options), headers: CORS });
    }
    const q = url.searchParams.get('q') ?? '';
    const recherche: RechercheSimulee = {
      numero: ++recherches,
      extensions: [...q.matchAll(/set:(\w+)/g)].map(([, code]) => code).join(' '),
      langue: q.includes('lang:fr') ? 'fr' : 'en',
      page: pageDemandee(url),
      recueA: Date.now(),
    };
    options.recherches?.push(recherche);
    if (options.delaiRechercheMs) {
      await new Promise((resolve) => setTimeout(resolve, options.delaiRechercheMs));
    }
    recherche.repondueA = Date.now();
    if (options.refuser?.(recherche)) {
      return route.fulfill({
        status: 429,
        json: { object: 'error', status: 429, code: 'rate_limited', details: 'Fictif' },
        headers: { ...CORS, 'retry-after': '40', 'access-control-expose-headers': 'retry-after' },
      });
    }
    const json = reponseApi(url, options) as { object?: string; status?: number };
    return route.fulfill({
      status: json.object === 'error' ? (json.status ?? 404) : 200,
      json,
      headers: CORS,
    });
  });
  await context.route('https://svgs.scryfall.io/**', (route) => {
    const nom = route.request().url().split('/').pop()?.replace('.svg', '') ?? '';
    return route.fulfill({ body: fausseIcone(nom), contentType: 'image/svg+xml', headers: CORS });
  });
  await context.route('https://backs.scryfall.io/**', (route) =>
    route.fulfill({ body: fauxDos, contentType: 'image/svg+xml', headers: CORS }),
  );
  await context.route('https://cards.scryfall.io/**', (route) => {
    imagesServies.push(route.request().url());
    const url = route.request().url();
    const n = Number(/(\d+)\.(?:webp|jpg)\?/.exec(url)?.[1] ?? 0);
    const body = url.includes('/fiche-')
      ? fausseFiche(n)
      : url.includes('/back/')
        ? fauxVerso
        : url.includes('/couchee-inverse-')
          ? fausseImageCoucheeInverse(n)
          : url.includes('/couchee-')
            ? fausseImageCouchee(n)
            : url.includes('/renversee-')
              ? fausseImageRenversee(n)
              : fausseImage(n);
    return route.fulfill({ body, contentType: 'image/svg+xml', headers: CORS });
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
