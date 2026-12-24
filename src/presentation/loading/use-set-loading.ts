import type { CardFetchStage } from '../../application/ports/card-catalog';
import { useCardsStore } from '../app/services';
import { downloadOf, type SetCardsEntry } from '../cards/cards-store';
import type { LoadingDisplay } from './loading-display';
import {
  finishedView,
  mostCards,
  runningView,
  stoppedView,
  type ProgressView,
} from './loading-progress';
import { useLoadingDisplay } from './use-loading-display';

/** Ce que la galerie d'une extension montre du chargement de ses cartes. */
export interface SetLoading {
  /**
   * La barre fine sous les onglets : absente (« none », pas même sa place), ou son état. Une
   * extension lue sur l'appareil n'en a jamais ; celle qu'on renouvelle derrière des cartes
   * déjà affichées non plus.
   */
  bar: LoadingDisplay['bar'] | 'stopped';
  /** Les mots et les valeurs de la barre. */
  view: ProgressView;
  /** La fenêtre au centre est ouverte. */
  window: boolean;
  /** Des cartes sont là : la fenêtre peut se fermer. */
  closable: boolean;
  closeWindow: () => void;
  /** Des cartes sont à l'écran. */
  hasCards: boolean;
  /**
   * Vrai tant que la liste affichée n'est pas la liste définitive de l'extension : le compteur
   * dit « Pour l'instant », et la recherche prévient que son résultat est partiel.
   */
  partial: boolean;
  /** L'étape du chargement : 1, des cartes manquent ; 2, elles passent en français. */
  step: 1 | 2;
  /**
   * Le plus grand nombre de cartes connu de ce chargement (reçues, attendues, affichées) : la
   * place des lignes qui l'écriront est gardée d'avance.
   */
  most: number;
  /** Le chargement s'est arrêté en route, des cartes à l'écran : pendant quelle étape. */
  stoppedAt: CardFetchStage | null;
}

/**
 * Le chargement des cartes d'une extension, vu par sa galerie : l'entrée du magasin, l'avancement
 * du téléchargement et les délais d'affichage réunis.
 */
export function useSetLoading(setCode: string, entry: SetCardsEntry | undefined): SetLoading {
  const progress = useCardsStore((s) => downloadOf(s, setCode));
  const loading = !entry || entry.status === 'loading';
  const hasCards = (entry?.cards.length ?? 0) > 0;
  const display = useLoadingDisplay({
    key: setCode,
    loading,
    downloading: loading && progress?.state === 'running',
    hasCards,
    finished: entry?.status === 'ready',
  });
  // Arrêt en route avec des cartes à montrer. Sans aucune carte (hors ligne, extension jamais
  // ouverte), il n'y a pas de barre : le message et son bouton, comme toujours.
  const stopped = entry?.status === 'error' && hasCards;
  // L'arrêt de ce chargement-ci, gardé dans l'entrée : un autre écran a pu relancer le
  // téléchargement depuis et s'arrêter ailleurs, sans que les cartes montrées ici aient changé.
  const stoppedAt = stopped ? (entry.stopped?.stage ?? 'english') : null;
  const over = display.bar === 'done' || display.bar === 'fading' || display.bar === 'gone';
  // La dernière page est reçue, la liste n'est pas encore rangée sur l'appareil (l'entrée est
  // « en cours » un court instant de plus) : la barre est déjà pleine. Sans cela, elle
  // retombait sur « Chargement des cartes… » et un trait qui va et vient juste avant la fin.
  const received = entry?.status === 'loading' && hasCards && progress?.state === 'done';
  // La fenêtre reste un instant après la fin : elle montre alors la barre pleine, elle aussi.
  const view = stopped
    ? stoppedView(entry.stopped)
    : over || received || entry?.status === 'ready'
      ? finishedView(progress)
      : runningView(progress);
  return {
    bar: stopped ? 'stopped' : display.bar,
    view,
    window: display.window,
    closable: hasCards,
    closeWindow: display.dismiss,
    hasCards,
    // La liste n'est définitive qu'à la fin : pendant l'étape 2, les cartes passent encore en
    // français, et le compte peut bouger avec elles. Arrêtée pendant l'étape 2, elle ne
    // bougera plus sans un nouvel essai : toutes les cartes sont là, le compte est le bon.
    partial: entry?.incomplete === true && stoppedAt !== 'french',
    step: view.step,
    most: Math.max(entry?.cards.length ?? 0, mostCards(progress), mostCards(entry?.stopped)),
    stoppedAt,
  };
}
