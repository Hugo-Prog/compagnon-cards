import { describe, expect, it } from 'vitest';
import type { CachedSet, CardStore } from '../ports/card-store';
import { createListDeviceSets } from './list-device-sets';

const store = (cached: CachedSet[]): CardStore => ({
  read: () => Promise.resolve(null),
  list: () => Promise.resolve(cached),
  readAll: () => Promise.resolve([]),
  write: () => Promise.resolve(),
});

describe('extensions dont les cartes sont sur l’appareil', () => {
  it('rend leurs codes, dans l’ordre', async () => {
    const list = createListDeviceSets({
      store: store([
        { setCode: 'trk', bonusSets: [] },
        { setCode: 'hob', bonusSets: [] },
      ]),
    });
    await expect(list()).resolves.toEqual(['hob', 'trk']);
  });

  it('ne compte pas une extension venue comme feuille bonus d’une autre', async () => {
    const list = createListDeviceSets({
      store: store([
        { setCode: 'mar', bonusSets: [] },
        { setCode: 'spm', bonusSets: ['mar', 'spe'] },
      ]),
    });
    await expect(list()).resolves.toEqual(['spm']);
  });

  it('ne rend rien tant qu’aucune extension n’a été ouverte', async () => {
    await expect(createListDeviceSets({ store: store([]) })()).resolves.toEqual([]);
  });
});
