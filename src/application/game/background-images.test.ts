import { describe, expect, it } from 'vitest';
import type { BackgroundImageStore } from '../ports/background-image-store';
import { createBackgroundImages, MAX_BACKGROUND_BYTES } from './background-images';

function memoryStore(): BackgroundImageStore & { keys: () => string[] } {
  const images = new Map<string, Blob>();
  return {
    get: (key) => Promise.resolve(images.get(key)),
    put: (key, image) => {
      images.set(key, image);
      return Promise.resolve();
    },
    remove: (key) => {
      images.delete(key);
      return Promise.resolve();
    },
    keys: () => [...images.keys()],
  };
}

describe('images de fond choisies sur l’appareil', () => {
  it('garde une image, la relit, puis la retire', async () => {
    const store = memoryStore();
    const fonds = createBackgroundImages(store);
    const image = new Blob(['pixels'], { type: 'image/webp' });

    await expect(fonds.load('toile')).resolves.toBeUndefined();
    await expect(fonds.save('toile', image)).resolves.toBe('saved');
    await expect(fonds.load('toile')).resolves.toBe(image);

    await fonds.remove('toile');
    await expect(fonds.load('toile')).resolves.toBeUndefined();
  });

  it('refuse ce qui n’est pas une image, et une image trop lourde', async () => {
    const store = memoryStore();
    const fonds = createBackgroundImages(store);
    await expect(fonds.save('cosmos', new Blob(['texte'], { type: 'text/plain' }))).resolves.toBe(
      'not-an-image',
    );
    const lourde = new Blob([new Uint8Array(MAX_BACKGROUND_BYTES + 1)], { type: 'image/png' });
    await expect(fonds.save('cosmos', lourde)).resolves.toBe('too-big');
    expect(store.keys()).toEqual([]);
  });
});
