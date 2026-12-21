import { useEffect, useId, useRef, useState } from 'react';
import type { BannerSource } from '../../domain/sets/banner';
import type { SetStyle } from '../../domain/sets/set-style';
import { ImportImage } from '../backdrop/ImportImage';
import type { BannerPrefs } from './banner-prefs';
import { imagesFromPaste, readClipboardImages } from './clipboard-images';
import type { SetLogo } from './use-set-logos';

const LABELS: Record<BannerSource, string> = {
  favorites: 'Mes favorites',
  chosen: 'Une carte choisie',
  lands: 'Les terrains de l’extension',
  emblematic: 'Au hasard parmi les marquantes',
  all: 'Au hasard parmi toutes les cartes',
  image: 'Mon image',
};

export interface BannerMenuProps {
  /** Où poser le menu sur grand écran (sous son bouton) ; sur téléphone, il part du bas. */
  anchor: { top: number; right: number } | null;
  setName: string;
  prefs: BannerPrefs;
  /** Nombre de cartes étoilées de l'extension (partagées avec la Partie). */
  favoriteCount: number;
  /** Nombre de cartes représentatives listées par sa fiche, à défaut d'étoile. */
  sheetCount: number;
  /** Le nom de la carte choisie pour le bandeau, s'il y en a une. */
  chosenName: string | undefined;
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
  /** Passe la galerie en mode « étoiler ses favorites ». */
  onPickRepresentatives: () => void;
  /** Passe la galerie en mode « choisir la carte du bandeau ». */
  onPickCard: () => void;
  onImportImage: (file: Blob) => void;
  /** Ouvre le cadrage de « Mon image » sur tout l'écran. */
  onFrameImage: () => void;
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
  // Échap ferme, même quand le focus est sorti de la fenêtre (un bouton remplacé par un
  // message, par exemple). Marqué comme traité : l'écran dessous ne recule pas aussi.
  const { onClose } = props;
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

  const subtitle = (id: BannerSource): string => {
    switch (id) {
      case 'favorites':
        if (props.favoriteCount > 0) {
          return `★ ${String(props.favoriteCount)} carte${props.favoriteCount > 1 ? 's' : ''}, partagées avec la Partie`;
        }
        return props.sheetCount > 0
          ? 'aucune étoile : les cartes choisies pour l’extension en attendant'
          : 'aucune étoile : les terrains en attendant';
      case 'chosen':
        return props.chosenName
          ? `${props.chosenName}, toujours la même`
          : 'à choisir dans la galerie : un choix fixe';
      case 'lands':
        return 'ses paysages';
      case 'emblematic':
        return 'rares, mythiques, légendaires, sans bordure…';
      case 'all':
        return 'toutes ses illustrations';
      case 'image':
        return 'importée de l’appareil, ou collée';
    }
  };

  const option = (id: BannerSource) => (
    <label className="bandeau-menu__option">
      <input
        type="radio"
        name="bandeau-source"
        checked={props.prefs.source === id}
        onChange={() => {
          props.onChange({ source: id });
        }}
      />
      <span>
        <span>{LABELS[id]}</span>
        <small>{subtitle(id)}</small>
      </span>
    </label>
  );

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
    <div className="bandeau-menu">
      <button
        type="button"
        className="bandeau-menu__voile voile-plein"
        aria-label="Fermer le menu du bandeau"
        tabIndex={-1}
        onClick={props.onClose}
      />
      <section
        className={`bandeau-menu__feuille${props.anchor ? ' bandeau-menu__feuille--ancree' : ''}`}
        style={
          props.anchor
            ? ({
                '--ancre-haut': `${String(props.anchor.top)}px`,
                '--ancre-droite': `${String(props.anchor.right)}px`,
              } as React.CSSProperties)
            : undefined
        }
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
          {option('favorites')}
          {props.prefs.source === 'favorites' && (
            <button
              type="button"
              className="button-secondary bandeau-menu__choisir"
              onClick={props.onPickRepresentatives}
            >
              {props.favoriteCount > 0
                ? 'Changer mes favorites dans la galerie'
                : 'Les étoiler dans la galerie'}
            </button>
          )}
          {option('chosen')}
          {props.prefs.source === 'chosen' && (
            <button
              type="button"
              className="button-secondary bandeau-menu__choisir"
              onClick={props.onPickCard}
            >
              {props.chosenName ? 'Changer de carte dans la galerie' : 'La choisir dans la galerie'}
            </button>
          )}
          {option('lands')}
          {option('emblematic')}
          {option('all')}
          {option('image')}
          {props.prefs.source === 'image' && (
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
              <h3>Format de mon image</h3>
              <div
                className="bandeau-menu__pastilles"
                role="group"
                aria-label="Format de mon image"
              >
                {(
                  [
                    ['bandeau', 'Bandeau seulement'],
                    ['ecran', 'Tout l’écran'],
                  ] as const
                ).map(([format, label]) => (
                  <button
                    key={format}
                    type="button"
                    aria-pressed={props.prefs.image.format === format}
                    onClick={() => {
                      props.onChange({ image: { ...props.prefs.image, format } });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small className="bandeau-menu__note">
                {props.prefs.image.format === 'ecran'
                  ? 'En fond de tout l’écran, sous un dégradé de la couleur de l’extension.'
                  : 'Recadrée à la taille du bandeau.'}
              </small>
              {props.prefs.image.format === 'ecran' && props.hasImage && (
                <button type="button" className="button-secondary" onClick={props.onFrameImage}>
                  Cadrer mon image
                </button>
              )}
            </div>
          )}
        </fieldset>

        <fieldset
          className="bandeau-menu__groupe"
          disabled={props.prefs.source === 'image' || props.prefs.source === 'chosen'}
        >
          <legend>Affichage</legend>
          <div className="bandeau-menu__paire">
            {(
              [
                ['one', 'Unique', 'une au hasard'],
                ['scroll', 'Défilement', 'toutes, sans fin'],
              ] as const
            ).map(([mode, label, sub]) => (
              <label key={mode} className="bandeau-menu__option">
                <input
                  type="radio"
                  name="bandeau-affichage"
                  checked={props.prefs.display === mode}
                  onChange={() => {
                    props.onChange({ display: mode });
                  }}
                />
                <span>
                  <span>{label}</span>
                  <small>{sub}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {props.scrolling && (
          <div className="bandeau-menu__groupe">
            <h3>Vitesse du défilement</h3>
            <div
              className="bandeau-menu__pastilles"
              role="group"
              aria-label="Vitesse du défilement"
            >
              {(
                [
                  ['lente', 'Lente'],
                  ['normale', 'Normale'],
                  ['rapide', 'Rapide'],
                ] as const
              ).map(([speed, label]) => (
                <button
                  key={speed}
                  type="button"
                  aria-pressed={props.prefs.speed === speed}
                  onClick={() => {
                    props.onChange({ speed });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <small className="bandeau-menu__note">
              Arrêté si l’appareil ou les Réglages demandent moins d’animations.
            </small>
          </div>
        )}

        <button
          type="button"
          onClick={props.onRedraw}
          disabled={
            props.scrolling || props.prefs.source === 'image' || props.prefs.source === 'chosen'
          }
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
