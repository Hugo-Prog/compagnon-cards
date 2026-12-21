import { useEffect, useId, useMemo, useRef, useState, type SubmitEvent } from 'react';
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
import { backState } from '../app/use-back-to';
import { useWideScreen } from '../app/use-wide-screen';

/** Liste vide partagée : un lot pas encore chargé n'a pas d'extension complémentaire. */
const NO_EXTRA_SETS: readonly string[] = [];

const GROUP_ORDER: PoolColorGroup[] = ['W', 'U', 'B', 'R', 'G', 'multicolor', 'colorless', 'token'];
/** Les groupes de couleur proprement dits, sans les jetons. */
const COLOR_GROUPS = GROUP_ORDER.filter((g) => g !== 'token');

/**
 * Écran d'un lot : saisie des cartes, contenu, export. Sur ordinateur, les extensions du lot,
 * l'export et la suppression sont dans la colonne de droite ; sur téléphone, dans le menu « ⋯ ».
 */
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
  const setNames = useSetsStore((s) => s.sets);
  // Sur ordinateur, tout est en vue (colonne de droite) ; sur téléphone, le menu « ⋯ ».
  const wide = useWideScreen();
  const [menuOpen, setMenuOpen] = useState(false);
  // Le menu n'existe que sur téléphone : la fenêtre élargie, il se ferme.
  if (wide && menuOpen) setMenuOpen(false);
  const [renaming, setRenaming] = useState(false);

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
      <PoolTitle
        id={pool.id}
        name={pool.name}
        editing={renaming}
        onEditingChange={setRenaming}
        menu={!wide}
        menuOpen={menuOpen}
        onMenu={() => {
          setMenuOpen(true);
        }}
      />
      <p className="pool__resume">
        {formatCardCount(playable)}
        {tokens > 0 && ` + ${String(tokens)} jeton${tokens > 1 ? 's' : ''}`}
        {pool.extraSets.length > 0 &&
          ` · avec ${pool.extraSets.map((code) => setNames.find((x) => x.code === code)?.name ?? code.toUpperCase()).join(' et ')}`}
      </p>

      {/* La mise en page existe même sans les cartes : sur ordinateur, la colonne de droite
          porte les extensions du lot, l'export et la suppression (il n'y a pas de « ⋯ »), qui
          restent utilisables pendant le chargement ou si les cartes sont indisponibles. */}
      <div className="pool__layout">
        <div className="pool__main">
          {(!entry || entry.status === 'loading') && <p role="status">Chargement des cartes…</p>}
          {entry?.status === 'error' && (
            <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
          )}

          {failedExtras.length > 0 && (
            <p role="alert" className="notice notice--error">
              Cartes indisponibles pour {failedExtras.map((c) => c.toUpperCase()).join(', ')} :
              vérifie ta connexion.
            </p>
          )}

          {cards && (
            <>
              <div className="pool__saisie">
                <CardEntry cards={cards} setCode={setCode} pool={pool} onAdd={add} />
                <ScanPanel cards={cards} setCode={setCode} onAdd={add} compact />
                {/* Sur ordinateur, la galerie se choisit depuis la ligne de saisie. */}
                {wide && <GalleryLink setCode={setCode} poolId={pool.id} />}
              </div>

              {/* Sur téléphone : l'accès aux decks, sous la saisie (la colonne de droite est
                  réservée aux grands écrans). */}
              {contents.length > 0 && (
                <Link
                  to={proposalsPath(setCode)}
                  {...backState(poolPath(setCode, pool.id), pool.name)}
                  className="pool__decks-ligne"
                >
                  <span>
                    <strong>Decks proposés</strong> · trois decks avec ce lot
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              )}

              <div className="pool__contenu-tete">
                <h3 className="pool__contenu-titre">Contenu du lot</h3>
                {/* Sur téléphone, la galerie se choisit à côté du titre du contenu. */}
                {!wide && <GalleryLink setCode={setCode} poolId={pool.id} short />}
              </div>
              <PoolContents contents={contents} poolId={pool.id} />
            </>
          )}
        </div>

        <aside className="pool__aside" aria-label="Résumé du lot">
          {wide && <ExtraSetsPanel pool={pool} contents={contents} />}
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
          {contents.length > 0 && <ColorSummary contents={contents} />}
          {wide && (
            <PoolActions contents={contents} poolId={pool.id} setCode={setCode} layout="aside" />
          )}
        </aside>
      </div>

      {menuOpen && (
        <PoolMenu
          pool={pool}
          contents={contents}
          setCode={setCode}
          onClose={() => {
            setMenuOpen(false);
          }}
        />
      )}
    </section>
  );
}

/** Icône crayon du renommage. */
function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

/**
 * Titre du lot. Le crayon, juste à côté, le change en champ (Entrée enregistre, Échap annule) ;
 * sur téléphone, le bouton « ⋯ » ouvre le menu du lot.
 */
function PoolTitle({
  id,
  name,
  editing,
  onEditingChange,
  menu,
  menuOpen,
  onMenu,
}: {
  id: string;
  name: string;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** Vrai sur téléphone : le bouton « ⋯ » du menu du lot. */
  menu: boolean;
  menuOpen: boolean;
  onMenu: () => void;
}) {
  const { collectionStore } = useServices();
  const [draft, setDraft] = useState(name);
  const [wasEditing, setWasEditing] = useState(editing);
  const field = useRef<HTMLInputElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  // Le champ refermé, le focus revient au crayon (et pas en haut de la page).
  const backToPencil = useRef(false);
  // Le champ part toujours du nom actuel.
  if (editing !== wasEditing) {
    setWasEditing(editing);
    if (editing) setDraft(name);
  }
  useEffect(() => {
    if (editing) {
      // On tape tout de suite : le nom actuel est sélectionné, prêt à être remplacé.
      field.current?.focus();
      field.current?.select();
    } else if (backToPencil.current) {
      backToPencil.current = false;
      pencil.current?.focus();
    }
  }, [editing]);
  const close = () => {
    backToPencil.current = true;
    onEditingChange(false);
  };

  if (!editing) {
    return (
      <div className="pool__title">
        <h2 id="titre-lot">{name}</h2>
        <button
          ref={pencil}
          type="button"
          className="pool__icone pool__crayon"
          aria-label="Renommer le lot"
          onClick={() => {
            onEditingChange(true);
          }}
        >
          <PencilIcon />
        </button>
        {menu && (
          <button
            type="button"
            className="pool__icone pool__plus"
            aria-label="Plus d’actions sur le lot"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={onMenu}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      className="pool__title pool__title--edition"
      onSubmit={(e) => {
        e.preventDefault();
        // Un nom vide redevient « Lot sans nom » (règle du cas d'usage).
        void collectionStore.getState().rename(id, draft);
        close();
      }}
    >
      <h2 id="titre-lot" className="visually-hidden">
        {name}
      </h2>
      <label htmlFor="nom-lot" className="visually-hidden">
        Nom du lot
      </label>
      <input
        id="nom-lot"
        ref={field}
        type="text"
        value={draft}
        maxLength={80}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      />
      <button type="submit" className="pool__icone pool__valider" aria-label="Enregistrer le nom">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </button>
      <button
        type="button"
        className="pool__icone pool__annuler"
        aria-label="Annuler"
        onClick={close}
      >
        <span aria-hidden="true">×</span>
      </button>
    </form>
  );
}

/**
 * Lien vers la galerie de l'extension, en mode ajout au lot : on y touche les cartes.
 * Libellé complet sur ordinateur, court (« Galerie ») sur téléphone.
 */
function GalleryLink({
  setCode,
  poolId,
  short = false,
}: {
  setCode: string;
  poolId: string;
  short?: boolean;
}) {
  return (
    <Link
      to={`/extensions/${setCode}?ajouter=${encodeURIComponent(poolId)}`}
      className={`button-like button-secondary pool__galerie${short ? ' pool__galerie--court' : ''}`}
      aria-label={short ? 'Choisir dans la galerie' : undefined}
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
        <path d="M16.75 13.5v6.5M13.5 16.75H20" />
      </svg>
      {short ? 'Galerie' : 'Choisir dans la galerie'}
    </Link>
  );
}

/**
 * Le menu « ⋯ » du lot, sur téléphone : ce qui n'est pas la saisie des cartes. Ses extensions,
 * l'export et la suppression (sur ordinateur, tout cela est dans la colonne de droite).
 */
function PoolMenu({
  pool,
  contents,
  setCode,
  onClose,
}: {
  pool: Pool;
  contents: PoolCard[];
  setCode: string;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeButton.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div className="fenetre">
      <button
        type="button"
        className="fenetre__voile voile-plein"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={onClose}
      />
      <section
        className="fenetre__panneau pool__menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="fenetre__tete">
          <h2 id={titleId}>{pool.name}</h2>
          <button
            ref={closeButton}
            type="button"
            className="fenetre__fermer"
            aria-label="Fermer"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <ExtraSetsPanel pool={pool} contents={contents} />
        <PoolActions contents={contents} poolId={pool.id} setCode={setCode} layout="menu" />
      </section>
    </div>
  );
}

/** Un numéro (« 12 », « 012/250 », « MAR 12 ») plutôt qu'un nom : il commence par un chiffre. */
export function looksLikeNumber(input: string): boolean {
  return /^\d/.test(parseCollectorInput(input).number);
}

/**
 * La saisie d'un lot, en un seul champ : un numéro de collection (« 12 », ou « MAR 12 » pour une
 * extension complémentaire) ajoute la carte d'Entrée, après vérification de la miniature ; des
 * lettres cherchent la carte par son nom, en français ou en anglais.
 */
function CardEntry({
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
  const [text, setText] = useState('');
  const [last, setLast] = useState<Card | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const byNumber = looksLikeNumber(text);
  const found = byNumber ? findByCollectorNumber(cards, text, setCode) : undefined;
  const results = !byNumber && text.trim() !== '' ? searchByName(cards, text) : [];
  // « MAR 12 » tapé alors que Marvel Universe n'est pas encore dans le lot : on propose de
  // l'ajouter, plutôt que de dire seulement que la carte n'existe pas.
  const prefix = parseCollectorInput(text).set;
  const missingSet =
    byNumber &&
    !found &&
    prefix !== undefined &&
    prefix !== setCode &&
    !pool.extraSets.includes(prefix)
      ? sets.find((s) => s.code === prefix)
      : undefined;

  const added = (card: Card) => {
    setLast(card);
    void onAdd(card.id);
  };
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!found) return;
    // On vide le champ tout de suite, avant l'enregistrement : sinon un numéro tapé entre-temps
    // (saisie rapide) serait effacé à la fin de l'enregistrement précédent, et jamais ajouté.
    setText('');
    input.current?.focus();
    added(found);
  };

  return (
    <form className="entry pool__entree" onSubmit={submit}>
      <label htmlFor="saisie-carte" className="visually-hidden">
        Ajouter une carte : son numéro ou son nom
      </label>
      <div className="entry__champ">
        <svg
          aria-hidden="true"
          width="18"
          height="18"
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
          id="saisie-carte"
          ref={input}
          type="search"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Numéro ou nom : 123, MAR 12, Venom…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
      </div>
      {found && (
        <p className="entry__preview">
          <Thumbnail card={found} /> N° {collectorLabel(found, setCode)} :{' '}
          <strong>{displayName(found)}</strong>
          <button type="submit">Ajouter</button>
        </p>
      )}
      {byNumber && !found && text.trim() !== '' && (
        <p className="entry__preview">
          Aucune carte n° {text.trim()} dans cette extension.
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
      {results.length > 0 && (
        <ul className="entry__results">
          {results.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                className="entry__result"
                aria-label={`Ajouter ${displayName(card)} (n° ${collectorLabel(card, setCode)})`}
                onClick={() => {
                  added(card);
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
        {!byNumber && text.trim() !== '' && results.length === 0
          ? `Aucune carte ne contient « ${text.trim()} » dans son nom.`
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
    </form>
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

/**
 * Export (liste texte, fichier) et suppression du lot. Dans la colonne de droite (ordinateur) :
 * le panneau « Le lot », ses trois boutons sur une ligne. Dans le menu « ⋯ » (téléphone) :
 * « Exporter » puis « Supprimer », l'un sous l'autre.
 */
function PoolActions({
  contents,
  poolId,
  setCode,
  layout,
}: {
  contents: PoolCard[];
  poolId: string;
  setCode: string;
  layout: 'aside' | 'menu';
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

  // Le fichier JSON du lot, pour le garder ou le passer à un autre appareil.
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

  const exportButtons = (
    <>
      <button type="button" disabled={contents.length === 0} onClick={() => void copy()}>
        Copier la liste
      </button>
      <button type="button" className="button-secondary" onClick={download}>
        Exporter en fichier
      </button>
    </>
  );
  const askDelete = () => {
    setConfirming(true);
  };
  const feedback = (
    <>
      {message && <p role="status">{message}</p>}
      {message?.startsWith('Copie impossible') && (
        <textarea readOnly value={text} rows={8} aria-label="Liste des cartes" />
      )}
    </>
  );
  const confirmation = confirming && (
    <p className="pool__confirmation">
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
  );

  if (layout === 'aside') {
    return (
      <div className="panel pool__actions pool__actions--colonne">
        <h3>Le lot</h3>
        <div className="pool__buttons pool__buttons--ligne">
          {exportButtons}
          <button
            type="button"
            className="pool__supprimer"
            aria-label="Supprimer ce lot"
            onClick={askDelete}
          >
            Supprimer
          </button>
        </div>
        {feedback}
        {confirmation}
      </div>
    );
  }
  return (
    <div className="panel pool__actions">
      <h3>Exporter</h3>
      <div className="pool__buttons">{exportButtons}</div>
      {feedback}

      <h3>Supprimer</h3>
      {confirmation || (
        <button type="button" className="button-secondary" onClick={askDelete}>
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
  // Identifiant unique : le panneau ne doit jamais doubler un identifiant de la page.
  const inputId = useId();
  const nameOf = (code: string) => sets.find((s) => s.code === code)?.name ?? code.toUpperCase();
  // Cartes du lot pas encore reconnues (chargement en cours, extension indisponible) : on ne
  // sait pas de quelle extension elles viennent, alors aucune extension ne se retire.
  const unresolved = poolSize(pool.cards) > contents.reduce((sum, { qty }) => sum + qty, 0);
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
          const locked = used || unresolved;
          return (
            <li key={code}>
              <span>
                {nameOf(code)} <small>{code.toUpperCase()}</small>
              </span>
              <Link to={`/extensions/${code}?ajouter=${encodeURIComponent(pool.id)}`}>Galerie</Link>
              <button
                type="button"
                className="button-secondary"
                disabled={locked}
                title={
                  used
                    ? 'Retire d’abord ses cartes du lot'
                    : unresolved
                      ? 'Cartes du lot pas encore chargées'
                      : undefined
                }
                aria-label={`Retirer ${nameOf(code)} du lot`}
                onClick={() => void collectionStore.getState().removeExtraSet(pool.id, code)}
              >
                Retirer
              </button>
            </li>
          );
        })}
      </ul>
      <label htmlFor={inputId}>Ajouter une extension au lot</label>
      <input
        id={inputId}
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
