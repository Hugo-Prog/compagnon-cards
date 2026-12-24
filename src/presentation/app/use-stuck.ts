import { useCallback, useEffect, useState } from 'react';

/** L'attribut posé sur une rangée collée en haut de l'écran, quand la liste passe dessous. */
export const STUCK = 'data-colle';

/**
 * Dit à la feuille de style qu'une rangée `position: sticky` est collée : elle prend alors un fond
 * et une ombre, qui n'ont pas de raison d'être tant qu'elle est à sa place dans la page. Rend le
 * repère à poser sur la rangée.
 */
export function useStuck() {
  const [row, setRow] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!row) return;
    const follow = () => {
      const top = Number.parseFloat(getComputedStyle(row).top) || 0;
      row.toggleAttribute(
        STUCK,
        window.scrollY > 0 && row.getBoundingClientRect().top <= top + 0.5,
      );
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [row]);
  return useCallback((element: HTMLElement | null) => {
    setRow(element);
  }, []);
}
