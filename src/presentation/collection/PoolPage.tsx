import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { collectorLabel, displayName, isToken, type Card } from '../../domain/cards/card';
import {
  colorGroupOf,
  countByColorGroup,
  findByCollectorNumber,
  parseCollectorInput,
  poolSize,
  resolvePool,
  searchByName,
  toTextList,
  type PoolCard,
  type PoolColorGroup,
} from '../../domain/collection/pool';
import { useCollectionStore, useServices, useSetsStore } from '../app/services';
import { CardSheet } from '../cards/CardSheet';
import { useOpenCard } from '../cards/use-open-card';
import { CardTile } from '../cards/CardTile';
import { Thumbnail } from '../cards/Thumbnail';
import { useCardsOfSets } from '../cards/use-set-cards';
import { selectSets } from '../../domain/sets/select-sets';
import type { Pool } from '../../domain/collection/pool';
import { formatCardCount } from '../format';
import { POOL_GROUP_LABELS } from '../labels';
import { CardsLoadError } from '../cards/CardsLoadError';
import { ScanPanel } from './ScanPanel';
import { myCardsPath, poolPath, proposalsPath } from '../app/paths';
import { backState, useBackTo } from '../app/use-back-to';

/** Liste vide partagée : un lot pas encore chargé n'a pas d'extension complémentaire. */
const NO_EXTRA_SETS: readonly string[] = [];

const GROUP_ORDER: PoolColorGroup[] = ['W', 'U', 'B', 'R', 'G', 'multicolor', 'colorless', 'token'];
/** Les groupes de couleur proprement dits, sans les jetons. */
const COLOR_GROUPS = GROUP_ORDER.filter((g) => g !== 'token');

/** Écran d'un lot : saisie des cartes, contenu, export. */
export function PoolPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const poolId = params.poolId ?? '';
  const { collectionStore } = useServices();
  const status = useCollectionStore((s) => s.status);
  const pool = useCollectionStore((s) => s.pools.find((p) => p.id === poolId));
  // Cartes de l'extension principale, puis de ses extensions complémentaires.
  const { entry, cards, failedExtras } = useCardsOfSets(setCode, pool?.extraSets ?? NO_EXTRA_SETS);
  const contents = useMemo(
    () => (pool && cards ? resolvePool(pool.cards, cards) : []),
    [pool, cards],
  );
  // Les jetons restent dans le lot (ce sont de vraies cartes du booster), mais ne comptent pas
  // parmi les cartes qui construisent un deck.
  const tokens = contents.reduce((sum, { card, qty }) => sum + (isToken(card) ? qty : 0), 0);
  const playable = poolSize(pool?.cards ?? []) - tokens;
  // Retour vers toute la collection quand on en vient, vers l'onglet de l'extension sinon.
  const back = useBackTo({ depuis: myCardsPath(setCode), retour: 'Mes cartes' });

  if (!pool) {
    return status === 'ready' ? (
      <section>
        <h2>Lot introuvable</h2>
        <p>
          <Link to={myCardsPath(setCode)}>← Mes cartes</Link>
        </p>
      </section>
    ) : (
      <p role="status">Chargement…</p>
    );
  }

  const add = (cardId: string, count = 1) => collectionStore.getState().add(pool.id, cardId, count);

  return (
    <section className="pool" aria-labelledby="titre-lot">
      <p>
        <Link to={back.depuis}>← {back.retour}</Link>
      </p>
      <PoolTitle id={pool.id} name={pool.name} />

      {(!entry || entry.status === 'loading') && <p role="status">Chargement des cartes…</p>}
      {entry?.status === 'error' && (
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      )}

      {failedExtras.length > 0 && (
        <p role="alert" className="notice notice--error">
          Cartes indisponibles pour {failedExtras.map((c) => c.toUpperCase()).join(', ')} : vérifie
          ta connexion.
        </p>
      )}

      {cards && (
        <div className="pool__layout">
          <div className="pool__main">
            <div className="panel pool__entry">
              <h3>Ajouter des cartes</h3>
              <NumberEntry cards={cards} setCode={setCode} pool={pool} onAdd={add} />
              <NameEntry cards={cards} setCode={setCode} onAdd={add} />
              <ScanPanel cards={cards} setCode={setCode} onAdd={add} />
              <p>
                <Link to={`/extensions/${setCode}?ajouter=${encodeURIComponent(pool.id)}`}>
                  Ajouter en touchant les cartes dans la galerie
                </Link>
              </p>
            </div>

            <ExtraSetsPanel pool={pool} contents={contents} />

            <div className="pool__contents-head">
              <h3>
                Contenu du lot : {formatCardCount(playable)}
                {tokens > 0 && ` + ${String(tokens)} jeton${tokens > 1 ? 's' : ''}`}
              </h3>
              {/* Raccourci pour téléphone : le résumé, avec son bouton, est sous toutes les cartes. */}
              {contents.length > 0 && (
                <Link
                  to={proposalsPath(setCode)}
                  {...backState(poolPath(setCode, pool.id), pool.name)}
                  className="pool__decks-shortcut"
                >
                  Decks proposés →
                </Link>
              )}
            </div>
            <PoolContents contents={contents} poolId={pool.id} />
          </div>

          <aside className="pool__aside" aria-label="Résumé du lot">
            {contents.length > 0 && <ColorSummary contents={contents} />}
            {contents.length > 0 && (
              <div className="panel panel--dark">
                <h3>Prêt à construire</h3>
                <p>
                  Avec {formatCardCount(playable)}, l'appli te propose trois decks de 40 cartes,
                  expliqués carte par carte.
                  {tokens > 0 && ' Les jetons ne comptent pas : ce sont des cartes annexes.'}
                </p>
                <Link
                  to={proposalsPath(setCode)}
                  {...backState(poolPath(setCode, pool.id), pool.name)}
                  className="button-like button-primary"
                >
                  Voir les decks proposés
                </Link>
              </div>
            )}
            <PoolActions contents={contents} poolId={pool.id} setCode={setCode} />
          </aside>
        </div>
      )}
    </section>
  );
}

function PoolTitle({ id, name }: { id: string; name: string }) {
  const { collectionStore } = useServices();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  if (!editing) {
    return (
      <div className="pool__title">
        <h2 id="titre-lot">{name}</h2>
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
        >
          Renommer
        </button>
      </div>
    );
  }
  return (
    <form
      className="pool__title"
      onSubmit={(e) => {
        e.preventDefault();
        void collectionStore.getState().rename(id, draft);
        setEditing(false);
      }}
    >
      <h2 id="titre-lot" className="visually-hidden">
        {name}
      </h2>
      <label>
        Nom du lot
        <input
          type="text"
          value={draft}
          maxLength={80}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
          }}
        />
      </label>
      <button type="submit">Enregistrer</button>
      <button
        type="button"
        className="button-secondary"
        onClick={() => {
          setEditing(false);
        }}
      >
        Annuler
      </button>
    </form>
  );
}

/** Saisie par numéro de collection : on tape, on vérifie la miniature, on valide. */
function NumberEntry({
  cards,
  setCode,
  pool,
  onAdd,
}: {
  cards: readonly Card[];
  setCode: string;
  pool: Pool;
  onAdd: (cardId: string, count?: number) => Promise<void>;
}) {
  const { collectionStore } = useServices();
  const sets = useSetsStore((s) => s.sets);
  const [number, setNumber] = useState('');
  const [last, setLast] = useState<Card | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const found = findByCollectorNumber(cards, number, setCode);
  // « MAR 12 » tapé alors que Marvel Universe n'est pas encore dans le lot : on propose de
  // l'ajouter, plutôt que de dire seulement que la carte n'existe pas.
  const prefix = parseCollectorInput(number).set;
  const missingSet =
    !found && prefix !== undefined && prefix !== setCode && !pool.extraSets.includes(prefix)
      ? sets.find((s) => s.code === prefix)
      : undefined;

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!found) return;
    // On vide le champ tout de suite, avant l'enregistrement : sinon un numéro tapé entre-temps
    // (saisie rapide) serait effacé à la fin de l'enregistrement précédent, et jamais ajouté.
    setLast(found);
    setNumber('');
    input.current?.focus();
    await onAdd(found.id);
  };

  return (
    <form className="entry" onSubmit={(e) => void submit(e)}>
      <label htmlFor="numero-carte">Numéro de collection (en bas de la carte)</label>
      <div className="entry__row">
        <input
          id="numero-carte"
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          value={number}
          onChange={(e) => {
            setNumber(e.target.value);
          }}
        />
        <button type="submit" disabled={!found}>
          Ajouter
        </button>
      </div>
      {found && (
        <p className="entry__preview">
          <Thumbnail card={found} /> N° {collectorLabel(found, setCode)} :{' '}
          <strong>{displayName(found)}</strong>
        </p>
      )}
      {!found && number.trim() !== '' && (
        <p className="entry__preview">
          Aucune carte n° {number.trim()} dans cette extension.
          {missingSet && (
            <>
              {' '}
              <button
                type="button"
                className="button-link"
                onClick={() => {
                  void collectionStore.getState().addExtraSet(pool.id, missingSet.code);
                  input.current?.focus();
                }}
              >
                Ajouter {missingSet.name} au lot
              </button>
            </>
          )}
        </p>
      )}
      <p aria-live="polite" className="entry__feedback">
        {last && (
          <>
            Ajoutée : {displayName(last)}.{' '}
            <button
              type="button"
              className="button-link"
              onClick={() => {
                void onAdd(last.id, -1);
                setLast(null);
              }}
            >
              Annuler
            </button>
          </>
        )}
      </p>
    </form>
  );
}

/** Saisie par nom, en français ou en anglais. */
function NameEntry({
  cards,
  setCode,
  onAdd,
}: {
  cards: readonly Card[];
  setCode: string;
  onAdd: (cardId: string, count?: number) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [last, setLast] = useState<Card | null>(null);
  const results = searchByName(cards, query);

  return (
    <div className="entry">
      <label htmlFor="nom-carte">Ou cherche par nom</label>
      <input
        id="nom-carte"
        type="search"
        autoComplete="off"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
      />
      {results.length > 0 && (
        <ul className="entry__results">
          {results.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                className="entry__result"
                aria-label={`Ajouter ${displayName(card)} (n° ${collectorLabel(card, setCode)})`}
                onClick={() => {
                  void onAdd(card.id);
                  setLast(card);
                }}
              >
                <Thumbnail card={card} />
                <span>
                  {displayName(card)} <small>n° {collectorLabel(card, setCode)}</small>
                </span>
                <span className="entry__plus" aria-hidden="true">
                  +
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p aria-live="polite" className="entry__feedback">
        {query.trim() !== '' && results.length === 0
          ? `Aucune carte ne contient « ${query.trim()} » dans son nom.`
          : last && (
              <>
                Ajoutée : {displayName(last)}.{' '}
                <button
                  type="button"
                  className="button-link"
                  onClick={() => {
                    void onAdd(last.id, -1);
                    setLast(null);
                  }}
                >
                  Annuler
                </button>
              </>
            )}
      </p>
    </div>
  );
}

/** Contenu du lot : filtres par couleur, cartes en tuiles, quantités modifiables, fiche. */
function PoolContents({ contents, poolId }: { contents: PoolCard[]; poolId: string }) {
  const { collectionStore } = useServices();
  const [filter, setFilter] = useState<PoolColorGroup | 'all'>('all');
  // Carte ouverte gardée dans l'adresse : « retour » depuis la fiche complète rouvre la fiche.
  const [openId, setOpenId] = useOpenCard();
  const counts = countByColorGroup(contents);
  const groups = GROUP_ORDER.filter((g) => counts[g]);
  const active = filter !== 'all' && !counts[filter] ? 'all' : filter;
  const shown = contents
    .filter(({ card }) => active === 'all' || colorGroupOf(card) === active)
    .sort(
      (a, b) =>
        GROUP_ORDER.indexOf(colorGroupOf(a.card)) - GROUP_ORDER.indexOf(colorGroupOf(b.card)),
    );
  // Fiche : la carte ouverte et ses voisines, dans l'ordre des tuiles affichées.
  const openIndex = shown.findIndex(({ card }) => card.id === openId);
  const opened =
    openIndex >= 0 ? shown[openIndex] : contents.find(({ card }) => card.id === openId);
  const neighbour = (i: number) => {
    const item = openIndex >= 0 ? shown[i] : undefined;
    return item
      ? {
          card: item.card,
          open: () => {
            setOpenId(item.card.id);
          },
        }
      : undefined;
  };
  // Dernier exemplaire retiré : la tuile disparaît (et la fiche se ferme). On le dit, avec
  // « Annuler », et le focus va sur ce bouton plutôt que de se perdre dans la page.
  const [removed, setRemoved] = useState<Card | null>(null);
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (removed) undo.current?.focus();
  }, [removed]);
  const change = (cardId: string, count: number) => {
    const entry = contents.find(({ card }) => card.id === cardId);
    if (entry && entry.qty + count <= 0) setRemoved(entry.card);
    else setRemoved(null);
    void collectionStore.getState().add(poolId, cardId, count);
  };
  const feedback = (
    <p aria-live="polite" className="entry__feedback">
      {removed && (
        <>
          Retirée du lot : {displayName(removed)}.{' '}
          <button
            ref={undo}
            type="button"
            className="button-link"
            onClick={() => {
              void collectionStore.getState().add(poolId, removed.id, 1);
              setRemoved(null);
            }}
          >
            Annuler
          </button>
        </>
      )}
    </p>
  );

  if (contents.length === 0) {
    return (
      <>
        {feedback}
        <p>Le lot est vide : ajoute tes premières cartes ci-dessus.</p>
      </>
    );
  }
  return (
    <>
      {feedback}
      <div className="filter-chips" role="group" aria-label="Filtrer par couleur">
        <button
          type="button"
          className="filter-chip"
          aria-pressed={active === 'all'}
          onClick={() => {
            setFilter('all');
          }}
        >
          Toutes {contents.reduce((sum, { qty }) => sum + qty, 0)}
        </button>
        {groups.map((g) => (
          <button
            key={g}
            type="button"
            className="filter-chip"
            aria-pressed={active === g}
            onClick={() => {
              setFilter(g);
            }}
          >
            <span className={`color-dot color-dot--${g}`} aria-hidden="true" />
            {POOL_GROUP_LABELS[g]} {counts[g]}
          </button>
        ))}
      </div>
      <ul className="tile-grid">
        {shown.map(({ card, qty }) => {
          const name = displayName(card);
          const copies = `${String(qty)} exemplaire${qty > 1 ? 's' : ''}`;
          return (
            <li key={card.id} className="tile-grid__item">
              <CardTile
                card={card}
                qty={qty}
                label={`${name}, ${copies} : voir la fiche`}
                onOpen={() => {
                  setOpenId(card.id);
                }}
              />
              <QuantityControls
                name={name}
                qty={qty}
                onChange={(count) => {
                  change(card.id, count);
                }}
              />
            </li>
          );
        })}
      </ul>
      {opened && (
        <CardSheet
          card={opened.card}
          onClose={() => {
            setOpenId(null);
          }}
          previous={neighbour(openIndex - 1)}
          next={neighbour(openIndex + 1)}
          position={
            openIndex >= 0 ? `${String(openIndex + 1)} / ${String(shown.length)}` : undefined
          }
        >
          <QuantityControls
            name={displayName(opened.card)}
            qty={opened.qty}
            large
            onChange={(count) => {
              change(opened.card.id, count);
            }}
          />
        </CardSheet>
      )}
    </>
  );
}

/** Répartition des couleurs du lot, en barres (sur grand écran, à côté des cartes). */
function ColorSummary({ contents }: { contents: PoolCard[] }) {
  const counts = countByColorGroup(contents);
  const max = Math.max(1, ...COLOR_GROUPS.map((g) => counts[g] ?? 0));
  return (
    <div className="panel color-summary">
      <h3>Couleurs du lot</h3>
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

/** Boutons − et + autour de la quantité d'une carte. */
function QuantityControls({
  name,
  qty,
  large = false,
  onChange,
}: {
  name: string;
  qty: number;
  large?: boolean;
  onChange: (count: number) => void;
}) {
  return (
    <span className={large ? 'qty qty--large' : 'qty'}>
      <button
        type="button"
        className="button-secondary"
        aria-label={`Retirer un exemplaire de ${name}`}
        onClick={() => {
          onChange(-1);
        }}
      >
        −
      </button>
      <span aria-label={`${String(qty)} exemplaire${qty > 1 ? 's' : ''}`}>×{qty}</span>
      <button
        type="button"
        aria-label={`Ajouter un exemplaire de ${name}`}
        onClick={() => {
          onChange(1);
        }}
      >
        +
      </button>
    </span>
  );
}

/** Export (liste texte, fichier) et suppression du lot. */
function PoolActions({
  contents,
  poolId,
  setCode,
}: {
  contents: PoolCard[];
  poolId: string;
  setCode: string;
}) {
  const { collectionStore, poolFiles } = useServices();
  const pool = useCollectionStore((s) => s.pools.find((p) => p.id === poolId));
  const navigate = useNavigate();
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const text = toTextList(contents);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Liste copiée.');
    } catch {
      setMessage('Copie impossible : sélectionne la liste ci-dessous.');
    }
  };

  const download = () => {
    if (!pool) return;
    const numbers = new Map(contents.map(({ card }) => [card.id, collectorLabel(card, setCode)]));
    const blob = new Blob([poolFiles.write(pool, numbers)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lot-${setCode}-${pool.createdAt.toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="panel pool__actions">
      <h3>Exporter</h3>
      <div className="pool__buttons">
        <button type="button" disabled={contents.length === 0} onClick={() => void copy()}>
          Copier la liste
        </button>
        <button type="button" className="button-secondary" onClick={download}>
          Télécharger le fichier du lot
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {message?.startsWith('Copie impossible') && (
        <textarea readOnly value={text} rows={8} aria-label="Liste des cartes" />
      )}

      <h3>Supprimer</h3>
      {confirming ? (
        <p>
          Supprimer ce lot et toutes ses cartes ? Ce n'est pas réversible (sauf fichier exporté).{' '}
          <button
            type="button"
            onClick={() => {
              void collectionStore
                .getState()
                .remove(poolId)
                .then(() => navigate(myCardsPath(setCode)));
            }}
          >
            Oui, supprimer
          </button>{' '}
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setConfirming(false);
            }}
          >
            Non
          </button>
        </p>
      ) : (
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            setConfirming(true);
          }}
        >
          Supprimer ce lot
        </button>
      )}
    </div>
  );
}

/**
 * Extensions du lot : la principale, et les extensions complémentaires que le joueur
 * ajoute pour y saisir des cartes rangées à part (feuilles bonus partagées, invités…).
 */
function ExtraSetsPanel({ pool, contents }: { pool: Pool; contents: readonly PoolCard[] }) {
  const { collectionStore } = useServices();
  const sets = useSetsStore((s) => s.sets);
  const [query, setQuery] = useState('');
  const nameOf = (code: string) => sets.find((s) => s.code === code)?.name ?? code.toUpperCase();
  const results =
    query.trim() === ''
      ? []
      : selectSets(sets, { query, showAll: true })
          .filter((s) => s.code !== pool.set && !pool.extraSets.includes(s.code))
          .slice(0, 6);

  return (
    <div className="panel extra-sets">
      <h3>Extensions du lot</h3>
      <p className="deck__muted">
        Une carte rangée dans une autre extension (feuille bonus comme « Marvel Universe », cartes
        invitées…) ? Ajoute son extension au lot, puis saisis-la par son nom ou par « MAR 12 ».
      </p>
      <ul className="extra-sets__list">
        <li>
          <strong>{nameOf(pool.set)}</strong> <small>(principale)</small>
        </li>
        {pool.extraSets.map((code) => {
          const used = contents.some(({ card }) => card.set === code);
          return (
            <li key={code}>
              <span>
                {nameOf(code)} <small>{code.toUpperCase()}</small>
              </span>
              <Link to={`/extensions/${code}?ajouter=${encodeURIComponent(pool.id)}`}>Galerie</Link>
              <button
                type="button"
                className="button-secondary"
                disabled={used}
                title={used ? 'Retire d’abord ses cartes du lot' : undefined}
                aria-label={`Retirer ${nameOf(code)} du lot`}
                onClick={() => void collectionStore.getState().removeExtraSet(pool.id, code)}
              >
                Retirer
              </button>
            </li>
          );
        })}
      </ul>
      <label htmlFor="ajout-extension">Ajouter une extension au lot</label>
      <input
        id="ajout-extension"
        type="search"
        autoComplete="off"
        placeholder="Nom ou code, par exemple MAR"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
        }}
      />
      {results.length > 0 && (
        <ul className="entry__results">
          {results.map((set) => (
            <li key={set.code}>
              <button
                type="button"
                className="entry__result"
                onClick={() => {
                  setQuery('');
                  void collectionStore.getState().addExtraSet(pool.id, set.code);
                }}
              >
                <span>
                  {set.name} <small>{set.code.toUpperCase()}</small>
                </span>
                <span className="entry__plus" aria-hidden="true">
                  +
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() !== '' && results.length === 0 && <p>Aucune extension trouvée.</p>}
    </div>
  );
}
