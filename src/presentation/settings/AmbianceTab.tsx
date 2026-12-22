import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { SetStyle } from '../../domain/sets/set-style';
import type { SettingsTab } from '../app/paths';
import { setAppearance, useAppearance } from '../app/appearance';
import { useServices } from '../app/services';
import { FONT_FAMILIES, loadStyleFont } from '../banner/style-fonts';
import { useChosenFiche } from '../banner/use-fiche-theme';
import { FicheDialog, useFicheChoices } from '../offline/FicheDialog';
import { TabLink } from './TabLink';

/** Les couleurs et la police d'un style de fiche, pour un petit écran d'aperçu. */
function miniVariables(style: SetStyle): CSSProperties {
  return {
    '--mini-fond': style.background,
    '--mini-rgb': style.gradient.join(' '),
    '--mini-titre': style.title,
    '--mini-accent': style.accent,
    '--mini-police': style.font ? FONT_FAMILIES[style.font] : 'var(--police-titres)',
  } as CSSProperties;
}

/** Classes et variables d'un petit écran : le style d'une fiche, sinon la charte classique. */
function miniLook(style: SetStyle | undefined) {
  if (style) {
    return {
      className: `mini mini--fiche mini--${style.tone}${style.uppercase ? ' mini--capitales' : ''}`,
      style: miniVariables(style),
    };
  }
  return { className: 'mini mini--classique', style: undefined };
}

/**
 * L'aperçu d'une ambiance, dessiné en CSS (aucune illustration de carte) : la liste des
 * extensions, puis l'écran d'une extension, chacun dans les couleurs qu'il prendrait.
 */
function AmbiancePreview({
  list,
  inside,
  setName,
}: {
  /** Le style de la liste des extensions ; absent : la charte classique. */
  list: SetStyle | undefined;
  /** Le style de l'écran d'une extension ; absent : la charte classique. */
  inside: SetStyle | undefined;
  /** L'extension dont l'aperçu montre l'écran. */
  setName: string | undefined;
}) {
  const first = miniLook(list);
  const second = miniLook(inside);
  return (
    <span className="ambiance__apercu" aria-hidden="true">
      <span className="ambiance__ecran">
        <span className={first.className} style={first.style}>
          <span className="mini__titre">Extensions</span>
          <span className="mini__recherche" />
          <span className="mini__lignes">
            {[80, 60, 70, 50].map((width) => (
              <span key={width} className="mini__ligne">
                <span className="mini__puce" />
                <span className="mini__trait" style={{ maxWidth: `${String(width)}%` }} />
              </span>
            ))}
          </span>
        </span>
        <span className="ambiance__legende">Liste des extensions</span>
      </span>
      <span className="ambiance__fleche">→</span>
      <span className="ambiance__ecran">
        <span className={second.className} style={second.style}>
          <span className="mini__bandeau">
            <span className="mini__nom">{setName ?? 'Extension'}</span>
          </span>
          <span className="mini__onglets">
            <span className="mini__onglet mini__onglet--actif" />
            <span className="mini__onglet" />
            <span className="mini__onglet" />
          </span>
          <span className="mini__cartes">
            {['R', 'U', 'G', 'B', 'W', 'C'].map((color) => (
              <span key={color} className={`mini__carte mini__carte--${color}`} />
            ))}
          </span>
        </span>
        <span className="ambiance__legende">
          {setName ? `Dans ${setName}` : 'Dans une extension'}
        </span>
      </span>
    </span>
  );
}

/**
 * Onglet « Ambiance » : les couleurs, la police des titres et la forme des boutons. Trois choix
 * en cartes, chacun avec un petit aperçu : celle de l'extension ouverte, la classique partout,
 * ou celle d'une extension choisie, partout.
 */
export function AmbianceTab({
  nameOf,
  onOpenTab,
}: {
  nameOf: (code: string) => string;
  onOpenTab: (tab: SettingsTab) => void;
}) {
  const { ambiance, fiche } = useAppearance();
  const chosen = useChosenFiche();
  const choices = useFicheChoices(nameOf);
  const [choosing, setChoosing] = useState(false);
  const chosenName = fiche ? nameOf(fiche.split('/')[0] ?? '') : '';

  // L'extension dont les aperçus montrent l'écran : la première qui a une fiche, dans le style
  // qu'elle prend quand on l'ouvre (le premier de sa fiche).
  const { setStyles } = useServices();
  const examples = useMemo(
    () =>
      Object.values(setStyles)
        .flatMap((sheet) => {
          const first = sheet.styles[0];
          return first ? [{ code: sheet.set, setName: nameOf(sheet.set), style: first }] : [];
        })
        .sort((a, b) => a.setName.localeCompare(b.setName, 'fr') || a.code.localeCompare(b.code)),
    [setStyles, nameOf],
  );
  const sample = examples[0];
  // Le style montré « partout » : celui qu'on a choisi (même s'il n'est plus en service),
  // sinon celui d'une autre extension que l'exemple, pour bien voir la différence.
  const remembered = choices.find((c) => c.key === fiche);
  const everywhere = remembered ?? examples.find((e) => e.code !== sample?.code) ?? sample;
  // Les polices des deux styles montrés, chargées au besoin (comme à l'ouverture d'une extension).
  const sampleFont = sample?.style.font;
  const everywhereFont = everywhere?.style.font;
  useEffect(() => {
    if (sampleFont) loadStyleFont(sampleFont);
    if (everywhereFont) loadStyleFont(everywhereFont);
  }, [sampleFont, everywhereFont]);

  return (
    <>
      <div className="reglages__bloc reglages__bloc--large">
        <fieldset className="choix-groupe ambiance">
          <legend className="reglages__titre">Ambiance</legend>
          <p className="reglages__note">
            Les couleurs, la police des titres et la forme des boutons. Les illustrations des cartes
            ne changent jamais.
          </p>
          <div className="ambiance__choix">
            <label className="ambiance__carte">
              <AmbiancePreview list={undefined} inside={sample?.style} setName={sample?.setName} />
              <span className="ambiance__texte">
                <input
                  type="radio"
                  name="ambiance"
                  value="extension"
                  checked={ambiance === 'extension'}
                  onChange={() => {
                    setAppearance({ ambiance: 'extension' });
                  }}
                />
                <span>
                  <strong>Celle de l’extension ouverte</strong>
                  <small>
                    Dans une extension, ses couleurs, sa police et ses formes ; ailleurs, la
                    classique.
                  </small>
                </span>
              </span>
            </label>

            <label className="ambiance__carte">
              <AmbiancePreview list={undefined} inside={undefined} setName={sample?.setName} />
              <span className="ambiance__texte">
                <input
                  type="radio"
                  name="ambiance"
                  value="classique"
                  checked={ambiance === 'classique'}
                  onChange={() => {
                    setAppearance({ ambiance: 'classique' });
                  }}
                />
                <span>
                  <strong>Classique partout</strong>
                  <small>Nuit arcane en sombre, Parchemin en clair, sur tous les écrans.</small>
                </span>
              </span>
            </label>

            <div className="ambiance__carte">
              <label className="ambiance__etiquette">
                <AmbiancePreview
                  list={everywhere?.style}
                  inside={everywhere?.style}
                  setName={sample?.setName}
                />
                <span className="ambiance__texte">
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
                  <span>
                    <strong>Celle d’une extension, partout</strong>
                    <small>Le style d’une extension que tu choisis, sur tous les écrans.</small>
                  </span>
                </span>
              </label>
              <span className="ambiance__choisie">
                <span
                  className="ambiance__pastille"
                  aria-hidden="true"
                  style={
                    everywhere
                      ? {
                          background: `linear-gradient(135deg, rgb(${everywhere.style.gradient.join(' ')}) 0 55%, ${everywhere.style.accent} 55%)`,
                        }
                      : undefined
                  }
                />
                <span className="ambiance__nom">
                  {chosen
                    ? `choisie : ${chosenName} · ${chosen.label} (${chosen.tone})`
                    : remembered
                      ? `la dernière fois : ${remembered.setName} · ${remembered.style.label}`
                      : everywhere
                        ? `par exemple : ${everywhere.setName}`
                        : 'aucun style d’extension pour le moment'}
                </span>
                <button
                  type="button"
                  className="button-secondary ambiance__choisir"
                  disabled={choices.length === 0}
                  onClick={() => {
                    setChoosing(true);
                  }}
                >
                  {chosen ? 'Changer' : 'Choisir'}
                </button>
              </span>
            </div>
          </div>
        </fieldset>
      </div>

      <p className="reglages__note">
        Le fond (sombre ou clair) se règle dans l’onglet{' '}
        <TabLink tab="apparence" onOpenTab={onOpenTab}>
          Apparence
        </TabLink>{' '}
        ; chaque ambiance a sa version claire.
      </p>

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
    </>
  );
}
