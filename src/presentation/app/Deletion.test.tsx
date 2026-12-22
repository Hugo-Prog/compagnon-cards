import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UNDO_DELAY_MS, useDeletion } from './Deletion';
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

  it('repart pour 8 secondes à chaque suppression ; « Annuler » remet la dernière', async () => {
    vi.useFakeTimers();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    await act(async () => {
      fireEvent.click(poubelle('Boosters'));
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    await act(async () => {
      fireEvent.click(poubelle('Scellé'));
      await Promise.resolve();
    });
    expect(screen.getByRole('status')).toHaveTextContent('Lot « Scellé » supprimé');
    expect(annuler()).toHaveFocus();
    // Six secondes de plus : le premier délai est passé, pas le second.
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(annuler()).toBeVisible();
    await act(async () => {
      fireEvent.click(annuler());
      await Promise.resolve();
    });
    expect(restore).toHaveBeenCalledExactlyOnceWith('c');
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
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
