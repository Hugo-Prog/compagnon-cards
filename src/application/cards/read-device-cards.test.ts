import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { CachedCards, CardStore } from '../ports/card-store';
import { createReadDeviceCards } from './read-device-cards';

const write = vi.fn(() => Promise.resolve());
const store = (read: CardStore['read']): CardStore => ({
  read,
  list: () => Promise.resolve([]),
  readAll: () => Promise.resolve([]),
  write,
});

describe('cartes d’une extension telles qu’elles sont sur l’appareil', () => {
  it('rend les cartes gardées, même très anciennes, sans rien réécrire', async () => {
    const cards = [makeCard({ id: 'a' }), makeCard({ id: 'b' })];
    // Un cache d'il y a des années, d'un ancien format : il serait renouvelé à l'ouverture de
    // l'extension ; ici, il est lu tel quel.
    const entry: CachedCards = { cards, fetchedAt: new Date(2020, 0, 1), format: 1 };
    const read = createReadDeviceCards({
      store: store((code) => Promise.resolve(code === 'tst' ? entry : null)),
    });

    await expect(read('TST')).resolves.toEqual(cards);
    expect(write).not.toHaveBeenCalled();
  });

  it('ne rend rien pour une extension absente de l’appareil', async () => {
    const read = createReadDeviceCards({ store: store(() => Promise.resolve(null)) });
    await expect(read('zzz')).resolves.toBeNull();
  });

  it('ne rend rien quand le cache ne se lit pas', async () => {
    const read = createReadDeviceCards({
      store: store(() => Promise.reject(new Error('base fermée'))),
    });
    await expect(read('tst')).resolves.toBeNull();
  });
});
