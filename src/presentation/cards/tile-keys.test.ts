import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { tileKeys } from './tile-keys';

describe('tileKeys', () => {
  const anglaise = makeCard({ id: 'en-1', collectorNumber: '1' });
  const francaise = makeCard({ id: 'fr-1', collectorNumber: '1', lang: 'fr', englishId: 'en-1' });
  const seule = makeCard({ id: 'fr-9', collectorNumber: '9', lang: 'fr' });

  it('la française garde la clé de sa jumelle anglaise', () => {
    expect(tileKeys([anglaise, seule])).toEqual(['en-1', 'fr-9']);
    expect(tileKeys([francaise, seule])).toEqual(['en-1', 'fr-9']);
  });

  it('deux françaises de la même jumelle ne partagent pas une clé', () => {
    const signe = makeCard({ id: 'fr-1s', collectorNumber: '1†', lang: 'fr', englishId: 'en-1' });
    const cles = tileKeys([francaise, signe]);
    expect(cles).toEqual(['en-1', 'fr-1s']);
    expect(new Set(cles).size).toBe(2);
  });

  it('même une liste incohérente (deux fois la même carte) donne des clés toutes différentes', () => {
    const cles = tileKeys([anglaise, francaise, anglaise, francaise]);
    expect(new Set(cles).size).toBe(4);
  });
});
