import { describe, expect, it } from 'vitest';
import { virtualScheduler } from '../../test/virtual-scheduler';
import {
  RequestQueue,
  SCRYFALL_MIN_INTERVAL_MS,
  SCRYFALL_SEARCH_INTERVAL_MS,
} from './request-queue';

/** File sur une horloge virtuelle, et l'instant de départ de chaque tâche nommée. */
function timedQueue() {
  const scheduler = virtualScheduler(1_000);
  const queue = new RequestQueue(100, scheduler);
  const departs: Record<string, number> = {};
  const tache = (nom: string) => () => {
    departs[nom] = scheduler.now();
    return Promise.resolve(nom);
  };
  return { scheduler, queue, departs, tache };
}

describe('RequestQueue', () => {
  it('limite le débit à 10 requêtes par seconde, et à 2 pour la recherche de cartes', () => {
    expect(SCRYFALL_MIN_INTERVAL_MS).toBeGreaterThanOrEqual(100);
    expect(SCRYFALL_SEARCH_INTERVAL_MS).toBeGreaterThanOrEqual(500);
  });

  it('espace les recherches d’au moins 500 ms, jamais plus de 2 par seconde', async () => {
    const scheduler = virtualScheduler(1_000);
    const queue = new RequestQueue(100, scheduler);
    const departs: number[] = [];

    await Promise.all(
      Array.from({ length: 12 }, () =>
        queue.enqueue(() => {
          departs.push(scheduler.now());
          return Promise.resolve();
        }, SCRYFALL_SEARCH_INTERVAL_MS),
      ),
    );

    const ecarts = departs.slice(1).map((t, i) => t - (departs[i] ?? 0));
    expect(Math.min(...ecarts)).toBeGreaterThanOrEqual(500);
    for (const debut of departs) {
      const dansLaFenetre = departs.filter((t) => t >= debut && t < debut + 1_000);
      expect(dansLaFenetre.length).toBeLessThanOrEqual(2);
    }
  });

  it('garde 500 ms entre deux recherches même si une autre requête passe entre elles', async () => {
    const { queue, departs, tache } = timedQueue();

    await Promise.all([
      queue.enqueue(tache('recherche 1'), 500),
      queue.enqueue(tache('extensions')),
      queue.enqueue(tache('recherche 2'), 500),
      queue.enqueue(tache('symboles')),
    ]);

    expect(departs).toEqual({
      'recherche 1': 1_000,
      extensions: 1_100,
      'recherche 2': 1_600,
      symboles: 1_700,
    });
  });

  it('suspendue, ne laisse partir aucune tâche avant la fin de la pause', async () => {
    const { queue, departs, tache } = timedQueue();
    await queue.enqueue(tache('avant'));

    queue.pause(30_000);
    await Promise.all([queue.enqueue(tache('a')), queue.enqueue(tache('b'), 500)]);

    expect(departs).toEqual({ avant: 1_000, a: 31_000, b: 31_500 });
  });

  it('une pause demandée par une tâche retient les tâches déjà en file', async () => {
    const { queue, departs, tache } = timedQueue();

    await Promise.all([
      queue.enqueue(() => {
        queue.pause(40_000);
        return Promise.resolve();
      }),
      queue.enqueue(tache('suivante')),
    ]);

    expect(departs.suivante).toBe(41_000);
  });

  it('une pause plus courte ne raccourcit pas une pause en cours', async () => {
    const { queue, departs, tache } = timedQueue();

    queue.pause(60_000);
    queue.pause(30_000);
    await queue.enqueue(tache('a'));

    expect(departs.a).toBe(61_000);
  });

  it('une pause demandée pendant l’attente d’une tâche la retient aussi', async () => {
    let time = 0;
    let pendant: (() => void) | undefined;
    const queue = new RequestQueue(100, {
      now: () => time,
      sleep(ms) {
        // La pause arrive pendant que la tâche attend son tour.
        pendant?.();
        pendant = undefined;
        time += ms;
        return Promise.resolve();
      },
    });
    await queue.enqueue(() => Promise.resolve());
    pendant = () => {
      queue.pause(5_000);
    };

    let depart = -1;
    await queue.enqueue(() => {
      depart = time;
      return Promise.resolve();
    });

    expect(depart).toBe(5_000);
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
