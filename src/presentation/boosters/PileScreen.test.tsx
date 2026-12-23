import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DRAWN_BACK } from '../../domain/boosters/card-back';
import type { PileCard } from './FaceDownPile';
import { PileScreen } from './PileScreen';

/** Un paquet de n cartes au dos dessiné. */
const paquet = (n: number): PileCard[] =>
  Array.from({ length: n }, (_, i) => ({ key: `carte-${String(i)}`, back: DRAWN_BACK }));

function pile(n: number) {
  const onReveal = vi.fn();
  const view = render(<PileScreen cards={paquet(n)} onReveal={onReveal} />);
  return { onReveal, ...view };
}

describe('pile face cachée, en grand', () => {
  it('est elle-même le bouton qui retourne la première carte', () => {
    const { onReveal, container } = pile(14);
    const bouton = screen.getByRole('button');
    expect(bouton).toHaveAccessibleName('14 cartes face cachée : retourner la première carte');
    expect(bouton.tagName).toBe('BUTTON');
    expect(bouton).toHaveAttribute('type', 'button');
    // Un seul bouton à l'écran : plus de « Révéler les cartes ».
    expect(screen.getAllByRole('button')).toHaveLength(1);
    // L'indication est écrite, sous la pile, avec le compte des cartes.
    expect(screen.getByText('Touche la pile pour retourner la première carte')).toBeVisible();
    expect(screen.getByText('14 cartes, face cachée')).toBeVisible();
    // Les 14 dos sont dans le bouton, sans nom à part pour les lecteurs d'écran.
    expect(bouton.querySelectorAll('.paquet__carte')).toHaveLength(14);
    expect(screen.queryByRole('img')).toBeNull();
    // L'anneau qui invite à toucher est autour de la pile, à côté des cartes : jamais dessus.
    const halo = container.querySelector('.pile__halo');
    expect(halo).toHaveAttribute('aria-hidden', 'true');
    expect(halo?.parentElement).toBe(bouton);
    expect(container.querySelector('.pile__cartes .pile__halo')).toBeNull();
    expect(container.querySelector('.paquet__carte .pile__halo')).toBeNull();

    fireEvent.click(bouton);
    expect(onReveal).toHaveBeenCalledOnce();
  });

  it('prend le focus du clavier et s’active avec Entrée ou Espace', async () => {
    const user = userEvent.setup();
    const { onReveal } = pile(14);
    const bouton = screen.getByRole('button');
    expect(bouton).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onReveal).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onReveal).toHaveBeenCalledTimes(2);
  });

  it('ne s’active pas par la répétition d’une touche maintenue', () => {
    pile(14);
    const bouton = screen.getByRole('button');
    // Entrée maintenue depuis « Passer » : la répétition est annulée, la pile attend un appui.
    expect(fireEvent.keyDown(bouton, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(bouton, { key: 'Enter' })).toBe(true);
  });

  it('s’atteint à la tabulation', async () => {
    const user = userEvent.setup();
    pile(3);
    const bouton = screen.getByRole('button');
    bouton.blur();
    expect(bouton).not.toHaveFocus();
    await user.tab();
    expect(bouton).toHaveFocus();
  });

  it('accorde ses libellés pour une seule carte', () => {
    pile(1);
    expect(screen.getByRole('button')).toHaveAccessibleName('1 carte face cachée : la retourner');
    expect(screen.getByText('Touche la carte pour la retourner')).toBeVisible();
    expect(screen.getByText('1 carte, face cachée')).toBeVisible();
  });

  it('mène au résumé quand le booster est vide, sans compte à zéro', () => {
    const { onReveal } = pile(0);
    const bouton = screen.getByRole('button');
    expect(bouton).toHaveAccessibleName('Aucune carte dans ce booster : voir le résumé');
    expect(screen.queryByText(/face cachée/)).toBeNull();
    fireEvent.click(bouton);
    expect(onReveal).toHaveBeenCalledOnce();
  });
});
