/*
 * L'autorisation du capteur d'inclinaison. Sur iPhone, le navigateur ne donne l'orientation et
 * les mouvements du téléphone qu'après un toucher sur un bouton (`requestPermission`) : on le
 * propose une seule fois, et on retient la réponse sur l'appareil (`localStorage`, comme
 * l'apparence). Ailleurs, rien à demander.
 */

const KEY = 'compagnon-cards.inclinaison';
const SCHEMA_VERSION = 1;

/** Ce qu'on sait de l'autorisation : jamais demandée, accordée ou refusée. */
export type TiltAnswer = 'jamais' | 'accordee' | 'refusee';

type PermissionRequest = () => Promise<PermissionState | 'granted' | 'denied'>;

/** La fonction de demande d'un capteur (`DeviceOrientationEvent`, `DeviceMotionEvent`). */
function requestOf(name: 'DeviceOrientationEvent' | 'DeviceMotionEvent'): PermissionRequest | null {
  const api = (globalThis as unknown as Record<string, unknown>)[name] as
    { requestPermission?: unknown } | undefined;
  return typeof api?.requestPermission === 'function'
    ? (api.requestPermission.bind(api) as PermissionRequest)
    : null;
}

/** Vrai si le navigateur demande l'autorisation avant de donner l'inclinaison (iPhone). */
export function tiltNeedsPermission(): boolean {
  return requestOf('DeviceOrientationEvent') !== null;
}

/** Vrai si le navigateur sait donner l'inclinaison du téléphone. */
export function tiltSupported(): boolean {
  return 'DeviceOrientationEvent' in globalThis;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Relit la réponse gardée ; une valeur absente ou abîmée vaut « jamais demandée ». */
export function parseTiltAnswer(raw: string | null): TiltAnswer {
  if (raw === null) return 'jamais';
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; reponse?: unknown };
    if (value.schemaVersion !== SCHEMA_VERSION) return 'jamais';
    return value.reponse === 'accordee' || value.reponse === 'refusee' ? value.reponse : 'jamais';
  } catch {
    return 'jamais';
  }
}

/** La réponse gardée sur l'appareil. */
export function storedTiltAnswer(): TiltAnswer {
  return parseTiltAnswer(storage()?.getItem(KEY) ?? null);
}

function storeTiltAnswer(answer: Exclude<TiltAnswer, 'jamais'>): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, reponse: answer }));
  } catch {
    // Stockage plein ou refusé : le bouton reviendra à la prochaine visite.
  }
}

/**
 * Demande l'inclinaison et les mouvements du téléphone (à appeler pendant un toucher), puis
 * retient la réponse. Vrai si elle est accordée ; sans demande à faire, toujours vrai.
 *
 * `silent` : la redemande automatique d'une autorisation déjà accordée. Si le navigateur la
 * rejette (pas d'activation de la page à ce moment-là), ce n'est pas un refus de la personne :
 * rien n'est retenu, et on réessaiera à la prochaine visite.
 */
export async function requestTilt({ silent = false }: { silent?: boolean } = {}): Promise<boolean> {
  const orientation = requestOf('DeviceOrientationEvent');
  if (!orientation) return true;
  const motion = requestOf('DeviceMotionEvent');
  try {
    const [answer] = await Promise.all([orientation(), motion?.()]);
    const granted = answer === 'granted';
    storeTiltAnswer(granted ? 'accordee' : 'refusee');
    return granted;
  } catch {
    if (!silent) storeTiltAnswer('refusee');
    return false;
  }
}
