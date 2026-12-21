import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseTiltAnswer,
  requestTilt,
  storedTiltAnswer,
  tiltNeedsPermission,
} from './tilt-permission';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('autorisation de l’inclinaison', () => {
  it('relit la réponse gardée, et ignore une valeur abîmée', () => {
    expect(parseTiltAnswer(null)).toBe('jamais');
    expect(parseTiltAnswer('{"schemaVersion":1,"reponse":"accordee"}')).toBe('accordee');
    expect(parseTiltAnswer('{"schemaVersion":1,"reponse":"refusee"}')).toBe('refusee');
    expect(parseTiltAnswer('{"schemaVersion":1,"reponse":"peut-etre"}')).toBe('jamais');
    expect(parseTiltAnswer('{"schemaVersion":2,"reponse":"accordee"}')).toBe('jamais');
    expect(parseTiltAnswer('pas du json')).toBe('jamais');
  });

  it('n’a rien à demander hors iPhone', async () => {
    vi.stubGlobal('DeviceOrientationEvent', function DeviceOrientationEvent() {
      return undefined;
    });
    expect(tiltNeedsPermission()).toBe(false);
    await expect(requestTilt()).resolves.toBe(true);
    expect(storedTiltAnswer()).toBe('jamais');
  });

  it('demande l’orientation et les mouvements, puis retient la réponse', async () => {
    const orientation = vi.fn(() => Promise.resolve('granted'));
    const motion = vi.fn(() => Promise.resolve('granted'));
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission: orientation });
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: motion });
    expect(tiltNeedsPermission()).toBe(true);
    await expect(requestTilt()).resolves.toBe(true);
    expect(motion).toHaveBeenCalledOnce();
    expect(storedTiltAnswer()).toBe('accordee');
  });

  it('retient un refus, ou une demande qui échoue', async () => {
    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: () => Promise.resolve('denied'),
    });
    await expect(requestTilt()).resolves.toBe(false);
    expect(storedTiltAnswer()).toBe('refusee');
    localStorage.clear();
    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: () => Promise.reject(new Error('pas pendant un toucher')),
    });
    await expect(requestTilt()).resolves.toBe(false);
    expect(storedTiltAnswer()).toBe('refusee');
  });

  it('ne retient pas l’échec de la redemande automatique comme un refus', async () => {
    localStorage.setItem(
      'compagnon-cards.inclinaison',
      JSON.stringify({ schemaVersion: 1, reponse: 'accordee' }),
    );
    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: () => Promise.reject(new Error('NotAllowedError')),
    });
    await expect(requestTilt({ silent: true })).resolves.toBe(false);
    expect(storedTiltAnswer()).toBe('accordee');
  });
});
