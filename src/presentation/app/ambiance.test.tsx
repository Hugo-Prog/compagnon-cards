import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { DEFAULT_APPEARANCE, setAppearance } from './appearance';

const services = () =>
  makeServices({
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

describe('ambiance de l’extension ouverte', () => {
  it('s’applique dans l’extension, et s’en va en la quittant', async () => {
    const { router } = renderRoute('/extensions/spm', services());
    await screen.findByRole('heading', { level: 2, name: 'Marvel’s Spider-Man' });
    expect(document.documentElement.dataset.ambiance).toBe('toile');

    await act(() => router.navigate('/extensions/tst'));
    expect(document.documentElement.dataset.ambiance).toBe('classique');
  });

  it('ne s’applique pas avec l’ambiance classique partout', async () => {
    setAppearance({ ambiance: 'classique' });
    renderRoute('/extensions/spm', services());
    await screen.findByRole('heading', { level: 2, name: 'Marvel’s Spider-Man' });
    expect(document.documentElement.dataset.ambiance).toBe('classique');
  });

  it('suit la partie lancée depuis un deck de l’extension', async () => {
    renderRoute('/partie?extension=spm', services());
    await screen.findByRole('region', { name: 'Moi' });
    await act(() => Promise.resolve());
    expect(document.documentElement.dataset.ambiance).toBe('toile');
  });
});
