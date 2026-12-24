import type { SettingsTab } from '../app/paths';
import {
  setAppearance,
  useAppearance,
  type Mode,
  type Motion,
  type SetsDisplay,
} from '../app/appearance';
import { useChosenFiche } from '../banner/use-fiche-theme';
import { TabLink } from './TabLink';

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'sombre', label: 'Sombre', hint: 'fond de nuit' },
  { value: 'clair', label: 'Clair', hint: 'fond clair' },
];

const MOTIONS: { value: Motion; label: string; hint: string }[] = [
  { value: 'completes', label: 'Complètes', hint: 'cartes distribuées, lueurs, révélations' },
  { value: 'reduites', label: 'Réduites', hint: 'aucun mouvement superflu' },
];

const SETS_DISPLAYS: { value: SetsDisplay; label: string; hint: string }[] = [
  { value: 'tuiles', label: 'Tuiles', hint: 'l’illustration en grand' },
  { value: 'bandeaux', label: 'Bandeaux', hint: 'plus bas, la liste est plus courte' },
];

/**
 * Onglet « Apparence » : le mode (sombre ou clair), la forme des blocs de l'écran Extensions et
 * les animations, gardés sur l'appareil.
 */
export function AppearanceTab({
  nameOf,
  onOpenTab,
}: {
  nameOf: (code: string) => string;
  onOpenTab: (tab: SettingsTab) => void;
}) {
  const { mode, ambiance, fiche, motion, setsDisplay } = useAppearance();
  const chosen = useChosenFiche();
  // Un style choisi pour toute l'appli impose son ton : le mode se grise, et dit pourquoi.
  const imposed = ambiance === 'fiche' && chosen ? chosen.tone : undefined;
  const chosenName = fiche ? nameOf(fiche.split('/')[0] ?? '') : '';
  const other = imposed === 'clair' ? 'sombre' : 'clair';
  return (
    <>
      <div className="reglages__bloc">
        <fieldset className="choix-groupe" disabled={imposed !== undefined}>
          <legend className="reglages__titre">Mode</legend>
          {MODES.map((m) => (
            <label key={m.value} className={`choix choix--${m.value}`}>
              <input
                type="radio"
                name="mode"
                value={m.value}
                checked={(imposed ?? mode) === m.value}
                onChange={() => {
                  setAppearance({ mode: m.value });
                }}
              />
              <span className="choix__pastille" aria-hidden="true" />
              <span className="choix__texte">
                <strong>{m.label}</strong> <small>{m.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {imposed && chosen && (
          <p role="note" className="reglages__impose">
            Le style <strong>{chosen.label}</strong> de {chosenName} est {imposed} : choisis{' '}
            <TabLink tab="ambiance" onOpenTab={onOpenTab}>
              une autre ambiance
            </TabLink>{' '}
            pour revenir au {other}.
          </p>
        )}
      </div>

      <div className="reglages__bloc">
        <fieldset className="choix-groupe">
          <legend className="reglages__titre">Afficher les extensions</legend>
          {SETS_DISPLAYS.map((d) => (
            <label key={d.value} className="choix">
              <input
                type="radio"
                name="sets-display"
                value={d.value}
                checked={setsDisplay === d.value}
                onChange={() => {
                  setAppearance({ setsDisplay: d.value });
                }}
              />
              <span className="choix__texte">
                <strong>{d.label}</strong> <small>{d.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="reglages__note">
          Dans l’écran Extensions, sur téléphone comme sur ordinateur.
        </p>
      </div>

      <div className="reglages__bloc">
        <fieldset className="choix-groupe">
          <legend className="reglages__titre">Animations</legend>
          {MOTIONS.map((m) => (
            <label key={m.value} className="choix">
              <input
                type="radio"
                name="motion"
                value={m.value}
                checked={motion === m.value}
                onChange={() => {
                  setAppearance({ motion: m.value });
                }}
              />
              <span className="choix__texte">
                <strong>{m.label}</strong> <small>{m.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="reglages__note">
          Si ton appareil demande moins d’animations, l’appli les réduit de toute façon.
        </p>
      </div>

      <p className="reglages__note">
        Les couleurs, la police et les formes de chaque écran se règlent dans l’onglet{' '}
        <TabLink tab="ambiance" onOpenTab={onOpenTab}>
          Ambiance
        </TabLink>
        .
      </p>
    </>
  );
}
