import { useEffect } from 'react';
import { Link } from 'react-router';
import { needsRedownload } from '../../domain/offline/offline-set';
import { useOfflineStore, useServices, useSetsStore } from '../app/services';
import {
  setAppearance,
  useAppearance,
  type AmbianceChoice,
  type Mode,
  type Motion,
} from '../app/appearance';
import { AMBIANCES } from '../../domain/sets/ambiance';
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

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'sombre', label: 'Sombre', hint: 'fond de nuit (Nuit arcane en ambiance classique)' },
  { value: 'clair', label: 'Clair', hint: 'fond clair (Parchemin en ambiance classique)' },
];

const AMBIANCE_CHOICES: { value: AmbianceChoice; label: string; hint: string }[] = [
  {
    value: 'extension',
    label: 'Celle de l’extension ouverte',
    hint: 'dans une extension qui a la sienne ; classique ailleurs',
  },
  { value: 'classique', label: 'Classique partout', hint: 'Nuit arcane ou Parchemin' },
  ...AMBIANCES.map((a) => ({
    value: a.id,
    label: `${a.label}, partout`,
    hint: `l’ambiance de ${a.forSets}, sur toute l’appli`,
  })),
];

const MOTIONS: { value: Motion; label: string; hint: string }[] = [
  { value: 'completes', label: 'Complètes', hint: 'cartes distribuées, lueurs, révélations' },
  { value: 'reduites', label: 'Réduites', hint: 'aucun mouvement superflu' },
];

/** Mode, ambiance et animations, gardés sur l'appareil. */
function AppearanceSettings() {
  const { mode, ambiance, motion } = useAppearance();
  return (
    <div className="panel appearance">
      <h3>Apparence</h3>
      <fieldset className="appearance__group">
        <legend>Mode</legend>
        {MODES.map((m) => (
          <label key={m.value} className={`appearance__option appearance__option--${m.value}`}>
            <input
              type="radio"
              name="mode"
              value={m.value}
              checked={mode === m.value}
              onChange={() => {
                setAppearance({ mode: m.value });
              }}
            />
            <span className="appearance__swatch" aria-hidden="true" />
            <span>
              <strong>{m.label}</strong> <small>{m.hint}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="appearance__group">
        <legend>Ambiance</legend>
        {AMBIANCE_CHOICES.map((a) => (
          <label key={a.value} className={`appearance__option appearance__option--${a.value}`}>
            <input
              type="radio"
              name="ambiance"
              value={a.value}
              checked={ambiance === a.value}
              onChange={() => {
                setAppearance({ ambiance: a.value });
              }}
            />
            <span className="appearance__swatch" aria-hidden="true" />
            <span>
              <strong>{a.label}</strong> <small>{a.hint}</small>
            </span>
          </label>
        ))}
        <p className="settings__meta">
          Chaque ambiance a son mode sombre et son mode clair. Elles sont dessinées pour l’appli :
          aucun logo ni élément officiel.
        </p>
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
