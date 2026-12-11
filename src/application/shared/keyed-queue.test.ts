import { describe, expect, it } from 'vitest';
import { createKeyedQueue } from './keyed-queue';

const pause = () => new Promise((resolve) => setTimeout(resolve, 1));

describe('createKeyedQueue', () => {
  it('exécute les tâches d’une même clé l’une après l’autre, dans l’ordre', async () => {
    const enqueue = createKeyedQueue();
    const journal: string[] = [];
    const tache = (nom: string) => async () => {
      journal.push(`début ${nom}`);
      await pause();
      journal.push(`fin ${nom}`);
      return nom;
    };
    const resultats = await Promise.all([enqueue('a', tache('1')), enqueue('a', tache('2'))]);
    expect(resultats).toEqual(['1', '2']);
    expect(journal).toEqual(['début 1', 'fin 1', 'début 2', 'fin 2']);
  });

  it('laisse les clés différentes avancer ensemble', async () => {
    const enqueue = createKeyedQueue();
    const journal: string[] = [];
    const tache = (nom: string) => async () => {
      journal.push(`début ${nom}`);
      await pause();
      journal.push(`fin ${nom}`);
    };
    await Promise.all([enqueue('a', tache('a')), enqueue('b', tache('b'))]);
    expect(journal.slice(0, 2)).toEqual(['début a', 'début b']);
  });

  it('continue après une tâche en échec', async () => {
    const enqueue = createKeyedQueue();
    const echec = enqueue('a', () => Promise.reject(new Error('raté')));
    const suite = enqueue('a', () => Promise.resolve('ok'));
    await expect(echec).rejects.toThrow('raté');
    await expect(suite).resolves.toBe('ok');
  });
});
