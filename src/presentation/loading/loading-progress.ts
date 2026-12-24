import type { SetCardsProgress } from '../../application/cards/load-set-cards';
import type { CardFetchStage, CardFetchStageProgress } from '../../application/ports/card-catalog';

/**
 * Ce que la barre de chargement dit d'un téléchargement : ses mots, ses deux moitiés et ses
 * valeurs pour les lecteurs d'écran. Une seule fonction pour toutes les barres de l'appli (la
 * barre fine de la galerie, la fenêtre au centre, la tuile du scellé, les decks proposés…).
 *
 * Le téléchargement se fait en deux étapes, dans cet ordre : les fiches en anglais (toutes les
 * cartes de l'extension), puis les fiches en français (qui prennent la place de leur jumelle).
 * La moitié gauche de la barre est l'étape 1, la moitié droite l'étape 2.
 */
export interface ProgressView {
  /** « running » : en cours ; « stopped » : arrêté en route ; « done » : tout est là. */
  state: 'running' | 'stopped' | 'done';
  /** L'étape en cours (ou celle de l'arrêt) : 1, les fiches en anglais ; 2, en français. */
  step: 1 | 2;
  /** Vrai tant qu'aucun nombre n'est connu : la barre est un trait qui va et vient. */
  indeterminate: boolean;
  /** La pastille « Étape 1/2 », quand elle a un sens (en cours, avec des nombres). */
  pill: string | null;
  /** La ligne, en trois morceaux : le nombre du milieu est mis en valeur. */
  before: string;
  count: string | null;
  after: string;
  /** Part reçue de chaque étape, de 0 à 1. */
  english: number;
  french: number;
  /** Étape 2 commencée, sans réponse encore : sa moitié attend (trait qui va et vient). */
  frenchWaiting: boolean;
  /** `aria-valuenow`, de 0 à 100 : un pas par page reçue. Absent sans nombre connu. */
  valueNow: number | undefined;
  /** `aria-valuetext` : la ligne, dite en entier. */
  valueText: string;
  /** Une petite carte par page connue : reçue ou encore attendue. */
  pages: { stage: CardFetchStage; received: boolean }[];
}

const STAGE_NAME: Record<CardFetchStage, string> = { english: 'anglais', french: 'français' };

/** Au-delà, les petites cartes ne tiendraient plus sur une ligne : les dernières sont omises. */
const MAX_PAGES_PER_STAGE = 8;

/** Part reçue d'une étape, de 0 à 1 (0 tant que son total n'est pas connu). */
function fraction(stage: CardFetchStageProgress): number {
  if (stage.status === 'done') return 1;
  if (stage.cardsExpected === undefined || stage.cardsExpected <= 0) return 0;
  return Math.min(1, Math.max(0, stage.cardsReceived / stage.cardsExpected));
}

/** « 175 cartes reçues sur 409 », en trois morceaux. */
function receivedOf(n: number, total: number): { count: string; after: string } {
  return {
    count: String(n),
    after: ` carte${n > 1 ? 's' : ''} reçue${n > 1 ? 's' : ''} sur ${String(total)}`,
  };
}
const received = (stage: CardFetchStageProgress) =>
  receivedOf(stage.cardsReceived, stage.cardsExpected ?? stage.cardsReceived);

/** Les mots d'une ligne d'avancement : la pastille, puis le texte et son nombre mis en valeur. */
export type ProgressWords = Pick<ProgressView, 'pill' | 'before' | 'count' | 'after'>;

/**
 * Les lignes les plus longues qu'un chargement peut avoir à écrire, pour leur garder la place
 * d'avance : sur un écran étroit ou en gros caractères, la ligne tient parfois sur une ligne
 * et parfois sur deux, et tout ce qui est dessous sauterait de l'une à l'autre. `most` est le
 * plus grand nombre de cartes connu ; ses chiffres deviennent des 8, les plus larges, et on en
 * compte au moins trois.
 */
export function widestLines(most: number): ProgressWords[] {
  const digits = Math.max(3, String(Math.max(0, Math.floor(most))).length);
  const widest = Number('8'.repeat(digits));
  const line = receivedOf(widest, widest);
  return [
    { pill: 'Étape 2/2', before: `En ${STAGE_NAME.french} : `, ...line },
    { pill: null, before: 'Chargement arrêté : ', ...line },
  ];
}

/** Le plus grand nombre de cartes qu'un avancement connaît (0 sans avancement). */
export function mostCards(progress: SetCardsProgress | undefined): number {
  if (!progress) return 0;
  return Math.max(
    ...[progress.english, progress.french].flatMap((stage) => [
      stage.cardsReceived,
      stage.cardsExpected ?? 0,
    ]),
  );
}

/** Les petites cartes d'une étape : rien tant que son nombre de pages n'est pas connu. */
function pagesOf(stage: CardFetchStage, progress: CardFetchStageProgress): ProgressView['pages'] {
  if (progress.pagesExpected === undefined) return [];
  const expected = Math.min(MAX_PAGES_PER_STAGE, Math.max(progress.pagesExpected, 0));
  const done = progress.status === 'done';
  return Array.from({ length: expected }, (_, i) => ({
    stage,
    received: done || i < progress.pagesReceived,
  }));
}

const UNKNOWN: ProgressView = {
  state: 'running',
  step: 1,
  indeterminate: true,
  pill: null,
  before: 'Chargement des cartes…',
  count: null,
  after: '',
  english: 0,
  french: 0,
  frenchWaiting: false,
  valueNow: undefined,
  valueText: 'Chargement des cartes',
  pages: [],
};

/** Toutes les cartes sont là : la barre pleine, avant de s'effacer. */
export const DONE_TEXT = 'Toutes les cartes sont là';

/**
 * La vue d'un avancement. Sans avancement (aucune requête partie, ou pas encore de réponse),
 * la barre ne promet rien : « Chargement des cartes… » et un trait qui va et vient.
 */
export function progressView(progress: SetCardsProgress | undefined): ProgressView {
  if (!progress) return UNKNOWN;
  const { stage, english, french } = progress;
  const step = stage === 'english' ? 1 : 2;
  const current = progress[stage];
  const known = current.cardsExpected !== undefined;
  const halves = { english: fraction(english), french: fraction(french) };
  const pages = [...pagesOf('english', english), ...pagesOf('french', french)];
  const valueNow = Math.round((halves.english + halves.french) * 50);

  if (progress.state === 'done') {
    return {
      state: 'done',
      step: 2,
      indeterminate: false,
      pill: null,
      before: `✓ ${DONE_TEXT}`,
      count: null,
      after: '',
      english: 1,
      french: 1,
      frenchWaiting: false,
      valueNow: 100,
      valueText: DONE_TEXT,
      pages: pages.map((page) => ({ ...page, received: true })),
    };
  }

  if (progress.state === 'stopped') {
    // Pendant l'étape 2, toutes les cartes sont déjà là, en anglais : la ligne le dit autrement.
    const line =
      step === 2
        ? { before: 'Cartes en français : chargement arrêté', count: null, after: '' }
        : known
          ? { before: 'Chargement arrêté : ', ...received(current) }
          : { before: 'Chargement arrêté', count: null, after: '' };
    return {
      state: 'stopped',
      step,
      indeterminate: false,
      pill: null,
      ...line,
      ...halves,
      frenchWaiting: false,
      valueNow,
      valueText: `${line.before}${line.count ?? ''}${line.after}`,
      pages,
    };
  }

  // Étape 1 sans réponse encore : rien à compter.
  if (step === 1 && !known) return UNKNOWN;

  const name = STAGE_NAME[stage];
  if (!known) {
    // Étape 2 commencée : sa première réponse dira combien de cartes existent en français.
    return {
      state: 'running',
      step,
      indeterminate: false,
      pill: 'Étape 2/2',
      before: 'Cartes en français…',
      count: null,
      after: '',
      ...halves,
      frenchWaiting: true,
      valueNow,
      valueText: 'Étape 2 sur 2, cartes en français',
      pages,
    };
  }
  const line = received(current);
  return {
    state: 'running',
    step,
    indeterminate: false,
    pill: `Étape ${String(step)}/2`,
    before: `En ${name} : `,
    ...line,
    ...halves,
    frenchWaiting: false,
    valueNow,
    valueText: `Étape ${String(step)} sur 2, cartes en ${name} : ${line.count} reçue${
      current.cardsReceived > 1 ? 's' : ''
    } sur ${String(current.cardsExpected)}`,
    pages,
  };
}

/**
 * La vue de la fin : la barre pleine et « Toutes les cartes sont là », quel que soit le dernier
 * avancement connu (une extension finie par un autre écran n'en a parfois plus).
 */
export function finishedView(progress: SetCardsProgress | undefined): ProgressView {
  const last = progressView(progress);
  return {
    ...last,
    state: 'done',
    step: 2,
    indeterminate: false,
    pill: null,
    before: `✓ ${DONE_TEXT}`,
    count: null,
    after: '',
    english: 1,
    french: 1,
    frenchWaiting: false,
    valueNow: 100,
    valueText: DONE_TEXT,
    pages: last.pages.map((page) => ({ ...page, received: true })),
  };
}

/**
 * La vue d'un chargement en cours. Un avancement qui n'est pas « en cours » est celui d'avant
 * (un arrêt qu'on vient de relancer, par exemple) : il ne dit rien du chargement qui commence.
 */
export function runningView(progress: SetCardsProgress | undefined): ProgressView {
  return progressView(progress?.state === 'running' ? progress : undefined);
}

/** La vue d'un arrêt en route : la barre figée, même si l'avancement de l'arrêt s'est perdu. */
export function stoppedView(progress: SetCardsProgress | undefined): ProgressView {
  if (progress?.state === 'stopped') return progressView(progress);
  return {
    ...UNKNOWN,
    state: 'stopped',
    indeterminate: false,
    before: 'Chargement arrêté',
    valueNow: 0,
    valueText: 'Chargement arrêté',
  };
}

/**
 * Pour un lot dont les cartes arrivent encore (maquette v21, planche E) : combien des siennes
 * sont déjà là. Les quantités comptent : trois exemplaires d'une carte reçue font trois cartes.
 */
export function arrivedNote(
  entries: readonly { cardId: string; qty: number }[],
  received: readonly { id: string }[],
): string {
  const ids = new Set(received.map((card) => card.id));
  const total = entries.reduce((sum, e) => sum + e.qty, 0);
  const here = entries.reduce((sum, e) => sum + (ids.has(e.cardId) ? e.qty : 0), 0);
  if (here === 0) return `Les ${String(total)} cartes de ton lot arrivent.`;
  if (here >= total)
    return 'Toutes les cartes de ton lot sont là, les dernières de l’extension arrivent.';
  return `${String(here)} de tes ${String(total)} cartes ${here > 1 ? 'sont' : 'est'} déjà là, les autres arrivent.`;
}
