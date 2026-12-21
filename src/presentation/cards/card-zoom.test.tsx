import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CardZoom } from './CardZoom';
import { DEFAULT_ZOOM, MAX_ZOOM, parseZoom, reloadCardZoom, setCardZoom } from './card-zoom';

describe('zoom des cartes', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadCardZoom();
  });

  it('relit un cran valide, sinon celui de départ', () => {
    expect(parseZoom('3')).toBe(3);
    expect(parseZoom(null)).toBe(DEFAULT_ZOOM);
    expect(parseZoom('9')).toBe(DEFAULT_ZOOM);
    expect(parseZoom('1.5')).toBe(DEFAULT_ZOOM);
  });

  it('grossit et rapetisse les cartes, sans dépasser les crans, et s’en souvient', async () => {
    const user = userEvent.setup();
    render(<CardZoom />);
    const curseur = screen.getByRole('slider', { name: 'Taille des cartes' });
    expect(curseur).toHaveValue(String(DEFAULT_ZOOM));
    await user.click(screen.getByRole('button', { name: 'Cartes plus petites' }));
    expect(curseur).toHaveValue('0');
    expect(screen.getByRole('button', { name: 'Cartes plus petites' })).toBeDisabled();
    act(() => {
      setCardZoom(99);
    });
    expect(curseur).toHaveValue(String(MAX_ZOOM));
    expect(screen.getByRole('button', { name: 'Cartes plus grandes' })).toBeDisabled();
    expect(localStorage.getItem('compagnon-cards.taille-cartes')).toBe(String(MAX_ZOOM));
  });
});
