import { frontTypeLine, type Card } from './card';
import { isArtCard } from './card-faces';

/*
 * Le sens des cartes. Décision de Hugo (22 décembre 2026) : toutes les cartes restent
 * affichées en portrait, et la fiche d'une carte propose de tourner celles qui se lisent
 * couchées. Scryfall sert en effet toutes ses images en portrait, y compris celles des cartes
 * imprimées en paysage : leur dessin et leur texte y sont sur le côté.
 *
 * Rien, dans les données de Scryfall, ne donne le sens d'une carte : la règle s'appuie sur sa
 * disposition (`layout`), vérifiée sur les cartes réelles le 23 décembre 2026 (fichier groupé
 * « default cards » du 22 décembre, hors dépôt), et sur une image réelle de chaque sorte pour
 * le sens du quart de tour :
 * - `art_series` (2 841 cartes) : beaucoup d'illustrations en paysage imprimées couchées,
 *   haut à gauche. Scryfall ne dit pas lesquelles : toutes les cartes d'art peuvent se tourner,
 *   y compris celles dont l'illustration est en portrait, déjà droite (environ un tiers, à
 *   l'œil, sur 60 rectos tirés au hasard) : le bouton les couche. Faire mieux demanderait une
 *   liste tenue à la main ; à valider par Hugo (`docs/versions/v0.5.0.md`, « Points ouverts ») ;
 * - `split` (351 cartes : cartes partagées, à fusion, pièces de Duskmourn) : les moitiés de
 *   240 d'entre elles se lisent haut à gauche. Avec le mot-clé « Aftermath » (97 cartes), la
 *   moitié du haut est droite et celle du bas couchée dans l'autre sens, haut à droite : c'est
 *   vrai des 71 impressions papier, pas des 26 numériques (voir `DIGITAL_AFTERMATH`). Quinze
 *   sont dessinées en portrait : les 13 cartes partagées d'essai (12 dans les extensions de
 *   `PLAYTEST_SETS`, une à trois moitiés dans `mb2`) et les 2 impressions d'une carte à cinq
 *   moitiés ;
 * - `planar` (394 cartes : plans et phénomènes) : haut à gauche, cartes d'essai comprises ;
 * - `battle` : décrite par la documentation de Scryfall (« Battle-type cards »), mais portée
 *   par aucune carte à cette date. Les 53 batailles réelles ont la disposition `transform` :
 *   elles se reconnaissent au type « Battle » de leur face avant, seule face couchée (haut à
 *   gauche) ; leur verso est en portrait. Trois cartes d'essai ont ce type (une `transform`,
 *   deux `normal`) et sont dessinées en portrait.
 * Les autres dispositions sont en portrait (`scheme`, `vanguard`, `saga`, `class`, `case`,
 * `leveler`, `adventure`, `prepare`, `mutate`…). Une carte `flip` se lit après un demi-tour,
 * pas un quart : elle n'est pas concernée.
 *
 * Rejouée le 23 décembre 2026 sur les 120 314 impressions du fichier groupé, hors cartes
 * d'art : aucun écart avec le sens constaté famille par famille (18 avant que les cartes
 * d'essai et les cartes à plus de deux moitiés soient laissées en portrait).
 */

/** Le quart de tour qui met une carte couchée à l'endroit : vers la droite ou vers la gauche. */
export type QuarterTurn = 'horaire' | 'antihoraire';

/** Ce que la règle lit d'une carte. */
type OrientedCard = Pick<Card, 'set' | 'layout' | 'typeLine' | 'faces' | 'keywords'>;

/**
 * Les extensions de cartes d'essai (« Mystery Booster Playtest Cards » de 2019 et de 2021,
 * « Unknown Event ») : leurs cartes partagées et leurs batailles sont dessinées droites, les
 * moitiés l'une sous l'autre (12 cartes partagées et 3 batailles, images regardées hors dépôt).
 * La carte ne garde pas la marque « playtest » de Scryfall (`promo_types`) : ces impressions se
 * reconnaissent à leur extension. Une extension d'essai à venir serait à ajouter ici ; celle
 * de 2024 (`mb2`) n'y est pas, sa seule carte partagée d'essai a trois moitiés et relève de la
 * règle suivante.
 */
const PLAYTEST_SETS: ReadonlySet<string> = new Set(['cmb1', 'cmb2', 'unk']);

/**
 * Vrai si la carte « partagée » n'a pas les deux moitiés côte à côte des cartes partagées
 * ordinaires : trois ou cinq moitiés sont dessinées sur une carte droite. Une carte gardée sans
 * ses faces est tenue pour ordinaire.
 */
function hasUnusualHalves(card: Pick<Card, 'faces'>): boolean {
  return card.faces !== undefined && card.faces.length !== 2;
}

/**
 * Les cartes à « Aftermath » des extensions numériques ne sont pas dessinées comme celles de
 * papier (les 26 impressions numériques vérifiées le 23 décembre 2026, images regardées hors
 * dépôt). Le quart de tour de chaque extension, `undefined` quand la carte se lit en portrait :
 * - `akr` (« Amonkhet Remastered », Arena, 25 cartes) : les deux moitiés sont droites ;
 * - `prm` (promos de Magic Online, une carte) : dessinée comme une carte partagée ordinaire,
 *   haut à gauche.
 * La carte ne dit pas son support (ni `digital` ni `games` de Scryfall ne sont gardés) : ces
 * impressions se reconnaissent à leur extension, numérique tout entière. Une extension numérique
 * à venir qui reprendrait ces cartes serait à ajouter ici.
 */
const DIGITAL_AFTERMATH: ReadonlyMap<string, QuarterTurn | undefined> = new Map([
  ['akr', undefined],
  ['prm', 'horaire'],
]);

/** Le quart de tour d'une carte partagée à « Aftermath » : celui du papier, sauf en numérique. */
function aftermathTurn(card: Pick<Card, 'set'>): QuarterTurn | undefined {
  const set = card.set.toLowerCase();
  return DIGITAL_AFTERMATH.has(set) ? DIGITAL_AFTERMATH.get(set) : 'antihoraire';
}

/** Vrai pour une bataille : sa disposition, ou le type de sa face avant. */
function isBattle(card: Pick<Card, 'layout' | 'typeLine' | 'faces'>): boolean {
  return card.layout === 'battle' || /\bBattle\b/.test(frontTypeLine(card));
}

/**
 * Le quart de tour à proposer pour la face montrée d'une carte (la face avant par défaut), ou
 * `undefined` si elle se lit en portrait. Toutes les cartes d'art en ont un, faute de savoir
 * lesquelles sont en paysage ; le verso d'une bataille, en portrait, n'en a pas, ni une carte à
 * « Aftermath » d'Arena, ni une carte partagée ou une bataille d'essai, ni une carte
 * « partagée » à trois ou cinq moitiés.
 */
export function quarterTurn(card: OrientedCard, faceIndex = 0): QuarterTurn | undefined {
  if (isArtCard(card)) return 'horaire';
  if (card.layout === 'planar') return 'horaire';
  if (PLAYTEST_SETS.has(card.set.toLowerCase())) return undefined;
  if (card.layout === 'split') {
    if (hasUnusualHalves(card)) return undefined;
    return card.keywords.includes('Aftermath') ? aftermathTurn(card) : 'horaire';
  }
  if (isBattle(card) && faceIndex === 0) return 'horaire';
  return undefined;
}

/** Vrai si la carte peut se tourner dans sa fiche (au moins sa face avant se lit couchée). */
export function canRotate(card: OrientedCard): boolean {
  return quarterTurn(card) !== undefined;
}
