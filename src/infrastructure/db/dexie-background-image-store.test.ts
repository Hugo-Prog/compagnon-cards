import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { CompagnonDatabase } from './database';
import { DexieBackgroundImageStore } from './dexie-background-image-store';

describe('DexieBackgroundImageStore', () => {
  it('range une image en octets avec son type, la relit, puis la retire', async () => {
    const db = new CompagnonDatabase('fonds');
    const store = new DexieBackgroundImageStore(db);
    await expect(store.get('spm')).resolves.toBeUndefined();

    await store.put('spm', new Blob(['pixels'], { type: 'image/webp' }));
    const relue = await store.get('spm');
    expect(relue?.type).toBe('image/webp');
    expect(await relue?.text()).toBe('pixels');
    expect((await db.backgrounds.get('spm'))?.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    await store.remove('spm');
    await expect(store.get('spm')).resolves.toBeUndefined();
    await db.delete();
  });
});
