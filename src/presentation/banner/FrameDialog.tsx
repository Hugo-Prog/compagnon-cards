import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import type { SetStyle } from '../../domain/sets/set-style';
import { MAX_IMAGE_ZOOM, type ImageFrame } from './banner-prefs';
import { ScreenBackdrop } from './ScreenBackdrop';

const POSITIONS: readonly { label: string; x: number }[] = [
  { label: 'Gauche', x: 0 },
  { label: 'Centre', x: 50 },
  { label: 'Droite', x: 100 },
];

/**
 * Cadrer « Mon image » sur tout l'écran : entière ou remplissant l'écran, à gauche, au centre
 * ou à droite, agrandie, et l'on fait glisser l'image pour choisir la partie gardée. Aperçu sur
 * ordinateur et sur téléphone côte à côte.
 */
export function FrameDialog({
  image,
  style,
  initial,
  onSave,
  onCancel,
}: {
  image: string;
  style: SetStyle;
  initial: ImageFrame;
  onSave: (frame: ImageFrame) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [frame, setFrame] = useState<ImageFrame>({ ...initial, format: 'ecran' });
  const drag = useRef<{
    x: number;
    y: number;
    frame: ImageFrame;
    width: number;
    height: number;
  } | null>(null);
  const patch = (next: Partial<ImageFrame>) => {
    setFrame((f) => ({ ...f, ...next }));
  };

  useEffect(() => {
    closeButton.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  // Faire glisser l'image : le point gardé suit le doigt (vers la gauche, on voit plus à droite).
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, frame, width: rect.width, height: rect.height };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || start.width === 0 || start.height === 0) return;
    const dx = ((e.clientX - start.x) / start.width) * 100;
    const dy = ((e.clientY - start.y) / start.height) * 100;
    patch({
      x: Math.min(100, Math.max(0, start.frame.x - dx)),
      y: Math.min(100, Math.max(0, start.frame.y - dy)),
    });
  };
  const endDrag = () => {
    drag.current = null;
  };

  return (
    <div className="fenetre">
      <button
        type="button"
        className="fenetre__voile voile-plein"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onCancel}
      />
      <section
        className="fenetre__panneau cadrage"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="fenetre__tete">
          <h2 id={titleId}>Cadrer mon image</h2>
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
        <div className="cadrage__apercus">
          <div
            className="cadrage__ordinateur"
            role="img"
            aria-label="Aperçu sur ordinateur : fais glisser pour choisir la partie gardée"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <ScreenBackdrop image={image} frame={frame} style={style} className="cadrage__fond" />
            <span className="cadrage__etiquette">Ordinateur</span>
          </div>
          <div className="cadrage__telephone" role="img" aria-label="Aperçu sur téléphone">
            <ScreenBackdrop image={image} frame={frame} style={style} className="cadrage__fond" />
            <span className="cadrage__etiquette">Téléphone</span>
          </div>
        </div>
        <p className="settings__meta">Fais glisser l’image pour choisir la partie gardée.</p>

        <fieldset className="cadrage__groupe">
          <legend>Ajustement</legend>
          <div className="bandeau-menu__pastilles">
            {(
              [
                ['entiere', 'Entière'],
                ['remplir', 'Remplir l’écran'],
              ] as const
            ).map(([fit, label]) => (
              <button
                key={fit}
                type="button"
                aria-pressed={frame.fit === fit}
                onClick={() => {
                  patch({ fit });
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <small className="bandeau-menu__note">
            Entière : toute l’image se voit, le reste prend la couleur de l’extension. Remplir :
            l’image couvre l’écran, rognée.
          </small>
        </fieldset>

        <fieldset className="cadrage__groupe">
          <legend>Position</legend>
          <div className="bandeau-menu__pastilles">
            {POSITIONS.map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={frame.x === p.x}
                onClick={() => {
                  patch({ x: p.x });
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="cadrage__groupe">
          <legend>Zoom</legend>
          <div className="zoom-cartes">
            <button
              type="button"
              className="zoom-cartes__bouton"
              aria-label="Moins de zoom"
              disabled={frame.zoom <= 1}
              onClick={() => {
                patch({ zoom: Math.max(1, Math.round((frame.zoom - 0.25) * 100) / 100) });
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
              onChange={(e) => {
                patch({ zoom: Number(e.target.value) });
              }}
            />
            <button
              type="button"
              className="zoom-cartes__bouton"
              aria-label="Plus de zoom"
              disabled={frame.zoom >= MAX_IMAGE_ZOOM}
              onClick={() => {
                patch({
                  zoom: Math.min(MAX_IMAGE_ZOOM, Math.round((frame.zoom + 0.25) * 100) / 100),
                });
              }}
            >
              +
            </button>
          </div>
        </fieldset>

        <div className="cadrage__actions">
          <button type="button" className="button-secondary" onClick={onCancel}>
            Annuler
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(frame);
            }}
          >
            Enregistrer
          </button>
        </div>
      </section>
    </div>
  );
}
