import { useEffect, useId, useRef, useState } from 'react';
import { AMBIANCES, type AmbianceId } from '../../domain/sets/ambiance';
import {
  clampView,
  coverScale,
  initialView,
  MAX_ZOOM,
  moveView,
  outputSize,
  sourceRect,
  zoomView,
  type CropView,
  type Size,
} from './crop-geometry';
import { shrinkImage } from './shrink-image';

interface CropDialogProps {
  file: File;
  /** Adresse locale (blob:) de l'image, créée et libérée par l'écran qui ouvre le recadrage. */
  url: string;
  /** L'extension proposée : celle du joueur depuis lequel on importe. */
  ambiance: AmbianceId;
  /** Une moitié d'écran de partie, en pixels d'écran : le cadre en reprend les proportions. */
  half: Size;
  onSave: (ambiance: AmbianceId, image: Blob) => void;
  onCancel: () => void;
}

/** Découpe ce que montre le cadre, à la taille réelle de la moitié d'écran. Null sans canvas. */
async function cropToBlob(
  img: HTMLImageElement,
  view: CropView,
  image: Size,
  frame: Size,
  half: Size,
): Promise<Blob | null> {
  const out = outputSize(half, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = out.width;
  canvas.height = out.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const r = sourceRect(view, image, frame);
  context.drawImage(img, r.x, r.y, r.width, r.height, 0, 0, out.width, out.height);
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, type, 0.85);
    });
  const webp = await encode('image/webp');
  return webp?.type === 'image/webp' ? webp : encode('image/jpeg');
}

/**
 * Recadrer une image importée au format d'une moitié d'écran de partie : on la fait glisser,
 * on zoome (deux doigts, molette, curseur ou touches + et −), puis on choisit son extension.
 * L'aperçu montre l'image assombrie comme pendant la partie, avec un total par-dessus.
 */
export function CropDialog({ file, url, ambiance, half, onSave, onCancel }: CropDialogProps) {
  const titleId = useId();
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [image, setImage] = useState<Size | null>(null);
  const [frame, setFrame] = useState<Size | null>(null);
  const [view, setView] = useState<CropView | null>(null);
  const [extension, setExtension] = useState<AmbianceId>(ambiance);
  const [saving, setSaving] = useState(false);

  // Le cadre suit la place disponible (rotation de l'écran comprise).
  useEffect(() => {
    const element = frameRef.current;
    element?.focus();
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const r = element.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setFrame({ width: r.width, height: r.height });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const ready = image && frame;
  const current = ready ? clampView(view ?? initialView(image, frame), image, frame) : null;
  const update = (next: (v: CropView, image: Size, frame: Size) => CropView) => {
    if (current && image && frame) setView(next(current, image, frame));
  };
  const pointIn = (clientX: number, clientY: number) => {
    const r = frameRef.current?.getBoundingClientRect();
    return r ? { x: clientX - r.left, y: clientY - r.top } : { x: 0, y: 0 };
  };

  const save = async () => {
    setSaving(true);
    let cropped: Blob | null = null;
    if (current && image && frame && imgRef.current) {
      cropped = await cropToBlob(imgRef.current, current, image, frame, half).catch(() => null);
    }
    onSave(extension, cropped ?? (await shrinkImage(file)));
  };

  const scale = current && image && frame ? coverScale(image, frame) * current.zoom : 0;

  return (
    <div
      className="recadrage"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          // Marqué comme traité : le menu de la partie, dessous, ne doit pas reculer aussi.
          e.preventDefault();
          onCancel();
        }
      }}
    >
      <div className="recadrage__panneau">
        <h2 id={titleId} className="partie__titre">
          Recadrer l'image
        </h2>
        <p className="recadrage__aide">
          Fais glisser l'image et zoome : le cadre montre la moitié d'écran d'un joueur.
        </p>
        <div
          ref={frameRef}
          className="recadrage__cadre"
          style={{ '--cadre-ratio': String(half.width / half.height) } as React.CSSProperties}
          tabIndex={0}
          role="group"
          aria-label="Cadre de l'image : flèches pour la déplacer, + et − pour zoomer"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={(e) => {
            const previous = pointers.current.get(e.pointerId);
            if (!previous) return;
            const others = [...pointers.current].filter(([id]) => id !== e.pointerId);
            const [other] = others.map(([, p]) => p);
            if (other) {
              // Deux doigts : l'écart entre eux règle le zoom, autour de leur milieu.
              const before = Math.hypot(previous.x - other.x, previous.y - other.y);
              const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
              const mid = pointIn((e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
              if (before > 0) {
                update((v, i, f) => zoomView(v, (v.zoom * after) / before, i, f, mid.x, mid.y));
              }
            } else {
              update((v, i, f) =>
                moveView(v, e.clientX - previous.x, e.clientY - previous.y, i, f),
              );
            }
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
          }}
          onPointerCancel={(e) => {
            pointers.current.delete(e.pointerId);
          }}
          onWheel={(e) => {
            const at = pointIn(e.clientX, e.clientY);
            update((v, i, f) =>
              zoomView(v, v.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), i, f, at.x, at.y),
            );
          }}
          onKeyDown={(e) => {
            const moves: Record<string, [number, number]> = {
              ArrowLeft: [16, 0],
              ArrowRight: [-16, 0],
              ArrowUp: [0, 16],
              ArrowDown: [0, -16],
            };
            const move = moves[e.key];
            if (move) {
              e.preventDefault();
              update((v, i, f) => moveView(v, move[0], move[1], i, f));
            } else if (e.key === '+' || e.key === '=') {
              update((v, i, f) => zoomView(v, v.zoom * 1.2, i, f));
            } else if (e.key === '-') {
              update((v, i, f) => zoomView(v, v.zoom / 1.2, i, f));
            }
          }}
        >
          <img
            ref={imgRef}
            src={url}
            alt=""
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth > 0 && naturalHeight > 0) {
                setImage({ width: naturalWidth, height: naturalHeight });
              }
            }}
            style={
              current && image
                ? {
                    width: image.width * scale,
                    height: image.height * scale,
                    transform: `translate(${String(current.x)}px, ${String(current.y)}px)`,
                  }
                : undefined
            }
          />
          <span className="recadrage__apercu" aria-hidden="true">
            20
          </span>
        </div>

        <label className="recadrage__zoom">
          Zoom
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={current?.zoom ?? 1}
            disabled={!current}
            onChange={(e) => {
              const zoom = Number(e.target.value);
              update((v, i, f) => zoomView(v, zoom, i, f));
            }}
          />
        </label>

        <label className="recadrage__extension">
          Extension
          <select
            value={extension}
            onChange={(e) => {
              setExtension(AMBIANCES.find((a) => a.id === e.target.value)?.id ?? ambiance);
            }}
          >
            {AMBIANCES.map((a) => (
              <option key={a.id} value={a.id}>
                {a.forSets}
              </option>
            ))}
          </select>
        </label>

        <div className="pool__buttons">
          <button type="button" disabled={saving} onClick={() => void save()}>
            Enregistrer
          </button>
          <button type="button" className="button-secondary" onClick={onCancel}>
            Annuler
          </button>
        </div>
        <small className="recadrage__aide">
          L'image reste sur cet appareil : elle n'est envoyée nulle part.
        </small>
      </div>
    </div>
  );
}
