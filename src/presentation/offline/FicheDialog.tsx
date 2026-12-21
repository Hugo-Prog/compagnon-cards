import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { SetStyle } from '../../domain/sets/set-style';
import { useServices } from '../app/services';
import { FONT_FAMILIES, loadStyleFont } from '../banner/style-fonts';

/** Un style d'extension proposé dans la fenêtre : l'extension, son nom, et le style. */
export interface FicheChoice {
  key: string;
  setName: string;
  style: SetStyle;
}

/** Tous les styles des fiches d'extension, rangés par nom d'extension. */
export function useFicheChoices(nameOf: (code: string) => string): FicheChoice[] {
  const { setStyles } = useServices();
  return Object.values(setStyles)
    .flatMap((sheet) =>
      sheet.styles.map((style) => ({
        key: `${sheet.set}/${style.id}`,
        setName: nameOf(sheet.set),
        style,
      })),
    )
    .sort((a, b) => a.setName.localeCompare(b.setName, 'fr') || a.key.localeCompare(b.key));
}

const RADII: Record<string, string> = {
  cadre: '0.25rem',
  pilule: '999px',
  net: '0.125rem',
  menu: '0.2rem',
  comics: '0.3rem',
};

/** L'aperçu d'un style : son fond, sa couleur, sa police, ses onglets et un bouton. */
function FichePreview({ choice }: { choice: FicheChoice }) {
  const { style } = choice;
  const vars = {
    '--apercu-fond': style.background,
    '--apercu-rgb': style.gradient.join(' '),
    '--apercu-titre': style.title,
    '--apercu-accent': style.accent,
    '--apercu-police': style.font ? FONT_FAMILIES[style.font] : 'var(--police-titres)',
    '--apercu-rayon': RADII[style.shape ?? ''] ?? '0.4rem',
  } as CSSProperties;
  return (
    <span className={`apercu-fiche apercu-fiche--${style.tone}`} style={vars} aria-hidden="true">
      <span className="apercu-fiche__bandeau">
        <span
          className={`apercu-fiche__titre${style.uppercase ? ' bandeau__titre--capitales' : ''}`}
        >
          {choice.setName}
        </span>
      </span>
      <span className="apercu-fiche__onglets">
        <span className="apercu-fiche__onglet apercu-fiche__onglet--actif">Galerie</span>
        <span className="apercu-fiche__onglet">Cartes</span>
        <span className="apercu-fiche__onglet">Decks</span>
      </span>
      <span className="apercu-fiche__cartes">
        <span />
        <span />
        <span />
      </span>
      <span className="apercu-fiche__bouton">Bouton</span>
    </span>
  );
}

/**
 * La fenêtre « L'ambiance d'une extension » : un aperçu par style de fiche. Un toucher choisit,
 * le bouton du bas applique le style à toute l'appli.
 */
export function FicheDialog({
  choices,
  current,
  onApply,
  onClose,
}: {
  choices: readonly FicheChoice[];
  current: string | null;
  onApply: (key: string) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState(current ?? choices[0]?.key ?? null);
  const chosen = choices.find((c) => c.key === selected);

  useEffect(() => {
    closeButton.current?.focus();
    for (const c of choices) if (c.style.font) loadStyleFont(c.style.font);
  }, [choices]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fenetre">
      <button
        type="button"
        className="fenetre__voile voile-plein"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onClose}
      />
      <section
        className="fenetre__panneau fiches"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="fenetre__tete">
          <h2 id={titleId}>L’ambiance d’une extension</h2>
          <button
            ref={closeButton}
            type="button"
            className="fenetre__fermer"
            aria-label="Fermer"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <p className="settings__meta">
          Couleurs, polices et formes d’une extension, sur toute l’appli. Les illustrations restent
          celles de chaque écran.
        </p>
        <ul className="fiches__liste">
          {choices.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                className="fiches__choix"
                aria-pressed={c.key === selected}
                aria-label={`${c.setName} : ${c.style.label}, ${c.style.tone}`}
                onClick={() => {
                  setSelected(c.key);
                }}
              >
                <FichePreview choice={c} />
                <span className="fiches__nom">
                  <strong>{c.setName}</strong>
                  <small>
                    {c.style.label} · {c.style.tone}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="button-primary"
          disabled={!chosen}
          onClick={() => {
            if (chosen) onApply(chosen.key);
          }}
        >
          {chosen ? `Appliquer ${chosen.setName} partout` : 'Choisis un style'}
        </button>
      </section>
    </div>
  );
}
