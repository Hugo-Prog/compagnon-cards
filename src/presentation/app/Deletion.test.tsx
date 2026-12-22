import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPEAT_GUARD_MS, UNDO_DELAY_MS, useDeletion } from './Deletion';
import { RowChevron, TrashButton } from './ListRow';

interface Ligne {
  id: string;
  nom: string;
}

const LIGNES: Ligne[] = [
  { id: 'a', nom: 'Avant-première' },
  { id: 'b', nom: 'Boosters' },
  { id: 'c', nom: 'Scellé' },
];

/** Un écran de trois lignes, chacune avec sa poubelle, comme ceux des lots et des decks. */
function Ecran({
  remove = () => Promise.resolve(),
  restore = () => Promise.resolve(),
  detail,
}: {
  remove?: (id: string) => Promise<void>;
  restore?: (id: string) => Promise<void>;
  detail?: string;
}) {
  const [lignes, setLignes] = useState(LIGNES);
  const zone = useRef<HTMLElement>(null);
  const deletion = useDeletion(zone);
  return (
    <section ref={zone} tabIndex={-1} aria-label="Lots">
      <ul>
        {lignes.map((ligne) => (
          <li key={ligne.id} className="ligne">
            <a href={`#${ligne.id}`} className="ligne__corps" data-ligne={ligne.id}>
              {ligne.nom}
              <RowChevron />
            </a>
            <TrashButton
              label={`Supprimer le lot « ${ligne.nom} »`}
              hint="Supprimer le lot"
              onClick={() => {
                void deletion.remove({
                  id: ligne.id,
                  message: `Lot « ${ligne.nom} » supprimé`,
                  ...(detail === undefined ? {} : { detail }),
                  plural: 'lots',
                  remove: async () => {
                    await remove(ligne.id);
                    setLignes((l) => l.filter((autre) => autre.id !== ligne.id));
                  },
                  restore: async () => {
                    await restore(ligne.id);
                    // Remise à sa place d'origine.
                    setLignes((l) => LIGNES.filter((x) => x.id === ligne.id || l.includes(x)));
                  },
                });
              }}
            />
          </li>
        ))}
      </ul>
      {deletion.notice}
    </section>
  );
}

const poubelle = (nom: string) =>
  screen.getByRole('button', { name: `Supprimer le lot « ${nom} »` });
const annuler = () => screen.getByRole('button', { name: 'Annuler' });
const noms = () => screen.getAllByRole('link').map((lien) => lien.textContent);

describe('suppression avec « Annuler »', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('donne à la poubelle un nom complet et une infobulle, hors du lien de la ligne', () => {
    render(<Ecran />);
    const bouton = poubelle('Boosters');
    expect(bouton).toHaveAttribute('title', 'Supprimer le lot');
    expect(bouton).toHaveAttribute('type', 'button');
    expect(bouton).toHaveClass('poubelle');
    // Un bouton à côté du lien, jamais dedans : la toucher n'ouvre pas la ligne.
    expect(bouton.closest('a')).toBeNull();
    expect(bouton.parentElement).toBe(screen.getByRole('link', { name: 'Boosters' }).parentElement);
    // Le chevron et le dessin de la poubelle sont décoratifs.
    for (const dessin of document.querySelectorAll('svg')) {
      expect(dessin).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('supprime tout de suite, annonce le bandeau et met le focus sur « Annuler »', async () => {
    const user = userEvent.setup();
    const remove = vi.fn(() => Promise.resolve());
    render(<Ecran remove={remove} detail="(12 cartes)" />);
    // La zone d'annonce existe avant la suppression, vide : les lecteurs d'écran la suivent.
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    await user.click(poubelle('Boosters'));
    expect(remove).toHaveBeenCalledExactlyOnceWith('b');
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Boosters » supprimé (12 cartes)');
    expect(annuler()).toHaveFocus();
    // Le bouton, seul lu au focus, redit ce qui vient d'être supprimé.
    expect(annuler()).toHaveAccessibleDescription('Lot « Boosters » supprimé (12 cartes)');
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeVisible();
  });

  it('remet la ligne avec Entrée sur « Annuler », et y ramène le focus', async () => {
    const user = userEvent.setup();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    await user.click(poubelle('Boosters'));
    expect(annuler()).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(restore).toHaveBeenCalledExactlyOnceWith('b');
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Boosters' })).toHaveFocus();
  });

  it('ferme le bandeau avec « × » : la suppression reste, le focus va à la ligne voisine', async () => {
    const user = userEvent.setup();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    await user.click(poubelle('Boosters'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));

    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(restore).not.toHaveBeenCalled();
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
    // La ligne qui suivait celle supprimée.
    expect(screen.getByRole('link', { name: 'Scellé' })).toHaveFocus();
  });

  it('rend le focus à la ligne précédente, puis à l’écran quand il ne reste rien', async () => {
    const user = userEvent.setup();
    render(<Ecran />);
    // La dernière ligne : sa voisine est celle d'avant.
    await user.click(poubelle('Scellé'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.getByRole('link', { name: 'Boosters' })).toHaveFocus();

    await user.click(poubelle('Boosters'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.getByRole('link', { name: 'Avant-première' })).toHaveFocus();

    await user.click(poubelle('Avant-première'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(screen.getByRole('region', { name: 'Lots' })).toHaveFocus();
  });

  it('retire le bandeau au bout de 8 secondes : la suppression est alors définitive', async () => {
    vi.useFakeTimers();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    expect(UNDO_DELAY_MS).toBe(8000);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    expect(annuler()).toHaveFocus();
    // Le trait qui se vide dure autant que le bandeau.
    expect(document.querySelector('.annulation__duree')?.getAttribute('style')).toContain(
      'animation-duration: 8000ms',
    );

    act(() => {
      vi.advanceTimersByTime(UNDO_DELAY_MS - 1);
    });
    expect(annuler()).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(restore).not.toHaveBeenCalled();
    // Le focus était sur « Annuler » : il passe à la ligne voisine, pas dans le vide.
    expect(screen.getByRole('link', { name: 'Scellé' })).toHaveFocus();
  });

  it('laisse le focus où il est si le bandeau part pendant qu’on fait autre chose', async () => {
    vi.useFakeTimers();
    render(<Ecran />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    const ailleurs = screen.getByRole('link', { name: 'Avant-première' });
    act(() => {
      ailleurs.focus();
    });
    act(() => {
      vi.advanceTimersByTime(UNDO_DELAY_MS);
    });
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(ailleurs).toHaveFocus();
  });

  it('repart pour 8 secondes à chaque suppression ; « Annuler » remet tout ce qui est parti', async () => {
    vi.useFakeTimers();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} detail="(12 cartes)" />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Boosters » supprimé (12 cartes)');
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    await act(async () => {
      fireEvent.click(poubelle('Scellé'));
      await Promise.resolve();
    });
    // Le bandeau compte ce qu'il peut remettre : les deux lots, pas seulement le dernier.
    expect(screen.getByRole('status')).toHaveTextContent(/^2 lots supprimés/);
    expect(screen.getByRole('status')).not.toHaveTextContent('12 cartes');
    expect(annuler()).toHaveFocus();
    expect(annuler()).toHaveAccessibleDescription('2 lots supprimés');
    expect(noms()).toEqual(['Avant-première']);
    // Six secondes de plus : le premier délai est passé, pas le second.
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(annuler()).toBeVisible();
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
      await Promise.resolve();
    });
    // Les deux reviennent, le dernier supprimé d'abord, chacun une seule fois.
    expect(restore.mock.calls).toEqual([['c'], ['b']]);
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    // Le focus revient sur la première ligne supprimée.
    expect(screen.getByRole('link', { name: 'Boosters' })).toHaveFocus();
  });

  it('ignore un second clic de poubelle dans la demi-seconde : la ligne suivante est épargnée', async () => {
    vi.useFakeTimers();
    const remove = vi.fn(() => Promise.resolve());
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran remove={remove} restore={restore} />);
    expect(REPEAT_GUARD_MS).toBe(500);
    // Double clic : la ligne supprimée laisse sa place à la suivante, qui reçoit le second clic.
    await act(async () => {
      fireEvent.click(poubelle('Avant-première'));
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(180);
    });
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    expect(remove).toHaveBeenCalledExactlyOnceWith('a');
    expect(noms()).toEqual(['Boosters', 'Scellé']);
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Avant-première » supprimé');

    // Juste avant la demi-seconde, toujours rien ; après, la poubelle répond de nouveau.
    act(() => {
      vi.advanceTimersByTime(REPEAT_GUARD_MS - 181);
    });
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    expect(remove).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    expect(remove).toHaveBeenLastCalledWith('b');
    expect(screen.getByRole('status')).toHaveTextContent(/^2 lots supprimés/);

    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
  });

  it('ignore une poubelle touchée pendant qu’une suppression est en cours', async () => {
    let finir: () => void = () => undefined;
    const remove = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finir = resolve;
        }),
    );
    render(<Ecran remove={remove} />);
    fireEvent.click(poubelle('Avant-première'));
    fireEvent.click(poubelle('Boosters'));
    await act(async () => {
      finir();
      await Promise.resolve();
    });
    expect(remove).toHaveBeenCalledExactlyOnceWith('a');
    expect(noms()).toEqual(['Boosters', 'Scellé']);
  });

  it('laisse supprimer tout de suite une autre ligne une fois le bandeau fermé', async () => {
    const user = userEvent.setup();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    await user.click(poubelle('Boosters'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    await user.click(poubelle('Scellé'));
    // Le bandeau fermé ne propose plus de remettre le premier lot : seul le second revient.
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Scellé » supprimé');
    await user.click(annuler());
    expect(restore).toHaveBeenCalledExactlyOnceWith('c');
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
  });

  it('ne fait pas défiler la page quand le bandeau part tout seul, seulement après « Annuler »', async () => {
    vi.useFakeTimers();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(<Ecran />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    focus.mockClear();
    // Huit secondes plus tard, on lit peut-être plus bas : le focus passe à la ligne voisine
    // sans y ramener l'écran.
    act(() => {
      vi.advanceTimersByTime(UNDO_DELAY_MS);
    });
    const voisine = screen.getByRole('link', { name: 'Scellé' });
    expect(voisine).toHaveFocus();
    expect(focus.mock.contexts).toEqual([voisine]);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);

    // Après « Annuler », en revanche, l'écran va à la ligne remise : on veut la voir revenir.
    await act(async () => {
      fireEvent.click(poubelle('Scellé'));
      await Promise.resolve();
    });
    focus.mockClear();
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
      await Promise.resolve();
    });
    const remise = screen.getByRole('link', { name: 'Scellé' });
    expect(remise).toHaveFocus();
    expect(focus.mock.contexts).toEqual([remise]);
    expect(focus.mock.calls).toEqual([[]]);
    focus.mockRestore();
  });

  it('garde ce qui reste à remettre si « Annuler » échoue en chemin, sans rien remettre deux fois', async () => {
    vi.useFakeTimers();
    let panne = true;
    const restore = vi.fn((id: string) =>
      panne && id === 'b' ? Promise.reject(new Error('IndexedDB')) : Promise.resolve(),
    );
    render(<Ecran restore={restore} />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await act(async () => {
      fireEvent.click(poubelle('Scellé'));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
      await Promise.resolve();
    });
    // « Scellé » est revenu, « Boosters » non : le bandeau reste pour lui seul.
    expect(restore.mock.calls).toEqual([['c'], ['b']]);
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Impossible de remettre ce qui a été supprimé. Réessaie.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Boosters » supprimé');

    panne = false;
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
    });
    expect(restore.mock.calls).toEqual([['c'], ['b'], ['b']]);
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
  });

  it('emporte le bandeau avec l’écran quand on le quitte, sans rien remettre', async () => {
    vi.useFakeTimers();
    const restore = vi.fn(() => Promise.resolve());
    const { unmount } = render(<Ecran restore={restore} />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    const attentes = vi.getTimerCount();
    unmount();
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    // Le compte à rebours est arrêté, et rien n'a été remis.
    expect(vi.getTimerCount()).toBe(attentes - 1);
    act(() => {
      vi.advanceTimersByTime(UNDO_DELAY_MS * 2);
    });
    expect(restore).not.toHaveBeenCalled();
  });

  it('dit que la suppression n’a pas pu se faire, sans proposer d’annuler', async () => {
    const user = userEvent.setup();
    render(<Ecran remove={() => Promise.reject(new Error('IndexedDB'))} />);
    await user.click(poubelle('Boosters'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'La suppression n’a pas pu se faire. Réessaie.',
    );
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('garde le bandeau, sans compte à rebours, si « Annuler » échoue : on peut réessayer', async () => {
    vi.useFakeTimers();
    let panne = true;
    const restore = vi.fn(() =>
      panne ? Promise.reject(new Error('IndexedDB')) : Promise.resolve(),
    );
    render(<Ecran restore={restore} />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Impossible de remettre ce qui a été supprimé. Réessaie.',
    );
    // Le bandeau ne part plus tout seul : ce qui a été supprimé peut encore être remis.
    expect(document.querySelector('.annulation__duree')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(UNDO_DELAY_MS * 3);
    });
    expect(annuler()).toBeVisible();

    panne = false;
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
    });
    expect(restore).toHaveBeenCalledTimes(2);
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('ne remet qu’une fois, même si « Annuler » est touché deux fois de suite', async () => {
    let finir: () => void = () => undefined;
    const restore = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finir = resolve;
        }),
    );
    render(<Ecran restore={restore} />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    fireEvent.click(annuler());
    fireEvent.click(annuler());
    await act(async () => {
      finir();
      await Promise.resolve();
    });
    expect(restore).toHaveBeenCalledTimes(1);
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);
  });
});

/*
 * La place du message : au bas de la fenêtre, sans jamais passer sur le pied de page. jsdom ne
 * met rien en page : la feuille de style et les mesures sont données à la main.
 */
describe('place du message « Annuler »', () => {
  /** Hauteur de la rangée du message, et sa distance au bas de la fenêtre (ordinateur). */
  const RANGEE = 82;
  const DU_BAS = 18;
  let feuille: HTMLStyleElement;
  /** Le bas du pied de page quand le message n'occupe pas de rangée dans son écran. */
  let finDePage = 0;
  const hauteurDeFenetre = window.innerHeight;

  /** L'écran dans sa page : le contenu, puis le pied de page. */
  function Page() {
    return (
      <>
        <main className="layout__main">
          <Ecran />
        </main>
        <footer className="layout__footer">Contenu de fan non officiel.</footer>
      </>
    );
  }

  const message = () => {
    const element = document.querySelector<HTMLElement>('.annulation');
    if (!element) throw new Error('message absent');
    return element;
  };
  const fixe = () => message().classList.contains('annulation--fenetre');
  const supprimer = async (nom: string) => {
    await act(async () => {
      fireEvent.click(poubelle(nom));
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    feuille = document.createElement('style');
    feuille.textContent = `.annulation { position: sticky; bottom: ${DU_BAS}px; }
      .annulation--fenetre { position: fixed; }`;
    document.head.append(feuille);
    window.innerHeight = 900;
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('annulation') ? RANGEE : 0;
    });
    // Collé dans son écran, le message occupe une rangée qui repousse le pied de page ; fixé à
    // la fenêtre, il n'en occupe plus.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const bas = this.classList.contains('layout__footer')
        ? finDePage + (fixe() ? 0 : RANGEE) - window.scrollY
        : 0;
      return new DOMRect(0, bas - 100, 1000, 100);
    });
  });

  afterEach(() => {
    feuille.remove();
    window.innerHeight = hauteurDeFenetre;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('page plus courte que la fenêtre : fixé au bas de la fenêtre, sous le pied de page', async () => {
    // Le pied de page finit à 750 px : la place du message (800 à 882 px) est libre, même si
    // sa rangée, tant qu'il est dans son écran, repousse le pied de page jusqu'à 832 px.
    finDePage = 750;
    render(<Page />);
    expect(fixe()).toBe(false);
    await supprimer('Boosters');
    expect(fixe()).toBe(true);
    // Une fois fixé, il n'occupe plus de rangée : la mesure reste la même, il ne clignote pas.
    await supprimer('Scellé');
    expect(fixe()).toBe(true);
    // Le pied de page peut finir juste au-dessus de lui (900 − 18 − 82 = 800 px).
    finDePage = 800;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(fixe()).toBe(true);
  });

  it('page plus longue : il reste dans son écran, au-dessus du pied de page', async () => {
    finDePage = 1400;
    render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
    expect(annuler()).toHaveFocus();
  });

  it('pied de page à la place du message : il reste au-dessus, d’un pixel près', async () => {
    finDePage = 801;
    render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
  });

  it('suit la fenêtre qu’on agrandit ou qu’on réduit pendant qu’il est là', async () => {
    finDePage = 1000;
    render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
    // La fenêtre grandit : la page tient dedans, la place du message se libère.
    window.innerHeight = 1300;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(fixe()).toBe(true);
    window.innerHeight = 900;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(fixe()).toBe(false);
    // Le message parti, plus rien n'écoute la fenêtre.
    const retire = vi.spyOn(window, 'removeEventListener');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(retire).toHaveBeenCalledWith('resize', expect.any(Function));
  });

  it('suit la page qui s’allonge pendant qu’il est là', async () => {
    const observes: Element[] = [];
    let prevenir: () => void = () => undefined;
    const arreter = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(rappel: () => void) {
          prevenir = rappel;
        }
        observe(element: Element) {
          observes.push(element);
        }
        disconnect = arreter;
      },
    );
    finDePage = 600;
    render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(true);
    // C'est le contenu de la page qui est surveillé : c'est lui qui pousse le pied de page.
    expect(observes).toEqual([document.querySelector('.layout__main')]);
    // Une liste se déplie : le pied de page descend jusqu'à la place du message.
    finDePage = 850;
    act(() => {
      prevenir();
    });
    expect(fixe()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(arreter).toHaveBeenCalled();
  });

  it('page défilée : elle est plus longue que la fenêtre, il reste dans son écran', async () => {
    // Le pied de page finit au bas de la fenêtre, mais la page a défilé de 500 px.
    finDePage = 1300;
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(500);
    render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
  });

  it('sans pied de page ni feuille de style, il reste dans son écran', async () => {
    finDePage = 600;
    // Pas de distance au bas de la fenêtre : la feuille de style manque.
    feuille.remove();
    const { unmount } = render(<Page />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
    unmount();
    // Pas de pied de page : l'écran seul.
    document.head.append(feuille);
    render(<Ecran />);
    await supprimer('Boosters');
    expect(fixe()).toBe(false);
  });
});
