import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { COLORS, collectorLabel, displayName } from '../../domain/cards/card';
import { compareCollectorNumbers } from '../../domain/cards/card-filters';
import { resolvePool, type PoolCard } from '../../domain/collection/pool';
import { basicLandLabel } from '../../domain/deck/deck';
import {
  gatheredCount,
  gatheringProgress,
  pileOf,
  pileRank,
  type ColorPile,
} from '../../domain/deck/gathering';
import { useDecksStore, useServices } from '../app/services';
import { CardsLoadError } from '../cards/CardsLoadError';
import { Thumbnail } from '../cards/Thumbnail';
import { useDeckLot, useReserve } from './use-reserve';
import { decksPath, savedDeckPath } from '../app/paths';

/** Cartes du deck réparties en piles de couleur, dans l'ordre d'un lot trié à la main. */
function groupByPile(cards: readonly PoolCard[]): { pile: ColorPile; cards: PoolCard[] }[] {
  const piles = new Map<string, { pile: ColorPile; cards: PoolCard[] }>();
  for (const entry of cards) {
    const pile = pileOf(entry.card);
    const group = piles.get(pile.key) ?? { pile, cards: [] };
    group.cards.push(entry);
    piles.set(pile.key, group);
  }
  return [...piles.values()]
    .sort((a, b) => pileRank(a.pile.key) - pileRank(b.pile.key))
    .map((g) => ({
      ...g,
      cards: g.cards.sort((a, b) =>
        compareCollectorNumbers(a.card.collectorNumber, b.card.collectorNumber),
      ),
    }));
}

/**
 * Constituer un deck gardé avec ses vraies cartes : on coche chaque carte mise de côté, en
 * parcourant son lot trié par couleur. La progression est enregistrée dans le deck.
 */
export function GatherDeckPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const deckId = params.deckId ?? '';
  const { decksStore } = useServices();
  const status = useDecksStore((s) => s.status);
  const deck = useDecksStore((s) => s.decks.find((d) => d.id === deckId));
  const { entry, cards, analyzer, ready } = useReserve(setCode, useDeckLot(deck?.poolIds));
  const deckCards = useMemo(
    () => (deck && cards ? resolvePool(deck.cards, cards) : []),
    [deck, cards],
  );
  // Terrains de base à ajouter, calculés comme sur l'écran du deck.
  const basics = useMemo(
    () => (deckCards.length > 0 ? analyzer.analyze(deckCards).basics : undefined),
    [deckCards, analyzer],
  );
  const [hideDone, setHideDone] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  if (!deck) {
    return status === 'ready' ? (
      <section>
        <h2>Deck introuvable</h2>
        <p>
          <Link to={decksPath(setCode)}>← Mes decks gardés</Link>
        </p>
      </section>
    ) : (
      <p role="status">Chargement…</p>
    );
  }
  // Les cartes du deck ne se chargeront pas : le dire, avec de quoi réessayer ou revenir.
  if (entry?.status === 'error') {
    return (
      <section>
        <p>
          <Link to={savedDeckPath(setCode, deck.id)}>← {deck.name}</Link>
        </p>
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      </section>
    );
  }
  if (!ready || !basics) return <p role="status">Chargement…</p>;

  const store = decksStore.getState();
  const progress = gatheringProgress({
    cards: deck.cards,
    gathered: deck.gathered,
    basics,
    gatheredBasics: deck.gatheredBasics,
  });
  const complete = progress.done === progress.total;
  const piles = groupByPile(deckCards)
    .map((g) => ({
      ...g,
      cards: hideDone
        ? g.cards.filter(({ card, qty }) => gatheredCount(deck.gathered, card.id) < qty)
        : g.cards,
    }))
    .filter((g) => g.cards.length > 0);
  const landColors = COLORS.filter(
    (c) => basics[c] > 0 && !(hideDone && deck.gatheredBasics.includes(c)),
  );

  return (
    <section className="gather" aria-labelledby="titre-constituer">
      <p>
        <Link to={savedDeckPath(setCode, deck.id)}>← {deck.name}</Link>
      </p>
      <h2 id="titre-constituer">Constituer le deck</h2>
      <p>
        Parcours ton lot trié par couleur et coche chaque carte que tu mets de côté. Ta progression
        est gardée sur cet appareil : tu peux t'arrêter et reprendre plus tard.
      </p>

      <div className="panel gather__progress">
        <label htmlFor="progression-deck">
          <strong>
            {progress.done} / {progress.total}
          </strong>{' '}
          cartes mises de côté
        </label>
        <progress id="progression-deck" max={progress.total} value={progress.done} />
        {complete && (
          <p role="status" className="gather__done">
            Ton deck est prêt : {progress.total} cartes. Mélange-le, et bonne partie !
          </p>
        )}
        <label className="gather__option">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => {
              setHideDone(e.target.checked);
            }}
          />{' '}
          Masquer les cartes déjà mises de côté
        </label>
      </div>

      {piles.map(({ pile, cards: pileCards }) => (
        <section key={pile.key} className="gather__pile" aria-label={pile.label}>
          <h3>{pile.label}</h3>
          <ul className="gather__list">
            {pileCards.map(({ card, qty }) => {
              const name = displayName(card);
              const done = gatheredCount(deck.gathered, card.id);
              const copies = Array.from({ length: qty }, (_, i) => (
                <input
                  key={i}
                  type="checkbox"
                  checked={i < done}
                  aria-label={
                    qty > 1
                      ? `${name}, exemplaire ${String(i + 1)} sur ${String(qty)}`
                      : `${name} mise de côté`
                  }
                  onChange={() => void store.toggleGathered(deck.id, card.id, i + 1)}
                />
              ));
              const content = (
                <>
                  <Thumbnail card={card} />
                  <span className="gather__name">
                    {name} <small>n° {collectorLabel(card, setCode)}</small>
                  </span>
                  <span className="gather__copies">{copies}</span>
                </>
              );
              // Un seul exemplaire : toute la ligne coche la carte (une grande cible pour le
              // pouce). Plusieurs : une case par exemplaire.
              return (
                <li key={card.id}>
                  {qty === 1 ? (
                    <label className="gather__card" data-done={done >= qty}>
                      {content}
                    </label>
                  ) : (
                    <div className="gather__card" data-done={done >= qty}>
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {landColors.length > 0 && (
        <section className="gather__pile" aria-label="Terrains de base">
          <h3>Terrains de base</h3>
          <ul className="gather__list">
            {landColors.map((c) => (
              <li key={c}>
                <label className="gather__card" data-done={deck.gatheredBasics.includes(c)}>
                  <span className="gather__name">{basicLandLabel(c, basics[c])}</span>
                  <span className="gather__copies">
                    <input
                      type="checkbox"
                      checked={deck.gatheredBasics.includes(c)}
                      aria-label={`${basicLandLabel(c, basics[c])} mis de côté`}
                      onChange={(e) => void store.setGatheredBasic(deck.id, c, e.target.checked)}
                    />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="pool__buttons">
        {confirmingReset ? (
          <>
            <span>Tout décocher ?</span>
            <button
              type="button"
              onClick={() => {
                void store.resetGathered(deck.id);
                setConfirmingReset(false);
              }}
            >
              Oui, tout décocher
            </button>
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setConfirmingReset(false);
              }}
            >
              Non
            </button>
          </>
        ) : (
          <button
            type="button"
            className="button-secondary"
            disabled={progress.done === 0}
            onClick={() => {
              setConfirmingReset(true);
            }}
          >
            Tout décocher
          </button>
        )}
      </div>
    </section>
  );
}
