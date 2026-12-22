import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { BannerSource } from '../../domain/sets/banner';
import type { SetStyle } from '../../domain/sets/set-style';
import type { BannerPrefs } from './banner-prefs';
import { imagesFromPaste, readClipboardImages } from './clipboard-images';
import { frameSummary } from './image-framing';
import type { SetLogo } from './use-set-logos';

/**
 * Les six choix d'illustration, trois par ligne, dans l'ordre voulu par Hugo : d'abord les cartes
 * de l'extension tirées par l'appli, puis tes choix à toi.
 */
const SOURCES: readonly { id: BannerSource; label: string; star?: true }[] = [
  { id: 'emblematic', label: 'Marquantes' },
  { id: 'all', label: 'Toutes' },
  { id: 'lands', label: 'Terrains' },
  { id: 'favorites', label: 'Favorites', star: true },
  { id: 'chosen', label: 'Choisie' },
  { id: 'image', label: 'Mon image' },
];

/** Ce que montre une bande qui défile, selon la source vraiment utilisée. */
const STRIP_SENTENCES: Record<BannerSource, string> = {
  favorites: 'Tes favorites, l’une après l’autre.',
  chosen: 'Tes favorites, l’une après l’autre.',
  lands: 'Les terrains de l’extension, l’un après l’autre.',
  emblematic: 'Les cartes marquantes, l’une après l’autre.',
  all: 'Toutes les illustrations de l’extension, l’une après l’autre.',
  image: 'Les terrains de l’extension, l’un après l’autre.',
};

/** L'illustration montrée par le bandeau en ce moment, pour l'aperçu du menu. */
export type BannerPreview =
  | {
      kind: 'card';
      /** L'illustration seule (`art_crop`), telle quelle. */
      image: string;
      name: string;
      artist: string | undefined;
      /** Plus haute que large : montrée entière. */
      tall: boolean;
      /** La source vraiment utilisée (une source vide passe la main à la suivante). */
      source: BannerSource;
    }
  | {
      kind: 'strip';
      /** Les premières illustrations du tapis roulant, pour la vignette. */
      images: readonly string[];
      /** Toutes les illustrations de la source : le tapis finit par les montrer toutes. */
      count: number;
      source: BannerSource;
    };

/** Une action qu'on peut encore annuler (« Image retirée · Annuler »). */
export interface BannerUndo {
  message: string;
  onUndo: () => void;
}

export interface BannerMenuProps {
  /** Où poser le menu sur grand écran (sous son bouton) ; sur téléphone, il part du bas. */
  anchor: { top: number; right: number } | null;
  /** Bas du bandeau à l'ouverture : sur téléphone, la feuille s'arrête juste dessous. */
  bannerBottom: number | null;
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
  /** Ce que montre le bandeau, quand ce sont des cartes. */
  preview: BannerPreview | null;
  /** Vrai quand l'ordre du défilement suit la graine (plus d'une illustration qui défile). */
  canShuffle: boolean;
  /** L'adresse de l'image importée, s'il y en a une. */
  ownImage: string | undefined;
  imageMessage: string | null;
  logos: readonly SetLogo[];
  logoMessage: string | null;
  /** La dernière suppression, qu'on peut encore annuler quelques secondes. */
  undo: BannerUndo | null;
  onChange: (patch: Partial<BannerPrefs>) => void;
  onRedraw: () => void;
  /** Passe la galerie en mode « étoiler ses favorites ». */
  onPickRepresentatives: () => void;
  /** Passe la galerie en mode « choisir la carte du bandeau ». */
  onPickCard: () => void;
  onImportImage: (file: Blob) => void;
  /** Ouvre la fenêtre « Cadrer mon image » (format, ajustement, position, zoom). */
  onFrameImage: () => void;
  onResetImage: () => void;
  onAddLogos: (images: readonly Blob[]) => void;
  onRemoveLogo: (id: string) => void;
  onLogoMessage: (message: string) => void;
  onClose: () => void;
}

/** Les icônes des boutons carrés (traits de 2 px, comme celles du bandeau). */
const ICONS = {
  de: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" />
      <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="8.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  etoile: <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z" />,
  galerie: (
    <>
      <rect x="3" y="4" width="13" height="17" rx="2" />
      <path d="M14 13l7 3-3 1-1 3z" />
    </>
  ),
  dossier: <path d="M3 7h6l2 2h10v10H3z" />,
  coller: (
    <>
      <rect x="6" y="4" width="12" height="17" rx="2" />
      <path d="M9 4h6v3H9z" />
    </>
  ),
  cadrer: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  corbeille: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  plus: <path d="M12 5v14M5 12h14" />,
} as const;

function Icon({ name, size = 18 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}

/** Un bouton carré à icône : son nom dit ce qu'il fait, et le survol le rappelle. */
function IconButton(props: {
  label: string;
  icon: keyof typeof ICONS;
  onClick: () => void;
  expanded?: boolean;
  controls?: string;
}) {
  return (
    <button
      type="button"
      className="bandeau-menu__icone"
      aria-label={props.label}
      title={props.label}
      aria-expanded={props.expanded}
      aria-controls={props.controls}
      onClick={props.onClick}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** Une croix posée dans l'angle d'une vignette : petite à voir, assez grande à toucher. */
function RemoveButton(props: { label: string; title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="bandeau-menu__croix"
      aria-label={props.label}
      title={props.title}
      onClick={props.onClick}
    >
      <span aria-hidden="true">×</span>
    </button>
  );
}

/** Des pastilles à choix unique (`aria-pressed`). */
function Pills<T extends string>(props: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | null;
  onPick: (value: T) => void;
  columns?: number;
  disabled?: boolean;
}) {
  return (
    <div
      className="bandeau-menu__pastilles"
      role="group"
      aria-label={props.label}
      style={{ '--colonnes': props.columns ?? props.options.length } as React.CSSProperties}
    >
      {props.options.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={props.value === value}
          disabled={props.disabled}
          onClick={() => {
            props.onPick(value);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Le menu du bandeau d'une extension. En haut, l'aperçu de l'illustration du moment et ce
 * qu'on peut en faire (une autre au hasard, étoiler, choisir, son image) ; dessous, d'où
 * viennent les illustrations, l'affichage, le logo, la vitesse et le style. Sur téléphone, une
 * feuille qui s'arrête sous le bandeau, pour le voir changer ; sur ordinateur, une bulle sous
 * son bouton. Échap ou « Fermer » le referme.
 */
export function BannerMenu(props: BannerMenuProps) {
  const titleId = useId();
  const addPanel = useId();
  const sheet = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const imageFile = useRef<HTMLInputElement>(null);
  const logoFile = useRef<HTMLInputElement>(null);
  // La zone où coller soi-même, montrée quand le navigateur refuse de lire le presse-papiers.
  const [pasteZone, setPasteZone] = useState<'logo' | 'image' | null>(null);
  // Le petit menu du « + » des logos : un fichier de l'appareil, ou coller.
  const [adding, setAdding] = useState(false);
  // Un collage d'image refusé, dit près de « Mon image ».
  const [imageNote, setImageNote] = useState<string | null>(null);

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

  const { prefs } = props;
  const source = prefs.source;
  const randomSource = source !== 'image' && source !== 'chosen';

  /** Garde des images collées pour leur cible. */
  const take = (target: 'logo' | 'image', images: readonly Blob[]) => {
    setPasteZone(null);
    setAdding(false);
    // Une note de collage refusé ne doit pas cacher le résultat de l'import qui suit.
    if (target === 'image') setImageNote(null);
    if (target === 'logo') props.onAddLogos(images);
    else if (images[0]) props.onImportImage(images[0]);
  };
  const say = (target: 'logo' | 'image', message: string) => {
    if (target === 'logo') props.onLogoMessage(message);
    else setImageNote(message);
  };
  const paste = async (target: 'logo' | 'image') => {
    setImageNote(null);
    const images = await readClipboardImages();
    if (images === null) {
      setPasteZone(target);
      return;
    }
    if (images.length === 0) {
      say(target, 'Le presse-papiers ne contient pas d’image.');
      return;
    }
    take(target, images);
  };

  const pasteArea = (target: 'logo' | 'image') =>
    pasteZone === target && (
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
            say(target, 'Ce que tu as collé n’est pas une image.');
            return;
          }
          take(target, images);
        }}
      />
    );

  /**
   * D'où vient la carte montrée tant qu'aucune n'est choisie : les favorites (ou, sans étoile,
   * celles de la fiche), sinon les marquantes, sinon (l'extension n'en a aucune) les terrains.
   */
  const waitingCard = (shown: BannerSource): string => {
    switch (shown) {
      case 'favorites':
      case 'chosen':
        return props.favoriteCount > 0
          ? 'une de tes favorites'
          : 'une des cartes choisies pour l’extension';
      case 'emblematic':
        return 'une des marquantes';
      case 'all':
        return 'une des cartes de l’extension';
      case 'lands':
      case 'image':
        return 'un des terrains';
    }
  };

  /** La phrase qui dit d'où vient l'illustration du moment. */
  const cardSentence = (shown: BannerSource): string => {
    switch (source) {
      case 'favorites':
        if (props.favoriteCount > 1) {
          return `Au hasard parmi tes ${String(props.favoriteCount)} favorites, partagées avec la Partie.`;
        }
        if (props.favoriteCount === 1) return 'Ta seule favorite, partagée avec la Partie.';
        // Sans étoile : la fiche, sinon les marquantes, sinon (aucune) les terrains.
        if (shown === 'favorites') {
          return 'Aucune étoile : au hasard parmi les cartes choisies pour l’extension, en attendant.';
        }
        return shown === 'emblematic'
          ? 'Aucune étoile : au hasard parmi les marquantes, en attendant.'
          : 'Aucune étoile : au hasard parmi les terrains, en attendant.';
      case 'chosen':
        if (props.chosenName) {
          return 'Ta carte choisie, toujours la même. Touche l’aperçu ou le bouton pour en choisir une autre.';
        }
        return `Aucune carte choisie : ${waitingCard(shown)} en attendant. Touche l’aperçu ou le bouton pour la choisir.`;
      case 'lands':
      case 'image':
        return shown === 'emblematic'
          ? 'L’extension n’a pas de terrain à elle : au hasard parmi les marquantes.'
          : 'Au hasard parmi les terrains de l’extension.';
      case 'emblematic':
        return 'Au hasard parmi les marquantes : rares, mythiques, légendaires, sans bordure…';
      case 'all':
        return 'Au hasard parmi toutes les cartes de l’extension.';
    }
  };

  /** La phrase qui dit d'où viennent les illustrations qui défilent. */
  const stripSentence = (shown: BannerSource): string => {
    if (source === 'chosen') {
      return 'Aucune carte choisie : ces illustrations défilent en attendant. Touche l’aperçu ou le bouton pour la choisir.';
    }
    if (source === 'favorites' && shown === 'emblematic') {
      return 'Aucune étoile : les marquantes, l’une après l’autre, en attendant.';
    }
    return STRIP_SENTENCES[shown];
  };

  const chooseLabel = props.chosenName
    ? 'Choisir une autre carte dans la galerie'
    : 'Choisir une carte dans la galerie';

  /** Retire « Mon image » (la croix de la vignette, ou la corbeille) ; « Annuler » la remet. */
  const removeImage = () => {
    setImageNote(null);
    props.onResetImage();
    sheet.current?.focus();
  };

  /** L'aperçu de l'illustration du moment, et les boutons qui vont avec. */
  const preview = (): ReactNode => {
    if (source === 'image') {
      const image = props.ownImage;
      return (
        <div className="bandeau-menu__apercu">
          <div className="bandeau-menu__apercu-ligne bandeau-menu__apercu-ligne--outils">
            <div className="bandeau-menu__vignette-cadre">
              <div
                className={`bandeau-menu__vignette${image ? '' : ' bandeau-menu__vignette--vide'}`}
              >
                {image ? <img src={image} alt="" /> : <Icon name="dossier" size={22} />}
              </div>
              {image && (
                <RemoveButton
                  label="Retirer mon image"
                  title="Retirer mon image"
                  onClick={removeImage}
                />
              )}
            </div>
            <span className="bandeau-menu__apercu-texte">
              <strong>Mon image</strong>
              {!image && (
                <small>
                  Choisis une image sur l’appareil, ou colle-la. En attendant, le bandeau montre les
                  terrains.
                </small>
              )}
              {/* Une seule rangée : dossier, coller, « Cadrer » et corbeille, à la même hauteur. */}
              <span className="bandeau-menu__icones bandeau-menu__icones--ligne">
                <IconButton
                  label="Choisir une image sur l’appareil"
                  icon="dossier"
                  onClick={() => imageFile.current?.click()}
                />
                <IconButton
                  label="Coller une image"
                  icon="coller"
                  onClick={() => void paste('image')}
                />
                {image && (
                  <>
                    <button
                      type="button"
                      className="bandeau-menu__icone bandeau-menu__icone--texte"
                      aria-label="Cadrer mon image"
                      title="Cadrer mon image"
                      onClick={props.onFrameImage}
                    >
                      <Icon name="cadrer" />
                      Cadrer
                    </button>
                    <IconButton
                      label="Supprimer mon image"
                      icon="corbeille"
                      onClick={removeImage}
                    />
                  </>
                )}
              </span>
            </span>
            <input
              ref={imageFile}
              type="file"
              accept="image/*"
              hidden
              aria-label="Image à importer"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setImageNote(null);
                  props.onImportImage(file);
                }
                e.target.value = '';
              }}
            />
          </div>
          {/* Le cadrage enregistré, en une ligne : le format se choisit dans la fenêtre. */}
          {image && <p className="bandeau-menu__resume">{frameSummary(prefs.image)}</p>}
          {pasteArea('image')}
          {(imageNote ?? props.imageMessage) && (
            <p role="status">{imageNote ?? props.imageMessage}</p>
          )}
          <small className="bandeau-menu__note">
            Elle reste sur cet appareil : rien n’est envoyé.
          </small>
        </div>
      );
    }

    const shown = props.preview;
    const strip = shown?.kind === 'strip' ? shown : null;
    const card = shown?.kind === 'card' ? shown : null;
    // Une span (pas une div) : la vignette peut être dans un bouton.
    const thumbnail = strip ? (
      <span className="bandeau-menu__vignette bandeau-menu__vignette--bande">
        {strip.images.slice(0, 3).map((image, i) => (
          <img key={`${image}-${String(i)}`} src={image} alt="" />
        ))}
      </span>
    ) : (
      <span
        className={`bandeau-menu__vignette${card?.tall ? ' bandeau-menu__vignette--entiere' : ''}`}
      >
        {card && <img src={card.image} alt="" />}
      </span>
    );
    // Le dé : une autre carte au hasard, ou un autre ordre pour la bande. Jamais pour la carte
    // choisie : il n'y a pas de hasard.
    let redraw: ReactNode = null;
    if (randomSource && strip && props.canShuffle) {
      redraw = <IconButton label="Mélanger l’ordre" icon="de" onClick={props.onRedraw} />;
    } else if (randomSource && !strip && !props.scrolling) {
      redraw = <IconButton label="Une autre au hasard" icon="de" onClick={props.onRedraw} />;
    }
    return (
      <div className="bandeau-menu__apercu">
        <div className="bandeau-menu__apercu-ligne">
          {source === 'chosen' ? (
            // La vignette de la carte choisie ouvre aussi la galerie, comme le bouton, même
            // quand le bandeau défile en attendant qu'une carte soit choisie.
            <button
              type="button"
              className="bandeau-menu__vignette-bouton"
              aria-label={`${chooseLabel} (aperçu${card ? ` : ${card.name}` : ''})`}
              onClick={props.onPickCard}
            >
              {thumbnail}
              <span className="bandeau-menu__marque" aria-hidden="true">
                <Icon name="galerie" size={13} />
              </span>
            </button>
          ) : (
            thumbnail
          )}
          {strip ? (
            <span className="bandeau-menu__apercu-texte">
              <strong>Défilement</strong>
              <small>
                {strip.count > 1
                  ? `${String(strip.count)} illustrations, l’une après l’autre`
                  : '1 illustration'}
              </small>
              <small>{stripSentence(strip.source)}</small>
            </span>
          ) : (
            <span className="bandeau-menu__apercu-texte">
              <strong>{card?.name ?? 'Illustrations en chargement'}</strong>
              {card && <small>Illustration : {card.artist ?? 'artiste inconnu'}</small>}
              <small>{cardSentence(card?.source ?? source)}</small>
            </span>
          )}
          <span className="bandeau-menu__icones">
            {redraw}
            {source === 'favorites' && (
              <IconButton
                label="Étoiler des cartes dans la galerie"
                icon="etoile"
                onClick={props.onPickRepresentatives}
              />
            )}
            {source === 'chosen' && (
              <IconButton label={chooseLabel} icon="galerie" onClick={props.onPickCard} />
            )}
          </span>
        </div>
      </div>
    );
  };

  const currentStyle = props.styles.some((x) => x.id === prefs.style)
    ? prefs.style
    : (props.styles[0]?.id ?? null);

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
        ref={sheet}
        tabIndex={-1}
        className={`bandeau-menu__feuille${props.anchor ? ' bandeau-menu__feuille--ancree' : ''}`}
        style={
          {
            ...(props.anchor
              ? {
                  '--ancre-haut': `${String(props.anchor.top)}px`,
                  '--ancre-droite': `${String(props.anchor.right)}px`,
                }
              : {}),
            ...(props.bannerBottom !== null
              ? { '--feuille-haut': `${String(Math.round(props.bannerBottom))}px` }
              : {}),
          } as React.CSSProperties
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

        <h3 className="bandeau-menu__titre">Aperçu de l’illustration actuelle</h3>
        {preview()}

        <h3 className="bandeau-menu__titre">Choix d’illustration</h3>
        <div
          className="bandeau-menu__pastilles"
          role="group"
          aria-label="Choix d’illustration"
          style={{ '--colonnes': 3 } as React.CSSProperties}
        >
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={source === s.id}
              onClick={() => {
                setPasteZone(null);
                setImageNote(null);
                props.onChange({ source: s.id });
              }}
            >
              {s.star && <span aria-hidden="true">★ </span>}
              {s.label}
            </button>
          ))}
        </div>

        <div className="bandeau-menu__colonnes">
          <div className="bandeau-menu__colonne">
            <h3 className="bandeau-menu__titre">Affichage</h3>
            <Pills
              label="Affichage"
              options={[
                ['one', 'Unique'],
                ['scroll', 'Défilement'],
              ]}
              value={prefs.display}
              disabled={!randomSource}
              onPick={(display) => {
                props.onChange({ display });
              }}
            />
          </div>
          <div className="bandeau-menu__colonne">
            <h3 className="bandeau-menu__titre">Logo</h3>
            <div className="bandeau-menu__logos" role="group" aria-label="Logo montré">
              <button
                type="button"
                className="bandeau-menu__pastille"
                aria-pressed={prefs.logo === null}
                onClick={() => {
                  props.onChange({ logo: null });
                }}
              >
                Titre
              </button>
              {props.logos.map((logo, i) => (
                <span key={logo.id} className="bandeau-menu__logo">
                  <button
                    type="button"
                    className="bandeau-menu__pastille"
                    aria-pressed={prefs.logo === logo.id}
                    aria-label={`Logo ${String(i + 1)}`}
                    onClick={() => {
                      props.onChange({ logo: logo.id });
                    }}
                  >
                    <img src={logo.url} alt="" />
                  </button>
                  <RemoveButton
                    label={`Retirer le logo ${String(i + 1)}`}
                    title="Retirer ce logo"
                    onClick={() => {
                      props.onRemoveLogo(logo.id);
                      sheet.current?.focus();
                    }}
                  />
                </span>
              ))}
              <IconButton
                label="Ajouter un logo"
                icon="plus"
                expanded={adding}
                controls={addPanel}
                onClick={() => {
                  setAdding((v) => !v);
                }}
              />
            </div>
          </div>
        </div>
        {adding && (
          <div
            id={addPanel}
            className="bandeau-menu__ajout"
            role="group"
            aria-label="Ajouter un logo"
          >
            <div className="bandeau-menu__boutons">
              <button
                type="button"
                className="button-secondary"
                onClick={() => logoFile.current?.click()}
              >
                Fichier de l’appareil
              </button>
              <button type="button" className="button-secondary" onClick={() => void paste('logo')}>
                Coller une image
              </button>
            </div>
            <small className="bandeau-menu__note">
              Tes logos et tes images restent sur cet appareil : ni envoyés, ni partagés.
            </small>
          </div>
        )}
        <input
          ref={logoFile}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-label="Logos à importer"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length > 0) {
              setAdding(false);
              props.onAddLogos(files);
            }
            e.target.value = '';
          }}
        />
        {pasteArea('logo')}
        {props.logoMessage && <p role="status">{props.logoMessage}</p>}

        {props.scrolling && (
          <div className="bandeau-menu__groupe">
            <h3 className="bandeau-menu__titre">Vitesse du défilement</h3>
            <Pills
              label="Vitesse du défilement"
              options={[
                ['lente', 'Lente'],
                ['normale', 'Normale'],
                ['rapide', 'Rapide'],
              ]}
              value={prefs.speed}
              onPick={(speed) => {
                props.onChange({ speed });
              }}
            />
            <small className="bandeau-menu__note">
              Arrêté si l’appareil ou les Réglages demandent moins d’animations.
            </small>
          </div>
        )}

        {props.styles.length > 1 && (
          <div className="bandeau-menu__groupe">
            <h3 className="bandeau-menu__titre">Style</h3>
            <Pills
              label="Style"
              options={props.styles.map((s) => [s.id, s.label] as const)}
              value={currentStyle}
              columns={Math.min(props.styles.length, 3)}
              onPick={(style) => {
                props.onChange({ style });
              }}
            />
          </div>
        )}

        {/* Toujours là, pour que l'annonce soit lue quand le message y apparaît. */}
        <div className="bandeau-menu__statut" role="status">
          {props.undo && (
            <div className="bandeau-menu__annuler">
              <span>{props.undo.message}</span>
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  props.undo?.onUndo();
                  sheet.current?.focus();
                }}
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
