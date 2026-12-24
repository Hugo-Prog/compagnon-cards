import { Component, type RefObject } from 'react';

/** Une tuile à l'écran juste avant une mise à jour : sa clé, et le haut de son cadre. */
interface Mark {
  key: string;
  top: number;
}

interface KeepInPlaceProps {
  /** L'élément qui contient les tuiles ; chacune porte sa clé dans `data-ancre`. */
  root: RefObject<HTMLElement | null>;
  /** Faux : rien n'est mesuré, rien n'est compensé. */
  active: boolean;
}

const tilesOf = (root: HTMLElement) => root.querySelectorAll<HTMLElement>('[data-ancre]');

/**
 * Les tuiles visibles, de haut en bas, quand on a fait défiler la page jusque dans la grille.
 * Rien si le début de la grille est à l'écran : là, on reste au début, et les cartes qui
 * s'insèrent poussent les autres, comme dans toute page qu'on n'a pas fait défiler.
 */
function visibleTiles(root: HTMLElement | null): Mark[] | null {
  if (!root) return null;
  const tiles = tilesOf(root);
  const first = tiles[0];
  if (!first || first.getBoundingClientRect().top >= 0) return null;
  const marks: Mark[] = [];
  for (const tile of tiles) {
    const { top, bottom } = tile.getBoundingClientRect();
    if (bottom <= 0) continue;
    if (top >= window.innerHeight) break;
    marks.push({ key: tile.dataset.ancre ?? '', top });
  }
  return marks;
}

/**
 * Garde sous le doigt la carte qu'on regarde, pendant que la galerie se remplit au fil des
 * pages : quand des cartes s'insèrent plus haut (une carte qui n'existe qu'en français, le
 * rangement final qui remet l'extension avant ses cartes bonus) ou qu'un message paraît
 * au-dessus de la grille, la page défile d'autant, et rien ne bouge à l'écran.
 *
 * Le navigateur le fait parfois de lui-même (l'ancrage du défilement), mais pas tous, et pas
 * quand une tuile change de place. Ici : juste avant la mise à jour de la page, la position des
 * tuiles visibles est notée ; juste après, la première qui existe encore est remise où elle
 * était. Si le navigateur l'a déjà fait, l'écart mesuré est nul et rien n'est ajouté.
 *
 * Ce composant ne dessine rien. Il est posé dans l'écran qui change : React appelle
 * `getSnapshotBeforeUpdate` de tous les composants mis à jour avant de toucher à la page.
 */
export class KeepInPlace extends Component<KeepInPlaceProps, object, Mark[] | null> {
  override getSnapshotBeforeUpdate(previous: KeepInPlaceProps): Mark[] | null {
    // Encore à la mise à jour qui finit le chargement : c'est celle du rangement final.
    if (!previous.active && !this.props.active) return null;
    return visibleTiles(this.props.root.current);
  }

  override componentDidUpdate(_props: KeepInPlaceProps, _state: object, marks: Mark[] | null) {
    const root = this.props.root.current;
    if (!root || !marks || marks.length === 0) return;
    const tiles = new Map<string, HTMLElement>();
    for (const tile of tilesOf(root)) tiles.set(tile.dataset.ancre ?? '', tile);
    // La première tuile notée qui est toujours là (une recherche a pu retirer les autres).
    for (const mark of marks) {
      const tile = tiles.get(mark.key);
      if (!tile) continue;
      const moved = tile.getBoundingClientRect().top - mark.top;
      if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: 'instant' });
      return;
    }
  }

  override render() {
    return null;
  }
}
