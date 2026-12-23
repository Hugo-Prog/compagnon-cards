import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DRAWN_BACK } from '../../domain/boosters/card-back';
import type { PileCard } from './FaceDownPile';
import { PileScreen } from './PileScreen';
import { TAP_DELAY_MS } from './reveal/tap-guard';

/** Un paquet de n cartes au dos dessiné. */
const paquet = (n: number): PileCard[] =>
  Array.from({ length: n }, (_, i) => ({ key: `carte-${String(i)}`, back: DRAWN_BACK }));

function pile(n: number) {
  const onReveal = vi.fn();
  const onRevealAll = vi.fn();
  const view = render(
    <PileScreen cards={paquet(n)} onReveal={onReveal} onRevealAll={onRevealAll} />,
  );
  return { onReveal, onRevealAll, ...view };
}

/** La pile, qui est le bouton principal de l'écran. */
const boutonPile = () => screen.getByRole('button', { name: /face cachée|Aucune carte/ });
/** « Tout dévoiler », sous la pile. */
const toutDevoiler = () => screen.queryByRole('button', { name: /^Tout dévoiler/ });

afterEach(() => {
  vi.useRealTimers();
});

describe('pile face cachée, en grand', () => {
  it('est elle-même le bouton qui retourne la première carte', () => {
    const { onReveal, container } = pile(14);
    const bouton = boutonPile();
    expect(bouton).toHaveAccessibleName('14 cartes face cachée : retourner la première carte');
    expect(bouton.tagName).toBe('BUTTON');
    expect(bouton).toHaveAttribute('type', 'button');
    // Plus de « Révéler les cartes » : la pile, et « Tout dévoiler » dessous.
    expect(screen.getAllByRole('button')).toEqual([bouton, toutDevoiler()]);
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
    const bouton = boutonPile();
    expect(bouton).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onReveal).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onReveal).toHaveBeenCalledTimes(2);
  });

  it('ne s’active pas par la répétition d’une touche maintenue', () => {
    pile(14);
    const bouton = boutonPile();
    // Entrée maintenue depuis « Passer » : la répétition est annulée, la pile attend un appui.
    expect(fireEvent.keyDown(bouton, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(bouton, { key: 'Enter' })).toBe(true);
  });

  it('s’atteint à la tabulation', async () => {
    const user = userEvent.setup();
    pile(3);
    const bouton = boutonPile();
    bouton.blur();
    expect(bouton).not.toHaveFocus();
    await user.tab();
    expect(bouton).toHaveFocus();
  });

  it('propose « Tout dévoiler » sous la pile : un vrai bouton, discret, atteint au clavier', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { onReveal, onRevealAll, container } = pile(14);
    const bouton = toutDevoiler();
    if (!bouton) throw new Error('« Tout dévoiler » absent');
    expect(bouton.tagName).toBe('BUTTON');
    expect(bouton).toHaveAttribute('type', 'button');
    // Son libellé à l'écran, et ce qu'il fait pour les lecteurs d'écran.
    expect(bouton).toHaveTextContent('Tout dévoiler');
    expect(bouton).toHaveAccessibleName('Tout dévoiler : voir les 14 cartes du booster d’un coup');
    // Le bouton texte de l'écran (celui de « Résumé › »), sous l'indication, à côté du compte,
    // hors de la pile : rien n'est posé sur les dos des cartes.
    expect(bouton).toHaveClass('scelle__passer');
    expect(bouton.parentElement).toBe(container.querySelector('.pile__textes > .pile__bas'));
    expect(bouton.previousElementSibling).toHaveTextContent('14 cartes, face cachée');
    expect(container.querySelector('.pile__bouton')).not.toContainElement(bouton);
    // La pile garde le focus à l'arrivée ; une tabulation mène à « Tout dévoiler ».
    expect(boutonPile()).toHaveFocus();
    await user.tab();
    expect(bouton).toHaveFocus();
    act(() => {
      vi.advanceTimersByTime(TAP_DELAY_MS);
    });
    await user.keyboard('{Enter}');
    expect(onRevealAll).toHaveBeenCalledOnce();
    await user.keyboard(' ');
    expect(onRevealAll).toHaveBeenCalledTimes(2);
    // Une touche maintenue ne l'active pas à la chaîne.
    expect(fireEvent.keyDown(bouton, { key: 'Enter', repeat: true })).toBe(false);
    // Il ne retourne aucune carte.
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('ignore un appui sur « Tout dévoiler » trop rapproché de l’arrivée de la pile', () => {
    vi.useFakeTimers();
    const { onRevealAll, container } = pile(14);
    const zone = container.querySelector('.pile');
    const bouton = toutDevoiler();
    if (!bouton) throw new Error('« Tout dévoiler » absent');
    // Il arrive là où était « Passer » : le second appui d'un double appui tombe sur lui.
    expect(zone).toHaveAttribute('data-appui', 'attente');
    fireEvent.click(bouton);
    act(() => {
      vi.advanceTimersByTime(TAP_DELAY_MS - 1);
    });
    fireEvent.click(bouton);
    expect(onRevealAll).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(zone).toHaveAttribute('data-appui', 'pret');
    fireEvent.click(bouton);
    expect(onRevealAll).toHaveBeenCalledOnce();
  });

  it('accorde ses libellés pour une seule carte', () => {
    pile(1);
    expect(screen.getByRole('button')).toHaveAccessibleName('1 carte face cachée : la retourner');
    expect(screen.getByText('Touche la carte pour la retourner')).toBeVisible();
    expect(screen.getByText('1 carte, face cachée')).toBeVisible();
    // Une seule carte : la toucher la dévoile, « Tout dévoiler » n'apporterait rien.
    expect(toutDevoiler()).toBeNull();
  });

  it('mène au résumé quand le booster est vide, sans compte à zéro', () => {
    const { onReveal } = pile(0);
    const bouton = screen.getByRole('button');
    expect(bouton).toHaveAccessibleName('Aucune carte dans ce booster : voir le résumé');
    expect(screen.queryByText(/face cachée/)).toBeNull();
    expect(toutDevoiler()).toBeNull();
    fireEvent.click(bouton);
    expect(onReveal).toHaveBeenCalledOnce();
  });
});
