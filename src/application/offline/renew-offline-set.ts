import { needsRedownload } from '../../domain/offline/offline-set';
import type { LoadSetCards, LoadSetCardsResult } from '../cards/load-set-cards';
import type { OfflineSetStore } from '../ports/offline-set-store';

/** Rend vrai si le retéléchargement des images de l'extension vient d'être lancé. */
export type RenewOfflineSet = (
  setCode: string,
  loaded: Pick<LoadSetCardsResult, 'source'>,
) => Promise<boolean>;

export interface RenewOfflineSetDependencies {
  offlineSets: OfflineSetStore;
  /**
   * Vrai si un téléchargement peut partir maintenant : appareil connecté, et le joueur n'a
   * pas demandé à économiser ses données.
   */
  canDownload: () => boolean;
  /** Lance le téléchargement des images de l'extension, sans l'attendre. */
  startDownload: (setCode: string) => void;
}

/**
 * Cas d'usage « remettre à jour une extension gardée hors ligne » : quand les cartes d'une
 * extension viennent d'être chargées à jour et qu'elle est gardée sous un ancien format
 * d'images (JPEG, avant la 0.4.0-beta.2), le téléchargement de ses nouvelles images est
 * relancé tout seul. Le joueur a déjà demandé à garder cette extension : sans cela, elle
 * s'afficherait sans images hors ligne dès que ses cartes sont rechargées, sans qu'il ait
 * rien demandé.
 *
 * Une seule tentative automatique par extension et par ouverture de l'appli : si elle est
 * annulée ou échoue, c'est au joueur de la reprendre (« Retélécharger les images »), ou elle
 * repart à la prochaine ouverture. Rien ne part sans réseau.
 */
export function createRenewOfflineSet(deps: RenewOfflineSetDependencies): RenewOfflineSet {
  const attempted = new Set<string>();
  return async (setCode, { source }) => {
    const code = setCode.toLowerCase();
    // Cartes périmées servies faute de réseau : leurs adresses d'images ne sont pas à jour.
    if (attempted.has(code) || source === 'stale-cache' || !deps.canDownload()) return false;
    const kept = (await deps.offlineSets.list()).find((set) => set.set === code);
    // Revérifié après la lecture : deux chargements de la même extension peuvent se croiser.
    if (!kept || !needsRedownload(kept) || attempted.has(code)) return false;
    attempted.add(code);
    // Le code tel que l'écran l'a donné : c'est sous lui qu'il suit le téléchargement.
    deps.startDownload(setCode);
    return true;
  };
}

/**
 * Enveloppe « charger les cartes d'une extension » : après chaque chargement réussi, remet à
 * jour l'extension si elle est gardée hors ligne. Le chargement n'attend pas cette remise à
 * jour, et n'échoue jamais à cause d'elle.
 */
export function withOfflineRenewal(
  loadSetCards: LoadSetCards,
  renew: RenewOfflineSet,
): LoadSetCards {
  // Les options passent telles quelles : sans `onDeviceCards`, l'écran ne recevrait plus les
  // cartes de l'appareil avant la fin du chargement, et sans `onProgress`, plus les pages d'un
  // téléchargement au fil de leur arrivée. La remise à jour, elle, ne suit que le résultat : ni
  // des cartes de l'appareil pas encore confirmées, ni une liste partielle ne lancent un
  // téléchargement d'images.
  return async (setCode, options) => {
    const result = await loadSetCards(setCode, options);
    void renew(setCode, result).catch(() => false);
    return result;
  };
}
