import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createPoolUseCases } from '../../application/collection/pools';
import { MemoryPoolStore, sequentialIds } from '../../test/memory-pool-store';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createCollectionStore } from '../collection/collection-store';
import { createSetsStore } from '../sets/sets-store';
import { sectionOf, setCodeOf } from './Layout';

const menu = () => within(screen.getByRole('navigation', { name: 'Menu principal' }));

describe('menu principal', () => {
  it("reconnaît la rubrique et l'extension de l'adresse", () => {
    expect(sectionOf('/')).toBe('extensions');
    expect(sectionOf('/extensions/fdn')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/cartes/12')).toBe('extensions');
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

  it('mène vers toute la collection, et vers la liste pour les decks sans extension', () => {
    renderRoute('/reglages');
    expect(menu().getByRole('link', { name: 'Mes cartes' })).toHaveAttribute('href', '/mes-cartes');
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('href', '/?pour=decks');
    expect(menu().getByRole('link', { name: 'Réglages' })).toHaveAttribute('aria-current', 'page');
  });

  it("garde l'extension ouverte en dernier, d'un écran à l'autre", async () => {
    const { router } = renderRoute('/extensions/tst/decks');
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('aria-current', 'page');
    expect(menu().getByRole('link', { name: 'Mes cartes' })).toHaveAttribute('href', '/mes-cartes');
    await act(() => router.navigate('/reglages'));
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute(
      'href',
      '/extensions/tst/decks',
    );
  });

  it('reprend sinon l’extension du lot modifié en dernier', async () => {
    const pools = createPoolUseCases({
      store: new MemoryPoolStore(),
      clock: { now: () => new Date(2026, 11, 11, 10) },
      ids: sequentialIds(),
    });
    await pools.create({ set: 'abc', name: 'Ancien' });
    const services = makeServices({ collectionStore: createCollectionStore(pools) });
    await services.collectionStore.getState().load();
    renderRoute('/', services);
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute(
      'href',
      '/extensions/abc/decks',
    );
  });
});
