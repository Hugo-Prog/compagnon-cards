import { afterEach, describe, expect, it, vi } from 'vitest';
import { virtualScheduler } from '../../test/virtual-scheduler';
import { localStoragePauseStore, SCRYFALL_PAUSE_KEY } from './local-storage-pause-store';
import { RequestQueue } from './request-queue';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('localStoragePauseStore', () => {
  it('ne connaît aucune pause tant que rien n’est enregistré', () => {
    expect(localStoragePauseStore().read()).toBeNull();
  });

  it('garde la fin de la pause dans le localStorage du navigateur', () => {
    localStoragePauseStore().write(1_797_953_000_000);

    expect(localStorage.getItem(SCRYFALL_PAUSE_KEY)).toBe('1797953000000');
    // Un autre onglet, ou la page rechargée, lit la même valeur.
    expect(localStoragePauseStore().read()).toBe(1_797_953_000_000);
  });

  it('ignore une valeur illisible', () => {
    localStorage.setItem(SCRYFALL_PAUSE_KEY, 'bientôt');
    expect(localStoragePauseStore().read()).toBeNull();
  });

  it('sans localStorage, ne garde rien et ne plante pas', () => {
    vi.stubGlobal('localStorage', undefined);
    const store = localStoragePauseStore();

    store.write(5_000);

    expect(store.read()).toBeNull();
  });

  it('un localStorage dont l’accès est refusé ne plante pas non plus', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('accès refusé', 'SecurityError');
    });

    expect(localStoragePauseStore().read()).toBeNull();
  });

  it('branchée sur une file, la pause survit au rechargement de la page', async () => {
    const scheduler = virtualScheduler(1_797_953_000_000);
    new RequestQueue(100, scheduler, localStoragePauseStore()).pause(60_000);

    const rechargee = new RequestQueue(100, scheduler, localStoragePauseStore());

    await expect(rechargee.enqueue(() => Promise.resolve())).rejects.toMatchObject({
      remainingMs: 60_000,
    });
  });
});
