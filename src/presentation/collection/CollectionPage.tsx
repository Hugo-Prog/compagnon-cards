import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { collectorLabel, displayName, isToken, type Card } from '../../domain/cards/card';
import { compareCollectorNumbers } from '../../domain/cards/card-filters';
import {
  extraSetsOf,
  groupPoolsBySet,
  mergeEntries,
  ownedPools,
  poolSize,
  resolvePool,
  searchByName,
  type Pool,
  type PoolCard,
  type SetCollection,
} from '../../domain/collection/pool';
import { normalizeText } from '../../domain/sets/select-sets';
import { isUnavailableSet, unavailableSet } from '../../domain/sets/unavailable-sets';
import { useDeletion } from '../app/Deletion';
import { RowChevron, TrashButton } from '../app/ListRow';
import {
  useCardsStore,
  useCollectionStore,
  useDecksStore,
  useServices,
  useSetsStore,
} from '../app/services';
import { CardSheet } from '../cards/CardSheet';
import { unavailableSetMessage } from '../cards/cards-store';
import { useOpenCard } from '../cards/use-open-card';
import { CardTile } from '../cards/CardTile';
import { formatCardCount, formatShortDate } from '../format';
import { TabHeader, tabTitleId } from '../banner/TabHeader';
import { SetStrip } from '../banner/SetStrip';
import { ficheVariables } from '../banner/use-fiche-theme';
import { useSetLooks, type SetLook } from '../banner/set-look';
import {
  COLLECTION_PATH,
  myCardsPath,
  NEW_POOL_STATE,
  poolPath,
  proposalsPath,
} from '../app/paths';
import { backState } from '../app/use-back-to';
import { onSearchEscape, useSearchToggle } from '../app/use-search-toggle';
import { useFlatView } from '../app/use-flat-view';
import { useWideScreen } from '../app/use-wide-screen';

const plural = (n: number, word: string) => `${String(n)} ${word}${n > 1 ? 's' : ''}`;

/** « 84 cartes + 6 jetons » : les jetons à part, comme dans l'écran du lot. */
function poolCountLabel(pool: Pool, cards: readonly Card[]): string {
  const tokens = resolvePool(pool.cards, cards).reduce(
    (sum, { card, qty }) => sum + (isToken(card) ? qty : 0),
    0,
  );
  const label = formatCardCount(poolSize(pool.cards) - tokens);
  return tokens > 0 ? `${label} + ${plural(tokens, 'jeton')}` : label;
}

/**
 * Onglet « Mes cartes » : toute la collection, rangée par extension puis par lot, avec une
 * recherche sur toutes les cartes, et une vue « Toutes mes cartes » en tuiles.
 */
export function CollectionPage() {
  const { cardsStore, collectionStore } = useServices();
  const status = useCollectionStore((s) => s.status);
  const pools = useCollectionStore((s) => s.pools);
  const decks = useDecksStore((s) => s.decks);
  const sets = useSetsStore((s) => s.sets);
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const bySet = useCardsStore((s) => s.bySet);
  const wide = useWideScreen();
  const searchId = useId();
  const [query, setQuery] = useState('');
  // Téléphone : les extensions ouvertes (la première au départ) ; grand écran : toutes.
  const [opened, setOpened] = useState<ReadonlySet<string> | null>(null);
  // Carte ouverte gardée dans l'adresse : « retour » depuis la fiche complète rouvre la fiche.
  const [openCardId, setOpenCardId] = useOpenCard();
  // La vue aussi est gardée dans l'adresse (« ?vue=toutes ») ; une carte ouverte montre
  // « Toutes mes cartes », la seule vue qui ouvre des fiches.
  const [flat, setFlat] = useFlatView('toutes');
  const view = flat || openCardId !== null ? 'all' : 'ext';
  // La recherche reste dépliée tant qu'on cherche quelque chose.
  const {
    open: searchOpen,
    button: searchButton,
    field: searchField,
    toggle: toggleSearch,
    close: closeSearch,
  } = useSearchToggle(query !== '');
  const zone = useRef<HTMLElement>(null);
  const deletion = useDeletion(zone);

  const groups = useMemo(() => groupPoolsBySet(pools), [pools]);
  // Les cartes des extensions des lots, principales et complémentaires.
  const codes = useMemo(
    () => [...new Set(groups.flatMap((g) => [g.set, ...extraSetsOf(g.pools)]))],
    [groups],
  );
  const codesKey = codes.join(',');
  useEffect(() => {
    for (const code of codesKey.split(',')) {
      if (code !== '') void cardsStore.getState().load(code);
    }
  }, [cardsStore, codesKey]);
  useEffect(() => {
    if (setsStatus === 'idle') void loadSets();
  }, [setsStatus, loadSets]);

  const cards = useMemo(() => {
    const seen = new Map<string, Card>();
    for (const code of codes) {
      const entry = bySet[code];
      if (entry?.status === 'ready') for (const c of entry.cards) seen.set(c.id, c);
    }
    return [...seen.values()];
  }, [codes, bySet]);

  // Une extension que l'appli ne propose plus n'est pas dans la liste : la règle garde son nom.
  const nameOf = (code: string) =>
    sets.find((s) => s.code === code)?.name ?? unavailableSet(code)?.name ?? code.toUpperCase();
  // L'allure de chaque extension : couleurs et police de sa fiche, illustration de son bandeau.
  const lookInputs = useMemo(
    () =>
      groups.map((g) => {
        const entry = bySet[g.set];
        return {
          code: g.set,
          name:
            sets.find((s) => s.code === g.set)?.name ??
            unavailableSet(g.set)?.name ??
            g.set.toUpperCase(),
          cards: entry?.status === 'ready' ? entry.cards : undefined,
        };
      }),
    [groups, bySet, sets],
  );
  const looks = useSetLooks(lookInputs);
  // La bande du grand bandeau : les illustrations des extensions de la collection.
  const bannerLooks = useMemo(
    () => groups.map((g) => looks[g.set]).filter((l): l is SetLook => l !== undefined),
    [groups, looks],
  );
  const iconOf = (code: string) => sets.find((s) => s.code === code)?.iconSvgUri;
  const wanted = normalizeText(query.trim());
  const matchingCards = useMemo(
    () => (wanted === '' ? cards : searchByName(cards, query, Number.POSITIVE_INFINITY)),
    [cards, query, wanted],
  );

  // L'en-tête est là dès le chargement : le titre de la page ne manque jamais.
  if (status !== 'ready') {
    return (
      <section className="collection" aria-labelledby={tabTitleId('cartes')}>
        <TabHeader tab="cartes" surtitle="Ma collection" />
        <p role="status">Chargement de tes cartes…</p>
      </section>
    );
  }

  // Aucun lot : le même en-tête, à la place entière du bandeau mais sans fond (il aura ses
  // illustrations dès le premier lot, et rien ne sautera), puis la phrase et son bouton.
  if (groups.length === 0) {
    return (
      <section
        ref={zone}
        tabIndex={-1}
        className="collection"
        aria-labelledby={tabTitleId('cartes')}
      >
        <TabHeader tab="cartes" surtitle="Ma collection" />
        <p className="onglet__accueil">
          Tu n'as encore saisi aucune carte. Choisis l'extension de tes cartes pour créer ton
          premier lot : une avant-première, des boosters ouverts entre amis…
        </p>
        <p className="onglet__action">
          <Link to="/?pour=cartes" className="button-like">
            Choisir une extension
          </Link>
        </p>
        {/* Le dernier lot vient d'être supprimé : « Annuler » reste proposé ici. */}
        {deletion.notice}
      </section>
    );
  }

  const totalCards = groups.reduce((sum, g) => sum + g.total, 0);
  const matchingIds = new Set(matchingCards.map((c) => c.id));
  const shownGroups = groups.filter(
    (g) =>
      wanted === '' ||
      normalizeText(nameOf(g.set)).includes(wanted) ||
      g.set.includes(wanted) ||
      g.pools.some(
        (p) =>
          normalizeText(p.name).includes(wanted) || p.cards.some((e) => matchingIds.has(e.cardId)),
      ),
  );
  const isOpen = (code: string) => wide || (opened ? opened.has(code) : code === groups[0]?.set);
  const toggle = (code: string) => {
    const next = new Set(groups.filter((g) => isOpen(g.set)).map((g) => g.set));
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setOpened(next);
  };
  // La poubelle d'un lot : il part tout de suite, et « Annuler » le remet tel quel.
  const removePool = (pool: Pool) => {
    void deletion.remove({
      id: pool.id,
      message: `Lot « ${pool.name} » supprimé`,
      detail: `(${formatCardCount(poolSize(pool.cards))})`,
      plural: 'lots',
      remove: () => collectionStore.getState().remove(pool.id),
      restore: () => collectionStore.getState().restore(pool),
    });
  };

  return (
    <section ref={zone} tabIndex={-1} className="collection" aria-labelledby={tabTitleId('cartes')}>
      <TabHeader
        tab="cartes"
        looks={bannerLooks}
        surtitle={`Ma collection · ${plural(groups.length, 'extension')} · ${plural(pools.length, 'lot')}`}
        creditLabel="Illustrations de tes extensions"
        actions={
          <button
            ref={searchButton}
            type="button"
            className="bandeau__menu"
            aria-label="Recherche"
            aria-expanded={searchOpen}
            // Ouvre la recherche, le focus dans son champ ; la replie, le focus sur la loupe.
            onClick={toggleSearch}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
          </button>
        }
      />
      <div className="extension-onglets" role="group" aria-label="Affichage">
        <button
          type="button"
          aria-pressed={view === 'ext'}
          onClick={() => {
            setFlat(false);
          }}
        >
          Par extension
        </button>
        <button
          type="button"
          aria-pressed={view === 'all'}
          onClick={() => {
            setFlat(true);
          }}
        >
          Toutes mes cartes
        </button>
      </div>
      {searchOpen && (
        <div className="collection__search">
          <label htmlFor={searchId}>Chercher dans ma collection</label>
          {/* La loupe y met le focus en dépliant la recherche : on peut taper tout de suite. */}
          <input
            id={searchId}
            ref={searchField}
            type="search"
            value={query}
            placeholder="Nom d'une carte, d'un lot ou d'une extension"
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              onSearchEscape(
                e,
                query,
                () => {
                  setQuery('');
                },
                closeSearch,
              );
            }}
          />
        </div>
      )}
      <p className="collection__summary">
        {formatCardCount(totalCards)} · {plural(pools.length, 'lot')} ·{' '}
        {plural(groups.length, 'extension')}
      </p>

      {view === 'ext' ? (
        <div className="collection__sets">
          {shownGroups.map((g) => (
            <SetSection
              key={g.set}
              group={g}
              name={nameOf(g.set)}
              icon={iconOf(g.set)}
              look={looks[g.set]}
              cards={cards}
              keptDecks={decks.filter((d) => d.set === g.set).length}
              extraName={nameOf}
              unavailable={isUnavailableSet(g.set) ? unavailableSetMessage(g.set) : undefined}
              open={isOpen(g.set)}
              collapsible={!wide}
              onToggle={() => {
                toggle(g.set);
              }}
              onRemove={removePool}
            />
          ))}
          {shownGroups.length === 0 && (
            <p className="collection__empty">
              Aucune extension, aucun lot ni aucune carte ne correspond.
            </p>
          )}
          <Link to="/?pour=cartes" className="collection__add">
            + Ajouter des cartes d'une autre extension
          </Link>
        </div>
      ) : (
        <AllCards
          groups={groups}
          cards={cards}
          matchingIds={matchingIds}
          openCardId={openCardId}
          onOpen={setOpenCardId}
        />
      )}
      {deletion.notice}
    </section>
  );
}

/**
 * Une extension : ses lots (chacun avec sa poubelle), et les raccourcis vers ses decks proposés
 * et un nouveau lot. Sur ordinateur, ces deux boutons se partagent exactement la largeur des
 * lots ; sur téléphone, le raccourci vers la galerie reste à côté d'eux.
 *
 * Une extension que l'appli ne propose plus (`unavailable`, son message) garde ses lots, créés
 * avant : ils restent listés et se suppriment ici, mais aucun écran de l'extension ne s'ouvre.
 * Ses lots ne sont donc pas des liens, et les trois raccourcis ne sont pas montrés.
 */
function SetSection({
  group,
  name,
  icon,
  look,
  cards,
  keptDecks,
  extraName,
  unavailable,
  open,
  collapsible,
  onToggle,
  onRemove,
}: {
  group: SetCollection;
  name: string;
  icon: string | undefined;
  look: SetLook | undefined;
  cards: readonly Card[];
  keptDecks: number;
  extraName: (code: string) => string;
  unavailable?: string | undefined;
  open: boolean;
  collapsible: boolean;
  onToggle: () => void;
  onRemove: (pool: Pool) => void;
}) {
  const bodyId = useId();
  const meta = `${formatCardCount(group.total)} · ${plural(group.pools.length, 'lot')}`;
  const chevron = collapsible ? (
    <svg
      className="collection__chevron"
      viewBox="0 0 20 20"
      width="20"
      height="20"
      aria-hidden="true"
    >
      <path
        d="M6 8l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  ) : null;
  const header = look ? (
    <SetStrip look={look} name={name} icon={icon} meta={meta} trailing={chevron} />
  ) : (
    <span className="collection__title">
      <span className="collection__name">{name}</span>
      <span className="collection__meta">{meta}</span>
    </span>
  );
  return (
    // La carte d'une extension prend les couleurs de sa fiche, comme son écran.
    <section
      className="collection__set ext-carte"
      aria-label={name}
      style={look?.themed ? ficheVariables(look.style) : undefined}
      data-forme={look?.themed ? look.style.shape : undefined}
    >
      {collapsible ? (
        <button
          type="button"
          className="collection__toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          {header}
        </button>
      ) : (
        <div className="collection__toggle">{header}</div>
      )}
      {open && (
        <div id={bodyId} className="collection__body">
          <ul className="collection__lots">
            {group.pools.map((pool) => {
              const texte = (
                <span className="collection__lot-text">
                  <span className="collection__lot-name">{pool.name}</span>
                  <span className="collection__meta">
                    <span className="collection__lot-count">{poolCountLabel(pool, cards)}</span>
                    {' · '}créé le {formatShortDate(pool.createdAt)}
                    {pool.extraSets.length > 0 &&
                      ` · + ${pool.extraSets.map(extraName).join(', ')}`}
                  </span>
                </span>
              );
              return (
                <li key={pool.id} className="ligne">
                  {unavailable ? (
                    <span className="ligne__corps collection__lot" data-ligne={pool.id}>
                      {texte}
                    </span>
                  ) : (
                    <Link
                      to={poolPath(group.set, pool.id)}
                      {...backState(COLLECTION_PATH, 'Mes cartes')}
                      className="ligne__corps collection__lot"
                      data-ligne={pool.id}
                    >
                      {texte}
                      <RowChevron />
                    </Link>
                  )}
                  <TrashButton
                    label={`Supprimer le lot « ${pool.name} »`}
                    hint="Supprimer le lot"
                    onClick={() => {
                      onRemove(pool);
                    }}
                  />
                </li>
              );
            })}
          </ul>
          {unavailable ? (
            <p className="notice notice--warning collection__non-proposee">
              {unavailable} Ses lots ne s’ouvrent plus : tu peux les supprimer ici.
            </p>
          ) : (
            <div className="pool__buttons collection__actions">
              {/* Les decks proposés réunissent tous les lots de l'extension ; retour ici ensuite. */}
              <Link
                to={proposalsPath(group.set)}
                {...backState(COLLECTION_PATH, 'Mes cartes')}
                className="button-like button-primary"
              >
                Decks proposés
                {keptDecks > 0 && ` · ${plural(keptDecks, 'gardé')}`}
              </Link>
              {/* Même parcours que dans l'onglet de l'extension : on y arrive sur le champ du nom. */}
              <Link
                to={myCardsPath(group.set)}
                state={NEW_POOL_STATE}
                className="button-like button-secondary"
              >
                + Nouveau lot
              </Link>
              {collapsible && (
                <Link to={`/extensions/${group.set}`} className="button-like button-secondary">
                  Galerie
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Toutes les cartes possédées, en tuiles, avec leur fiche (précédente et suivante comprises). */
function AllCards({
  groups,
  cards,
  matchingIds,
  openCardId,
  onOpen,
}: {
  groups: readonly SetCollection[];
  cards: readonly Card[];
  matchingIds: ReadonlySet<string>;
  openCardId: string | null;
  onOpen: (id: string | null) => void;
}) {
  // Quantité totale de chaque carte, et les lots où elle se trouve.
  const { owned, lotsOf } = useMemo(() => {
    // Les cartes possédées seulement : un lot simulé (scellé) n'en fait pas partie.
    const allPools = ownedPools(groups.flatMap((g) => g.pools));
    const entries = mergeEntries(allPools.map((p) => p.cards));
    const lots = new Map<string, string[]>();
    for (const pool of allPools) {
      for (const { cardId } of pool.cards)
        lots.set(cardId, [...(lots.get(cardId) ?? []), pool.name]);
    }
    const order = groups.map((g) => g.set);
    const resolved = resolvePool(entries, cards).sort(
      (a, b) =>
        order.indexOf(a.card.set) - order.indexOf(b.card.set) ||
        a.card.set.localeCompare(b.card.set) ||
        compareCollectorNumbers(a.card.collectorNumber, b.card.collectorNumber),
    );
    return { owned: resolved, lotsOf: lots };
  }, [groups, cards]);

  const shown: PoolCard[] = owned.filter(({ card }) => matchingIds.has(card.id));
  const index = shown.findIndex(({ card }) => card.id === openCardId);
  const opened = shown[index];
  const neighbour = (i: number) => {
    const item = shown[i];
    return item
      ? {
          card: item.card,
          open: () => {
            onOpen(item.card.id);
          },
        }
      : undefined;
  };
  const lotLabel = (id: string) => {
    const names = lotsOf.get(id) ?? [];
    return names.length > 1 ? plural(names.length, 'lot') : (names[0] ?? '');
  };

  return (
    <>
      <p className="collection__summary" aria-live="polite">
        {shown.length === 0
          ? 'Aucune carte ne correspond.'
          : `${plural(shown.length, 'carte')} différente${shown.length > 1 ? 's' : ''}, toutes extensions`}
      </p>
      <ul className="tile-grid">
        {shown.map(({ card, qty }) => {
          const name = displayName(card);
          return (
            <li key={card.id} className="tile-grid__item">
              <CardTile
                card={card}
                qty={qty}
                label={`${name}, ${plural(qty, 'exemplaire')} : voir la fiche`}
                onOpen={() => {
                  onOpen(card.id);
                }}
              />
              <span className="collection__caption">
                {collectorLabel(card, '')} · {lotLabel(card.id)}
              </span>
            </li>
          );
        })}
      </ul>
      {opened && (
        <CardSheet
          card={opened.card}
          onClose={() => {
            onOpen(null);
          }}
          previous={neighbour(index - 1)}
          next={neighbour(index + 1)}
          position={`${String(index + 1)} / ${String(shown.length)}`}
        />
      )}
    </>
  );
}
