import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { SetStyle } from '../../domain/sets/set-style';
import { MEDIUM_SCREEN, useMediaQuery, useWideScreen } from '../app/use-wide-screen';
import { MAX_IMAGE_ZOOM, type ImageFrame } from './banner-prefs';
import { useImageSize } from './FramedImage';
import {
  clampZoom,
  FIT_LABELS,
  fitSentence,
  FORMAT_LABELS,
  frameBox,
  framingAdvice,
  imageShape,
  POSITIONS,
  ratioOf,
  shapeLabel,
  suggestFrame,
  zoomLabel,
  type Device,
  type Size,
} from './image-framing';
import { PagePreview, type PreviewPage } from './PagePreview';

/** Le pas des boutons − et + du zoom. */
const ZOOM_STEP = 0.25;

/** La taille des petits dessins (un écran en réduction), en pixels. */
const PICTO: Size = { width: 44, height: 26 };
/** La part de l'écran que prend le bandeau, sur ces dessins. */
const PICTO_BANNER = 8;

/** Ce qu'on peut atteindre à la tabulation dans la fenêtre (l'aperçu, inerte, n'en est pas). */
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]):not([hidden]), [tabindex="0"]';

/**
 * Un groupe à choix unique (`radiogroup`) : un seul bouton coché, les flèches passent de l'un à
 * l'autre, la tabulation n'entre qu'une fois dans le groupe.
 */
function Choices<T extends string | number>({
  label,
  className,
  value,
  options,
  onPick,
}: {
  label: string;
  className: string;
  value: T | null;
  options: readonly { value: T; name: string; content: ReactNode }[];
  onPick: (value: T) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const checked = options.findIndex((o) => o.value === value);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (step === 0) return;
    e.preventDefault();
    const from = Math.max(
      0,
      [...(group.current?.querySelectorAll('button') ?? [])].indexOf(
        document.activeElement as HTMLButtonElement,
      ),
    );
    const next = (from + step + options.length) % options.length;
    const option = options[next];
    if (!option) return;
    onPick(option.value);
    group.current?.querySelectorAll('button')[next]?.focus();
  };
  return (
    // Les flèches sont celles d'un groupe de boutons radio (WAI-ARIA).
    <div
      ref={group}
      className={className}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
    >
      {options.map((option, i) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-label={option.name}
          tabIndex={i === Math.max(0, checked) ? 0 : -1}
          onClick={() => {
            onPick(option.value);
          }}
        >
          {option.content}
        </button>
      ))}
    </div>
  );
}

/** Un interrupteur (`switch`) : allumé ou éteint, avec son libellé. */
function Switch(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      className="cadrage__interrupteur"
      aria-checked={props.checked}
      onClick={() => {
        props.onChange(!props.checked);
      }}
    >
      <span className="cadrage__bascule" aria-hidden="true" />
      {props.label}
    </button>
  );
}

/** Le petit dessin d'un format : le bandeau seul en couleur, ou tout l'écran, et des cartes. */
function FormatPicto({ format }: { format: ImageFrame['format'] }) {
  return (
    <span className={`cadrage__picto cadrage__picto--${format}`} aria-hidden="true">
      <span className="cadrage__picto-image" />
      <span className="cadrage__picto-cartes">
        <span />
        <span />
        <span />
        <span />
      </span>
    </span>
  );
}

/** Le petit dessin d'une position : où l'image se cale dans sa zone, avec ce cadrage. */
function PositionPicto({ frame, ratio }: { frame: ImageFrame; ratio: number | undefined }) {
  const zone: Size =
    frame.format === 'ecran' ? PICTO : { width: PICTO.width, height: PICTO_BANNER };
  // Le dessin ne montre que la partie de l'image qui tient dans la zone.
  const box = ratio === undefined ? undefined : frameBox(frame, ratio, zone);
  const left = box ? Math.max(0, box.left) : 0;
  const top = box ? Math.max(0, box.top) : 0;
  const style: CSSProperties = box
    ? {
        left: `${String(left)}px`,
        top: `${String(top)}px`,
        width: `${String(Math.max(2, Math.min(zone.width, box.left + box.width) - left))}px`,
        height: `${String(Math.max(2, Math.min(zone.height, box.top + box.height) - top))}px`,
      }
    : { inset: 0 };
  return (
    <span className="cadrage__picto" aria-hidden="true">
      <span className="cadrage__picto-image" style={style} />
    </span>
  );
}

/**
 * « Cadrer mon image » : un seul aperçu, celui de l'écran où l'on est (la vraie page de
 * l'extension, réduite), et les réglages à côté : le format (bandeau seulement ou tout l'écran),
 * l'ajustement, la position, le zoom, le rognage des bords. On déplace l'image dans l'aperçu. À
 * l'import, les réglages sont proposés selon la forme de l'image ; « Annuler » ne garde rien.
 */
export function FrameDialog({
  image,
  name,
  style,
  initial,
  fresh = false,
  setName,
  page,
  measurePage,
  message = null,
  onReplace,
  onSave,
  onCancel,
}: {
  /** L'adresse de l'image à cadrer. */
  image: string;
  /** Le nom de son fichier, s'il est connu. */
  name: string | null;
  style: SetStyle;
  initial: ImageFrame;
  /** Une image qu'on vient d'importer : ses réglages sont proposés selon sa forme. */
  fresh?: boolean;
  setName: string;
  page: PreviewPage;
  /** La taille de la page de l'extension sur cet écran (le menu de gauche n'en est pas). */
  measurePage: () => Size;
  /** Pourquoi le fichier choisi avec « Changer » est refusé (pas une image, trop lourd). */
  message?: string | null;
  /** « Changer » : une autre image, choisie sur l'appareil. */
  onReplace: (file: File) => void;
  onSave: (frame: ImageFrame) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const wide = useWideScreen();
  // Entre le téléphone et l'ordinateur (tablette, fenêtre étroite) : la disposition du téléphone,
  // mais pas son nom.
  const medium = useMediaQuery(MEDIUM_SCREEN);
  const device: Device = wide ? 'ordinateur' : 'telephone';
  const [frame, setFrame] = useState<ImageFrame>({ ...initial, name });
  // Une simple aide de l'aperçu, jamais enregistrée.
  const [seeThrough, setSeeThrough] = useState(true);
  const { size, onLoad } = useImageSize(image);
  const ratio = ratioOf(size);
  const suggested = useRef(false);
  // Un fichier qui se dit image mais ne se lit pas (abîmé) : rien à cadrer, rien à enregistrer.
  const [unreadable, setUnreadable] = useState(false);
  const [pageSize, setPageSize] = useState<Size>(measurePage);
  const patch = (next: Partial<ImageFrame>) => {
    setFrame((f) => ({ ...f, ...next }));
  };

  useEffect(() => {
    closeButton.current?.focus();
  }, []);
  // L'aperçu suit la fenêtre du navigateur quand elle change de taille.
  useEffect(() => {
    const onResize = () => {
      setPageSize(measurePage());
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, [measurePage]);
  // Échap annule, où que soit le focus. Marqué comme traité : le menu du bandeau, dessous, ne se
  // ferme pas aussi.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onCancel();
    };
    // En phase de capture : avant le menu du bandeau, ouvert dessous, qui écoute aussi Échap.
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onCancel]);

  /** Piège de focus : la tabulation tourne dans la fenêtre. */
  const trapFocus = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
      (el) => !el.closest('[inert]'),
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !panel.current?.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !panel.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const shape = size ? imageShape(size) : undefined;
  const screen = frame.format === 'ecran';
  // Ce qui cache l'image sous le bandeau : les cartes de la Galerie, le contenu des autres onglets.
  const content = page.tab === 'galerie' ? 'Cartes' : 'Contenu';

  return (
    <div className="fenetre cadrage-fenetre">
      <button
        type="button"
        className="fenetre__voile voile-plein"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onCancel}
      />
      {/* La touche Tab est celle du piège de focus d'une fenêtre modale. */}
      <section
        ref={panel}
        className="fenetre__panneau cadrage"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trapFocus}
      >
        <div className="cadrage__tete">
          <div>
            <h2 id={titleId}>Cadrer mon image</h2>
            <small>
              {wide
                ? `${setName} · aperçu de cet écran d’ordinateur, avec la vraie page de l’extension`
                : `Aperçu de ${medium ? 'cet écran' : 'ce téléphone'} · ${setName}`}
            </small>
          </div>
          <button
            ref={closeButton}
            type="button"
            className="fenetre__fermer"
            aria-label="Fermer"
            onClick={onCancel}
          >
            ×
          </button>
        </div>

        {/* Le corps défile si l'écran manque de hauteur ; le titre et le pied restent en place. */}
        <div className="cadrage__corps">
          <div className="cadrage__grille">
            <div className="cadrage__fichier">
              <span className="cadrage__vignette">
                <img
                  src={image}
                  alt=""
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    onLoad(img);
                    // À l'import, les réglages proposés dépendent de la forme de l'image.
                    const loaded = { width: img.naturalWidth, height: img.naturalHeight };
                    if (!fresh || suggested.current || ratioOf(loaded) === undefined) return;
                    suggested.current = true;
                    setFrame({ ...suggestFrame(imageShape(loaded), device), name });
                  }}
                  onError={() => {
                    setUnreadable(true);
                  }}
                />
              </span>
              <span className="cadrage__nom">
                <strong>{name ?? 'Mon image'}</strong>
                {size && <span className="cadrage__forme">{shapeLabel(size)}</span>}
              </span>
              <button
                type="button"
                className="button-secondary cadrage__changer"
                onClick={() => fileInput.current?.click()}
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 6h6l2 2h10v11H3z" />
                </svg>
                Changer
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                hidden
                aria-label="Autre image à cadrer"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onReplace(file);
                  e.target.value = '';
                }}
              />
              {unreadable && (
                <p className="cadrage__message cadrage__message--erreur" role="alert">
                  Cette image ne peut pas être lue. Choisis-en une autre avec « Changer ».
                </p>
              )}
              {message !== null && (
                <p className="cadrage__message" role="status">
                  {message}
                </p>
              )}
            </div>

            <div className="cadrage__apercu">
              <PagePreview
                image={image}
                frame={frame}
                ratio={ratio}
                style={style}
                page={page}
                size={pageSize}
                wide={wide}
                seeThrough={seeThrough}
                onChange={setFrame}
              />
            </div>

            <div className="cadrage__reglages">
              <div className="cadrage__groupe">
                <small className="cadrage__titre">Format</small>
                <Choices
                  label="Format"
                  className="cadrage__tuiles cadrage__tuiles--format"
                  value={frame.format}
                  onPick={(format) => {
                    patch({ format });
                  }}
                  options={(
                    [
                      ['bandeau', 'l’image en haut, les cartes sur fond uni'],
                      ['ecran', 'l’image derrière toute la page'],
                    ] as const
                  ).map(([format, detail]) => ({
                    value: format,
                    name: FORMAT_LABELS[format],
                    content: (
                      <>
                        <FormatPicto format={format} />
                        <span className="cadrage__tuile-texte">
                          <strong>{FORMAT_LABELS[format]}</strong>
                          <small>{detail}</small>
                        </span>
                      </>
                    ),
                  }))}
                />
              </div>

              <div className="cadrage__groupe">
                <small className="cadrage__titre">Ajustement</small>
                <Choices
                  label="Ajustement"
                  className="cadrage__pastilles"
                  value={frame.fit}
                  onPick={(fit) => {
                    patch({ fit });
                  }}
                  options={(['entiere', 'remplir'] as const).map((fit) => ({
                    value: fit,
                    name: FIT_LABELS[fit],
                    content: FIT_LABELS[fit],
                  }))}
                />
                <small className="cadrage__note cadrage__note--ajustement">
                  {fitSentence(frame.fit)}
                </small>
              </div>

              <div className="cadrage__groupe">
                <small className="cadrage__titre">Position</small>
                <Choices
                  label="Position"
                  className="cadrage__tuiles cadrage__tuiles--position"
                  value={frame.x}
                  onPick={(x) => {
                    patch({ x });
                  }}
                  options={POSITIONS.map((p) => ({
                    value: p.x,
                    name: p.label,
                    content: (
                      <>
                        <PositionPicto frame={{ ...frame, x: p.x }} ratio={ratio} />
                        {p.label}
                      </>
                    ),
                  }))}
                />
              </div>
            </div>

            <div className="cadrage__suite">
              <div className="cadrage__groupe">
                <small className="cadrage__titre">Zoom</small>
                <div className="cadrage__zoom">
                  <button
                    type="button"
                    className="cadrage__zoom-bouton"
                    aria-label="Moins de zoom"
                    disabled={frame.zoom <= 1}
                    onClick={() => {
                      patch({ zoom: clampZoom(frame.zoom - ZOOM_STEP) });
                    }}
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={MAX_IMAGE_ZOOM}
                    step={0.05}
                    value={frame.zoom}
                    aria-label="Zoom de l’image"
                    aria-valuetext={zoomLabel(frame.zoom)}
                    onChange={(e) => {
                      patch({ zoom: clampZoom(Number(e.target.value)) });
                    }}
                  />
                  <button
                    type="button"
                    className="cadrage__zoom-bouton"
                    aria-label="Plus de zoom"
                    disabled={frame.zoom >= MAX_IMAGE_ZOOM}
                    onClick={() => {
                      patch({ zoom: clampZoom(frame.zoom + ZOOM_STEP) });
                    }}
                  >
                    +
                  </button>
                  <strong className="cadrage__zoom-valeur">{zoomLabel(frame.zoom)}</strong>
                </div>
              </div>
              {shape && (
                <p className="cadrage__conseil">
                  <span aria-hidden="true">i</span>
                  <span>{framingAdvice(shape, device, frame.format)}</span>
                </p>
              )}
              <Switch
                label="Rogner les bords blancs (4 % autour)"
                checked={frame.trim}
                onChange={(trim) => {
                  patch({ trim });
                }}
              />
            </div>

            <div className="cadrage__legende">
              {screen ? (
                <>
                  <Switch
                    label={`${content} en transparence${wide ? '' : ' (zone en pointillés)'}`}
                    checked={seeThrough}
                    onChange={setSeeThrough}
                  />
                  {wide && (
                    <span className="cadrage__cle">
                      <span aria-hidden="true" />
                      {page.tab === 'galerie' ? 'la zone des cartes' : 'la zone du contenu'} :
                      l’image y passe derrière
                    </span>
                  )}
                </>
              ) : (
                <span>
                  {wide
                    ? 'Bandeau seulement : l’image s’arrête sous le titre, les cartes restent sur le fond uni. Rien n’est caché par les cartes.'
                    : 'Bandeau seulement : les cartes restent sur le fond uni, rien n’est caché.'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="cadrage__pied">
          <small>L’image reste sur cet appareil : elle n’est envoyée nulle part.</small>
          <div className="cadrage__actions">
            <button type="button" className="button-secondary" onClick={onCancel}>
              Annuler
            </button>
            <button
              type="button"
              disabled={unreadable}
              onClick={() => {
                onSave(frame);
              }}
            >
              Enregistrer
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
