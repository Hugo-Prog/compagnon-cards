import type { Card } from '../../domain/cards/card';
import type { LoadSetCards } from './load-set-cards';

/**
 * Enveloppe « charger les cartes d'une extension » : chaque liste de cartes remise à l'appelant
 * (celles de l'appareil, celles des pages reçues pendant un téléchargement, puis le résultat)
 * est d'abord montrée à `seen`. L'appli s'en sert pour ranger les lots et les decks sous les
 * identifiants d'aujourd'hui de leurs cartes, avant que l'écran reçoive les cartes fraîches :
 * aucun rendu ne montre un lot amputé de ses cartes.
 *
 * Les cartes des pages reçues y passent aussi : une française qui prend la place de sa jumelle
 * en cours de téléchargement est connue des lots avant d'être à l'écran. Ce qu'elles disent
 * est sûr, bien que la liste soit partielle : le catalogue n'y apparie que ce qui le restera
 * dans le résultat.
 *
 * `seen` ne fait jamais échouer le chargement, et ne change rien à ce qu'il rend.
 */
export function withCardsSeen(
  loadSetCards: LoadSetCards,
  seen: (cards: readonly Card[]) => void,
): LoadSetCards {
  const tell = (cards: readonly Card[]) => {
    try {
      seen(cards);
    } catch {
      // Les cartes sont remises quand même.
    }
  };
  return async (setCode, options) => {
    const onDeviceCards = options?.onDeviceCards;
    const onProgress = options?.onProgress;
    const result = await loadSetCards(setCode, {
      ...options,
      // Sans rappel, rien ne change : l'appelant attend des cartes à jour.
      onDeviceCards:
        onDeviceCards &&
        ((device) => {
          tell(device.cards);
          onDeviceCards(device);
        }),
      onProgress:
        onProgress &&
        ((loading) => {
          if (loading.cards) tell(loading.cards);
          onProgress(loading);
        }),
    });
    tell(result.cards);
    return result;
  };
}
