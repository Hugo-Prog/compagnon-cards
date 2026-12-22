import { describe, expect, it } from 'vitest';
import type { BackgroundImageStore } from '../ports/background-image-store';
import {
  backgroundRefusal,
  createBackgroundImages,
  MAX_BACKGROUND_BYTES,
} from './background-images';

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

    await expect(fonds.load('spm')).resolves.toBeUndefined();
    await expect(fonds.save('spm', image)).resolves.toBe('saved');
    await expect(fonds.load('spm')).resolves.toBe(image);

    await fonds.remove('spm');
    await expect(fonds.load('spm')).resolves.toBeUndefined();
  });

  it('refuse ce qui n’est pas une image, et une image trop lourde', async () => {
    const store = memoryStore();
    const fonds = createBackgroundImages(store);
    await expect(fonds.save('trk', new Blob(['texte'], { type: 'text/plain' }))).resolves.toBe(
      'not-an-image',
    );
    const lourde = new Blob([new Uint8Array(MAX_BACKGROUND_BYTES + 1)], { type: 'image/png' });
    await expect(fonds.save('trk', lourde)).resolves.toBe('too-big');
    expect(store.keys()).toEqual([]);
  });

  it('dit d’avance pourquoi une image serait refusée, sans rien garder', () => {
    expect(backgroundRefusal(new Blob(['texte'], { type: 'text/plain' }))).toBe('not-an-image');
    const lourde = new Blob([new Uint8Array(MAX_BACKGROUND_BYTES + 1)], { type: 'image/png' });
    expect(backgroundRefusal(lourde)).toBe('too-big');
    expect(backgroundRefusal(new Blob(['pixels'], { type: 'image/webp' }))).toBeNull();
  });
});
