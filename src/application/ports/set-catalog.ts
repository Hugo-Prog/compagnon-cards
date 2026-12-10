import type { SetInfo } from '../../domain/sets/set-info';

/** Port : source distante qui fournit la liste complète des extensions. */
export interface SetCatalog {
  fetchAll(): Promise<SetInfo[]>;
}
