import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTICE_HEIGHT_PROPERTY, REPEAT_GUARD_MS, UNDO_DELAY_MS, useDeletion } from './Deletion';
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

  it('ferme le bandeau avec Échap : la suppression reste, le focus va à la ligne voisine', async () => {
    const user = userEvent.setup();
    const restore = vi.fn(() => Promise.resolve());
    render(<Ecran restore={restore} />);
    await user.click(poubelle('Boosters'));
    expect(annuler()).toHaveFocus();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(restore).not.toHaveBeenCalled();
    expect(noms()).toEqual(['Avant-première', 'Scellé']);
    // Comme avec la croix : la ligne qui suivait celle supprimée, sans faire défiler la page.
    const voisine = screen.getByRole('link', { name: 'Scellé' });
    expect(voisine).toHaveFocus();
    expect(focus.mock.contexts).toEqual([voisine]);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    focus.mockRestore();
  });

  it('ferme avec Échap même quand le focus est ailleurs dans la page, sans le déplacer', async () => {
    const user = userEvent.setup();
    render(<Ecran />);
    await user.click(poubelle('Boosters'));
    const ailleurs = screen.getByRole('link', { name: 'Avant-première' });
    act(() => {
      ailleurs.focus();
    });
    const touche = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    act(() => {
      ailleurs.dispatchEvent(touche);
    });
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
    expect(ailleurs).toHaveFocus();
    // Marqué comme traité : l'écran dessous ne réagit pas aussi à cette touche.
    expect(touche.defaultPrevented).toBe(true);
  });

  it('laisse Échap à une fenêtre ouverte par-dessus, et à qui l’a déjà pris pour lui', async () => {
    const user = userEvent.setup();
    render(<Ecran />);
    await user.click(poubelle('Boosters'));
    const appuyer = (init: KeyboardEventInit, dejaPris = false) => {
      const touche = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      if (dejaPris) touche.preventDefault();
      act(() => {
        document.body.dispatchEvent(touche);
      });
      return touche;
    };

    // Une fenêtre (fiche d'une carte, menu du bandeau…) est ouverte : Échap est pour elle.
    const fenetre = document.createElement('div');
    fenetre.setAttribute('role', 'dialog');
    fenetre.setAttribute('aria-modal', 'true');
    document.body.append(fenetre);
    expect(appuyer({ key: 'Escape' }).defaultPrevented).toBe(false);
    expect(annuler()).toBeVisible();
    fenetre.remove();
    // Un champ de recherche a déjà vidé sa saisie avec cet Échap.
    appuyer({ key: 'Escape' }, true);
    expect(annuler()).toBeVisible();
    // Une saisie assistée (IME) s'annule avec Échap : il n'est pas pour nous.
    appuyer({ key: 'Escape', isComposing: true });
    expect(annuler()).toBeVisible();
    // Une autre touche ne ferme rien.
    appuyer({ key: 'Enter' });
    appuyer({ key: 'a' });
    expect(annuler()).toBeVisible();

    appuyer({ key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Annuler' })).not.toBeInTheDocument();
  });

  it('n’écoute Échap que tant que le message est là, et ferme aussi le message d’échec', async () => {
    const user = userEvent.setup();
    const ecoute = vi.spyOn(document, 'addEventListener');
    const retire = vi.spyOn(document, 'removeEventListener');
    const touches = () => ecoute.mock.calls.filter(([type]) => type === 'keydown').length;
    const retraits = () => retire.mock.calls.filter(([type]) => type === 'keydown').length;
    let panne = true;
    render(
      <Ecran remove={() => (panne ? Promise.reject(new Error('IndexedDB')) : Promise.resolve())} />,
    );
    const avant = touches();
    // Sans message, Échap ne fait rien et n'est pas marqué comme traité.
    const libre = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(libre);
    expect(libre.defaultPrevented).toBe(false);

    await user.click(poubelle('Boosters'));
    expect(screen.getByRole('alert')).toBeVisible();
    expect(touches()).toBe(avant + 1);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(retraits()).toBeGreaterThanOrEqual(1);
    expect(noms()).toEqual(['Avant-première', 'Boosters', 'Scellé']);

    panne = false;
    await user.click(poubelle('Boosters'));
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    const fermee = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(fermee);
    expect(fermee.defaultPrevented).toBe(false);
    ecoute.mockRestore();
    retire.mockRestore();
  });
});

/*
 * La bande du message : fixée au bas de la fenêtre tant qu'il est là, sa hauteur mesurée et donnée
 * à la feuille de style. jsdom ne met rien en page : les mesures sont données à la main.
 */
describe('bande du message « Annuler »', () => {
  /** La hauteur de la bande à l'écran, telle que le navigateur la mesurerait. */
  let hauteur = 0;

  const zone = () => {
    const element = document.querySelector<HTMLElement>('.annulation');
    if (!element) throw new Error('zone du message absente');
    return element;
  };
  const reserve = () => document.documentElement.style.getPropertyValue(NOTICE_HEIGHT_PROPERTY);
  const supprimer = async (nom: string) => {
    await act(async () => {
      fireEvent.click(poubelle(nom));
      await Promise.resolve();
    });
  };

  beforeEach(() => {
    hauteur = 90.4;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, 0, 1000, this.classList.contains('annulation--bande') ? hauteur : 0);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sans message, la zone d’annonce est là, vide, sans bande ni place réservée', () => {
    render(<Ecran />);
    expect(NOTICE_HEIGHT_PROPERTY).toBe('--hauteur-annulation');
    expect(zone()).toHaveClass('annulation');
    expect(zone()).not.toHaveClass('annulation--bande');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(reserve()).toBe('');
  });

  it('donne sa bande au message et la hauteur de celle-ci à la feuille de style, puis les retire', async () => {
    render(<Ecran />);
    await supprimer('Boosters');
    expect(zone()).toHaveClass('annulation', 'annulation--bande');
    // Arrondie au pixel du dessus : la page réserve au moins la hauteur de la bande.
    expect(reserve()).toBe('91px');
    // La zone d'annonce n'a pas été refaite : les lecteurs d'écran la suivent toujours.
    expect(zone()).toContainElement(screen.getByRole('status'));

    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(zone()).not.toHaveClass('annulation--bande');
    expect(reserve()).toBe('');
  });

  it('met le focus sur « Annuler » sans faire défiler la page : sa bande est déjà à l’écran', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(<Ecran />);
    await supprimer('Boosters');
    expect(annuler()).toHaveFocus();
    expect(focus.mock.contexts).toEqual([annuler()]);
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });

  it('suit la bande qui change de hauteur pendant que le message est là', async () => {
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
    render(<Ecran />);
    await supprimer('Boosters');
    expect(reserve()).toBe('91px');
    // C'est la bande elle-même qui est surveillée.
    expect(observes).toEqual([zone()]);
    // La fenêtre rétrécit : le nom passe sur quatre lignes, la bande grandit.
    hauteur = 156;
    act(() => {
      prevenir();
    });
    expect(reserve()).toBe('156px');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(arreter).toHaveBeenCalled();
    expect(reserve()).toBe('');
  });

  it('sans ResizeObserver, la mesure est refaite à chaque suppression', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', undefined);
    render(<Ecran />);
    await supprimer('Avant-première');
    expect(reserve()).toBe('91px');
    // « 2 lots supprimés » est plus court que le nom du lot : une ligne de moins.
    hauteur = 69;
    act(() => {
      vi.advanceTimersByTime(REPEAT_GUARD_MS);
    });
    await supprimer('Boosters');
    expect(screen.getByRole('status')).toHaveTextContent(/^2 lots supprimés/);
    expect(reserve()).toBe('69px');
    vi.useRealTimers();
  });

  it('donne aussi sa bande au message d’échec, quand la suppression n’a pas pu se faire', async () => {
    render(<Ecran remove={() => Promise.reject(new Error('IndexedDB'))} />);
    await supprimer('Boosters');
    expect(screen.getByRole('alert')).toBeVisible();
    expect(zone()).toHaveClass('annulation--bande');
    expect(reserve()).toBe('91px');
  });

  it('rend la place réservée quand on quitte l’écran avec le message encore là', async () => {
    const { unmount } = render(<Ecran />);
    await supprimer('Boosters');
    expect(reserve()).toBe('91px');
    unmount();
    expect(reserve()).toBe('');
  });
});
