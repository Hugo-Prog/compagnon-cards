/**
 * « Comment jouer ce deck » : un guide composé à partir de textes écrits pour chaque style de
 * deck, complétés par les cartes du deck lui-même (cartes clés, nombre de volants, d'éliminations,
 * couleur légère…). Fonctions pures, sans hasard : un même deck donne toujours le même guide.
 */
import type { Color } from '../cards/card';
import { displayName } from '../cards/card';
import { evaluateCard, type Role } from '../recommendation/card-evaluation';
import {
  COLOR_NAMES,
  plural,
  type DeckProposal,
  type DeckStyle,
} from '../recommendation/deck-proposals';

export interface KeyCard {
  cardId: string;
  name: string;
  /** Quand et comment la jouer. */
  advice: string;
}

export interface PlayGuide {
  /** Le plan de jeu, en quelques phrases. */
  plan: string[];
  /** Quelle main garder, laquelle remélanger. */
  mulligan: string[];
  keyCards: KeyCard[];
  pitfalls: string[];
}

/** Textes de base de chaque style, écrits pour quelqu'un qui reprend le jeu. */
const STYLE_TEXTS: Record<DeckStyle, { plan: string[]; mulligan: string; pitfalls: string[] }> = {
  aggro: {
    plan: [
      "Ton deck gagne vite : pose une créature dès le tour 2, puis une autre à chaque tour, et attaque tant que l'adversaire n'a pas de quoi bloquer.",
      'Garde tes éliminations pour les bloqueurs qui arrêtent tes attaques, et tes tours de combat pour forcer le passage.',
    ],
    mulligan:
      'Une bonne main a au moins deux cartes à 2 ou 3 manas : sans elles, ton deck démarre trop tard.',
    pitfalls: [
      "Ne ralentis pas pour garder des créatures en défense : chaque tour sans attaque laisse l'adversaire s'installer.",
      "Si l'adversaire stabilise avec de gros bloqueurs, garde tes dernières créatures pour une grosse attaque avec un tour de combat, plutôt que de les échanger une à une.",
    ],
  },
  flyers: {
    plan: [
      'Ton deck gagne par les airs : les créatures volantes passent au-dessus des bloqueurs adverses et infligent des dégâts chaque tour.',
      'Tes créatures au sol servent surtout à bloquer : elles gagnent du temps pendant que tes volants attaquent.',
    ],
    mulligan:
      'Une bonne main a des terrains des deux couleurs et au moins une créature volante ou une créature pour bloquer tôt.',
    pitfalls: [
      'Ne bloque pas avec tes créatures volantes : elles gagnent la partie en attaquant.',
      'Garde une élimination pour les créatures adverses qui volent ou ont la portée : ce sont les seules qui arrêtent ton plan.',
    ],
  },
  control: {
    plan: [
      'Ton deck gagne en fin de partie : survis aux premiers tours en bloquant et en éliminant les menaces, puis prends le dessus avec tes grosses cartes.',
      'Chaque carte qui fait piocher ou qui élimine deux créatures te rapproche de la victoire : la partie se joue sur la durée.',
    ],
    mulligan:
      'Une bonne main a 3 ou 4 terrains et une carte pour se défendre tôt : une élimination ou un bon bloqueur.',
    pitfalls: [
      "N'utilise pas tes éliminations sur les petites créatures : garde-les pour les menaces qui gagneraient la partie.",
      "Ne te presse pas d'attaquer : tant que tu ne perds pas de points de vie, le temps joue pour toi.",
    ],
  },
  midrange: {
    plan: [
      'Ton deck joue des créatures solides à chaque tour et gagne les combats grâce à leur taille : attaque quand tes créatures sont plus grosses, bloque quand elles sont plus petites.',
      "Tu peux jouer l'attaque contre un deck lent et la défense contre un deck rapide : regarde ce que fait l'adversaire dans les premiers tours.",
    ],
    mulligan: 'Une bonne main a 3 terrains et des cartes à jouer aux tours 2, 3 et 4.',
    pitfalls: [
      "N'échange pas une bonne créature contre une moins bonne de l'adversaire sans raison : ta force est d'avoir de plus grosses créatures que lui.",
      'Garde tes éliminations pour ce que tes créatures ne savent pas arrêter (volants, très grosses créatures).',
    ],
  },
};

/** Conseil d'emploi d'une carte clé, selon son rôle principal. */
const ROLE_ADVICE: Record<Role, string> = {
  removal:
    'garde-la pour la créature adverse la plus dangereuse, celle qui bloque ton plan ou qui gagnerait la partie.',
  evasion: 'pose-la tôt et attaque avec chaque tour : elle est difficile à bloquer.',
  'card-advantage':
    "joue-la quand tu n'as rien de plus urgent : elle te donne plus de cartes que l'adversaire.",
  tokens: 'elle crée plusieurs créatures : idéale pour bloquer, ou pour une grosse attaque.',
  mana: 'joue-la tôt : elle t’aide à poser tes grosses cartes plus vite, ou à trouver ta deuxième couleur.',
  trick:
    "garde-la pour le combat, quand l'adversaire bloque ou attaque : elle retourne un échange à ton avantage.",
  combat: 'elle gagne la plupart des combats : attaque avec, l’adversaire hésitera à bloquer.',
  'efficient-body': 'grosse pour son coût : pose-la dès que tu as le mana, elle tient le terrain.',
  weak: 'à jouer surtout faute de mieux.',
};

const ROLE_PRIORITY: Role[] = [
  'removal',
  'evasion',
  'card-advantage',
  'tokens',
  'trick',
  'combat',
  'mana',
  'efficient-body',
  'weak',
];

/** Rôle qui décrit le mieux une carte, pour choisir son conseil. */
function mainRole(roles: readonly Role[]): Role | undefined {
  return ROLE_PRIORITY.find((r) => roles.includes(r));
}

const colorName = (c: Color) => COLOR_NAMES[c].m;

export function playGuide(deck: DeckProposal): PlayGuide {
  const base = STYLE_TEXTS[deck.style];
  const evaluated = deck.spells.map((s) => ({ ...s, evaluation: evaluateCard(s.card) }));
  const count = (role: Role) =>
    evaluated.filter((s) => s.evaluation.roles.includes(role)).reduce((n, s) => n + s.qty, 0);
  const removal = count('removal');
  const evasion = count('evasion');
  const tricks = count('trick');

  const plan = [...base.plan];
  if (evasion >= 4 && deck.style !== 'flyers') {
    plan.push(
      `Tu as ${plural(evasion, 'créature')} difficile${evasion > 1 ? 's' : ''} à bloquer : ce sont elles qui finiront la partie.`,
    );
  }
  if (removal >= 1) {
    plan.push(
      `Tu as ${plural(removal, 'carte')} pour éliminer une créature : choisis bien ta cible, il n'y en aura pas d'autres.`,
    );
  }

  const lands =
    Object.values(deck.basics).reduce((n, v) => n + v, 0) +
    deck.nonbasicLands.reduce((n, l) => n + l.qty, 0);
  const colors = deck.colors.map(colorName);
  const mulligan = [
    `Avec ${String(lands)} terrains sur 40 cartes, garde une main de 7 qui a 2 à 5 terrains ; avec 0, 1, 6 ou 7 terrains, remélange (tu repars avec une carte de moins).`,
    base.mulligan,
  ];
  if (colors.length === 2) {
    mulligan.push(
      `Idéalement, au moins un terrain de chaque couleur (${colors.join(' et ')}) ; sinon, garde la main seulement si tu peux jouer tes premières cartes avec une seule couleur.`,
    );
  }
  mulligan.push("Dans le doute, une main moyenne de 7 cartes vaut mieux qu'une main de 6.");

  const keyCards = [...evaluated]
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => {
      const role = mainRole(s.evaluation.roles);
      const advice = role
        ? ROLE_ADVICE[role]
        : `joue-la vers le tour ${String(Math.max(1, Math.round(s.card.cmc)))}, quand tu as le mana.`;
      return { cardId: s.card.id, name: displayName(s.card), advice };
    });

  const pitfalls = [...base.pitfalls];
  const splash = deck.splash;
  if (splash) {
    const splashCards = evaluated.filter((s) => s.evaluation.colors.includes(splash));
    const names = splashCards.map((s) => displayName(s.card)).join(', ');
    pitfalls.push(
      `Ta couleur légère (${colorName(splash)}) n'a que quelques sources de mana : ne compte pas sur ${names || 'ces cartes'} en début de partie.`,
    );
  }
  if (tricks >= 2 && deck.style !== 'aggro') {
    pitfalls.push(
      "Tes tours de combat sont plus forts quand l'adversaire ne les attend pas : garde du mana libre pendant son tour, plutôt que de tout dépenser.",
    );
  }
  if (removal === 0) {
    pitfalls.push(
      "Ton deck n'a pas d'élimination : il faut gagner les combats. Évite d'attaquer dans de gros bloqueurs.",
    );
  }

  return { plan, mulligan, keyCards, pitfalls };
}
