import { Link } from 'react-router';
import type { Card } from '../../domain/cards/card';
import { estimateOfflineBytes, needsRedownload } from '../../domain/offline/offline-set';
import { settingsTabPath } from '../app/paths';
import { useOfflineStore, useServices } from '../app/services';
import { useSetName } from '../app/use-set-name';
import { SetLoadingBlock } from '../loading/SetLoadingBlock';
import { formatBytes, formatShortDate } from '../format';
import { offlineSetOf } from './offline-store';

/** Extension gardée avant le passage aux images WebP : elle ne s'annonce plus complète. */
export const REDOWNLOAD_MESSAGE =
  'Les images gardées pour cette extension sont à retélécharger : Scryfall change le format de ses images. Tant que ce n’est pas fait, elle peut s’afficher sans images hors ligne.';

/** Bloc « Garder hors ligne » de la galerie : estimation, progression, annulation. */
export function KeepOffline({ setCode, cards }: { setCode: string; cards: readonly Card[] }) {
  const { offlineStore } = useServices();
  const setName = useSetName(setCode) ?? setCode.toUpperCase();
  const kept = useOfflineStore((s) => offlineSetOf(s, setCode));
  const download = useOfflineStore((s) => s.downloads[setCode]);
  // Gardée sous d'anciennes adresses d'images : le bouton revient, pour les retélécharger.
  const outdated = kept !== undefined && needsRedownload(kept);

  if (download?.status === 'downloading') {
    const label =
      download.total === 0
        ? 'Préparation du téléchargement…'
        : `Téléchargement : ${String(download.done)} sur ${String(download.total)} images`;
    const images = (
      <label className="offline__progress">
        {label}
        <progress value={download.done} max={download.total || 1} aria-valuetext={label} />
      </label>
    );
    return (
      <div className="offline">
        {/* Une seule barre à la fois. La liste des cartes d'abord, si elle n'est plus à jour sur
            l'appareil : la même barre qu'ailleurs dit où en est ce téléchargement-là, à la
            place de « Préparation du téléchargement… ». Les images viennent ensuite. */}
        {download.total === 0 ? (
          <SetLoadingBlock setCode={setCode} setName={setName} active tip={false} idle={images}>
            <p className="chargement-bloc__note">
              Les images se téléchargeront dès que la liste des cartes sera complète.
            </p>
          </SetLoadingBlock>
        ) : (
          images
        )}
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            offlineStore.getState().cancel(setCode);
          }}
        >
          Annuler
        </button>
      </div>
    );
  }

  if (kept && !outdated && !download) {
    return (
      <div className="offline offline--kept">
        <p>
          ✓ Gardée hors ligne le {formatShortDate(kept.downloadedAt)} ({formatBytes(kept.bytes)}).{' '}
          <Link to={settingsTabPath('hors-ligne')}>Gérer dans les réglages</Link>
        </p>
      </div>
    );
  }

  const resume = download !== undefined;
  return (
    <div className="offline">
      {download?.message && (
        <p role={download.status === 'error' ? 'alert' : 'status'} className="offline__message">
          {download.message}
        </p>
      )}
      {outdated && !resume && (
        <p role="status" className="offline__message">
          {REDOWNLOAD_MESSAGE}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          void offlineStore.getState().keep(setCode);
        }}
      >
        {resume
          ? 'Reprendre le téléchargement'
          : outdated
            ? 'Retélécharger les images'
            : 'Garder hors ligne'}
      </button>
      <p className="offline__hint">
        Environ {formatBytes(estimateOfflineBytes(cards))} : les images des {cards.length} cartes,
        pour consulter l'extension sans réseau.
      </p>
    </div>
  );
}
