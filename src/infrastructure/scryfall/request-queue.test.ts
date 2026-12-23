import { describe, expect, it, vi } from 'vitest';
import { virtualScheduler } from '../../test/virtual-scheduler';
import {
  MAX_PAUSE_MS,
  QueuePausedError,
  RequestQueue,
  SCRYFALL_MIN_INTERVAL_MS,
  SCRYFALL_SEARCH_INTERVAL_MS,
  type PauseStore,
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

  it('espace les recherches d’au moins 600 ms, jamais plus de 2 par seconde', async () => {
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

  it('une horloge qui n’avance plus ne bloque pas la file : chaque attente dure l’écart, pas plus', async () => {
    const attentes: number[] = [];
    const scheduler = {
      now: () => 5_000,
      sleep: (ms: number) => {
        attentes.push(ms);
        return Promise.resolve();
      },
    };
    const queue = new RequestQueue(100, scheduler);

    const resultats = await Promise.all([
      queue.enqueue(() => Promise.resolve('a'), 600),
      queue.enqueue(() => Promise.resolve('b'), 600),
      queue.enqueue(() => Promise.resolve('c'), 600),
    ]);

    expect(resultats).toEqual(['a', 'b', 'c']);
    expect(attentes).toEqual([600, 600]);
  });

  it('une horloge qui recule d’une heure ne retient pas la requête suivante une heure', async () => {
    const attentes: number[] = [];
    let maintenant = 10_000_000;
    const scheduler = {
      now: () => maintenant,
      sleep: (ms: number) => {
        attentes.push(ms);
        maintenant += ms;
        return Promise.resolve();
      },
    };
    const queue = new RequestQueue(100, scheduler);

    await queue.enqueue(() => Promise.resolve('a'), 600);
    maintenant -= 3_600_000;
    await queue.enqueue(() => Promise.resolve('b'), 600);

    expect(attentes).toEqual([600]);
  });

  it('garde l’écart demandé entre deux recherches même si une autre requête passe entre elles', async () => {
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

  describe('suspendue', () => {
    /** Résultat d'une promesse : sa valeur, ou l'erreur qui l'a fait échouer. */
    const issue = (promise: Promise<unknown>) => promise.catch((error: unknown) => error);

    it('refuse aussitôt toute nouvelle tâche, sans attendre ni la lancer', async () => {
      const { scheduler, queue, departs, tache } = timedQueue();
      await queue.enqueue(tache('avant'));

      queue.pause(30_000);
      const refus = await issue(queue.enqueue(tache('pendant')));

      expect(refus).toBeInstanceOf(QueuePausedError);
      expect(refus).toMatchObject({ remainingMs: 30_000 });
      // Ni départ ni attente : le temps n'a pas avancé.
      expect(departs).toEqual({ avant: 1_000 });
      expect(scheduler.now()).toBe(1_000);
      expect(queue.pauseRemainingMs()).toBe(30_000);
    });

    it('laisse repartir les tâches une fois la pause finie', async () => {
      const { scheduler, queue, departs, tache } = timedQueue();

      queue.pause(30_000);
      await scheduler.sleep(29_999);
      await expect(queue.enqueue(tache('trop tôt'))).rejects.toMatchObject({ remainingMs: 1 });
      await scheduler.sleep(1);
      await queue.enqueue(tache('après'));

      expect(departs).toEqual({ après: 31_000 });
      expect(queue.pauseRemainingMs()).toBe(0);
    });

    it('une pause demandée par une tâche fait refuser celles qui attendaient déjà', async () => {
      const { scheduler, queue, departs, tache } = timedQueue();

      const [premiere, ...suivantes] = await Promise.all([
        issue(
          queue.enqueue(() => {
            queue.pause(40_000);
            return Promise.resolve('partie');
          }),
        ),
        issue(queue.enqueue(tache('a'))),
        issue(queue.enqueue(tache('b'), 500)),
      ]);

      expect(premiere).toBe('partie');
      expect(suivantes.every((refus) => refus instanceof QueuePausedError)).toBe(true);
      expect(departs).toEqual({});
      // Aucune attente pour rien : les refus sont immédiats.
      expect(scheduler.now()).toBe(1_000);
    });

    it('une pause demandée pendant l’attente d’une tâche la fait refuser aussi', async () => {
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

      const tache = vi.fn(() => Promise.resolve());
      await expect(queue.enqueue(tache)).rejects.toBeInstanceOf(QueuePausedError);

      expect(tache).not.toHaveBeenCalled();
    });

    it('une pause plus courte ne raccourcit pas une pause en cours', () => {
      const { queue } = timedQueue();

      queue.pause(60_000);
      queue.pause(30_000);

      expect(queue.pauseRemainingMs()).toBe(60_000);
    });

    it('ne dépasse jamais 10 minutes, même pour un délai aberrant', () => {
      const { queue } = timedQueue();

      queue.pause(Number.MAX_SAFE_INTEGER);
      expect(queue.pauseRemainingMs()).toBe(MAX_PAUSE_MS);

      queue.pause(-5_000);
      expect(queue.pauseRemainingMs()).toBe(MAX_PAUSE_MS);
      expect(MAX_PAUSE_MS).toBe(600_000);
    });

    it('après une tâche refusée, la file continue une fois la pause finie', async () => {
      const { scheduler, queue, departs, tache } = timedQueue();
      queue.pause(1_000);
      await issue(queue.enqueue(tache('refusée')));

      await scheduler.sleep(1_000);
      await Promise.all([queue.enqueue(tache('a')), queue.enqueue(tache('b'))]);

      expect(departs).toEqual({ a: 2_000, b: 2_100 });
    });
  });

  describe('pause gardée hors de la page', () => {
    /** Mémoire de pause fictive, comme `localStorage` : partagée entre plusieurs files. */
    function memoire(initial: number | null = null) {
      let until = initial;
      const store: PauseStore = {
        read: () => until,
        write(value) {
          until = value;
        },
      };
      return { store, valeur: () => until };
    }

    it('enregistre la fin de la pause', () => {
      const { store, valeur } = memoire();
      const queue = new RequestQueue(100, virtualScheduler(1_000), store);

      queue.pause(60_000);

      expect(valeur()).toBe(61_000);
    });

    it('après un rechargement de la page, la nouvelle file reste suspendue', async () => {
      const { store } = memoire();
      const scheduler = virtualScheduler(1_000);
      new RequestQueue(100, scheduler, store).pause(60_000);
      await scheduler.sleep(8_000);

      // Nouvelle page : nouvelle file, même mémoire.
      const rechargee = new RequestQueue(100, scheduler, store);
      const tache = vi.fn(() => Promise.resolve());

      await expect(rechargee.enqueue(tache)).rejects.toMatchObject({ remainingMs: 52_000 });
      expect(tache).not.toHaveBeenCalled();
    });

    it('une pause demandée dans un autre onglet fait refuser les tâches de celui-ci', async () => {
      const { store } = memoire();
      const scheduler = virtualScheduler(1_000);
      const ici = new RequestQueue(100, scheduler, store);
      const ailleurs = new RequestQueue(100, scheduler, store);
      await ici.enqueue(() => Promise.resolve());

      ailleurs.pause(30_000);

      await expect(ici.enqueue(() => Promise.resolve())).rejects.toBeInstanceOf(QueuePausedError);
      await scheduler.sleep(30_000);
      await expect(ici.enqueue(() => Promise.resolve('ok'))).resolves.toBe('ok');
    });

    it('ignore une fin de pause déjà passée', async () => {
      const { store } = memoire(500);
      const queue = new RequestQueue(100, virtualScheduler(1_000), store);

      expect(queue.pauseRemainingMs()).toBe(0);
      await expect(queue.enqueue(() => Promise.resolve('ok'))).resolves.toBe('ok');
    });

    it('plafonne à 10 minutes une valeur aberrante (horloge changée, donnée abîmée)', () => {
      const { store } = memoire(Date.parse('2040-05-01T00:00:00Z'));
      const queue = new RequestQueue(100, virtualScheduler(1_000), store);

      expect(queue.pauseRemainingMs()).toBe(MAX_PAUSE_MS);
    });

    it('fonctionne quand la mémoire refuse la lecture et l’écriture', async () => {
      const scheduler = virtualScheduler(1_000);
      const queue = new RequestQueue(100, scheduler, {
        read() {
          throw new Error('accès refusé');
        },
        write() {
          throw new Error('quota dépassé');
        },
      });

      await expect(queue.enqueue(() => Promise.resolve('ok'))).resolves.toBe('ok');
      queue.pause(30_000);

      // La pause vaut au moins pour cette page.
      expect(queue.pauseRemainingMs()).toBe(30_000);
    });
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
