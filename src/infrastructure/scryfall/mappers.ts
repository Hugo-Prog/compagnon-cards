import type { SetInfo } from '../../domain/sets/set-info';
import type { ScryfallSet } from './schemas';

/** Convertit une extension Scryfall en entité du domaine, en ne gardant que l'utile. */
export function toSetInfo(set: ScryfallSet): SetInfo {
  return {
    code: set.code,
    name: set.name,
    releasedAt: set.released_at ?? null,
    setType: set.set_type,
    cardCount: set.card_count,
    iconSvgUri: set.icon_svg_uri,
    digital: set.digital,
  };
}
