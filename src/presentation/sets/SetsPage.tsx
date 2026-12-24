import { useEffect, useId, useMemo } from 'react';
import { selectSets } from '../../domain/sets/select-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import { formatCardCount, formatReleaseDate, formatShortDate } from '../format';
import { Link, useSearchParams } from 'react-router';
import { useCollectionStore, useSetsStore } from '../app/services';
import { TabHeader, tabTitleId } from '../banner/TabHeader';
import { cardCountBySet } from '../collection/collection-store';

/**
 * Arrivée depuis l'onglet « Mes cartes » ou « Decks » sans extension en cours
 * (`/?pour=cartes`) : on explique qu'il faut d'abord en choisir une, et ses liens y mènent.
 */
type Purpose = 'cartes' | 'decks';
const PURPOSES: Record<Purpose, { notice: string; path: string }> = {
  cartes: {
    notice: 'Choisis d’abord l’extension de tes cartes : tu pourras ensuite les saisir par lots.',
    path: 'mes-cartes',
  },
  decks: {
    notice:
      'Choisis d’abord une extension : l’appli te proposera des decks à partir de tes cartes.',
    path: 'decks',
  },
};

function purposeOf(value: string | null): Purpose | undefined {
  return value === 'cartes' || value === 'decks' ? value : undefined;
}

/** Écran « Extensions » : liste triée par date, recherche et filtre. */
export function SetsPage() {
  const status = useSetsStore((s) => s.status);
  const sets = useSetsStore((s) => s.sets);
  const query = useSetsStore((s) => s.query);
  const showAll = useSetsStore((s) => s.showAll);
  const load = useSetsStore((s) => s.load);
  const setQuery = useSetsStore((s) => s.setQuery);
  const setShowAll = useSetsStore((s) => s.setShowAll);
  const searchId = useId();
  const [params] = useSearchParams();
  const purpose = purposeOf(params.get('pour'));

  useEffect(() => {
    if (status === 'idle') {
      void load();
    }
  }, [status, load]);

  const visibles = useMemo(() => selectSets(sets, { query, showAll }), [sets, query, showAll]);

  return (
    <section className="sets" aria-labelledby={tabTitleId('extensions')}>
      <SetsHeader />
      {purpose && (
        <p role="status" className="notice notice--rappel">
          {PURPOSES[purpose].notice}
        </p>
      )}

      <div className="sets__filters">
        <label htmlFor={searchId}>Rechercher une extension</label>
        <input
          id={searchId}
          type="search"
          value={query}
          placeholder="Nom ou code"
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <label className="sets__toggle">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => {
              setShowAll(e.target.checked);
            }}
          />
          Afficher toutes les extensions (numériques, jetons, produits spéciaux…)
        </label>
      </div>

      <SetsStatus />

      {status === 'ready' && (
        <>
          <p className="sets__count" aria-live="polite">
            {visibles.length} extension{visibles.length > 1 ? 's' : ''}
          </p>
          {visibles.length === 0 ? (
            <p>Aucune extension ne correspond à « {query} ».</p>
          ) : (
            <ul className="sets__list">
              {visibles.map((set) => (
                <SetItem key={set.code} set={set} purpose={purpose} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/**
 * L'en-tête de l'écran. Sa ligne en petites capitales dit l'état de la liste : le nombre
 * d'extensions proposées (sans la recherche ni la case « Afficher toutes… », qui ont leur propre
 * compte sous elles) et la date de la liste, à jour ou gardée en cache.
 */
function SetsHeader() {
  const status = useSetsStore((s) => s.status);
  const sets = useSetsStore((s) => s.sets);
  const source = useSetsStore((s) => s.source);
  const fetchedAt = useSetsStore((s) => s.fetchedAt);
  const offered = useMemo(() => selectSets(sets, { query: '', showAll: false }).length, [sets]);

  let surtitle = 'Chargement de la liste…';
  if (status === 'error') {
    surtitle = 'Liste indisponible';
  } else if (status === 'ready') {
    surtitle = `${offered} extension${offered > 1 ? 's' : ''}`;
    if (fetchedAt !== null) {
      const date = formatShortDate(fetchedAt);
      surtitle += source === 'stale-cache' ? ` · en cache du ${date}` : ` · à jour le ${date}`;
    }
  }
  return <TabHeader tab="extensions" surtitle={surtitle} />;
}

/** Messages de chargement et d'erreur, et liste gardée en cache quand Scryfall ne répond pas. */
function SetsStatus() {
  const status = useSetsStore((s) => s.status);
  const source = useSetsStore((s) => s.source);
  const fetchedAt = useSetsStore((s) => s.fetchedAt);
  const errorMessage = useSetsStore((s) => s.errorMessage);
  const load = useSetsStore((s) => s.load);

  if (status === 'idle' || status === 'loading') {
    return <p role="status">Chargement des extensions…</p>;
  }
  if (status === 'error') {
    return (
      <div role="alert" className="notice notice--error">
        <p>{errorMessage}</p>
        <button type="button" onClick={() => void load()}>
          Réessayer
        </button>
      </div>
    );
  }
  // La date d'une liste à jour se lit dans l'en-tête ; celle d'une liste en cache aussi, avec
  // ce message qui dit pourquoi.
  if (fetchedAt !== null && source === 'stale-cache') {
    return (
      <p role="status" className="notice notice--warning">
        Scryfall est injoignable : liste en cache du {formatShortDate(fetchedAt)}.
      </p>
    );
  }
  return null;
}

function SetItem({ set, purpose }: { set: SetInfo; purpose: Purpose | undefined }) {
  const owned = useCollectionStore((s) => cardCountBySet(s.pools).get(set.code) ?? 0);
  return (
    <li className="set-item">
      <Link
        to={`/extensions/${set.code}${purpose ? `/${PURPOSES[purpose].path}` : ''}`}
        className="set-item__link"
      >
        {/* Symbole de l'extension fourni par Scryfall, affiché tel quel. */}
        <img
          className="set-item__icon"
          src={set.iconSvgUri}
          alt=""
          width={32}
          height={32}
          loading="lazy"
        />
        <span className="set-item__text">
          <span className="set-item__name">{set.name}</span>
          <span className="set-item__meta">
            <abbr className="set-item__code" title="Code de l'extension">
              {set.code.toUpperCase()}
            </abbr>
            {' · '}
            {formatReleaseDate(set.releasedAt)}
            {' · '}
            {formatCardCount(set.cardCount)}
          </span>
          {owned > 0 && (
            <span className="set-item__owned">Mes cartes : {formatCardCount(owned)}</span>
          )}
        </span>
      </Link>
    </li>
  );
}
