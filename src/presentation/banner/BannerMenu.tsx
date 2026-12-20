import { useEffect, useId, useRef, useState } from 'react';
import type { BannerSource, LandMode } from '../../domain/sets/banner';
import type { SetStyle } from '../../domain/sets/set-style';
import { ImportImage } from '../backdrop/ImportImage';
import type { BannerPrefs } from './banner-prefs';
import { imagesFromPaste, readClipboardImages } from './clipboard-images';
import type { SetLogo } from './use-set-logos';

const SOURCES: readonly { id: BannerSource; label: string }[] = [
  { id: 'representatives', label: 'Les plus représentatives' },
  { id: 'lands', label: 'Les terrains de l’extension' },
  { id: 'emblematic', label: 'Au hasard parmi les marquantes' },
  { id: 'favorites', label: 'Mes favorites' },
  { id: 'image', label: 'Mon image' },
];

export interface BannerMenuProps {
  setName: string;
  prefs: BannerPrefs;
  /** Nombre de cartes représentatives listées par la fiche de l'extension. */
  representativeCount: number;
  favoriteCount: number;
  /** Les styles de la fiche (le choix n'apparaît qu'à partir de deux). */
  styles: readonly SetStyle[];
  /** Vrai quand les illustrations défilent : « Une autre au hasard » n'a pas de sens. */
  scrolling: boolean;
  hasImage: boolean;
  imageMessage: string | null;
  logos: readonly SetLogo[];
  logoMessage: string | null;
  onChange: (patch: Partial<BannerPrefs>) => void;
  onRedraw: () => void;
  onImportImage: (file: Blob) => void;
  onResetImage: () => void;
  onAddLogos: (images: readonly Blob[]) => void;
  onRemoveLogo: (id: string) => void;
  onLogoMessage: (message: string) => void;
  onClose: () => void;
}

/**
 * Le menu du bandeau d'une extension, en feuille posée en bas de l'écran : d'où viennent ses
 * illustrations, son style, son logo. Échap ou « Fermer » le referme.
 */
export function BannerMenu(props: BannerMenuProps) {
  const titleId = useId();
  const logoInput = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  // La zone où coller soi-même, montrée quand le navigateur refuse de lire le presse-papiers.
  const [pasteZone, setPasteZone] = useState<'logo' | 'image' | null>(null);

  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  const subtitle = (id: BannerSource): string => {
    switch (id) {
      case 'representatives':
        return props.representativeCount > 0
          ? 'choisies pour cette extension'
          : 'pas encore choisies : les terrains en attendant';
      case 'lands':
        return 'un terrain au hasard, ou tous qui défilent';
      case 'emblematic':
        return 'rares, mythiques, légendaires, sans bordure…';
      case 'favorites':
        return props.favoriteCount > 0
          ? `les étoiles de la galerie de la Partie (${String(props.favoriteCount)})`
          : 'aucune étoile pour l’instant : les terrains en attendant';
      case 'image':
        return 'importée de l’appareil, ou collée';
    }
  };

  const paste = async (target: 'logo' | 'image') => {
    const images = await readClipboardImages();
    if (images === null) {
      setPasteZone(target);
      return;
    }
    if (images.length === 0) {
      props.onLogoMessage('Le presse-papiers ne contient pas d’image.');
      return;
    }
    setPasteZone(null);
    if (target === 'logo') props.onAddLogos(images);
    else if (images[0]) props.onImportImage(images[0]);
  };

  return (
    <div
      className="bandeau-menu"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          props.onClose();
        }
      }}
    >
      <button
        type="button"
        className="bandeau-menu__voile"
        aria-label="Fermer le menu du bandeau"
        tabIndex={-1}
        onClick={props.onClose}
      />
      <section
        className="bandeau-menu__feuille"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="bandeau-menu__tete">
          <h2 id={titleId}>Bandeau de {props.setName}</h2>
          <button
            ref={closeButton}
            type="button"
            className="bandeau-menu__fermer"
            aria-label="Fermer"
            onClick={props.onClose}
          >
            ×
          </button>
        </div>

        <fieldset className="bandeau-menu__groupe">
          <legend>Illustrations du bandeau</legend>
          {SOURCES.map((s) => (
            <div key={s.id} className="bandeau-menu__choix">
              <label className="bandeau-menu__option">
                <input
                  type="radio"
                  name="bandeau-source"
                  checked={props.prefs.source === s.id}
                  onChange={() => {
                    props.onChange({ source: s.id });
                  }}
                />
                <span>
                  <span>{s.label}</span>
                  <small>{subtitle(s.id)}</small>
                </span>
              </label>
              {s.id === 'lands' && props.prefs.source === 'lands' && (
                <div className="bandeau-menu__pastilles" role="group" aria-label="Terrains">
                  {(
                    [
                      ['one', 'Un au hasard'],
                      ['scroll', 'Qui défilent'],
                    ] as const satisfies readonly (readonly [LandMode, string])[]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={props.prefs.lands === mode}
                      onClick={() => {
                        props.onChange({ lands: mode });
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {s.id === 'image' && props.prefs.source === 'image' && (
                <div className="bandeau-menu__image">
                  <ImportImage
                    setName={props.setName}
                    use="Bandeau de l’extension (et fond des parties)"
                    hasImage={props.hasImage}
                    onChoose={props.onImportImage}
                    onReset={props.onResetImage}
                  />
                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => void paste('image')}
                  >
                    Coller une image
                  </button>
                  {props.imageMessage && <p role="status">{props.imageMessage}</p>}
                </div>
              )}
            </div>
          ))}
        </fieldset>

        <button
          type="button"
          onClick={props.onRedraw}
          disabled={props.scrolling || props.prefs.source === 'image'}
        >
          Une autre au hasard
        </button>

        {props.styles.length > 1 && (
          <div className="bandeau-menu__groupe">
            <h3>Style</h3>
            <div className="bandeau-menu__pastilles" role="group" aria-label="Style">
              {props.styles.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  aria-pressed={
                    (props.styles.some((x) => x.id === props.prefs.style)
                      ? props.prefs.style
                      : props.styles[0]?.id) === style.id
                  }
                  onClick={() => {
                    props.onChange({ style: style.id });
                  }}
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="bandeau-menu__groupe">
          <h3>Logo à la place du titre</h3>
          <div className="bandeau-menu__boutons">
            <label htmlFor={logoInput} className="button-like button-secondary">
              Importer des fichiers…
              <input
                id={logoInput}
                className="visually-hidden"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  if (files.length > 0) props.onAddLogos(files);
                  e.target.value = '';
                }}
              />
            </label>
            <button type="button" className="button-secondary" onClick={() => void paste('logo')}>
              Coller une image
            </button>
          </div>
          {pasteZone && (
            <textarea
              className="bandeau-menu__coller"
              aria-label="Zone où coller une image"
              placeholder="Ton navigateur ne laisse pas l’appli lire le presse-papiers : touche ici, puis « Coller » (Ctrl+V sur ordinateur)."
              value=""
              onChange={() => undefined}
              onPaste={(e) => {
                const images = imagesFromPaste(e.clipboardData);
                e.preventDefault();
                if (images.length === 0) {
                  props.onLogoMessage('Ce que tu as collé n’est pas une image.');
                  return;
                }
                const target = pasteZone;
                setPasteZone(null);
                if (target === 'logo') props.onAddLogos(images);
                else if (images[0]) props.onImportImage(images[0]);
              }}
            />
          )}
          <div className="bandeau-menu__logos" role="group" aria-label="Logo montré">
            <button
              type="button"
              aria-pressed={props.prefs.logo === null}
              onClick={() => {
                props.onChange({ logo: null });
              }}
            >
              Titre écrit
            </button>
            {props.logos.map((logo, i) => (
              <span key={logo.id} className="bandeau-menu__logo">
                <button
                  type="button"
                  aria-pressed={props.prefs.logo === logo.id}
                  aria-label={`Logo ${String(i + 1)}`}
                  onClick={() => {
                    props.onChange({ logo: logo.id });
                  }}
                >
                  <img src={logo.url} alt="" />
                </button>
                <button
                  type="button"
                  className="bandeau-menu__retirer"
                  aria-label={`Retirer le logo ${String(i + 1)}`}
                  onClick={() => {
                    props.onRemoveLogo(logo.id);
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          {props.logoMessage && <p role="status">{props.logoMessage}</p>}
          <small>Tes logos et tes images restent sur cet appareil : ni envoyés, ni partagés.</small>
        </div>
      </section>
    </div>
  );
}
