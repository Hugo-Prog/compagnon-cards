import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BAR_DELAY_MS,
  createLoadingDisplay,
  DONE_SHOWN_MS,
  FADE_MS,
  MIN_SHOWN_MS,
  WINDOW_DELAY_MS,
  type LoadingInput,
} from './loading-display';

/*
 * Les délais de la barre de chargement, avec une horloge simulée : rien n'attend pour de vrai.
 * Les seuils sont ceux de la maquette v21 (planche A) : 0,4 s, 1 s, 0,5 s, puis 0,9 s et 0,4 s.
 */

const VIDE: LoadingInput = {
  key: 'tst',
  loading: true,
  downloading: false,
  hasCards: false,
  finished: false,
};
const TELECHARGE: LoadingInput = { ...VIDE, downloading: true };
const PREMIERES_CARTES: LoadingInput = { ...TELECHARGE, hasCards: true };
const FINI: LoadingInput = {
  key: 'tst',
  loading: false,
  downloading: false,
  hasCards: true,
  finished: true,
};
const ARRETE: LoadingInput = { ...FINI, finished: false };

const attendre = (ms: number) => {
  vi.advanceTimersByTime(ms);
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createLoadingDisplay : les seuils', () => {
  it('constantes de la maquette', () => {
    expect([BAR_DELAY_MS, WINDOW_DELAY_MS, MIN_SHOWN_MS, DONE_SHOWN_MS, FADE_MS]).toEqual([
      400, 1000, 500, 900, 400,
    ]);
  });

  it('avant 0,4 s : le texte seul ; à 0,4 s : la barre ; à 1 s, écran vide : la fenêtre', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    expect(minuterie.get()).toEqual({ bar: 'text', window: false });
    attendre(399);
    expect(minuterie.get()).toEqual({ bar: 'text', window: false });
    attendre(1);
    expect(minuterie.get()).toEqual({ bar: 'running', window: false });
    attendre(599);
    expect(minuterie.get().window).toBe(false);
    attendre(1);
    expect(minuterie.get()).toEqual({ bar: 'running', window: true });
  });

  it('bon réseau : les premières cartes avant 1 s, la fenêtre ne s’ouvre jamais', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    attendre(700);
    minuterie.update(PREMIERES_CARTES);
    attendre(10_000);
    expect(minuterie.get()).toEqual({ bar: 'running', window: false });
  });

  it('cartes sur l’appareil : lues avant 0,4 s, aucune barre, aucune place gardée', () => {
    const minuterie = createLoadingDisplay();
    const vus: string[] = [];
    minuterie.subscribe(() => vus.push(minuterie.get().bar));
    minuterie.update(VIDE);
    attendre(30);
    minuterie.update(FINI);
    attendre(10_000);
    expect(minuterie.get()).toEqual({ bar: 'none', window: false });
    // Ni barre, ni fenêtre n'ont paru entre-temps.
    expect(vus).toEqual(['text', 'none']);
  });

  it('une lecture de l’appareil qui traîne : la barre s’en va sans « Toutes les cartes sont là »', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(VIDE);
    attendre(600);
    expect(minuterie.get().bar).toBe('running');
    minuterie.update(FINI);
    expect(minuterie.get()).toEqual({ bar: 'none', window: false });
  });

  it('téléchargement fini avant 0,4 s : rien ne clignote', () => {
    const minuterie = createLoadingDisplay();
    const vus: string[] = [];
    minuterie.subscribe(() => vus.push(minuterie.get().bar));
    minuterie.update(TELECHARGE);
    attendre(200);
    minuterie.update(FINI);
    attendre(10_000);
    expect(vus).toEqual(['text', 'none']);
  });

  it('fini avant 0,4 s avec des cartes déjà dessous : la place reste, la grille ne remonte pas', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(PREMIERES_CARTES);
    attendre(200);
    minuterie.update(FINI);
    expect(minuterie.get()).toEqual({ bar: 'gone', window: false });
  });
});

describe('createLoadingDisplay : la fenêtre', () => {
  const ouverte = () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    attendre(WINDOW_DELAY_MS);
    expect(minuterie.get().window).toBe(true);
    return minuterie;
  };

  it('reste ouverte quand les premières cartes arrivent : c’est à la personne de la fermer', () => {
    const minuterie = ouverte();
    minuterie.update(PREMIERES_CARTES);
    attendre(5000);
    expect(minuterie.get()).toEqual({ bar: 'running', window: true });
  });

  it('fermée à la main : la barre fine prend le relais, la fenêtre ne revient pas', () => {
    const minuterie = ouverte();
    minuterie.update(PREMIERES_CARTES);
    minuterie.dismiss();
    expect(minuterie.get()).toEqual({ bar: 'running', window: false });
    attendre(30_000);
    expect(minuterie.get()).toEqual({ bar: 'running', window: false });
  });

  it('fermée avant 1 s par un départ de l’écran : aucune minuterie ne reste', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    attendre(500);
    minuterie.dispose();
    attendre(10_000);
    expect(minuterie.get().window).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('à la fin, elle se ferme seule ; puis la barre pleine 0,9 s, le fondu 0,4 s, la place reste', () => {
    const minuterie = ouverte();
    minuterie.update(PREMIERES_CARTES);
    attendre(3000);
    minuterie.update(FINI);
    expect(minuterie.get().bar).toBe('done');
    attendre(0);
    expect(minuterie.get()).toEqual({ bar: 'done', window: false });
    attendre(DONE_SHOWN_MS - 1);
    expect(minuterie.get().bar).toBe('done');
    attendre(1);
    expect(minuterie.get().bar).toBe('fading');
    attendre(FADE_MS);
    expect(minuterie.get()).toEqual({ bar: 'gone', window: false });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('durée minimale : ouverte depuis 0,1 s quand tout finit, elle reste 0,5 s en tout', () => {
    // L'horloge de la minuterie est celle des minuteries simulées.
    const minuterie = createLoadingDisplay(() => Date.now());
    minuterie.update(TELECHARGE);
    attendre(WINDOW_DELAY_MS);
    attendre(100);
    minuterie.update(FINI);
    expect(minuterie.get()).toEqual({ bar: 'done', window: true });
    attendre(MIN_SHOWN_MS - 100 - 1);
    expect(minuterie.get().window).toBe(true);
    attendre(1);
    expect(minuterie.get().window).toBe(false);
    // La barre pleine garde ses 0,9 s après la fermeture.
    attendre(DONE_SHOWN_MS - 1);
    expect(minuterie.get().bar).toBe('done');
    attendre(1 + FADE_MS);
    expect(minuterie.get().bar).toBe('gone');
  });

  it('arrêt en route : la fenêtre se ferme, la barre laisse la main au message d’arrêt', () => {
    const minuterie = ouverte();
    attendre(MIN_SHOWN_MS);
    minuterie.update({ ...ARRETE, hasCards: false });
    expect(minuterie.get()).toEqual({ bar: 'none', window: false });
  });

  it('arrêt en route juste après l’ouverture : la durée minimale vaut aussi', () => {
    const minuterie = createLoadingDisplay(() => Date.now());
    minuterie.update(TELECHARGE);
    attendre(WINDOW_DELAY_MS + 100);
    minuterie.update(ARRETE);
    expect(minuterie.get()).toEqual({ bar: 'none', window: true });
    attendre(MIN_SHOWN_MS - 100);
    expect(minuterie.get().window).toBe(false);
  });
});

describe('createLoadingDisplay : nouvel essai, autre extension', () => {
  it('un nouvel essai après un arrêt repart de zéro, sans fenêtre si des cartes sont là', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    attendre(600);
    minuterie.update(PREMIERES_CARTES);
    minuterie.update(ARRETE);
    expect(minuterie.get().bar).toBe('none');
    minuterie.update(PREMIERES_CARTES);
    expect(minuterie.get()).toEqual({ bar: 'text', window: false });
    attendre(5000);
    expect(minuterie.get()).toEqual({ bar: 'running', window: false });
  });

  it('une autre extension : la fenêtre de la première ne suit pas', () => {
    const minuterie = createLoadingDisplay();
    minuterie.update(TELECHARGE);
    attendre(WINDOW_DELAY_MS);
    expect(minuterie.get().window).toBe(true);
    minuterie.update({ ...FINI, key: 'autre' });
    expect(minuterie.get()).toEqual({ bar: 'none', window: false });
    minuterie.update({ ...TELECHARGE, key: 'troisieme' });
    expect(minuterie.get()).toEqual({ bar: 'text', window: false });
    attendre(WINDOW_DELAY_MS);
    expect(minuterie.get()).toEqual({ bar: 'running', window: true });
  });

  it('prévient ses abonnés à chaque changement, et plus après le désabonnement', () => {
    const minuterie = createLoadingDisplay();
    const appels = vi.fn();
    const fin = minuterie.subscribe(appels);
    minuterie.update(TELECHARGE);
    attendre(BAR_DELAY_MS);
    expect(appels).toHaveBeenCalledTimes(2);
    fin();
    attendre(WINDOW_DELAY_MS);
    expect(appels).toHaveBeenCalledTimes(2);
  });
});
