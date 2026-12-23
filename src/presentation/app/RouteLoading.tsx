/**
 * Ce que l'appli montre à son ouverture, le temps que le code de l'écran demandé arrive (les
 * écrans sont chargés à la demande, voir `routes.tsx`) : le même « Chargement… » que les écrans
 * eux-mêmes, plutôt qu'une page vide. Dans la mise en page commune, il prend la place de
 * l'écran ; un écran en plein écran (partie, scellé) n'a pas de cadre autour de lui.
 */
export function RouteLoading({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <p role="status" className={fullScreen ? 'route-loading' : undefined}>
      Chargement…
    </p>
  );
}
