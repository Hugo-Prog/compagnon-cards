import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import { DEFAULT_APPEARANCE, setAppearance } from './appearance';

/** Une fiche claire pour Spider-Man, pour voir le ton imposé au mode. */
const FICHE: SetStyleSheet = {
  set: 'spm',
  version: 1,
  representatives: [],
  styles: [
    {
      id: 'clair',
      label: 'Journal',
      tone: 'clair',
      gradient: [240, 240, 240],
      background: '#fafafa',
      title: '#111111',
      accent: '#c81e1e',
    },
  ],
};

const services = () =>
  makeServices({
    setStyles: { spm: FICHE },
    setsStore: createSetsStore(() =>
      Promise.resolve({
        sets: [
          makeSet({ code: 'spm', name: 'Marvel’s Spider-Man' }),
          makeSet({ code: 'tst', name: 'Terres de Test' }),
        ],
        fetchedAt: new Date(),
        source: 'cache',
      }),
    ),
  });

afterEach(() => {
  setAppearance(DEFAULT_APPEARANCE);
  localStorage.clear();
});

const root = () => document.documentElement;

describe('ambiance : le style des extensions', () => {
  it('prend celui de l’extension ouverte, ton compris, et le rend en la quittant', async () => {
    const { router } = renderRoute('/extensions/spm', services());
    await screen.findByRole('heading', { level: 2, name: 'Marvel’s Spider-Man' });
    expect(root().style.getPropertyValue('--fond')).toBe('#fafafa');
    expect(root().dataset.mode).toBe('clair');

    await act(() => router.navigate('/extensions/tst'));
    expect(root().style.getPropertyValue('--fond')).toBe('');
    expect(root().dataset.mode).toBe('sombre');
  });

  it('ne s’applique pas avec l’ambiance classique partout', async () => {
    setAppearance({ ambiance: 'classique' });
    renderRoute('/extensions/spm', services());
    await screen.findByRole('heading', { level: 2, name: 'Marvel’s Spider-Man' });
    expect(root().style.getPropertyValue('--fond')).toBe('');
    expect(root().dataset.ambiance).toBe('classique');
  });

  it('pose le style choisi partout, et grise le mode qu’il impose', async () => {
    setAppearance({ ambiance: 'fiche', fiche: 'spm/clair', mode: 'sombre' });
    renderRoute('/reglages', services());
    await screen.findByRole('heading', { name: 'Réglages' });
    expect(root().style.getPropertyValue('--fond')).toBe('#fafafa');
    expect(root().dataset.mode).toBe('clair');
    expect(screen.getByRole('radio', { name: /Clair/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Sombre/ })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Le style Journal de Marvel’s Spider-Man est clair : choisis une autre ambiance pour revenir au sombre.',
    );
  });
});

describe('Partie et extension de son deck', () => {
  /** L'extension de chaque joueur, telle que la partie gardée sur l'appareil la retient. */
  const setsOfSides = () =>
    (
      JSON.parse(localStorage.getItem('compagnon-cards.partie') ?? '{"sides":[]}') as {
        sides: { set: string | null }[];
      }
    ).sides.map((side) => side.set);

  it('suit la partie lancée depuis un deck de l’extension', async () => {
    renderRoute('/partie?extension=spm', services());
    await screen.findByRole('region', { name: 'Moi' });
    // Le joueur du bas prend l'extension de son deck ; l'adversaire reste sur sa couleur.
    await vi.waitFor(() => {
      expect(setsOfSides()).toEqual(['spm', null]);
    });
    // Aucun dessin de repli : sans image ni carte, la moitié garde la couleur du joueur.
    expect(screen.getByRole('region', { name: 'Moi' })).not.toHaveAttribute('data-fond');
    expect(screen.getByRole('region', { name: 'Adversaire' })).not.toHaveAttribute('data-fond');
  });

  it('change d’extension en lançant la partie d’un deck d’une autre extension', async () => {
    const premiere = renderRoute('/partie?extension=spm', services());
    await vi.waitFor(() => {
      expect(setsOfSides()).toEqual(['spm', null]);
    });
    premiere.unmount();
    renderRoute('/partie?extension=tst', services());
    await vi.waitFor(() => {
      expect(setsOfSides()).toEqual(['tst', null]);
    });
  });
});
