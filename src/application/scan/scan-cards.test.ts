import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { createScanCards } from './scan-cards';

describe('scanCards', () => {
  it('lit la photo puis reconnaît les cartes', async () => {
    const loup = makeCard({ id: 'loup', printedName: 'Loup des Brumes' });
    const read = vi.fn((_image: Blob, onProgress?: (r: number, s: 'lecture') => void) => {
      onProgress?.(1, 'lecture');
      return Promise.resolve([
        { text: 'Loup des Brumes', words: [{ text: 'Loup', x0: 0, x1: 40 }] },
      ]);
    });
    const onProgress = vi.fn();
    const rapport = await createScanCards({ read })({
      image: new Blob(['photo']),
      cards: [loup],
      mainSet: 'tst',
      onProgress,
    });
    expect(rapport.findings.map((f) => f.card.id)).toEqual(['loup']);
    expect(onProgress).toHaveBeenCalledWith(1, 'lecture');
  });
});
