import { useId } from 'react';
import {
  CARD_TYPES,
  MAX_MANA_VALUE_FILTER,
  type CardFilters,
  type ColorFilter,
} from '../../domain/cards/card-filters';
import type { Rarity } from '../../domain/cards/card';
import { COLOR_LABELS, RARITY_LABELS, TYPE_LABELS } from '../labels';
import { ManaSymbol } from './ManaSymbols';

const COLOR_FILTERS: ColorFilter[] = ['W', 'U', 'B', 'R', 'G', 'colorless', 'multicolor'];
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic'];
const MANA_VALUES = Array.from({ length: MAX_MANA_VALUE_FILTER + 1 }, (_, i) => i);

/** Ajoute ou retire une valeur d'une liste. */
function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

interface ChipGroupProps<T> {
  legend: string;
  values: readonly T[];
  selected: readonly T[];
  label: (value: T) => React.ReactNode;
  name: (value: T) => string;
  onChange: (next: T[]) => void;
}

/** Groupe de cases à cocher présentées comme des pastilles. */
function ChipGroup<T>({ legend, values, selected, label, name, onChange }: ChipGroupProps<T>) {
  return (
    <fieldset className="chips">
      <legend>{legend}</legend>
      {values.map((value) => (
        <label key={name(value)} className="chip" title={name(value)}>
          <input
            type="checkbox"
            checked={selected.includes(value)}
            aria-label={name(value)}
            onChange={() => {
              onChange(toggle(selected, value));
            }}
          />
          {label(value)}
        </label>
      ))}
    </fieldset>
  );
}

interface GalleryFiltersProps {
  filters: CardFilters;
  onChange: (patch: Partial<CardFilters>) => void;
  onReset: () => void;
}

/** Filtres de la galerie : recherche, couleur, rareté, type et coût de mana. */
export function GalleryFilters({ filters, onChange, onReset }: GalleryFiltersProps) {
  const searchId = useId();
  const manaLabel = (v: number) => (v === MAX_MANA_VALUE_FILTER ? `${String(v)}+` : String(v));
  const active =
    filters.colors.length +
    filters.rarities.length +
    filters.types.length +
    filters.manaValues.length;

  return (
    <div className="gallery-filters">
      <label htmlFor={searchId}>Rechercher une carte</label>
      <input
        id={searchId}
        type="search"
        placeholder="Nom en français ou en anglais"
        value={filters.query}
        onChange={(e) => {
          onChange({ query: e.target.value });
        }}
      />
      {/* Replié par défaut : sur téléphone, les filtres prendraient tout l'écran. */}
      <details className="gallery-filters__panel">
        <summary>
          Filtres{active > 0 ? ` (${String(active)} actif${active > 1 ? 's' : ''})` : ''}
        </summary>
        <ChipGroup
          legend="Couleur"
          values={COLOR_FILTERS}
          selected={filters.colors}
          name={(c) => COLOR_LABELS[c]}
          label={(c) =>
            c === 'colorless' ? (
              <ManaSymbol code="C" />
            ) : c === 'multicolor' ? (
              'Multi'
            ) : (
              <ManaSymbol code={c} />
            )
          }
          onChange={(colors) => {
            onChange({ colors });
          }}
        />
        <ChipGroup
          legend="Rareté"
          values={RARITIES}
          selected={filters.rarities}
          name={(r) => RARITY_LABELS[r]}
          label={(r) => RARITY_LABELS[r]}
          onChange={(rarities) => {
            onChange({ rarities });
          }}
        />
        <ChipGroup
          legend="Type"
          values={CARD_TYPES}
          selected={filters.types}
          name={(t) => TYPE_LABELS[t]}
          label={(t) => TYPE_LABELS[t]}
          onChange={(types) => {
            onChange({ types });
          }}
        />
        <ChipGroup
          legend="Coût de mana"
          values={MANA_VALUES}
          selected={filters.manaValues}
          name={(v) => `Coût ${manaLabel(v)}`}
          label={manaLabel}
          onChange={(manaValues) => {
            onChange({ manaValues });
          }}
        />
      </details>
      {/* Rien à effacer tant qu'aucun filtre ni aucune recherche n'est en cours. */}
      {(active > 0 || filters.query.trim() !== '') && (
        <button type="button" className="button-secondary" onClick={onReset}>
          Effacer les filtres
        </button>
      )}
    </div>
  );
}
