import { Link } from 'react-router';

/**
 * Écran d'erreur des routes : un écran dont le code n'a pas pu être chargé (réseau coupé avant
 * sa mise en cache, nouvelle version en ligne) ou qui a planté. On propose de recharger l'appli
 * plutôt que de laisser une page blanche.
 */
export function RouteError() {
  return (
    <section className="route-error" aria-labelledby="titre-erreur">
      <h2 id="titre-erreur">Cet écran n’a pas pu s’ouvrir</h2>
      <p>
        Son code n’a pas pu être chargé : la connexion a peut-être coupé avant que l’appli soit
        gardée sur l’appareil, ou une nouvelle version vient d’être mise en ligne. Recharger l’appli
        règle le plus souvent le problème.
      </p>
      <p className="route-error__actions">
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          Recharger l’appli
        </button>
        <Link to="/">Revenir à la liste des extensions</Link>
      </p>
    </section>
  );
}
