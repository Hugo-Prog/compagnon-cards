import { useMemo, useState, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { resolvePool, type PoolCard } from '../../domain/collection/pool';
import { deckToText, findSameDeck } from '../../domain/deck/deck';
import { gatheringProgress } from '../../domain/deck/gathering';
import type { DeckProposal } from '../../domain/recommendation/deck-proposals';
import { useDecksStore, useServices } from '../app/services';
import { CardsLoadError } from '../cards/CardsLoadError';
import { DeckView, deckCardsOf, swapCard } from './DeckView';
import { useDeckLot, useLotParam, useProposals, useReserve } from './use-reserve';
import {
  LIFE_COUNTER_PATH,
  decksPath,
  gatherPath,
  proposalsPath,
  savedDeckPath,
} from '../app/paths';

const toEntries = (cards: readonly PoolCard[]) =>
  cards.map(({ card, qty }) => ({ cardId: card.id, qty }));

/** Copier la liste du deck, avec une zone de texte si le presse-papiers refuse. */
function CopyList({ proposal }: { proposal: DeckProposal }) {
  const [message, setMessage] = useState<string | null>(null);
  const text = deckToText([...proposal.spells, ...proposal.nonbasicLands], proposal.basics);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Liste copiée.');
    } catch {
      setMessage('Copie impossible : sélectionne la liste ci-dessous.');
    }
  };
  return (
    <>
      <button type="button" className="button-secondary" onClick={() => void copy()}>
        Copier la liste
      </button>
      {message && <p role="status">{message}</p>}
      {message?.startsWith('Copie impossible') && (
        <textarea readOnly value={text} rows={10} aria-label="Liste du deck" />
      )}
    </>
  );
}

/** Une des trois propositions : on peut l'ajuster avec la réserve, puis la garder. */
export function ProposalPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const proposalId = params.proposalId ?? '';
  // Les propositions d'un lot simulé (scellé) gardent ce lot dans l'adresse.
  const lot = useLotParam();
  const { entry, reserve, seed, analyzer, ready, poolIds } = useReserve(setCode, lot);
  const proposals = useProposals(reserve, seed, ready && reserve.length > 0);
  const original = proposals?.find((p) => p.id === proposalId);
  const [edited, setEdited] = useState<PoolCard[] | null>(null);
  const deckCards = useMemo(
    () => edited ?? (original ? deckCardsOf(original) : []),
    [edited, original],
  );
  const proposal = useMemo(
    () => (edited ? analyzer.analyze(edited) : original),
    [edited, original, analyzer],
  );
  const { decksStore } = useServices();
  const navigate = useNavigate();
  // Le même deck (mêmes cartes) est peut-être déjà gardé : on y renvoie au lieu d'en créer un autre.
  const savedDecks = useDecksStore((s) => s.decks);
  const alreadyKept = useMemo(
    () => findSameDeck(savedDecks, setCode, toEntries(deckCards)),
    [savedDecks, setCode, deckCards],
  );

  // Les cartes de l'extension ne se chargeront pas (réseau, ou extension que l'appli ne propose
  // pas) : le dire, au lieu d'attendre sans fin.
  if (entry?.status === 'error') {
    return (
      <section>
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      </section>
    );
  }
  if (!ready) return <p role="status">Chargement…</p>;
  // Plus aucune carte pour cette extension (lot supprimé, puis retour arrière ou favori) :
  // rien à calculer, la proposition n'existe plus.
  if (reserve.length > 0 && proposals === null) {
    return <p role="status">Calcul des decks en cours…</p>;
  }
  if (!original || !proposal) {
    return (
      <section>
        <h2>Proposition introuvable</h2>
        <p>
          Tes cartes ont peut-être changé.{' '}
          <Link to={proposalsPath(setCode, lot)}>← Revoir les decks</Link>
        </p>
      </section>
    );
  }

  const keep = async () => {
    const deck = await decksStore.getState().create({
      set: setCode,
      name: proposal.name,
      poolIds,
      cards: toEntries(deckCards),
    });
    // Le deck gardé remplace la proposition dans l'historique : « retour » mène aux decks,
    // pas à la proposition d'origine, qui a perdu les échanges faits avant de garder.
    await navigate(savedDeckPath(setCode, deck.id), { replace: true });
  };

  return (
    <section>
      <p>
        <Link to={proposalsPath(setCode, lot)}>← Decks proposés</Link>
      </p>
      <DeckView
        title={proposal.name}
        proposal={proposal}
        analyzer={analyzer}
        deckCards={deckCards}
        onSwap={(outId, added) => {
          setEdited(swapCard(deckCards, outId, added));
        }}
      >
        <div className="deck__actions">
          <h3>Et maintenant ?</h3>
          {alreadyKept ? (
            <p className="notice">
              Ce deck est déjà dans tes decks gardés :{' '}
              <Link to={savedDeckPath(setCode, alreadyKept.id)}>{alreadyKept.name}</Link>.
            </p>
          ) : (
            <p>
              {edited && 'Tu as modifié cette proposition. '}
              Garde ce deck pour le retrouver, puis cocher ses cartes une à une en le constituant
              avec ton lot.
            </p>
          )}
          <div className="pool__buttons">
            {!alreadyKept && (
              <button type="button" onClick={() => void keep()}>
                Garder ce deck
              </button>
            )}
            <CopyList proposal={proposal} />
          </div>
        </div>
      </DeckView>
    </section>
  );
}

/** Un deck gardé : chaque échange est enregistré tout de suite. */
export function SavedDeckPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const deckId = params.deckId ?? '';
  const { decksStore } = useServices();
  const status = useDecksStore((s) => s.status);
  const deck = useDecksStore((s) => s.decks.find((d) => d.id === deckId));
  // Un deck gardé depuis un scellé simulé s'ajuste avec les cartes de ce scellé seulement.
  const { entry, cards, analyzer, ready } = useReserve(setCode, useDeckLot(deck?.poolIds));
  const deckCards = useMemo(
    () => (deck && cards ? resolvePool(deck.cards, cards) : []),
    [deck, cards],
  );
  const proposal = useMemo(
    () => (deckCards.length > 0 ? analyzer.analyze(deckCards) : undefined),
    [deckCards, analyzer],
  );
  const navigate = useNavigate();
  const [name, setName] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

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
          <Link to={decksPath(setCode)}>← Mes decks gardés</Link>
        </p>
        <h2>{deck.name}</h2>
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      </section>
    );
  }
  if (!ready || !proposal) return <p role="status">Chargement…</p>;

  const rename = async (event: SubmitEvent) => {
    event.preventDefault();
    if (name !== null) await decksStore.getState().rename(deck.id, name);
    setName(null);
  };
  const progress = gatheringProgress({
    cards: deck.cards,
    gathered: deck.gathered,
    basics: proposal.basics,
    gatheredBasics: deck.gatheredBasics,
  });

  return (
    <section>
      <p>
        <Link to={decksPath(setCode)}>← Mes decks gardés</Link>
      </p>
      <DeckView
        title={deck.name}
        proposal={proposal}
        analyzer={analyzer}
        deckCards={deckCards}
        onSwap={(outId, added) => {
          void decksStore
            .getState()
            .setCards(deck.id, toEntries(swapCard(deckCards, outId, added)));
        }}
      >
        <div className="deck__actions">
          <h3>Ce deck</h3>
          <p className="deck__muted">Style calculé : {proposal.name}.</p>
          <p>
            <Link to={gatherPath(setCode, deck.id)} className="button-like button-primary">
              Constituer ce deck avec mes cartes
            </Link>
          </p>
          {progress.done > 0 && (
            <p className="deck__muted">
              Mis de côté : {progress.done} / {progress.total} cartes.
            </p>
          )}
          <p>
            <Link
              to={`${LIFE_COUNTER_PATH}?extension=${encodeURIComponent(setCode)}`}
              className="button-like button-secondary"
            >
              Lancer une partie (compteur de points de vie)
            </Link>
          </p>
          {name === null ? (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setName(deck.name);
              }}
            >
              Renommer
            </button>
          ) : (
            <form className="pool__title" onSubmit={(e) => void rename(e)}>
              <label htmlFor="nom-deck">Nom du deck</label>
              <input
                id="nom-deck"
                type="text"
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setName(null);
                }}
              />
              <button type="submit">Enregistrer</button>
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  setName(null);
                }}
              >
                Annuler
              </button>
            </form>
          )}
          <div className="pool__buttons">
            <CopyList proposal={proposal} />
          </div>
          {confirming ? (
            <p>
              Supprimer ce deck ? Tes cartes restent dans tes lots.{' '}
              <button
                type="button"
                onClick={() => {
                  void decksStore
                    .getState()
                    .remove(deck.id)
                    .then(() => navigate(decksPath(setCode)));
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
              Supprimer ce deck
            </button>
          )}
        </div>
      </DeckView>
    </section>
  );
}
