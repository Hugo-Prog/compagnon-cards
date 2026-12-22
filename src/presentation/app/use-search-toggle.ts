import { useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

/**
 * Une recherche qu'une loupe déplie et replie (bandeau d'une extension, « Mes cartes »).
 *
 * - Ouvrir met le focus dans le champ, clavier prêt. L'écran est mis à jour tout de suite
 *   (`flushSync`) et le focus est donné pendant le clic lui-même : donné plus tard, il n'ouvre
 *   pas le clavier d'un téléphone.
 * - Replier (la loupe encore, ou Échap dans le champ vide) rend le focus à la loupe. Certains
 *   navigateurs ne le donnent pas au bouton qu'on vient de toucher.
 * - `pinned` : une recherche ou un filtre en cours garde le champ à l'écran. La loupe n'a alors
 *   rien à replier : elle ramène le focus dans le champ.
 *
 * `button` va sur la loupe, `field` sur le champ de recherche. La loupe n'est active que si le
 * champ peut s'afficher (la galerie la désactive pendant le chargement des cartes) : dépliée sans
 * champ, la recherche laisserait le focus sur la loupe, et le toucher suivant la replierait.
 */
export function useSearchToggle(pinned: boolean, initiallyOpen = false) {
  const [opened, setOpened] = useState(initiallyOpen);
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const show = (next: boolean) => {
    flushSync(() => {
      setOpened(next);
    });
    // Le champ s'il est à l'écran ; sinon la loupe (recherche repliée, ou champ pas encore là).
    (field.current ?? button.current)?.focus();
  };

  return {
    /** Vrai si la recherche est à l'écran. */
    open: opened || pinned,
    button,
    field,
    /** Le clic sur la loupe. */
    toggle: () => {
      show(pinned || !opened);
    },
    /** Replie la recherche, si rien ne la retient, et rend le focus à la loupe. */
    close: () => {
      if (!pinned) show(false);
    },
  };
}

/**
 * Échap dans un champ de recherche : il vide d'abord la recherche (comme le font déjà certains
 * navigateurs) ; dans un champ vide, il la replie.
 */
export function onSearchEscape(
  event: KeyboardEvent<HTMLInputElement>,
  query: string,
  clear: () => void,
  close: () => void,
): void {
  // Pendant une saisie assistée (IME), Échap annule la composition : il n'est pas pour nous.
  if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
  event.preventDefault();
  if (query !== '') clear();
  else close();
}
