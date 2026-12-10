import { describe, expect, it } from 'vitest';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { RequestQueue, SCRYFALL_MIN_INTERVAL_MS } from './request-queue';

describe('RequestQueue', () => {
  it('limite le débit à 10 requêtes par seconde', () => {
    expect(SCRYFALL_MIN_INTERVAL_MS).toBeGreaterThanOrEqual(100);
  });

  it('espace les départs d’au moins 100 ms, jamais plus de 10 par seconde', async () => {
    const scheduler = virtualScheduler(1_000);
    const queue = new RequestQueue(100, scheduler);
    const departs: number[] = [];

    await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        queue.enqueue(() => {
          departs.push(scheduler.now());
          return Promise.resolve(i);
        }),
      ),
    );

    expect(departs).toHaveLength(25);
    const ecarts = departs.slice(1).map((t, i) => t - (departs[i] ?? 0));
    expect(Math.min(...ecarts)).toBeGreaterThanOrEqual(100);
    // Sur n'importe quelle fenêtre d'une seconde, au plus 10 départs.
    for (const debut of departs) {
      const dansLaFenetre = departs.filter((t) => t >= debut && t < debut + 1_000);
      expect(dansLaFenetre.length).toBeLessThanOrEqual(10);
    }
  });

  it('exécute les tâches une par une, dans l’ordre', async () => {
    const queue = new RequestQueue(100, virtualScheduler());
    const journal: string[] = [];
    const tache = (nom: string) => async () => {
      journal.push(`début ${nom}`);
      await Promise.resolve();
      journal.push(`fin ${nom}`);
      return nom;
    };

    const resultats = await Promise.all([queue.enqueue(tache('a')), queue.enqueue(tache('b'))]);

    expect(resultats).toEqual(['a', 'b']);
    expect(journal).toEqual(['début a', 'fin a', 'début b', 'fin b']);
  });

  it('n’attend pas si le dernier départ est assez ancien', async () => {
    const scheduler = virtualScheduler();
    const queue = new RequestQueue(100, scheduler);
    await queue.enqueue(() => Promise.resolve());
    await scheduler.sleep(500);
    scheduler.sleeps.length = 0;

    await queue.enqueue(() => Promise.resolve());
    expect(scheduler.sleeps).toEqual([]);
  });

  it('continue après une tâche en échec', async () => {
    const queue = new RequestQueue(100, virtualScheduler());
    const echec = queue.enqueue(() => Promise.reject(new Error('boum')));
    const suivante = queue.enqueue(() => Promise.resolve('ok'));

    await expect(echec).rejects.toThrow('boum');
    await expect(suivante).resolves.toBe('ok');
  });

  it('utilise par défaut la vraie horloge', async () => {
    const queue = new RequestQueue(1);
    await expect(queue.enqueue(() => Promise.resolve(1))).resolves.toBe(1);
    await expect(queue.enqueue(() => Promise.resolve(2))).resolves.toBe(2);
  });
});
