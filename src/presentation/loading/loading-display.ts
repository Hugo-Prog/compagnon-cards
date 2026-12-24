/**
 * Les délais de la barre de chargement (maquette v21, planche A, et décision de Hugo du
 * 24 décembre 2026 : la fenêtre au centre, puis la barre fine).
 *
 * - 0,4 s : la barre apparaît, si le chargement dure encore. Avant, seul le texte
 *   « Chargement des cartes… » est là, comme toujours : une extension lue sur l'appareil
 *   n'a jamais de barre.
 * - 1 s : la fenêtre au centre s'ouvre, si l'écran est encore vide. Sur un bon réseau, la
 *   première page arrive avant : pas de fenêtre, rien ne clignote.
 * - 0,5 s : durée minimale d'affichage de la fenêtre, une fois montrée.
 * - 3 s : « Le savais-tu ? » sur les écrans où l'attente bloque (scellé, decks proposés).
 * - 7 s : une phrase de « Le savais-tu ? » reste à l'écran ce temps-là.
 * - 0,9 s puis 0,4 s : à la fin, la barre pleine reste, puis s'efface. Sa place reste.
 */
export const BAR_DELAY_MS = 400;
export const WINDOW_DELAY_MS = 1000;
export const MIN_SHOWN_MS = 500;
export const TIP_DELAY_MS = 3000;
export const TIP_PERIOD_MS = 7000;
export const DONE_SHOWN_MS = 900;
export const FADE_MS = 400;

/** Ce que l'écran sait du chargement, à chaque rendu. */
export interface LoadingInput {
  /** Change quand on passe à une autre extension : tout repart de zéro. */
  key: string;
  /** Un premier chargement est en cours : pas encore de liste complète à l'écran. */
  loading: boolean;
  /** Des requêtes partent pour lui (sinon, c'est une simple lecture de l'appareil). */
  downloading: boolean;
  /** Des cartes sont déjà à l'écran. */
  hasCards: boolean;
  /** Le chargement a réussi : la liste est complète. */
  finished: boolean;
}

/**
 * Ce que l'écran montre.
 * - `bar` : la barre fine sous les onglets. « none » : rien, pas même sa place ; « text » : le
 *   texte seul, avant 0,4 s ; « running » : la barre ; « done » : pleine, à la fin ; « fading » :
 *   elle s'efface ; « gone » : effacée, sa place reste pour que la grille ne bouge pas.
 * - `window` : la fenêtre au centre est ouverte.
 */
export interface LoadingDisplay {
  bar: 'none' | 'text' | 'running' | 'done' | 'fading' | 'gone';
  window: boolean;
}

const IDLE: LoadingDisplay = { bar: 'none', window: false };

type Timer = ReturnType<typeof setTimeout>;

/**
 * La minuterie d'un chargement : elle reçoit l'état du chargement (`update`) et dit, à chaque
 * instant, ce que l'écran montre (`get`). Elle vit hors de React, pour que ses délais se
 * testent avec une horloge simulée ; un écran la suit avec `useLoadingDisplay`.
 */
export function createLoadingDisplay(now: () => number = Date.now) {
  let display: LoadingDisplay = IDLE;
  let input: LoadingInput | undefined;
  /** Un téléchargement a tourné pendant ce chargement : la barre a quelque chose à finir. */
  let saw = false;
  /** Des cartes ont été montrées pendant ce chargement, sous la place de la barre. */
  let cardsShown = false;
  /** La fenêtre a été fermée à la main : elle ne revient pas pour ce chargement. */
  let dismissed = false;
  let windowShownAt = 0;
  const timers = new Set<Timer>();
  const listeners = new Set<() => void>();

  const set = (next: Partial<LoadingDisplay>) => {
    const merged = { ...display, ...next };
    if (merged.bar === display.bar && merged.window === display.window) return;
    display = merged;
    for (const listener of listeners) listener();
  };
  const later = (delay: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, delay);
    timers.add(timer);
  };
  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };

  const start = () => {
    clearTimers();
    saw = false;
    cardsShown = false;
    dismissed = false;
    set({ bar: 'text', window: false });
    later(BAR_DELAY_MS, () => {
      set({ bar: 'running' });
    });
    later(WINDOW_DELAY_MS, () => {
      // L'écran est encore vide : la fenêtre a toute la place. Des cartes sont là : elle les
      // cacherait, la barre fine suffit.
      if (!input?.loading || input.hasCards || dismissed) return;
      windowShownAt = now();
      set({ window: true });
    });
  };

  const end = (finished: boolean) => {
    const barShown = display.bar === 'running';
    clearTimers();
    // La fenêtre ne disparaît pas dans un éclair : elle reste sa durée minimale.
    const wait = display.window ? Math.max(0, windowShownAt + MIN_SHOWN_MS - now()) : 0;
    const close = () => {
      set({ window: false });
    };
    if (!finished || !saw) {
      // Arrêt en route (l'écran montre alors la barre figée et son message), ou simple lecture
      // de l'appareil : rien à finir, aucune place à garder.
      set({ bar: 'none' });
      if (wait > 0) later(wait, close);
      else close();
      return;
    }
    if (!barShown) {
      // Fini avant 0,4 s : aucune barre n'a été montrée, aucune ne paraît pour s'effacer. Sa
      // place reste si des cartes étaient déjà dessous : elles ne remontent pas sous le doigt.
      set({ bar: cardsShown ? 'gone' : 'none' });
      close();
      return;
    }
    // La barre pleine reste, puis s'efface ; sa place reste.
    set({ bar: 'done' });
    later(wait, close);
    later(wait + DONE_SHOWN_MS, () => {
      set({ bar: 'fading' });
    });
    later(wait + DONE_SHOWN_MS + FADE_MS, () => {
      set({ bar: 'gone' });
    });
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  /** À appeler à chaque changement de l'état du chargement. */
  const update = (next: LoadingInput): void => {
    const previous = input;
    input = next;
    if (previous?.key !== next.key) {
      // Une autre extension (ou le premier appel) : tout repart de zéro.
      clearTimers();
      if (next.loading) start();
      else set(IDLE);
    } else if (next.loading && !previous.loading) {
      start();
    } else if (!next.loading && previous.loading) {
      end(next.finished);
    }
    if (next.loading && next.downloading) saw = true;
    if (next.loading && next.hasCards) cardsShown = true;
  };

  /** La fenêtre est fermée à la main (croix, clic en dehors, Échap) : la barre fine suit. */
  const dismiss = (): void => {
    dismissed = true;
    set({ window: false });
  };

  /**
   * L'écran est quitté : plus aucune minuterie. Si l'écran revient (en développement, React
   * monte chaque écran deux fois), le prochain `update` repart d'un chargement neuf.
   */
  const dispose = (): void => {
    clearTimers();
    input = undefined;
  };

  return { get: (): LoadingDisplay => display, subscribe, update, dismiss, dispose };
}

export type LoadingDisplayController = ReturnType<typeof createLoadingDisplay>;
