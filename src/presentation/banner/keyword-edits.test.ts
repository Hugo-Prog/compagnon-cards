import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import {
  keywordsOfSet,
  loadKeywordEdits,
  MAX_KEYWORD_LENGTH,
  parseKeywordEdits,
  storeKeywordEdits,
  useKeywordEdits,
  useSetKeywords,
} from './keyword-edits';

const KEY = 'compagnon-cards.mots-cles';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mots-clés ajoutés et retirés, gardés sur l’appareil', () => {
  it('relit des changements valides et ignore les abîmés, extension par extension', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      sets: {
        spm: {
          added: [' Mary Jane ', 7, '', 'x'.repeat(MAX_KEYWORD_LENGTH + 1)],
          removed: ['Marvel'],
        },
        hob: { added: 'Bilbo', removed: ['Smaug'] },
        trk: { added: [], removed: [] },
        BAD: { added: ['Mot'], removed: [] },
        fin: null,
      },
    });
    expect(parseKeywordEdits(raw)).toEqual({
      spm: { added: ['Mary Jane'], removed: ['Marvel'] },
      hob: { added: [], removed: ['Smaug'] },
    });
  });

  it('ne garde rien d’une valeur absente, illisible ou d’un autre schéma', () => {
    expect(parseKeywordEdits(null)).toEqual({});
    expect(parseKeywordEdits('{')).toEqual({});
    expect(parseKeywordEdits('null')).toEqual({});
    expect(parseKeywordEdits(JSON.stringify({ schemaVersion: 2, sets: {} }))).toEqual({});
    expect(parseKeywordEdits(JSON.stringify({ schemaVersion: 1, sets: null }))).toEqual({});
  });

  it('garde les changements par extension, et retire l’entrée quand il n’en reste aucun', () => {
    storeKeywordEdits('spm', { added: ['Mary Jane'], removed: [] });
    storeKeywordEdits('hob', { added: [], removed: ['Hobbit'] });
    expect(loadKeywordEdits()).toEqual({
      spm: { added: ['Mary Jane'], removed: [] },
      hob: { added: [], removed: ['Hobbit'] },
    });
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toEqual({
      schemaVersion: 1,
      sets: {
        spm: { added: ['Mary Jane'], removed: [] },
        hob: { added: [], removed: ['Hobbit'] },
      },
    });

    storeKeywordEdits('spm', { added: [], removed: [] });
    expect(loadKeywordEdits()).toEqual({ hob: { added: [], removed: ['Hobbit'] } });
  });

  it('rend le même objet tant que rien ne change (pas de nouvel affichage inutile)', () => {
    storeKeywordEdits('spm', { added: ['Venom'], removed: [] });
    expect(loadKeywordEdits()).toBe(loadKeywordEdits());
  });

  it('garde le changement pour la visite quand le stockage refuse d’écrire', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    storeKeywordEdits('spm', { added: ['Venom'], removed: [] });
    expect(loadKeywordEdits()).toEqual({ spm: { added: ['Venom'], removed: [] } });
    expect(localStorage.getItem(KEY)).toBeNull();

    // Le stockage répond de nouveau : le changement suivant est écrit, avec le précédent.
    vi.restoreAllMocks();
    storeKeywordEdits('hob', { added: ['Bilbo'], removed: [] });
    expect(parseKeywordEdits(localStorage.getItem(KEY))).toEqual({
      spm: { added: ['Venom'], removed: [] },
      hob: { added: ['Bilbo'], removed: [] },
    });
  });
});

describe('mots-clés effectifs d’une extension, pour les écrans', () => {
  const cartes = [
    makeCard({ id: 'a', name: 'Gandalf, Ami', typeLine: 'Legendary Creature — Wizard' }),
    makeCard({ id: 'b', oracleId: 'o-b', name: 'Bâton de Gandalf' }),
  ];

  it('part des mots trouvés, retire les retirés et ajoute les ajoutés', () => {
    expect(keywordsOfSet({}, undefined, 'The Hobbit', cartes, 'tst')).toEqual([
      'Hobbit',
      'Gandalf',
    ]);
    expect(
      keywordsOfSet(
        { tst: { added: ['Smaug'], removed: ['hobbit'] }, spm: { added: ['Venom'], removed: [] } },
        undefined,
        'The Hobbit',
        cartes,
        'tst',
      ),
    ).toEqual(['Gandalf', 'Smaug']);
  });

  it('suit en direct les changements faits ailleurs dans l’appli', () => {
    const { result } = renderHook(() => useSetKeywords(undefined, 'The Hobbit', cartes, 'tst'));
    expect(result.current).toEqual(['Hobbit', 'Gandalf']);

    act(() => {
      storeKeywordEdits('tst', { added: ['Smaug'], removed: ['Gandalf'] });
    });
    expect(result.current).toEqual(['Hobbit', 'Smaug']);

    // Le changement d'une autre extension ne recalcule rien ici.
    const avant = result.current;
    act(() => {
      storeKeywordEdits('spm', { added: ['Venom'], removed: [] });
    });
    expect(result.current).toBe(avant);
  });

  it('suit aussi un changement venu d’un autre onglet du navigateur', () => {
    const { result } = renderHook(() => useKeywordEdits());
    expect(result.current).toEqual({});
    act(() => {
      localStorage.setItem(
        KEY,
        JSON.stringify({ schemaVersion: 1, sets: { hob: { added: ['Bilbo'], removed: [] } } }),
      );
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });
    expect(result.current).toEqual({ hob: { added: ['Bilbo'], removed: [] } });
  });
});
