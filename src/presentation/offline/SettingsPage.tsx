import { useEffect } from 'react';
import { Link } from 'react-router';
import { needsRedownload } from '../../domain/offline/offline-set';
import { useOfflineStore, useServices, useSetsStore } from '../app/services';
import { setAppearance, useAppearance, type Motion, type Theme } from '../app/appearance';
import { formatBytes, formatShortDate } from '../format';

/** Écran « Réglages » : extensions gardées hors ligne et place occupée. */
export function SettingsPage() {
  const { offlineStore, setsStore } = useServices();
  const { status, sets, totalBytes, storage, persisted } = useOfflineStore((s) => s);
  const setNames = useSetsStore((s) => s.sets);

  useEffect(() => {
    void offlineStore.getState().refresh();
    // Les noms des extensions viennent de leur liste (en cache le plus souvent).
    void setsStore.getState().load();
  }, [offlineStore, setsStore]);

  const nameOf = (code: string) =>
    setNames.find((s) => s.code === code)?.name ?? code.toUpperCase();

  return (
    <section className="settings" aria-labelledby="titre-reglages">
      <p>
        <Link to="/">← Extensions</Link>
      </p>
      <h2 id="titre-reglages">Réglages</h2>

      <AppearanceSettings />

      <h3>Extensions gardées hors ligne</h3>
      {status === 'error' && (
        <p role="alert" className="notice notice--error">
          Impossible de lire les extensions gardées hors ligne.
        </p>
      )}
      {(status === 'idle' || status === 'loading') && sets.length === 0 && (
        <p role="status">Chargement…</p>
      )}
      {status === 'ready' && sets.length === 0 && (
        <p>
          Aucune extension gardée hors ligne. Ouvre une extension et touche « Garder hors ligne ».
        </p>
      )}
      {sets.length > 0 && (
        <>
          <ul className="settings__list">
            {sets.map((entry) => (
              <li key={entry.set} className="settings__item">
                <div>
                  <Link to={`/extensions/${entry.set}`}>{nameOf(entry.set)}</Link>
                  <p className="settings__meta">
                    {needsRedownload(entry)
                      ? // Gardée avant le passage aux images WebP : elle ne s'annonce plus complète.
                        'Images à retélécharger (ouvre l’extension) · gardée le '
                      : `${formatBytes(entry.bytes)} · ${String(entry.imageCount)} images · le `}
                    {formatShortDate(entry.downloadedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className="button-secondary"
                  aria-label={`Supprimer ${nameOf(entry.set)}`}
                  onClick={() => {
                    void offlineStore.getState().remove(entry.set);
                  }}
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
          <p>
            <strong>Place occupée : {formatBytes(totalBytes)}</strong>
          </p>
        </>
      )}

      <h3>Stockage de l'appareil</h3>
      {storage ? (
        <p>
          Plafond accordé à l'appli par le navigateur : {formatBytes(storage.quota)}, dont{' '}
          {formatBytes(storage.usage)} utilisés (données des cartes comprises).
        </p>
      ) : (
        <p>Ce navigateur n'indique pas la place disponible.</p>
      )}
      <p>
        {persisted
          ? "Le navigateur s'est engagé à ne pas effacer ces données."
          : "Le navigateur peut effacer ces données s'il manque de place."}
      </p>
      <p className="notice notice--warning">
        Sur iPhone et iPad, Safari peut effacer les données d'un site après quelques semaines sans
        visite. Pour mieux les protéger, ajoute l'appli à l'écran d'accueil : bouton Partager, puis
        « Sur l'écran d'accueil ».
      </p>
    </section>
  );
}

const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: 'nuit', label: 'Nuit arcane', hint: 'sombre, lueurs dorées' },
  { value: 'parchemin', label: 'Parchemin', hint: 'clair, sobre' },
];

const MOTIONS: { value: Motion; label: string; hint: string }[] = [
  { value: 'completes', label: 'Complètes', hint: 'cartes distribuées, lueurs, révélations' },
  { value: 'reduites', label: 'Réduites', hint: 'aucun mouvement superflu' },
];

/** Thème et animations, gardés sur l'appareil. */
function AppearanceSettings() {
  const { theme, motion } = useAppearance();
  return (
    <div className="panel appearance">
      <h3>Apparence</h3>
      <fieldset className="appearance__group">
        <legend>Thème</legend>
        {THEMES.map((t) => (
          <label key={t.value} className={`appearance__option appearance__option--${t.value}`}>
            <input
              type="radio"
              name="theme"
              value={t.value}
              checked={theme === t.value}
              onChange={() => {
                setAppearance({ theme: t.value });
              }}
            />
            <span className="appearance__swatch" aria-hidden="true" />
            <span>
              <strong>{t.label}</strong> <small>{t.hint}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="appearance__group">
        <legend>Animations</legend>
        {MOTIONS.map((m) => (
          <label key={m.value} className="appearance__option">
            <input
              type="radio"
              name="motion"
              value={m.value}
              checked={motion === m.value}
              onChange={() => {
                setAppearance({ motion: m.value });
              }}
            />
            <span>
              <strong>{m.label}</strong> <small>{m.hint}</small>
            </span>
          </label>
        ))}
        <p className="settings__meta">
          Si ton appareil demande moins d'animations, l'appli les réduit de toute façon.
        </p>
      </fieldset>
    </div>
  );
}
