import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { OpeningEffect } from '../../../domain/boosters/opening-effects';
import { effectDuration, OPENING_EFFECTS } from './effects';

/*
 * La scène où un booster s'ouvre : le sachet, les cartes face cachée derrière lui, et les
 * décors de l'effet par-dessus. L'animation est en CSS ; un minuteur annonce la fin
 * (`onDone`) et s'arrête si la scène disparaît avant. Animations réduites : un simple fondu.
 * À la fin, les cartes sont au milieu, comme le paquet face cachée qui prend le relais.
 */

export interface OpeningStageProps {
  effect: OpeningEffect;
  /** Faux quand on réduit les animations : un fondu, sans décor. */
  motion: boolean;
  /** Effet « charge » après un appui long qui a rempli l'anneau : l'éclat seul. */
  charged?: boolean | undefined;
  /** Le sachet à ouvrir. */
  sachet: ReactNode;
  /** Les cartes face cachée qui en sortent. */
  pile: ReactNode;
  /** Les variables de style de l'extension (couleurs du sachet, pour les morceaux et la case). */
  styleVariables?: Record<string, string> | undefined;
  /** L'effet est fini : les cartes sont prêtes à être révélées. */
  onDone: () => void;
}

export function OpeningStage({
  effect,
  motion,
  charged = false,
  sachet,
  pile,
  styleVariables,
  onDone,
}: OpeningStageProps) {
  const duration = effectDuration(effect, { motion, charged });
  // La dernière fonction de fin, sans relancer le minuteur à chaque rendu.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      done.current();
    }, duration);
    return () => {
      clearTimeout(timer);
    };
  }, [duration, effect]);

  const { Layers } = OPENING_EFFECTS[effect];
  const classes = ['ouverture', motion ? `ouverture--${effect}` : 'ouverture--fondu'];
  if (motion && charged && effect === 'charge') classes.push('ouverture--chargee');
  return (
    <div
      className={classes.join(' ')}
      data-effet={effect}
      style={{ ...styleVariables, '--duree': `${String(duration)}ms` } as CSSProperties}
    >
      <div className="ouverture__cartes">{pile}</div>
      <div className="ouverture__sachet">{sachet}</div>
      {motion && (
        <div className="ouverture__fx" aria-hidden="true">
          <Layers charged={charged} />
        </div>
      )}
    </div>
  );
}
