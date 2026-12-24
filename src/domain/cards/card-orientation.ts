import { frontTypeLine, type Card } from './card';
import { isArtCard } from './card-faces';

/*
 * Le sens des cartes. Décision de Hugo (22 décembre 2026) : toutes les cartes restent
 * affichées en portrait, et la fiche d'une carte propose de tourner celles qui ne se lisent pas
 * droites. Scryfall sert en effet toutes ses images en portrait, y compris celles des cartes
 * imprimées en paysage : leur dessin et leur texte y sont sur le côté.
 *
 * La règle répond à trois questions distinctes :
 * - la carte peut-elle se tourner (`canRotate`) : la fiche lui donne alors ses boutons « Tourner
 *   à gauche », « Tourner à droite » et « Rétablir » (quatre positions, par quarts de tour) ;
 * - dans quel sens sa face se lit-elle (`readingTurn`) : le quart de tour qui la met à
 *   l'endroit, quand il est connu. Il ne l'est pas pour toutes les cartes qui se tournent ;
 * - arrive-t-elle couchée sur un téléphone tenu en paysage (`arrivalTurn`) : dans son sens de
 *   lecture, sauf une carte à « Aftermath » de papier, dont la première moitié se lit droite
 *   (décision de Hugo, 24 décembre 2026).
 *
 * Rien, dans les données de Scryfall, ne donne le sens d'une carte : la règle s'appuie sur sa
 * disposition (`layout`), vérifiée sur les cartes réelles le 23 décembre 2026 (fichier groupé
 * « default cards » du 22 décembre, hors dépôt), et sur des images réelles de chaque sorte pour
 * le sens du quart de tour :
 * - `art_series` (2 841 cartes) : elles peuvent se tourner, mais leur sens n'est pas connu.
 *   Beaucoup d'illustrations sont en paysage, imprimées couchées, et leur sens change d'une
 *   extension à l'autre (images regardées le 24 décembre 2026) : tournées vers la droite, celles
 *   de The Hobbit (`ahob`), Spider-Man (`aspm`), Avatar (`atla`), Tarkir (`atdm`), Final Fantasy
 *   (`afin`) et Lorwyn (`aecl`) sont à l'endroit, haut à gauche de l'image ; celles de Star Trek
 *   (`atrk` 3, 11, 25 et 40) et des Tortues Ninja (`atmt` 8) sont alors la tête en bas, leur haut
 *   est à droite de l'image. Et environ un tiers des cartes d'art ont une illustration en
 *   portrait, déjà droite (à l'œil, sur 60 rectos tirés au hasard). Scryfall ne dit ni lesquelles
 *   sont couchées, ni de quel côté : une table par extension serait à tenir à la main, elle
 *   n'est pas faite ;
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
 *   deux `normal`) et sont dessinées en portrait ;
 * - `flip` (45 cartes, 26 noms, toutes regardées le 24 décembre 2026) : une seule image en
 *   portrait, dont la moitié du haut se lit droite et celle du bas après un demi-tour. Ce sont
 *   les 38 impressions des 20 cartes à retournement de Kamigawa (`chk`, `bok`, `sok` et leurs
 *   rééditions), les 6 jetons de rôle à deux moitiés des Friches d'Eldraine (`twoe`, `twoc`,
 *   `plst`) et une carte d'Unhinged (`unh`). Elles peuvent se tourner, sans sens de lecture
 *   d'un quart de tour : à l'arrivée, leur première moitié se lit déjà.
 * Les autres dispositions sont en portrait (`scheme`, `vanguard`, `saga`, `class`, `case`,
 * `leveler`, `adventure`, `prepare`, `mutate`…).
 *
 * Rejouée le 24 décembre 2026 sur les 120 314 impressions du fichier groupé : 3 644 peuvent se
 * tourner (2 841 cartes d'art, 240 cartes partagées et pièces vers la droite, 71 cartes à
 * « Aftermath » vers la gauche, 394 plans et phénomènes, 53 batailles, 45 cartes `flip`), dont
 * 758 ont un sens de lecture connu (687 vers la droite, 71 vers la gauche). Hors cartes d'art,
 * aucun écart avec le sens constaté famille par famille (18 avant que les cartes d'essai et
 * les cartes à plus de deux moitiés soient laissées en portrait, le 23 décembre).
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
 * Le sens de lecture connu de la face montrée d'une carte (la face avant par défaut) : le quart
 * de tour qui la met à l'endroit, ou `undefined` si elle se lit en portrait ou si son sens n'est
 * pas connu. Une carte d'art n'en a pas (son sens change d'une extension à l'autre, et un tiers
 * sont en portrait), ni une carte `flip` (un demi-tour, pas un quart) ; le verso d'une bataille,
 * en portrait, n'en a pas non plus, ni une carte à « Aftermath » d'Arena, ni une carte partagée
 * ou une bataille d'essai, ni une carte « partagée » à trois ou cinq moitiés.
 */
export function readingTurn(card: OrientedCard, faceIndex = 0): QuarterTurn | undefined {
  if (isArtCard(card)) return undefined;
  if (card.layout === 'planar') return 'horaire';
  if (PLAYTEST_SETS.has(card.set.toLowerCase())) return undefined;
  if (card.layout === 'split') {
    if (hasUnusualHalves(card)) return undefined;
    return card.keywords.includes('Aftermath') ? aftermathTurn(card) : 'horaire';
  }
  if (isBattle(card) && faceIndex === 0) return 'horaire';
  return undefined;
}

/**
 * Le quart de tour qu'une face a dès l'arrivée sur un téléphone tenu en paysage, ou `undefined`
 * si elle y arrive droite. C'est son sens de lecture, sauf pour une carte à « Aftermath » de
 * papier : la moitié du haut, celle que l'on joue d'abord, est droite, et coucher la carte pour
 * lire la seconde la mettrait de travers. Elle arrive donc droite, comme une carte d'art (choix
 * de Hugo, 24 décembre 2026) ; ses boutons la couchent toujours. La promo de Magic Online,
 * dessinée comme une carte partagée ordinaire, arrive couchée comme elles.
 */
export function arrivalTurn(card: OrientedCard, faceIndex = 0): QuarterTurn | undefined {
  const reading = readingTurn(card, faceIndex);
  const firstHalfUpright =
    card.layout === 'split' && card.keywords.includes('Aftermath') && reading === 'antihoraire';
  return firstHalfUpright ? undefined : reading;
}

/**
 * Vrai si la face montrée d'une carte (la face avant par défaut) peut se tourner dans sa fiche :
 * une carte d'art (sa face avant, et son verso quand c'est une vraie face imprimée), une carte
 * `flip`, dont la seconde moitié se lit après un demi-tour, et toute face dont le sens de
 * lecture est connu.
 */
export function canRotate(card: OrientedCard, faceIndex = 0): boolean {
  if (isArtCard(card) || card.layout === 'flip') return true;
  return readingTurn(card, faceIndex) !== undefined;
}
