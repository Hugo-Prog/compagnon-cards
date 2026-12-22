import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { onSearchEscape, useSearchToggle } from './use-search-toggle';

/** Une loupe et sa recherche, comme dans le bandeau d'une extension ou de « Mes cartes ». */
function Recherche({ initiallyOpen = false, sansChamp = false }) {
  const [query, setQuery] = useState('');
  const { open, button, field, toggle, close } = useSearchToggle(query !== '', initiallyOpen);
  return (
    <>
      <button ref={button} type="button" aria-expanded={open} onClick={toggle}>
        Loupe
      </button>
      {open && !sansChamp && (
        <input
          ref={field}
          type="search"
          aria-label="Champ"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            onSearchEscape(
              e,
              query,
              () => {
                setQuery('');
              },
              close,
            );
          }}
        />
      )}
      <button type="button">Ailleurs</button>
    </>
  );
}

const loupe = () => screen.getByRole('button', { name: 'Loupe' });
const champ = () => screen.getByRole('searchbox', { name: 'Champ' });

/*
 * `fireEvent.click` clique sans déplacer le focus, comme les navigateurs qui ne le donnent pas au
 * bouton qu'on touche : le focus constaté ensuite est bien celui que donne la recherche.
 */
describe('recherche dépliée par une loupe', () => {
  it('ouvre la recherche, le focus dans son champ', () => {
    render(<Recherche />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe()).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(loupe());
    expect(loupe()).toHaveAttribute('aria-expanded', 'true');
    expect(champ()).toHaveFocus();
  });

  it('permet de taper aussitôt la loupe cliquée', async () => {
    const user = userEvent.setup();
    render(<Recherche />);
    await user.click(loupe());
    await user.keyboard('ours');
    expect(champ()).toHaveValue('ours');
  });

  it('replie la recherche et rend le focus à la loupe', () => {
    render(<Recherche />);
    fireEvent.click(loupe());
    expect(champ()).toHaveFocus();

    fireEvent.click(loupe());
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe()).toHaveAttribute('aria-expanded', 'false');
    expect(loupe()).toHaveFocus();
  });

  it('garde le champ tant qu’une recherche est en cours : la loupe y ramène le focus', async () => {
    const user = userEvent.setup();
    render(<Recherche />);
    await user.click(loupe());
    await user.keyboard('ours');
    await user.click(screen.getByRole('button', { name: 'Ailleurs' }));
    expect(champ()).not.toHaveFocus();

    fireEvent.click(loupe());
    expect(champ()).toHaveValue('ours');
    expect(champ()).toHaveFocus();
    expect(loupe()).toHaveAttribute('aria-expanded', 'true');
  });

  it('Échap vide d’abord la recherche, puis la replie, le focus sur la loupe', async () => {
    const user = userEvent.setup();
    render(<Recherche />);
    await user.click(loupe());
    await user.keyboard('ours');

    await user.keyboard('{Escape}');
    expect(champ()).toHaveValue('');
    expect(champ()).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe()).toHaveFocus();
  });

  it('laisse Échap à la saisie assistée, et les autres touches au champ', async () => {
    const user = userEvent.setup();
    render(<Recherche />);
    await user.click(loupe());
    await user.keyboard('ours');

    // Échap annule une composition en cours (IME) : la recherche ne bouge pas.
    fireEvent.keyDown(champ(), { key: 'Escape', isComposing: true });
    expect(champ()).toHaveValue('ours');
    await user.keyboard('{Enter}');
    expect(champ()).toHaveValue('ours');
    expect(champ()).toHaveFocus();
  });

  it('ouverte dès le départ, elle ne prend pas le focus', () => {
    render(<Recherche initiallyOpen />);
    expect(champ()).toBeVisible();
    expect(champ()).not.toHaveFocus();
    expect(loupe()).toHaveAttribute('aria-expanded', 'true');

    // La loupe la replie alors, comme une recherche qu'elle aurait ouverte.
    fireEvent.click(loupe());
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(loupe()).toHaveFocus();
  });

  it('garde le focus sur la loupe tant que le champ n’est pas à l’écran', () => {
    render(<Recherche sansChamp />);
    fireEvent.click(loupe());
    expect(loupe()).toHaveAttribute('aria-expanded', 'true');
    expect(loupe()).toHaveFocus();
  });
});
