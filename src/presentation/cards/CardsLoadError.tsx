import { Link } from 'react-router';
import { isUnavailableSet } from '../../domain/sets/unavailable-sets';
import { useServices } from '../app/services';

/**
 * Les cartes d'une extension n'ont pas pu être chargées (Scryfall injoignable, sans cache) :
 * le message d'erreur et un bouton pour réessayer. Pour une extension que l'appli ne propose
 * pas, réessayer ne changerait rien : un lien ramène aux extensions.
 */
export function CardsLoadError({ setCode, message }: { setCode: string; message: string }) {
  const { cardsStore } = useServices();
  if (isUnavailableSet(setCode)) return <UnavailableSetNotice message={message} />;
  return (
    <div role="alert" className="notice notice--error">
      <p>{message}</p>
      <button
        type="button"
        onClick={() => {
          cardsStore.setState((s) => ({ bySet: { ...s.bySet, [setCode]: undefined } }));
          void cardsStore.getState().load(setCode);
        }}
      >
        Réessayer
      </button>
    </div>
  );
}

/** L'extension demandée n'est pas proposée par l'appli : le dire, et ramener aux extensions. */
export function UnavailableSetNotice({ message }: { message: string }) {
  return (
    <div role="alert" className="notice notice--warning">
      <p>{message}</p>
      <p>
        <Link to="/">Voir les extensions proposées</Link>
      </p>
    </div>
  );
}
