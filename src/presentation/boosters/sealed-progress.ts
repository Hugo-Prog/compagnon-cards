/*
 * Le fil d'Ariane de l'ouverture d'un scellé, sous le titre « Booster n sur 6 » : un segment par
 * booster, dans l'ordre d'ouverture (pas dans celui du carrousel). Les boosters déjà ouverts
 * sont pleins, celui en cours est mis en évidence, les autres attendent.
 */

/** L'état d'un segment du fil d'Ariane. */
export type ProgressStep = 'ouvert' | 'en-cours' | 'a-ouvrir';

/** L'état du segment `index` (à partir de 0), quand `openedBefore` boosters ont déjà été ouverts. */
export function progressStep(index: number, openedBefore: number, count: number): ProgressStep {
  if (index < openedBefore) return 'ouvert';
  if (index === openedBefore && openedBefore < count) return 'en-cours';
  return 'a-ouvrir';
}

/** « 1er », « 2e », « 3e »… */
function ordinal(n: number): string {
  return n === 1 ? '1er' : `${String(n)}e`;
}

/**
 * Le fil d'Ariane lu par les lecteurs d'écran : « Aucun booster ouvert sur 6, le 1er en cours »,
 * « 1 booster ouvert sur 6, le 2e en cours », « 2 boosters ouverts sur 6, le 3e en cours »…
 */
export function progressLabel(openedBefore: number, count: number): string {
  let done: string;
  if (openedBefore <= 0) done = 'Aucun booster ouvert';
  else if (openedBefore === 1) done = '1 booster ouvert';
  else done = `${String(openedBefore)} boosters ouverts`;
  const total = `${done} sur ${String(count)}`;
  return openedBefore < count ? `${total}, le ${ordinal(openedBefore + 1)} en cours` : total;
}
