import type { CardFetchStage } from '../../application/ports/card-catalog';
import { useServices } from '../app/services';
import { CARDS_BUSY_MESSAGE, CARDS_OFFLINE_MESSAGE } from '../cards/cards-store';

/**
 * Le chargement des cartes s'est arrêté en route, des cartes déjà à l'écran (maquette v21,
 * planche F). Les cartes reçues restent. « Réessayer » ne redemande que la suite après une coupure
 * (réseau, 429, page introuvable), pendant un quart d'heure ; plus tard, ou après une réponse que
 * l'appli n'a pas su lire (une liste plus courte qu'annoncé, par exemple), il repart de la
 * première page.
 *
 * - Pendant l'étape 1 (les fiches en anglais) : il manque des cartes. Une alerte.
 * - Pendant l'étape 2 (les fiches en français) : toutes les cartes sont là, certaines encore en
 *   anglais. Un simple avis : la galerie reste entièrement utilisable.
 *
 * `message` est celui du magasin des cartes : il dit la cause (hors ligne, Scryfall demande de
 * ralentir, autre), redite ici en une phrase qui convient à une liste déjà en partie affichée.
 */
export function StopNotice({
  setCode,
  stage,
  message,
  shown,
}: {
  setCode: string;
  stage: CardFetchStage;
  message: string;
  /** Les cartes affichées par la galerie. */
  shown: number;
}) {
  const { cardsStore } = useServices();
  const retry = () => {
    // L'entrée reste telle quelle : ses cartes ne quittent pas l'écran pendant le nouvel essai.
    void cardsStore.getState().load(setCode);
  };
  const busy = message === CARDS_BUSY_MESSAGE;
  const cause =
    message === CARDS_OFFLINE_MESSAGE
      ? ' : la connexion a été perdue.'
      : busy
        ? ' : Scryfall, la source des cartes, ne répond pas ou demande de ralentir.'
        : '.';
  const advice = busy
    ? ' Patiente une minute avant de réessayer.'
    : message === CARDS_OFFLINE_MESSAGE
      ? ''
      : ' Vérifie ta connexion avant de réessayer.';

  if (stage === 'french') {
    return (
      <div role="status" className="notice chargement-arret chargement-arret--avis">
        <p>
          Les cartes en français n’ont pas toutes pu être chargées{cause} Toutes les cartes de
          l’extension sont là ; certaines restent en anglais en attendant.{advice}
        </p>
        <button type="button" className="button-secondary" onClick={retry}>
          Réessayer
        </button>
      </div>
    );
  }
  return (
    <div role="alert" className="notice notice--error chargement-arret">
      <p>
        Le chargement s’est arrêté en route{cause}{' '}
        {shown > 1 ? (
          <>
            Les <strong>{shown} cartes</strong> déjà affichées restent là.
          </>
        ) : (
          'La carte déjà affichée reste là.'
        )}
        {advice}
      </p>
      <button type="button" onClick={retry}>
        Réessayer
      </button>
    </div>
  );
}
