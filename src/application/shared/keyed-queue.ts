/**
 * File d'attente par clé : les tâches d'une même clé (un lot, un deck…) s'exécutent l'une
 * après l'autre, dans l'ordre d'appel ; celles de clés différentes ne s'attendent pas.
 * Sans cela, deux modifications rapprochées liraient la même version et la seconde
 * effacerait la première. L'échec d'une tâche n'empêche pas les suivantes.
 */
export function createKeyedQueue() {
  const tails = new Map<string, Promise<unknown>>();
  return function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
    const result = (tails.get(key) ?? Promise.resolve()).then(task, task);
    const tail = result.catch(() => undefined);
    tails.set(key, tail);
    void tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    return result;
  };
}
