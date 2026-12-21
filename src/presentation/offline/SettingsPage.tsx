import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useOfflineStore, useServices, useSetsStore } from '../app/services';
import { setAppearance, useAppearance, type Mode, type Motion } from '../app/appearance';
import { useChosenFiche } from '../banner/use-fiche-theme';
import { FicheDialog, useFicheChoices } from './FicheDialog';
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

      <AppearanceSettings nameOf={nameOf} />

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
                    {formatBytes(entry.bytes)} · {entry.imageCount} images · le{' '}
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
  { value: 'sombre', label: 'Sombre', hint: 'fond de nuit' },
  { value: 'clair', label: 'Clair', hint: 'fond clair' },
];

const MOTIONS: { value: Motion; label: string; hint: string }[] = [
  { value: 'completes', label: 'Complètes', hint: 'cartes distribuées, lueurs, révélations' },
  { value: 'reduites', label: 'Réduites', hint: 'aucun mouvement superflu' },
];

/** Mode, ambiance et animations, gardés sur l'appareil. */
function AppearanceSettings({ nameOf }: { nameOf: (code: string) => string }) {
  const { mode, ambiance, fiche, motion } = useAppearance();
  const chosen = useChosenFiche();
  const choices = useFicheChoices(nameOf);
  const [choosing, setChoosing] = useState(false);
  // Un style choisi pour toute l'appli impose son ton : le mode se grise, et dit pourquoi.
  const imposed = ambiance === 'fiche' && chosen ? chosen.tone : undefined;
  const chosenName = fiche ? nameOf(fiche.split('/')[0] ?? '') : '';
  const other = imposed === 'clair' ? 'sombre' : 'clair';
  return (
    <div className="panel appearance">
      <h3>Apparence</h3>
      <fieldset className="appearance__group" disabled={imposed !== undefined}>
        <legend>Mode</legend>
        {MODES.map((m) => (
          <label key={m.value} className={`appearance__option appearance__option--${m.value}`}>
            <input
              type="radio"
              name="mode"
              value={m.value}
              checked={(imposed ?? mode) === m.value}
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
      {imposed && chosen && (
        <p role="note" className="appearance__impose">
          Le style <strong>{chosen.label}</strong> de {chosenName} est {imposed} : choisis une autre
          ambiance pour revenir au {other}.
        </p>
      )}
      <fieldset className="appearance__group">
        <legend>Ambiance</legend>
        <label className="appearance__option appearance__option--extension">
          <input
            type="radio"
            name="ambiance"
            value="extension"
            checked={ambiance === 'extension'}
            onChange={() => {
              setAppearance({ ambiance: 'extension' });
            }}
          />
          <span className="appearance__swatch" aria-hidden="true" />
          <span>
            <strong>Celle de l’extension ouverte</strong>{' '}
            <small>
              dans une extension, ses couleurs, sa police et ses formes ; ailleurs, la classique
            </small>
          </span>
        </label>
        <label className="appearance__option appearance__option--classique">
          <input
            type="radio"
            name="ambiance"
            value="classique"
            checked={ambiance === 'classique'}
            onChange={() => {
              setAppearance({ ambiance: 'classique' });
            }}
          />
          <span className="appearance__swatch" aria-hidden="true" />
          <span>
            <strong>Classique partout</strong>{' '}
            <small>Nuit arcane en sombre, Parchemin en clair, sur tous les écrans</small>
          </span>
        </label>
        <div className="appearance__option appearance__option--fiche">
          <label className="appearance__fiche">
            <input
              type="radio"
              name="ambiance"
              value="fiche"
              checked={ambiance === 'fiche'}
              disabled={choices.length === 0}
              onChange={() => {
                // Sans style choisi, la fenêtre s'ouvre ; sinon le dernier choisi revient.
                if (fiche) setAppearance({ ambiance: 'fiche' });
                else setChoosing(true);
              }}
            />
            <span
              className="appearance__swatch"
              aria-hidden="true"
              style={
                chosen
                  ? {
                      background: `linear-gradient(135deg, rgb(${chosen.gradient.join(' ')}) 0 55%, ${chosen.accent} 55%)`,
                    }
                  : undefined
              }
            />
            <span>
              <strong>Celle d’une extension, partout</strong>{' '}
              <small>
                {chosen
                  ? `choisie : ${chosenName} · ${chosen.label} (${chosen.tone})`
                  : 'à choisir parmi les styles des extensions'}
              </small>
            </span>
          </label>
          <button
            type="button"
            className="button-secondary appearance__choisir"
            disabled={choices.length === 0}
            onClick={() => {
              setChoosing(true);
            }}
          >
            {chosen ? 'Changer' : 'Choisir'}
          </button>
        </div>
      </fieldset>
      {choosing && (
        <FicheDialog
          choices={choices}
          current={fiche}
          onApply={(key) => {
            setAppearance({ ambiance: 'fiche', fiche: key });
            setChoosing(false);
          }}
          onClose={() => {
            setChoosing(false);
          }}
        />
      )}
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
