import { describe, expect, it } from 'vitest';
import { createBrowserDeviceStorage } from './browser-device-storage';

describe('createBrowserDeviceStorage', () => {
  it('relaie navigator.storage', async () => {
    const storage = createBrowserDeviceStorage({
      persist: () => Promise.resolve(true),
      persisted: () => Promise.resolve(true),
      estimate: () => Promise.resolve({ usage: 10, quota: 100 }),
    });

    expect(await storage.persist()).toBe(true);
    expect(await storage.isPersisted()).toBe(true);
    expect(await storage.estimate()).toEqual({ usage: 10, quota: 100 });
  });

  it('répond prudemment quand le navigateur ne propose rien', async () => {
    const storage = createBrowserDeviceStorage(undefined);

    expect(await storage.persist()).toBe(false);
    expect(await storage.isPersisted()).toBe(false);
    expect(await storage.estimate()).toBeNull();
  });

  it('ignore une estimation incomplète', async () => {
    const storage = createBrowserDeviceStorage({ estimate: () => Promise.resolve({ usage: 10 }) });

    expect(await storage.estimate()).toBeNull();
  });
});
