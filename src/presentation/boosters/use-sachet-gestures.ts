import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  recognizeGesture,
  TAP_SLOP,
  type PointerSample,
  type RecognizedGesture,
  type SachetRect,
} from '../../domain/boosters/gestures';

/*
 * Les gestes sur le sachet du milieu : on relève les points du pointeur (doigt, souris ou
 * stylet) de l'appui au relâchement, puis la règle du domaine (`recognizeGesture`) dit quel
 * geste c'était. L'appui long est à part : l'anneau de lumière apparaît, se remplit tant qu'on
 * appuie sans bouger, et ouvre le booster quand il est plein ; lâché trop tôt, il se vide.
 */

/** L'anneau apparaît après cet appui immobile (ms)… */
export const CHARGE_SHOW_MS = 300;
/** … et il est plein, le booster s'ouvre, après celui-ci (ms). */
export const CHARGE_FULL_MS = 1500;

interface Tracking {
  id: number;
  points: PointerSample[];
  rect: SachetRect;
  /** L'anneau s'est rempli : le geste est déjà joué, le relâchement ne compte plus. */
  charged: boolean;
}

export function useSachetGestures({
  enabled,
  onGesture,
}: {
  /** Faux pendant une ouverture, ou sur un booster déjà ouvert : aucun geste. */
  enabled: boolean;
  onGesture: (gesture: RecognizedGesture) => void;
}) {
  const tracking = useRef<Tracking | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const latest = useRef(onGesture);
  const [charging, setCharging] = useState(false);
  useEffect(() => {
    latest.current = onGesture;
  });

  const clearTimers = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  };
  // Démontage : plus aucun minuteur.
  useEffect(
    () => () => {
      for (const timer of timers.current) clearTimeout(timer);
    },
    [],
  );

  const stopCharge = () => {
    clearTimers();
    setCharging(false);
  };

  const sample = (event: PointerEvent<HTMLElement>): PointerSample => ({
    x: event.clientX,
    y: event.clientY,
    t: Date.now(),
  });

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!enabled || event.button !== 0) return;
    // Le geste part du sachet : le carrousel ne tourne pas.
    event.stopPropagation();
    const target = event.currentTarget;
    const box = (target.querySelector('.sachet') ?? target).getBoundingClientRect();
    tracking.current = {
      id: event.pointerId,
      points: [sample(event)],
      rect: { left: box.left, top: box.top, width: box.width, height: box.height },
      charged: false,
    };
    try {
      // Le geste continue même si le doigt sort du sachet (un trait en travers, par exemple).
      target.setPointerCapture(event.pointerId);
    } catch {
      // Navigateur sans capture du pointeur : le geste s'arrête au bord du sachet.
    }
    clearTimers();
    timers.current = [
      setTimeout(() => {
        setCharging(true);
      }, CHARGE_SHOW_MS),
      setTimeout(() => {
        const current = tracking.current;
        if (!current) return;
        current.charged = true;
        stopCharge();
        latest.current('appui-long');
      }, CHARGE_FULL_MS),
    ];
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = tracking.current;
    if (current?.id !== event.pointerId || current.charged) return;
    const point = sample(event);
    current.points.push(point);
    const first = current.points[0] ?? point;
    // Le doigt bouge : ce n'est pas un appui long, l'anneau se vide.
    if (Math.hypot(point.x - first.x, point.y - first.y) > TAP_SLOP) stopCharge();
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const current = tracking.current;
    if (current?.id !== event.pointerId) return;
    tracking.current = null;
    stopCharge();
    if (current.charged) return;
    current.points.push(sample(event));
    const gesture = recognizeGesture(current.points, current.rect);
    // Un appui long lâché avant que l'anneau soit plein : il se vide, rien ne s'ouvre.
    if (gesture === null || gesture === 'appui-long') return;
    latest.current(gesture);
  };

  const onPointerCancel = (event: PointerEvent<HTMLElement>) => {
    if (tracking.current?.id !== event.pointerId) return;
    tracking.current = null;
    stopCharge();
  };

  return {
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
    /** Vrai tant que l'anneau se remplit. */
    charging: enabled && charging,
  };
}
