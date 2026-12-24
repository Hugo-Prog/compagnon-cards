import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import type { Card } from '../../domain/cards/card';
import { deckSummary, type Deck } from '../../domain/deck/deck';
import { useDeletion } from '../app/Deletion';
import { RowChevron, TrashButton } from '../app/ListRow';
import {
  useCardsStore,
  useCollectionStore,
  useDecksStore,
  useServices,
  useSetsStore,
} from '../app/services';
import { COLLECTION_PATH, decksPath, savedDeckPath } from '../app/paths';
import { useFlatView } from '../app/use-flat-view';
import { TabHeader, tabTitleId } from '../banner/TabHeader';
import { SetStrip } from '../banner/SetStrip';
import { useSetLooks, type SetLook } from '../banner/set-look';
import { ficheVariables } from '../banner/use-fiche-theme';
import { DeckFacts } from './DeckFacts';
import { ManaCurve } from './ManaCurve';

/** Decks gardés rangés par extension, dans l'ordre du deck le plus récent de chacune. */
export function groupDecksBySet(decks: readonly Deck[]): { set: string; decks: Deck[] }[] {
  const groups = new Map<string, Deck[]>();
  const sorted = [...decks].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const deck of sorted) {
    const list = groups.get(deck.set);
    if (list) list.push(deck);
    else groups.set(deck.set, [deck]);
  }
  return [...groups].map(([set, list]) => ({ set, decks: list }));
}

/** Tous les decks gardés à plat, du plus récent au plus ancien. */
export function decksByDate(decks: readonly Deck[]): Deck[] {
  return [...decks].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

const plural = (n: number, word: string) => `${String(n)} ${word}${n > 1 ? 's' : ''}`;

/**
 * Menu « Decks » : tous les decks gardés, sous le même grand bandeau que Mes cartes. « Par
 * extension » les range sous le petit bandeau de chacune (ses couleurs, sa police, son
 * illustration) ; « Tous mes decks » les liste à plat, du plus récent au plus ancien. Les decks
 * proposés, eux, se calculent dans l'onglet « Mes cartes » de chaque extension.
 */
export function AllDecksPage() {
  const { cardsStore, decksStore } = useServices();
  const status = useDecksStore((s) => s.status);
  const decks = useDecksStore((s) => s.decks);
  // Sans aucun lot, l'écran vide mène aux extensions plutôt qu'à un « Mes cartes » vide.
  const collectionStatus = useCollectionStore((s) => s.status);
  const noPool = useCollectionStore((s) => s.pools.length === 0);
  const sets = useSetsStore((s) => s.sets);
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const bySet = useCardsStore((s) => s.bySet);
  const groups = useMemo(() => groupDecksBySet(decks), [decks]);
  // La vue choisie est gardée dans l'adresse (« ?vue=tous »), comme celle de Mes cartes.
  const [flat, setFlat] = useFlatView('tous');
  const zone = useRef<HTMLElement>(null);
  const deletion = useDeletion(zone);
  // La poubelle d'un deck : il part tout de suite, et « Annuler » le remet tel quel.
  const removeDeck = (deck: Deck) => {
    void deletion.remove({
      id: deck.id,
      message: `Deck « ${deck.name} » supprimé`,
      plural: 'decks',
      remove: () => decksStore.getState().remove(deck.id),
      restore: () => decksStore.getState().restore(deck),
    });
  };

  // Noms et symboles des extensions, et leurs cartes (couleurs des decks, illustrations).
  useEffect(() => {
    if (setsStatus === 'idle') void loadSets();
  }, [setsStatus, loadSets]);
  const codesKey = groups.map((g) => g.set).join(',');
  useEffect(() => {
    for (const code of codesKey.split(',')) {
      if (code !== '') void cardsStore.getState().load(code);
    }
  }, [cardsStore, codesKey]);

  const nameOf = (code: string) => sets.find((s) => s.code === code)?.name ?? code.toUpperCase();
  const iconOf = (code: string) => sets.find((s) => s.code === code)?.iconSvgUri;
  const cardsOf = (code: string) => {
    const entry = bySet[code];
    return entry?.status === 'ready' ? entry.cards : undefined;
  };
  const lookInputs = useMemo(
    () =>
      groups.map((g) => {
        const entry = bySet[g.set];
        return {
          code: g.set,
          name: sets.find((s) => s.code === g.set)?.name ?? g.set.toUpperCase(),
          cards: entry?.status === 'ready' ? entry.cards : undefined,
        };
      }),
    [groups, bySet, sets],
  );
  const looks = useSetLooks(lookInputs);
  // La bande du grand bandeau : les illustrations des extensions qui ont un deck gardé.
  const bannerLooks = useMemo(
    () => groups.map((g) => looks[g.set]).filter((l): l is SetLook => l !== undefined),
    [groups, looks],
  );

  // L'en-tête est là dès le chargement, et avec l'erreur : le titre de la page ne manque jamais.
  if (status !== 'ready') {
    return (
      <section className="all-decks" aria-labelledby={tabTitleId('decks')}>
        <TabHeader tab="decks" surtitle="Mes decks" />
        {status === 'error' ? (
          <p role="alert" className="notice notice--error">
            Impossible de lire tes decks enregistrés.
          </p>
        ) : (
          <p role="status">Chargement de tes decks…</p>
        )}
      </section>
    );
  }

  return (
    <section ref={zone} tabIndex={-1} className="all-decks" aria-labelledby={tabTitleId('decks')}>
      <TabHeader
        tab="decks"
        looks={bannerLooks}
        surtitle={
          groups.length === 0
            ? 'Mes decks'
            : `${decks.length > 1 ? `${String(decks.length)} decks gardés` : '1 deck gardé'} · ${plural(groups.length, 'extension')}`
        }
        creditLabel="Illustrations de tes decks"
      />
      {groups.length === 0 ? (
        <>
          <p className="onglet__accueil">
            Aucun deck gardé pour l'instant. Saisis tes cartes dans une extension : l'appli te
            propose trois decks, et tu gardes ceux qui te plaisent.
          </p>
          {/*
           * Le bouton mène là où sont les cartes : à Mes cartes s'il y a au moins un lot (chacun y
           * propose ses decks), sinon tout droit aux extensions, avec le rappel « Choisis d'abord
           * l'extension de tes cartes ». Il attend que les lots soient lus pour ne pas changer
           * sous le doigt.
           */}
          {collectionStatus !== 'idle' && collectionStatus !== 'loading' && (
            <p className="onglet__action">
              {collectionStatus === 'ready' && noPool ? (
                <Link to="/?pour=cartes" className="button-like">
                  Choisir une extension
                </Link>
              ) : (
                <Link to={COLLECTION_PATH} className="button-like">
                  Voir mes cartes
                </Link>
              )}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="extension-onglets" role="group" aria-label="Affichage">
            <button
              type="button"
              aria-pressed={!flat}
              onClick={() => {
                setFlat(false);
              }}
            >
              Par extension
            </button>
            <button
              type="button"
              aria-pressed={flat}
              onClick={() => {
                setFlat(true);
              }}
            >
              Tous mes decks
            </button>
          </div>
          <p className="collection__summary">
            {plural(decks.length, 'deck')} · gardé{decks.length > 1 ? 's' : ''} depuis tes lots et
            tes scellés
          </p>
          {flat ? (
            <ul className="all-decks__liste">
              {decksByDate(decks).map((d) => (
                <DeckRow
                  key={d.id}
                  deck={d}
                  cards={cardsOf(d.set) ?? []}
                  set={{ name: nameOf(d.set), icon: iconOf(d.set) }}
                  onRemove={removeDeck}
                />
              ))}
            </ul>
          ) : (
            <div className="collection__sets">
              {groups.map((group) => {
                const look = looks[group.set];
                const name = nameOf(group.set);
                const cards = cardsOf(group.set) ?? [];
                return (
                  <section
                    key={group.set}
                    className="collection__set ext-carte"
                    aria-label={name}
                    style={look?.themed ? ficheVariables(look.style) : undefined}
                    data-forme={look?.themed ? look.style.shape : undefined}
                  >
                    <Link to={decksPath(group.set)} className="collection__toggle ext-carte__lien">
                      {look ? (
                        <SetStrip
                          look={look}
                          name={name}
                          icon={iconOf(group.set)}
                          meta={plural(group.decks.length, 'deck')}
                        />
                      ) : (
                        <span className="collection__name">{name}</span>
                      )}
                    </Link>
                    <ul className="collection__body collection__lots">
                      {group.decks.map((d) => (
                        <DeckRow key={d.id} deck={d} cards={cards} onRemove={removeDeck} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
      {deletion.notice}
    </section>
  );
}

/**
 * La ligne d'un deck gardé. Son lien mène à son écran : son nom, ses couleurs, son nombre de
 * cartes, sa date et sa courbe de mana ; dans la liste à plat, son extension est rappelée
 * (symbole et nom). Au bout de la ligne, sa poubelle.
 */
function DeckRow({
  deck,
  cards,
  set,
  onRemove,
}: {
  deck: Deck;
  /** Les cartes de son extension, une fois chargées (couleurs et courbe). */
  cards: readonly Card[];
  /** L'extension à rappeler, hors de sa section. */
  set?: { name: string; icon: string | undefined };
  onRemove: (deck: Deck) => void;
}) {
  const summary = deckSummary(deck.cards, cards);
  return (
    <li className="ligne">
      <Link
        to={savedDeckPath(deck.set, deck.id)}
        className="ligne__corps collection__lot"
        data-ligne={deck.id}
      >
        <span className="collection__lot-text">
          <span className="collection__lot-name">{deck.name}</span>
          {set && (
            <span className="all-decks__extension">
              {set.icon && (
                <span className="bandeau__symbole ext-bandeau__symbole">
                  {/* Symbole de l'extension fourni par Scryfall, affiché tel quel. */}
                  <img src={set.icon} alt="" width={16} height={16} loading="lazy" />
                </span>
              )}
              {set.name}
            </span>
          )}
          <DeckFacts
            deck={deck}
            summary={summary}
            curve={cards.length > 0 ? <ManaCurve curve={summary.curve} compact /> : undefined}
          />
        </span>
        <RowChevron />
      </Link>
      <TrashButton
        label={`Supprimer le deck « ${deck.name} »`}
        hint="Supprimer le deck"
        onClick={() => {
          onRemove(deck);
        }}
      />
    </li>
  );
}
