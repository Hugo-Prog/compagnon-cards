import type { BackgroundImageStore } from '../../application/ports/background-image-store';
import type { CompagnonDatabase } from './database';

/**
 * Adaptateur : réalise le port BackgroundImageStore avec IndexedDB (Dexie). L'image est rangée
 * en octets avec son type, plutôt qu'en Blob : certains navigateurs mobiles rangent mal les Blob.
 */
export class DexieBackgroundImageStore implements BackgroundImageStore {
  private readonly db: CompagnonDatabase;

  constructor(db: CompagnonDatabase) {
    this.db = db;
  }

  async get(key: string): Promise<Blob | undefined> {
    const row = await this.db.backgrounds.get(key);
    return row && new Blob([row.bytes], { type: row.type });
  }

  async put(key: string, image: Blob): Promise<void> {
    const bytes = await image.arrayBuffer();
    await this.db.backgrounds.put({
      key,
      type: image.type,
      bytes,
      updatedAt: new Date().toISOString(),
    });
  }

  async remove(key: string): Promise<void> {
    await this.db.backgrounds.delete(key);
  }
}
