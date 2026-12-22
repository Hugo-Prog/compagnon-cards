import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadAllVersions, setAllVersions, useAllVersions } from './all-versions';

const KEY = 'compagnon-cards.toutes-versions';

function Temoin() {
  return <p>{useAllVersions() ? 'toutes les versions' : 'une par version'}</p>;
}

describe('réglage « Toutes les versions »', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadAllVersions();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    reloadAllVersions();
  });

  it('montre une impression par version tant qu’on n’a rien réglé', () => {
    render(<Temoin />);
    expect(screen.getByText('une par version')).toBeVisible();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('suit le réglage à l’écran et le garde sur l’appareil', () => {
    render(<Temoin />);
    act(() => {
      setAllVersions(true);
    });
    expect(screen.getByText('toutes les versions')).toBeVisible();
    expect(localStorage.getItem(KEY)).toBe('oui');

    // Revenir au réglage de départ n'en garde aucune trace.
    act(() => {
      setAllVersions(false);
    });
    expect(screen.getByText('une par version')).toBeVisible();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('relit le réglage gardé, et ignore une valeur inconnue', () => {
    render(<Temoin />);
    localStorage.setItem(KEY, 'oui');
    act(() => {
      reloadAllVersions();
    });
    expect(screen.getByText('toutes les versions')).toBeVisible();

    localStorage.setItem(KEY, 'peut-être');
    act(() => {
      reloadAllVersions();
    });
    expect(screen.getByText('une par version')).toBeVisible();
  });

  it('vaut pour la visite quand le stockage refuse d’écrire ou de lire', () => {
    render(<Temoin />);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('stockage plein');
    });
    act(() => {
      setAllVersions(true);
    });
    expect(screen.getByText('toutes les versions')).toBeVisible();

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('stockage refusé');
    });
    act(() => {
      reloadAllVersions();
    });
    expect(screen.getByText('une par version')).toBeVisible();
  });
});
