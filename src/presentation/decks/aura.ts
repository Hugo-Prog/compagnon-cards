import type { CSSProperties } from 'react';
import type { Color } from '../../domain/cards/card';

/**
 * Style de l'« aura » d'un deck : ses deux couleurs principales en variables CSS
 * (`--aura-1`, `--aura-2`), reprises par la charte pour un liseré et un halo.
 * Un deck d'une couleur répète sa couleur ; sans couleur, la charte garde l'or.
 */
export function deckAuraStyle(colors: readonly Color[]): CSSProperties {
  const [first, second = first] = colors;
  if (first === undefined || second === undefined) return {};
  return {
    '--aura-1': `var(--mana-${first})`,
    '--aura-2': `var(--mana-${second})`,
  } as CSSProperties;
}
