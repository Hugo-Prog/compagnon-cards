import { useEffect, useRef } from 'react';

/** Distance minimale d'un balayage, en pixels : en dessous, c'est un simple toucher. */
export const SWIPE_MIN_DISTANCE = 60;

/**
 * Sens d'un geste horizontal : « next » quand le doigt part vers la gauche (on tire la
 * carte suivante), « previous » vers la droite. Un geste surtout vertical est un
 * défilement de la page : il ne compte pas.
 */
export function swipeDirection(dx: number, dy: number): 'next' | 'previous' | null {
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
  return dx < 0 ? 'next' : 'previous';
}

/** Vrai si la touche vient d'un champ de saisie (on ne détourne pas ses flèches). */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Passer d'une carte à l'autre : balayage sur l'élément renvoyé (téléphone) et flèches
 * gauche et droite du clavier (PC). `go` reçoit le sens choisi.
 */
export function useCardSwipe(go: (direction: 'next' | 'previous') => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const goRef = useRef(go);
  useEffect(() => {
    goRef.current = go;
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      if (event.key === 'ArrowRight') goRef.current('next');
      if (event.key === 'ArrowLeft') goRef.current('previous');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return {
    onTouchStart: (event: React.TouchEvent) => {
      const touch = event.touches[0];
      start.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd: (event: React.TouchEvent) => {
      const touch = event.changedTouches[0];
      const from = start.current;
      start.current = null;
      if (!touch || !from) return;
      const direction = swipeDirection(touch.clientX - from.x, touch.clientY - from.y);
      if (direction) goRef.current(direction);
    },
  };
}
