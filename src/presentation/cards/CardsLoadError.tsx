import { useServices } from '../app/services';

/**
 * Les cartes d'une extension n'ont pas pu être chargées (Scryfall injoignable, sans cache) :
 * le message d'erreur et un bouton pour réessayer.
 */
export function CardsLoadError({ setCode, message }: { setCode: string; message: string }) {
  const { cardsStore } = useServices();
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
