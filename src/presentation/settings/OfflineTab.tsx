import { useRef } from 'react';
import { Link } from 'react-router';
import { needsRedownload } from '../../domain/offline/offline-set';
import { useOfflineStore, useServices, useSetsStore } from '../app/services';
import { formatBytes, formatLongDate } from '../format';

/**
 * Onglet « Hors ligne » : les extensions gardées hors ligne (chacune avec son bouton pour la
 * retirer), la place que le navigateur accorde à l'appli, et la note pour iPhone et iPad.
 */
export function OfflineTab({ nameOf }: { nameOf: (code: string) => string }) {
  const { offlineStore } = useServices();
  const { status, sets, totalBytes, storage, persisted } = useOfflineStore((s) => s);
  const icons = useSetsStore((s) => s.sets);
  const iconOf = (code: string) => icons.find((set) => set.code === code)?.iconSvgUri;
  // Part du plafond utilisée, de 0 à 100 (un plafond nul ou inconnu ne divise rien).
  const used =
    storage && storage.quota > 0
      ? Math.min(100, Math.max(0, (storage.usage / storage.quota) * 100))
      : 0;
  // Retirer une extension fait disparaître sa ligne et son bouton : si le focus s'est perdu avec
  // eux, il revient au titre de la liste.
  const heading = useRef<HTMLHeadingElement>(null);
  const remove = async (code: string) => {
    await offlineStore.getState().remove(code);
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (lost) heading.current?.focus();
  };
  const erasable = persisted
    ? 'Le navigateur s’est engagé à ne pas effacer ces données.'
    : 'Le navigateur peut effacer ces données s’il manque de place.';

  return (
    <>
      <section className="reglages__bloc" aria-labelledby="titre-hors-ligne">
        <div className="reglages__tete">
          <h2 ref={heading} id="titre-hors-ligne" className="reglages__titre" tabIndex={-1}>
            Extensions gardées hors ligne
          </h2>
          {sets.length > 0 && (
            <span className="reglages__total">Place occupée : {formatBytes(totalBytes)}</span>
          )}
        </div>
        {status === 'error' && (
          <p role="alert" className="notice notice--error">
            Impossible de lire les extensions gardées hors ligne.
          </p>
        )}
        {(status === 'idle' || status === 'loading') && sets.length === 0 && (
          <p role="status">Chargement…</p>
        )}
        {status === 'ready' && sets.length === 0 && (
          <p className="reglages__vide">
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 18a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.6 1.5A3.75 3.75 0 0 1 17.5 18" />
              <path d="M12 11v7M9 15.5l3 3 3-3" />
            </svg>
            <span>
              Aucune extension gardée hors ligne. Ouvre une extension et touche « Garder hors ligne
              ».
            </span>
          </p>
        )}
        {sets.length > 0 && (
          <>
            <p className="reglages__note">
              Leurs cartes et leurs images restent consultables sans réseau.
            </p>
            <ul className="hors-ligne__liste">
              {sets.map((entry) => (
                <li key={entry.set} className="hors-ligne__item">
                  <span className="mots__symbole hors-ligne__symbole" aria-hidden="true">
                    {iconOf(entry.set) && (
                      <img src={iconOf(entry.set)} alt="" width={16} height={16} loading="lazy" />
                    )}
                  </span>
                  <span className="hors-ligne__texte">
                    <Link to={`/extensions/${entry.set}`} className="hors-ligne__nom">
                      {nameOf(entry.set)}
                    </Link>
                    <small className="hors-ligne__meta">
                      {needsRedownload(entry)
                        ? // Gardée avant le passage aux images WebP : elle ne s'annonce plus complète.
                          'Images à retélécharger (ouvre l’extension) · '
                        : `${String(entry.imageCount)} images · ${formatBytes(entry.bytes)} · `}
                      <span className="hors-ligne__date">
                        gardée le {formatLongDate(entry.downloadedAt)}
                      </span>
                    </small>
                  </span>
                  <button
                    type="button"
                    className="button-secondary hors-ligne__retirer"
                    aria-label={`Retirer ${nameOf(entry.set)} du hors ligne`}
                    onClick={() => {
                      void remove(entry.set);
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                    </svg>
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
            <p className="reglages__note">
              Pour en garder une autre, ouvre-la et touche « Garder hors ligne ». Retirer libère la
              place ; tes cartes et tes decks restent.
            </p>
          </>
        )}
      </section>

      <section className="reglages__bloc" aria-labelledby="titre-stockage">
        <h2 id="titre-stockage" className="reglages__titre">
          Stockage de l’appareil
        </h2>
        {storage ? (
          <>
            <p className="stockage__chiffres">
              <strong>Données utilisées : {formatBytes(storage.usage)}</strong>
              <span>plafond {formatBytes(storage.quota)}</span>
            </p>
            <div
              className="stockage__barre"
              role="meter"
              aria-label="Part du plafond utilisée"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(used)}
              aria-valuetext={`${formatBytes(storage.usage)} sur ${formatBytes(storage.quota)}`}
            >
              <span style={{ width: `${String(used)}%` }} />
            </div>
            <p className="reglages__note">
              Plafond accordé à l’appli par le navigateur. Les données des cartes sont comprises.{' '}
              {erasable}
            </p>
          </>
        ) : (
          <p className="reglages__note">
            Ce navigateur n’indique pas la place disponible. {erasable}
          </p>
        )}
        <p className="notice notice--warning stockage__iphone">
          Sur iPhone et iPad, Safari peut effacer les données d’un site après quelques semaines sans
          visite. Pour mieux les protéger, ajoute l’appli à l’écran d’accueil : bouton Partager,
          puis « Sur l’écran d’accueil ».
        </p>
      </section>
    </>
  );
}
