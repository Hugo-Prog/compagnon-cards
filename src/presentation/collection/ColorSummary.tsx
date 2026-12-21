import {
  countByColorGroup,
  type PoolCard,
  type PoolColorGroup,
} from '../../domain/collection/pool';
import { POOL_GROUP_LABELS } from '../labels';

/** L'ordre des groupes de couleur d'un lot : les cinq couleurs, multicolores, incolores, jetons. */
export const GROUP_ORDER: PoolColorGroup[] = [
  'W',
  'U',
  'B',
  'R',
  'G',
  'multicolor',
  'colorless',
  'token',
];
/** Les groupes de couleur proprement dits, sans les jetons. */
const COLOR_GROUPS = GROUP_ORDER.filter((g) => g !== 'token');

/**
 * Répartition des couleurs d'un lot, en barres : à côté des cartes du lot sur grand écran, et
 * dans le bilan d'un scellé simulé (`className` le montre partout).
 */
export function ColorSummary({
  contents,
  title = 'Couleurs du lot',
  className,
}: {
  contents: readonly PoolCard[];
  title?: string;
  className?: string;
}) {
  const counts = countByColorGroup(contents);
  const max = Math.max(1, ...COLOR_GROUPS.map((g) => counts[g] ?? 0));
  return (
    <div className={`panel color-summary${className ? ` ${className}` : ''}`}>
      <h3>{title}</h3>
      <ul className="color-summary__list">
        {COLOR_GROUPS.filter((g) => counts[g]).map((g) => (
          <li key={g} className="color-summary__row">
            <span className={`color-dot color-dot--${g}`} aria-hidden="true" />
            <span className="color-summary__label">{POOL_GROUP_LABELS[g]}</span>
            <span className="color-summary__track" aria-hidden="true">
              <span
                className={`color-summary__bar tile__frame--${g}`}
                style={{ width: `${String(((counts[g] ?? 0) / max) * 100)}%` }}
              />
            </span>
            <span className="color-summary__count">{counts[g]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
