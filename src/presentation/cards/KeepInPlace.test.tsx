import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { KeepInPlace } from './KeepInPlace';

/*
 * La galerie qui se remplit : la carte qu'on regarde reste où elle est. La mise en page est
 * simulée (jsdom ne calcule rien) : chaque tuile fait 100 px de haut, l'une sous l'autre, sous
 * un message quand il y en a un (sa hauteur est donnée), et la page a défilé de `defilement` pixels.
 */

let defilement = 0;
/** Les deux espions : le défilement demandé à la page, et les mesures prises. */
let defiler: MockInstance;
let mesurer: MockInstance;
const HAUTEUR = 100;

function Grille({
  cles,
  active = true,
  message = 0,
}: {
  cles: string[];
  active?: boolean;
  /** La hauteur du message au-dessus de la grille ; 0 : pas de message. */
  message?: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root}>
      {message > 0 && (
        <p role="alert" data-hauteur={message}>
          Le chargement s’est arrêté en route.
        </p>
      )}
      <ul>
        {cles.map((cle) => (
          <li key={cle} data-ancre={cle} />
        ))}
      </ul>
      <KeepInPlace root={root} active={active} />
    </div>
  );
}

const hautDe = (cle: string) =>
  document.querySelector(`[data-ancre="${cle}"]`)?.getBoundingClientRect().top;

beforeEach(() => {
  defilement = 0;
  mesurer = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const rang = [...(this.parentElement?.children ?? [])].indexOf(this);
    const alerte = document.querySelector<HTMLElement>('[role="alert"]');
    const tete = Number(alerte?.dataset.hauteur ?? 0);
    const top = tete + rang * HAUTEUR - defilement;
    return { top, bottom: top + HAUTEUR, height: HAUTEUR } as DOMRect;
  });
  defiler = vi.spyOn(window, 'scrollBy').mockImplementation(((options: ScrollToOptions) => {
    defilement += options.top ?? 0;
  }) as typeof window.scrollBy);
  Object.defineProperty(window, 'innerHeight', { value: 300, configurable: true });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('KeepInPlace', () => {
  it('des cartes s’insèrent plus haut : la page défile d’autant, la carte regardée ne bouge pas', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd', 'e', 'f']} />);
    defilement = 250;
    expect(hautDe('c')).toBe(-50);

    rerender(<Grille cles={['x', 'y', 'a', 'b', 'c', 'd', 'e', 'f']} />);

    expect(defiler).toHaveBeenCalledWith({ top: 200, behavior: 'instant' });
    expect(hautDe('c')).toBe(-50);
  });

  it('le rangement final déplace les cartes regardées : elles restent sous le doigt', () => {
    const { rerender } = render(<Grille cles={['b1', 'b2', 'b3', 'b4', 'a1', 'a2']} />);
    defilement = 120;
    expect(hautDe('b2')).toBe(-20);

    // L'extension repasse devant ses cartes bonus, et le chargement est fini.
    rerender(<Grille cles={['a1', 'a2', 'b1', 'b2', 'b3', 'b4']} active={false} />);

    expect(hautDe('b2')).toBe(-20);
    expect(defilement).toBe(320);
  });

  it('un message paraît au-dessus de la grille : même chose', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd']} />);
    defilement = 150;
    rerender(<Grille cles={['a', 'b', 'c', 'd']} message={80} />);
    expect(hautDe('b')).toBe(-50);
    expect(defilement).toBe(230);
  });

  it('un petit décalage se compense aussi : une ligne de plus au-dessus de la grille', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd']} />);
    defilement = 150;
    rerender(<Grille cles={['a', 'b', 'c', 'd']} message={20} />);
    expect(hautDe('b')).toBe(-50);
    expect(defilement).toBe(170);
  });

  it('le début de la grille est à l’écran : on y reste, la page ne défile pas toute seule', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c']} />);
    rerender(<Grille cles={['x', 'a', 'b', 'c']} />);
    expect(defiler).not.toHaveBeenCalled();
    expect(hautDe('x')).toBe(0);
  });

  it('la carte du haut a disparu (une recherche) : la suivante sert de repère', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd', 'e']} />);
    defilement = 150;
    // « b » était en haut de l'écran ; elle s'en va, « x » arrive au-dessus de « c ».
    rerender(<Grille cles={['a', 'x', 'y', 'c', 'd', 'e']} />);
    expect(hautDe('c')).toBe(50);
    expect(defilement).toBe(250);
  });

  it('rien ne bouge : aucun défilement ajouté', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd']} />);
    defilement = 150;
    rerender(<Grille cles={['a', 'b', 'c', 'd', 'e', 'f']} />);
    expect(defiler).not.toHaveBeenCalled();
  });

  it('hors d’un chargement : rien n’est mesuré ni compensé', () => {
    const { rerender } = render(<Grille cles={['a', 'b', 'c', 'd']} active={false} />);
    defilement = 150;
    rerender(<Grille cles={['x', 'a', 'b', 'c', 'd']} active={false} />);
    expect(defiler).not.toHaveBeenCalled();
    expect(mesurer).not.toHaveBeenCalled();
  });
});
