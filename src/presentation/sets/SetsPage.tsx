import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { useSearchParams } from 'react-router';
import { selectSets } from '../../domain/sets/select-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import { useAppearance } from '../app/appearance';
import { useCollectionStore, useDecksStore, useServices, useSetsStore } from '../app/services';
import { useFlatView } from '../app/use-flat-view';
import { onSearchEscape, useSearchToggle } from '../app/use-search-toggle';
import { useStuck } from '../app/use-stuck';
import { useMediaQuery, useWideScreen } from '../app/use-wide-screen';
import { useFavorites } from '../backdrop/backdrop-favorites';
import { loadBannerPrefs } from '../banner/banner-prefs';
import { useKeywordEdits } from '../banner/keyword-edits';
import { TabHeader, tabTitleId } from '../banner/TabHeader';
import { cardCountBySet } from '../collection/collection-store';
import { formatShortDate } from '../format';
import { toggleFavoriteSet, useFavoriteSets } from './favorite-sets';
import { SetBlock } from './SetBlock';
import { useStyleFonts } from './use-style-fonts';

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

const plural = (n: number, word: string) => `${String(n)} ${word}${n > 1 ? 's' : ''}`;

const SEARCH_FAVORITES = 'Chercher dans tes favorites';
const SHOW_ALL_LABEL = 'Afficher toutes les extensions (numériques, jetons, produits spéciaux…)';

/** À partir d'ici, les blocs sont côte à côte (extensions.css). */
const SIDE_BY_SIDE = '(min-width: 40rem)';

/** Blocs gris affichés pendant le chargement : de quoi remplir l'écran, à la taille des vrais. */
const SKELETONS = [0, 1, 2, 3, 4, 5];

/**
 * Écran « Extensions » (maquette v20, planches E, F et G) : les extensions en tuiles ou en
 * bandeaux illustrés, de la plus récente à la plus ancienne, avec leurs favorites dans un onglet
 * à part, une recherche et la case des produits spéciaux.
 */
export function SetsPage() {
  const status = useSetsStore((s) => s.status);
  const sets = useSetsStore((s) => s.sets);
  const query = useSetsStore((s) => s.query);
  const showAll = useSetsStore((s) => s.showAll);
  const load = useSetsStore((s) => s.load);
  const setQuery = useSetsStore((s) => s.setQuery);
  const setShowAll = useSetsStore((s) => s.setShowAll);
  const [params] = useSearchParams();
  const purpose = purposeOf(params.get('pour'));
  const [favoritesOnly, setFavoritesOnly] = useFlatView('favorites');
  const favorites = useFavoriteSets();
  // Une favorite dont on retire l'étoile reste affichée dans l'onglet jusqu'au prochain changement
  // d'onglet, pour qu'un doigt trop rapide ne perde rien.
  const removed = useSetsStore((s) => s.removedFavorites);
  const noteRemoved = useSetsStore((s) => s.noteRemovedFavorite);
  const forgetRemoved = useSetsStore((s) => s.forgetRemovedFavorites);
  const [announcement, setAnnouncement] = useState('');
  const allTab = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (status === 'idle') {
      void load();
    }
  }, [status, load]);

  const starred = useMemo(() => new Set(favorites), [favorites]);
  const loading = status === 'idle' || status === 'loading';
  // Les favorites que la liste connaît : une extension que l'appli ne propose plus n'y est pas.
  // Elles sont gardées sur l'appareil : leur nombre se lit sans attendre la liste.
  const favoriteCount = useMemo(
    () => (loading ? starred.size : sets.filter((set) => starred.has(set.code)).length),
    [loading, sets, starred],
  );
  const everywhere = useMemo(() => selectSets(sets, { query, showAll }), [sets, query, showAll]);
  const visible = useMemo(
    () =>
      favoritesOnly
        ? // Une favorite reste dans son onglet même si la case des produits spéciaux est décochée.
          selectSets(sets, { query, showAll: true }).filter(
            (set) => starred.has(set.code) || removed.has(set.code),
          )
        : everywhere,
    [favoritesOnly, sets, query, everywhere, starred, removed],
  );

  const showFavorites = (next: boolean) => {
    forgetRemoved();
    setAnnouncement('');
    setFavoritesOnly(next);
  };
  /** Revient à « Toutes » depuis un bouton qui va disparaître : le focus passe à l'onglet ouvert. */
  const backToAll = () => {
    showFavorites(false);
    allTab.current?.focus();
  };

  const toggleFavorite = useCallback(
    (set: SetInfo) => {
      const leaving = starred.has(set.code);
      toggleFavoriteSet(set.code);
      if (!favoritesOnly) return;
      noteRemoved(set.code, leaving);
      setAnnouncement(
        leaving
          ? `« ${set.name} » n’est plus une favorite. Elle reste affichée jusqu’à ce que tu changes d’onglet.`
          : `« ${set.name} » est de nouveau une favorite.`,
      );
    },
    [favoritesOnly, starred, noteRemoved],
  );

  const wanted = query.trim();
  const shownFavorites = visible.filter((set) => starred.has(set.code)).length;
  const what = favoritesOnly ? 'favorite' : 'extension';
  const count = favoritesOnly ? shownFavorites : visible.length;
  const countLabel = `${count === 0 ? `Aucune ${what}` : plural(count, what)}${
    wanted === '' ? '' : ` pour « ${wanted} »`
  }`;

  return (
    <section className="sets" aria-labelledby={tabTitleId('extensions')}>
      <SetsHeader />
      {purpose && (
        <p role="status" className="notice notice--rappel">
          {PURPOSES[purpose].notice}
        </p>
      )}

      <SetsStatus />

      {status !== 'error' && (
        <SetsBar
          favoritesOnly={favoritesOnly}
          favoriteCount={favoriteCount}
          onShowFavorites={showFavorites}
          query={query}
          onQuery={setQuery}
          allTab={allTab}
        />
      )}

      {loading && <SetsWaiting favoritesOnly={favoritesOnly} />}

      {status === 'ready' && (
        <>
          <div className="sets__ligne">
            <p className="sets__count" aria-live="polite">
              {countLabel}
            </p>
            {/* Dans « Favorites », la case ne servirait à rien : on y voit tout ce qu'on a étoilé. */}
            {!favoritesOnly && (
              <label className="sets__toggle">
                <input
                  type="checkbox"
                  checked={showAll}
                  onChange={(e) => {
                    setShowAll(e.target.checked);
                  }}
                />
                <span>{SHOW_ALL_LABEL}</span>
              </label>
            )}
          </div>
          <p className="visually-hidden" aria-live="polite">
            {announcement}
          </p>

          {visible.length > 0 && (
            <SetsList
              sets={visible}
              favorites={starred}
              removed={favoritesOnly ? removed : undefined}
              onToggleFavorite={toggleFavorite}
              purpose={purpose}
            />
          )}
          {visible.length === 0 && !favoritesOnly && wanted !== '' && (
            <p className="sets__vide">Aucune extension ne correspond à « {wanted} ».</p>
          )}
          {visible.length === 0 && favoritesOnly && wanted !== '' && favoriteCount > 0 && (
            <div className="sets__vide">
              <p>Aucune de tes favorites ne correspond à « {wanted} ».</p>
              {everywhere.length > 0 && (
                <button type="button" onClick={backToAll}>
                  Chercher dans toutes les extensions ({everywhere.length})
                </button>
              )}
            </div>
          )}
          {visible.length === 0 && favoritesOnly && (wanted === '' || favoriteCount === 0) && (
            <div className="sets__vide">
              <p>
                Aucune extension favorite pour l’instant. Touche l’étoile d’une extension pour la
                retrouver ici.
              </p>
              <button type="button" onClick={backToAll}>
                Voir toutes les extensions
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/**
 * La rangée « Toutes », « Favorites (n) » et la recherche : une loupe qui déplie son champ sur
 * téléphone, un champ toujours à l'écran sur ordinateur. Elle reste en haut quand la liste défile.
 */
function SetsBar({
  favoritesOnly,
  favoriteCount,
  onShowFavorites,
  query,
  onQuery,
  allTab,
}: {
  favoritesOnly: boolean;
  favoriteCount: number;
  onShowFavorites: (favorites: boolean) => void;
  query: string;
  onQuery: (query: string) => void;
  allTab: RefObject<HTMLButtonElement | null>;
}) {
  const wide = useWideScreen();
  const searchId = useId();
  const {
    open: searchOpen,
    button: searchButton,
    field: searchField,
    toggle: toggleSearch,
    close: closeSearch,
  } = useSearchToggle(query !== '');
  const bar = useStuck();
  const loupe = (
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
  );
  return (
    <div ref={bar} className="sets__barre">
      <div className="extension-onglets sets__onglets" role="group" aria-label="Affichage">
        <button
          ref={allTab}
          type="button"
          aria-pressed={!favoritesOnly}
          onClick={() => {
            if (favoritesOnly) onShowFavorites(false);
          }}
        >
          Toutes
        </button>
        <button
          type="button"
          aria-pressed={favoritesOnly}
          onClick={() => {
            if (!favoritesOnly) onShowFavorites(true);
          }}
        >
          <span>
            <span aria-hidden="true" className="sets__etoile">
              ★
            </span>{' '}
            Favorites ({favoriteCount})
          </span>
        </button>
      </div>
      {!wide && (
        <button
          ref={searchButton}
          type="button"
          className="sets__loupe"
          aria-label="Recherche"
          aria-expanded={searchOpen}
          onClick={toggleSearch}
        >
          {loupe}
        </button>
      )}
      {(wide || searchOpen) && (
        <div className="sets__recherche">
          <label htmlFor={searchId} className="visually-hidden">
            {favoritesOnly ? SEARCH_FAVORITES : 'Rechercher une extension'}
          </label>
          {loupe}
          <input
            id={searchId}
            ref={searchField}
            type="search"
            value={query}
            placeholder={favoritesOnly ? SEARCH_FAVORITES : 'Nom ou code'}
            enterKeyHint="search"
            onChange={(e) => {
              onQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              onSearchEscape(
                e,
                query,
                () => {
                  onQuery('');
                },
                () => {
                  if (!wide) closeSearch();
                },
              );
            }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * La liste qui se charge : le message, sous la rangée, puis des blocs vides à la taille des vrais.
 * La case et le compte y sont déjà, invisibles, et le message se pose à leur place : quand la
 * liste arrive, ni la rangée ni le premier bloc ne bougent.
 */
function SetsWaiting({ favoritesOnly }: { favoritesOnly: boolean }) {
  const { setsDisplay } = useAppearance();
  const form = setsDisplay === 'bandeaux' ? 'bandeau' : 'tuile';
  return (
    <>
      <div className="sets__ligne sets__ligne--attente">
        <p className="sets__count" aria-hidden="true">
          0
        </p>
        {!favoritesOnly && (
          <p className="sets__toggle" aria-hidden="true">
            <input type="checkbox" disabled tabIndex={-1} />
            <span>{SHOW_ALL_LABEL}</span>
          </p>
        )}
        <p role="status" className="sets__attente">
          Chargement des extensions…
        </p>
      </div>
      <ul className={`sets__liste sets__liste--${setsDisplay}`} aria-hidden="true">
        {SKELETONS.map((i) => (
          <li key={i} className="ext-ligne">
            <div className={`ext-bloc ext-bloc--attente ext-bloc--${form}`}>
              <div className="ext-bloc__texte">
                <span className="ext-bloc__barre" />
                <span className="ext-bloc__barre ext-bloc__barre--nom" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Les blocs, avec ce qu'on possède de chaque extension et de quoi choisir leur illustration. */
function SetsList({
  sets,
  favorites,
  removed,
  onToggleFavorite,
  purpose,
}: {
  sets: readonly SetInfo[];
  favorites: ReadonlySet<string>;
  /** Les étoiles retirées pendant ce passage dans « Favorites ». */
  removed: ReadonlySet<string> | undefined;
  onToggleFavorite: (set: SetInfo) => void;
  purpose: Purpose | undefined;
}) {
  const { setsDisplay } = useAppearance();
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  const { setStyles } = useServices();
  const pools = useCollectionStore((s) => s.pools);
  const decks = useDecksStore((s) => s.decks);
  const cardFavorites = useFavorites();
  const keywordEdits = useKeywordEdits();
  const owned = useMemo(() => cardCountBySet(pools), [pools]);
  const keptDecks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const deck of decks) counts.set(deck.set, (counts.get(deck.set) ?? 0) + 1);
    return counts;
  }, [decks]);
  // Les réglages d'illustration, communs à tous les blocs ; ceux d'une extension y ajoutent sa
  // fiche. Un contexte par fiche, stable : un bloc ne recalcule rien tant que rien ne change.
  const lookOf = useMemo(() => {
    const common = { prefs: loadBannerPrefs(), favorites: cardFavorites, keywordEdits };
    const plain = { ...common, sheet: undefined };
    const themed = new Map(
      Object.entries(setStyles).map(([code, sheet]) => [code, { ...common, sheet }]),
    );
    return (code: string) => themed.get(code) ?? plain;
  }, [cardFavorites, keywordEdits, setStyles]);
  useStyleFonts(sets, setStyles);

  return (
    <ul className={`sets__liste sets__liste--${setsDisplay}`}>
      {sets.map((set) => (
        <SetBlock
          key={set.code}
          set={set}
          to={`/extensions/${set.code}${purpose ? `/${PURPOSES[purpose].path}` : ''}`}
          display={setsDisplay}
          sideBySide={sideBySide}
          owned={owned.get(set.code) ?? 0}
          keptDecks={keptDecks.get(set.code) ?? 0}
          favorite={favorites.has(set.code)}
          justRemoved={removed?.has(set.code) === true && !favorites.has(set.code)}
          onToggleFavorite={onToggleFavorite}
          look={lookOf(set.code)}
        />
      ))}
    </ul>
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

/** Message d'erreur, et liste gardée en cache quand Scryfall ne répond pas. */
function SetsStatus() {
  const status = useSetsStore((s) => s.status);
  const source = useSetsStore((s) => s.source);
  const fetchedAt = useSetsStore((s) => s.fetchedAt);
  const errorMessage = useSetsStore((s) => s.errorMessage);
  const load = useSetsStore((s) => s.load);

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
