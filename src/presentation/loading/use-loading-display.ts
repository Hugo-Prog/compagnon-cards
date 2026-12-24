import { useEffect, useState, useSyncExternalStore } from 'react';
import { createLoadingDisplay, type LoadingDisplay, type LoadingInput } from './loading-display';

/**
 * Ce que l'écran montre d'un chargement, délais compris (voir `createLoadingDisplay`), et de
 * quoi fermer la fenêtre à la main.
 */
export function useLoadingDisplay(input: LoadingInput): LoadingDisplay & { dismiss: () => void } {
  const [controller] = useState(() => createLoadingDisplay());
  const display = useSyncExternalStore(controller.subscribe, controller.get);
  const { key, loading, downloading, hasCards, finished } = input;
  useEffect(() => {
    controller.update({ key, loading, downloading, hasCards, finished });
  }, [controller, key, loading, downloading, hasCards, finished]);
  useEffect(
    () => () => {
      controller.dispose();
    },
    [controller],
  );
  return {
    // Au tout premier rendu, la minuterie n'a encore rien reçu : le texte est là quand même.
    bar: display.bar === 'none' && loading ? 'text' : display.bar,
    window: display.window,
    dismiss: controller.dismiss,
  };
}

/**
 * Vrai une fois que `active` dure depuis `delay` millisecondes ; faux dès qu'il cesse. Pour les
 * attentes simples : la barre d'une tuile après 0,4 s, « Le savais-tu ? » après 3 s.
 */
export function useElapsed(active: boolean, delay: number): boolean {
  const [state, setState] = useState({ active, elapsed: false });
  // L'attente recommence ou cesse : le délai repart de zéro.
  if (state.active !== active) setState({ active, elapsed: false });
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      setState({ active: true, elapsed: true });
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [active, delay]);
  return active && state.active && state.elapsed;
}
