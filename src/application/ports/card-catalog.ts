import type { Card } from '../../domain/cards/card';

/**
 * Les deux recherches d'un téléchargement, dans l'ordre où elles partent : les fiches anglaises
 * de l'extension, puis ses fiches françaises.
 */
export type CardFetchStage = 'english' | 'french';

/** Où en est l'une des deux recherches. */
export interface CardFetchStageProgress {
  /**
   * - « waiting » : aucune réponse encore (les nombres attendus ne sont pas connus) ;
   * - « running » : au moins une page reçue, d'autres attendues ;
   * - « done » : toutes ses pages sont reçues (aucune, si la recherche ne trouve rien).
   */
  status: 'waiting' | 'running' | 'done';
  /** Fiches reçues dans cette recherche, lisibles ou non. */
  cardsReceived: number;
  /**
   * Fiches que la source annonce pour cette recherche ; inconnu tant qu'aucune page n'est
   * arrivée. Jamais plus petit que `cardsReceived`, et égal à lui une fois la recherche finie.
   */
  cardsExpected: number | undefined;
  /** Pages reçues dans cette recherche. */
  pagesReceived: number;
  /**
   * Pages attendues, d'après le total annoncé et la taille de la première page ; inconnu tant
   * qu'aucune page n'est arrivée. Égal à `pagesReceived` une fois la recherche finie.
   */
  pagesExpected: number | undefined;
}

/** Avancement d'un téléchargement : la recherche en cours, et l'état de chacune des deux. */
export interface CardFetchProgress {
  /** La recherche dont on attend la prochaine page ; « french » quand tout est reçu. */
  stage: CardFetchStage;
  english: CardFetchStageProgress;
  french: CardFetchStageProgress;
}

export interface CardFetchOptions {
  /**
   * Pour suivre le téléchargement au fil des pages. Appelé une première fois avant la première
   * requête (tout est « waiting », ou l'état d'un téléchargement repris), puis à chaque page
   * reçue. `cards` : les cartes affichables à cet instant, appariées et rangées comme le
   * résultat final ; les anglaises en attendant, la française à la place de sa jumelle dès
   * qu'elle arrive. D'un appel au suivant, deux cartes déjà remises gardent leur ordre. Le
   * dernier appel d'un téléchargement réussi remet les cartes du résultat.
   */
  onProgress?: ((progress: CardFetchProgress, cards: Card[]) => void) | undefined;
}

/** Port : source distante des cartes d'une extension. */
export interface CardCatalog {
  /**
   * Toutes les cartes de l'extension, en français quand l'impression existe, suivies
   * de celles de ses extensions bonus (cartes qui sortent aussi de ses boosters).
   *
   * La promesse ne rend qu'une liste complète. Un téléchargement arrêté en route échoue ; ce
   * qu'il avait reçu n'a été remis que par `onProgress`. L'adaptateur peut le garder un court
   * moment pour que la demande suivante de la même extension ne redemande que la suite.
   */
  fetchSetCards(
    setCode: string,
    bonusSetCodes?: readonly string[],
    options?: CardFetchOptions,
  ): Promise<Card[]>;
}
