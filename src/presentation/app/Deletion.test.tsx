import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
