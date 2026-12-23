import type { Card } from '../../domain/cards/card';
import type { LoadSetCards } from './load-set-cards';

/**
 * Enveloppe « charger les cartes d'une extension » : chaque liste de cartes remise à l'appelant
 * (celles de l'appareil, puis le résultat) est d'abord montrée à `seen`. L'appli s'en sert pour
 * ranger les lots et les decks sous les identifiants d'aujourd'hui de leurs cartes, avant que
 * l'écran reçoive les cartes fraîches : aucun rendu ne montre un lot amputé de ses cartes.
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
    const result = await loadSetCards(
      setCode,
      // Sans rappel, rien ne change : l'appelant attend des cartes à jour.
      onDeviceCards
        ? {
            ...options,
            onDeviceCards: (device) => {
              tell(device.cards);
              onDeviceCards(device);
            },
          }
        : options,
    );
    tell(result.cards);
    return result;
  };
}
