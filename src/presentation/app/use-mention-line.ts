import { useLayoutEffect, useRef } from 'react';

/** La variable CSS qui dit la hauteur de la petite ligne du haut des cinq onglets (onglets.css). */
export const MENTION_HEIGHT = '--hauteur-mention';

/** L'attribut posé sur la mise en page quand l'écran n'est plus tout en haut (onglets.css). */
export const SCROLLED = 'data-defile';

/**
 * Sur téléphone, la petite ligne « Compagnon Cards · contenu de fan non officiel » reste collée
 * en haut des cinq onglets. La feuille de style a besoin d'y savoir deux choses :
 *
 * - sa hauteur. Elle tient d'ordinaire sur une ligne (30 px, la valeur par défaut de la feuille
 *   de style) ; sur un écran étroit au texte agrandi, elle passe sur deux. L'en-tête de l'onglet
 *   la déduit de la sienne, et ce qui se colle sous elle se place juste dessous ;
 * - si l'écran défile. Tout en haut, elle est posée sur les illustrations de Mes cartes et de
 *   Decks ; dès que le contenu passe dessous, elle prend un fond plein.
 *
 * `active` : l'écran est l'un des cinq onglets, sur téléphone (sur ordinateur, l'en-tête de
 * l'appli est la colonne de gauche : aucune ligne à suivre). Rend les deux repères à poser : la
 * mise en page (qui porte la variable et l'attribut) et la ligne (mesurée).
 */
export function useMentionLine(active: boolean) {
  const layout = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const root = layout.current;
    const measured = line.current;
    if (!active || !root || !measured) return;

    const follow = () => {
      root.toggleAttribute(SCROLLED, window.scrollY > 0);
    };
    follow();
    window.addEventListener('scroll', follow, { passive: true });

    const measure = () => {
      const { height } = measured.getBoundingClientRect();
      if (height > 0) root.style.setProperty(MENTION_HEIGHT, `${String(height)}px`);
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    if (observer) {
      measure();
      observer.observe(measured);
    }
    return () => {
      window.removeEventListener('scroll', follow);
      observer?.disconnect();
      root.removeAttribute(SCROLLED);
      root.style.removeProperty(MENTION_HEIGHT);
    };
  }, [active]);

  return { layout, line };
}
