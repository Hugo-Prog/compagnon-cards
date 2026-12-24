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
  place = 'galerie',
  active = true,
  message = 0,
}: {
  cles: string[];
  /** La page dans l'historique du navigateur. */
  place?: string;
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
          <li key={cle} data-ancre={cle}>
            <a href={`#${cle}`}>{cle}</a>
          </li>
        ))}
      </ul>
      <KeepInPlace root={root} place={place} active={active} />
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

  describe('retour sur la galerie quittée pendant qu’elle se remplissait', () => {
    const pendant = ['b1', 'b2', 'b3', 'b4', 'a1', 'a2'];
    const fini = ['a1', 'a2', 'b1', 'b2', 'b3', 'b4'];
    /** L'image suivante : le navigateur a remis son défilement, la page peut s'ajuster. */
    const uneImage = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });

    /** Une carte ouverte pendant le chargement, au défilement donné ; puis la galerie s'en va. */
    async function ouvrirUneCarte(cles: string[], y: number, carte?: string, active = true) {
      const { unmount } = render(<Grille cles={cles} active={active} />);
      await uneImage();
      defilement = y;
      if (carte !== undefined) {
        document.querySelector<HTMLElement>(`[data-ancre="${carte}"] a`)?.focus();
      }
      unmount();
    }

    it('le rangement final est passé entre-temps : la carte ouverte est à la même place de l’écran', async () => {
      await ouvrirUneCarte(pendant, 120, 'b3');
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(hautDe('b3')).toBe(80);
      expect(defilement).toBe(320);
    });

    it('la carte ouverte sert de repère, pas la première visible, quand le rangement les sépare', async () => {
      // « b4 » est en haut de l'écran, « a1 » dessous : c'est « a1 » qu'on a ouverte.
      await ouvrirUneCarte(pendant, 310, 'a1');
      expect(defilement).toBe(310);
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(hautDe('a1')).toBe(90);
    });

    it('sans focus sur la carte (Safari n’en donne pas au toucher) : la première visible sert de repère', async () => {
      await ouvrirUneCarte(pendant, 120);
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(hautDe('b2')).toBe(-20);
    });

    it('quittée en haut de la galerie : on y revient', async () => {
      await ouvrirUneCarte(pendant, 0, 'b1');
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(defiler).not.toHaveBeenCalled();
    });

    it('une autre page de l’historique, ou un second retour : rien ne défile', async () => {
      await ouvrirUneCarte(pendant, 120, 'b3');
      const autre = render(<Grille cles={fini} place="autre" active={false} />);
      await uneImage();
      autre.unmount();
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(defiler).not.toHaveBeenCalled();
    });

    it('quittée une fois la liste complète : rien n’est retenu, le navigateur fait le travail', async () => {
      await ouvrirUneCarte(fini, 120, 'b1', false);
      expect(mesurer).not.toHaveBeenCalled();
      render(<Grille cles={fini} active={false} />);
      await uneImage();
      expect(defiler).not.toHaveBeenCalled();
    });
  });
});
