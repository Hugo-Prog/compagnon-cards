import type { CSSProperties, ReactNode } from 'react';
import type { RecognizedGesture } from '../../domain/boosters/gestures';
import { CHARGE_FULL_MS, CHARGE_SHOW_MS, useSachetGestures } from './use-sachet-gestures';

/*
 * La zone des gestes autour du sachet du milieu : elle capte le pointeur (voir
 * `useSachetGestures`), dessine l'anneau de l'appui long et, au premier scellé, les tracés
 * lumineux du guide (maquette « Gestes ») : 1. le long du haut, 2. en travers.
 */

export interface SachetGestureZoneProps {
  /** Faux pendant une ouverture, ou sur un booster déjà ouvert. */
  enabled: boolean;
  onGesture: (gesture: RecognizedGesture) => void;
  /** Faux quand on réduit les animations : l'anneau et le guide apparaissent en fondu. */
  motion: boolean;
  /** Affiche les tracés du guide des gestes. */
  guide: boolean;
  children: ReactNode;
}

export function SachetGestureZone({
  enabled,
  onGesture,
  motion,
  guide,
  children,
}: SachetGestureZoneProps) {
  const { handlers, charging } = useSachetGestures({ enabled, onGesture });
  const classes = ['geste', motion ? 'geste--anime' : 'geste--fondu'];
  if (charging) classes.push('geste--charge');
  if (!enabled) classes.push('geste--inactif');
  return (
    <div
      className={classes.join(' ')}
      style={{ '--charge': `${String(CHARGE_FULL_MS - CHARGE_SHOW_MS)}ms` } as CSSProperties}
      {...handlers}
      // Un appui long charge l'ouverture : pas de menu contextuel (Android, clic droit).
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      {children}
      <svg
        className="geste__anneau"
        viewBox="0 0 220 350"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="214" height="344" rx="14" pathLength={100} />
      </svg>
      {guide && <GestureTraces />}
    </div>
  );
}

/**
 * Les tracés lumineux du guide, sur le sachet : le long du haut (1), sur la bande métallique,
 * puis en travers (2), sous la fenêtre de l'illustration : aucun tracé ne passe sur elle.
 */
export function GestureTraces() {
  return (
    <span className="geste__guide" aria-hidden="true">
      <svg viewBox="0 0 210 340" preserveAspectRatio="none" className="geste__traces">
        <g className="geste__trace geste__trace--haut">
          <path d="M24 22 L186 22" />
          <text x="10" y="27">
            1
          </text>
        </g>
        <g className="geste__trace geste__trace--travers">
          <path d="M24 252 L186 292" />
          <text x="190" y="306">
            2
          </text>
        </g>
      </svg>
      <span className="geste__doigt geste__doigt--haut" />
      <span className="geste__doigt geste__doigt--travers" />
    </span>
  );
}
