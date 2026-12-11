import { describe, expect, it } from 'vitest';
import type { Pool } from '../../domain/collection/pool';
import { InvalidPoolFileError, readPoolFile, writePoolFile } from './pool-file';

const lot: Pool = {
  schemaVersion: 1,
  id: 'lot-1',
  name: 'Avant-première',
  set: 'spm',
  origin: 'real',
  createdAt: new Date('2026-12-11T10:00:00Z'),
  updatedAt: new Date('2026-12-11T10:00:00Z'),
  cards: [
    { cardId: 'ours', qty: 2 },
    { cardId: 'eclair', qty: 1 },
  ],
};

describe('fichier de lot', () => {
  it('s’écrit puis se relit à l’identique', () => {
    const texte = writePoolFile(lot, new Map([['ours', '12']]));

    expect(JSON.parse(texte)).toMatchObject({
      format: 'compagnon-cards/lot',
      version: 1,
      cards: [
        { cardId: 'ours', qty: 2, collectorNumber: '12' },
        { cardId: 'eclair', qty: 1 },
      ],
    });
    expect(readPoolFile(texte)).toEqual({
      name: 'Avant-première',
      set: 'spm',
      origin: 'real',
      cards: lot.cards,
    });
  });

  it('refuse un fichier qui n’est pas du JSON', () => {
    expect(() => readPoolFile('pas du json')).toThrow(InvalidPoolFileError);
  });

  it('refuse un autre format ou une quantité invalide', () => {
    expect(() => readPoolFile(JSON.stringify({ format: 'autre' }))).toThrow(/illisible/);
    const abime = {
      format: 'compagnon-cards/lot',
      version: 1,
      name: 'x',
      set: 'spm',
      origin: 'real',
      cards: [{ cardId: 'a', qty: 0 }],
    };
    expect(() => readPoolFile(JSON.stringify(abime))).toThrow(InvalidPoolFileError);
  });
});
