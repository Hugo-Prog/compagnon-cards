import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { sectionOf, setCodeOf } from './Layout';

const menu = () => within(screen.getByRole('navigation', { name: 'Menu principal' }));

describe('menu principal', () => {
  it("reconnaît la rubrique et l'extension de l'adresse", () => {
    expect(sectionOf('/')).toBe('extensions');
    expect(sectionOf('/extensions/fdn')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/cartes/12')).toBe('extensions');
    // Les onglets Mes cartes et Decks restent dans l'extension, sous son bandeau.
    expect(sectionOf('/extensions/fdn/mes-cartes')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/decks')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/decks/propositions')).toBe('extensions');
    expect(sectionOf('/decks')).toBe('decks');
    expect(sectionOf('/extensions/fdn/decks/abc')).toBe('decks');
    expect(sectionOf('/extensions/fdn/mes-cartes/lot-1')).toBe('cartes');
    expect(sectionOf('/extensions/fdn/decks/proposition/RG')).toBe('decks');
    expect(sectionOf('/reglages')).toBe('reglages');
    expect(sectionOf('/mes-cartes')).toBe('cartes');
    expect(sectionOf('/', '?pour=decks')).toBe('decks');
    expect(sectionOf('/', '?pour=nimporte')).toBe('extensions');
    expect(setCodeOf('/extensions/FDN/decks')).toBe('fdn');
    expect(setCodeOf('/reglages')).toBeUndefined();
  });

  it('explique de choisir une extension, et ses liens mènent à la rubrique voulue', async () => {
    renderRoute(
      '/?pour=decks',
      makeServices({
        setsStore: createSetsStore(() =>
          Promise.resolve({
            sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
            fetchedAt: new Date(),
            source: 'cache',
          }),
        ),
      }),
    );
    expect(await screen.findByText(/Choisis d’abord une extension/)).toBeVisible();
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('aria-current', 'page');
    const lien = await screen.findByRole('link', { name: /Terres de Test/ });
    expect(lien).toHaveAttribute('href', '/extensions/tst/decks');
  });

  it('mène vers toute la collection et vers tous les decks gardés', () => {
    renderRoute('/reglages');
    expect(menu().getByRole('link', { name: 'Mes cartes' })).toHaveAttribute('href', '/mes-cartes');
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('href', '/decks');
    expect(menu().getByRole('link', { name: 'Réglages' })).toHaveAttribute('aria-current', 'page');
  });

  it('range les onglets d’une extension sous « Extensions », et le reste à sa rubrique', async () => {
    const { router } = renderRoute('/extensions/tst/decks');
    expect(menu().getByRole('link', { name: 'Extensions' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await act(() => router.navigate('/decks'));
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('aria-current', 'page');
  });
});
