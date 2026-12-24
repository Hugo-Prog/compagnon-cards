import { useId, useState, type RefObject } from 'react';
import {
  CARD_TYPES,
  MAX_MANA_VALUE_FILTER,
  type CardFilters,
  type ColorFilter,
} from '../../domain/cards/card-filters';
import type { Rarity } from '../../domain/cards/card';
import { onSearchEscape } from '../app/use-search-toggle';
import { COLOR_LABELS, RARITY_LABELS, TYPE_LABELS } from '../labels';
import { ManaSymbol } from './ManaSymbols';

const COLOR_FILTERS: ColorFilter[] = ['W', 'U', 'B', 'R', 'G', 'colorless', 'multicolor'];
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'mythic'];
const MANA_VALUES = Array.from({ length: MAX_MANA_VALUE_FILTER + 1 }, (_, i) => i);
/** Ce que « Toutes les versions » ajoute, dit au survol de la pastille. */
const VERSIONS_HINT =
  'Montrer aussi les impressions qui ne diffèrent que par la langue ou la finition brillante';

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

/** Le filtre « Toutes les versions » : un réglage de l'appareil, pas un filtre de l'extension. */
export interface VersionsFilter {
  /** Versions masquées par défaut dans cette extension. Aucune : le filtre n'apparaît pas. */
  hidden: number;
  /** Vrai si la galerie les montre toutes. */
  all: boolean;
  onChange: (all: boolean) => void;
}

interface GalleryFiltersProps {
  filters: CardFilters;
  onChange: (patch: Partial<CardFilters>) => void;
  onReset: () => void;
  versions?: VersionsFilter | undefined;
  /** Le champ de recherche, pour que la loupe qui ouvre ces filtres y mette le focus. */
  fieldRef?: RefObject<HTMLInputElement | null> | undefined;
  /** Échap dans le champ de recherche vide : replier la recherche. */
  onClose?: (() => void) | undefined;
  /** Une précision sous la barre : pendant le chargement, la recherche ne porte que sur les cartes reçues. */
  note?: string | undefined;
}

/**
 * Filtres de la galerie : une barre de recherche (son libellé en indication dans le champ) et
 * le bouton des filtres (entonnoir) qui déplie couleur, rareté, type et coût de mana, puis
 * « Toutes les versions » quand l'extension a des versions masquées.
 */
export function GalleryFilters({
  filters,
  onChange,
  onReset,
  versions,
  fieldRef,
  onClose,
  note,
}: GalleryFiltersProps) {
  const searchId = useId();
  const panelId = useId();
  const manaLabel = (v: number) => (v === MAX_MANA_VALUE_FILTER ? `${String(v)}+` : String(v));
  const active =
    filters.colors.length +
    filters.rarities.length +
    filters.types.length +
    filters.manaValues.length;

  // Replié par défaut (sur téléphone, les filtres prendraient tout l'écran), sauf s'il y en a.
  const [open, setOpen] = useState(active > 0);
  const filtersLabel = `Filtres${active > 0 ? ` (${String(active)} actif${active > 1 ? 's' : ''})` : ''}`;

  return (
    <div className="gallery-filters">
      <div className="gallery-filters__barre">
        <label htmlFor={searchId} className="gallery-filters__recherche">
          <span className="visually-hidden">Rechercher une carte</span>
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            id={searchId}
            ref={fieldRef}
            type="search"
            placeholder="Rechercher une carte"
            value={filters.query}
            onChange={(e) => {
              onChange({ query: e.target.value });
            }}
            onKeyDown={(e) => {
              onSearchEscape(
                e,
                filters.query,
                () => {
                  onChange({ query: '' });
                },
                () => onClose?.(),
              );
            }}
          />
        </label>
        <button
          type="button"
          className="gallery-filters__entonnoir"
          aria-label={filtersLabel}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setOpen((v) => !v);
          }}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M4 5h16l-6 8v5l-4 2v-7z" />
          </svg>
          {active > 0 && <span className="gallery-filters__compte">{active}</span>}
        </button>
      </div>
      {note !== undefined && <p className="gallery-filters__note">{note}</p>}
      <div id={panelId} className="gallery-filters__panel" hidden={!open}>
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
        {/* Sans version masquée, rien à montrer de plus : pas de filtre. « Effacer les filtres »
            ne le touche pas : c'est un réglage gardé sur l'appareil, pour toutes les extensions. */}
        {versions !== undefined && versions.hidden > 0 && (
          <fieldset className="chips">
            <legend>Versions</legend>
            <label className="chip" title={VERSIONS_HINT}>
              <input
                type="checkbox"
                checked={versions.all}
                onChange={(e) => {
                  versions.onChange(e.target.checked);
                }}
              />
              Toutes les versions (+ {versions.hidden})
            </label>
          </fieldset>
        )}
      </div>
      {/* Rien à effacer tant qu'aucun filtre ni aucune recherche n'est en cours. */}
      {(active > 0 || filters.query.trim() !== '') && (
        <button type="button" className="button-secondary" onClick={onReset}>
          Effacer les filtres
        </button>
      )}
    </div>
  );
}
