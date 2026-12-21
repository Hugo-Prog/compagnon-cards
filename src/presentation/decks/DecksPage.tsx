import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { poolSize } from '../../domain/collection/pool';
import { findSameDeck } from '../../domain/deck/deck';
import type { DeckProposal } from '../../domain/recommendation/deck-proposals';
import { useDecksStore } from '../app/services';
import { formatCardCount, formatShortDate } from '../format';
import { CardsLoadError } from '../cards/CardsLoadError';
import { deckAuraStyle } from './aura';
import { ManaCurve } from './ManaCurve';
import { useLotParam, useProposals, useReserve } from './use-reserve';
import { myCardsPath, poolPath, proposalPath, proposalsPath, savedDeckPath } from '../app/paths';
import { useBackTo } from '../app/use-back-to';

/** Cartes d'une proposition (sorts et terrains spéciaux), comme les range un deck gardé. */
const entriesOf = (p: DeckProposal) =>
  [...p.spells, ...p.nonbasicLands].map(({ card, qty }) => ({ cardId: card.id, qty }));

/** Au-dessous, la réserve est trop petite pour un deck de 23 sorts : on prévient. */
const MIN_RESERVE = 23;

/** Decks gardés d'une extension (référence stable du store, puis filtre). */
function useKeptDecks(setCode: string) {
  const allDecks = useDecksStore((s) => s.decks);
  return useMemo(() => allDecks.filter((d) => d.set === setCode), [allDecks, setCode]);
}

/**
 * Onglet « Decks » d'une extension : les decks gardés. Le bandeau de l'extension, au-dessus,
 * porte déjà son nom.
 */
export function KeptDecksPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const saved = useKeptDecks(setCode);

  return (
    <section className="decks" aria-labelledby="titre-decks">
      <h3 id="titre-decks">Mes decks gardés</h3>
      {saved.length === 0 ? (
        <p>
          Aucun deck gardé pour l'instant. Ouvre un des{' '}
          <Link to={proposalsPath(setCode)}>decks proposés à partir de tes cartes</Link> et touche «
          Garder ce deck ».
        </p>
      ) : (
        <>
          <ul className="my-cards__list">
            {saved.map((d) => (
              <li key={d.id} className="my-cards__item">
                <Link to={savedDeckPath(setCode, d.id)}>{d.name}</Link>
                <span className="my-cards__meta">gardé le {formatShortDate(d.createdAt)}</span>
              </li>
            ))}
          </ul>
          <p>
            <Link to={proposalsPath(setCode)}>Voir les decks proposés</Link>
          </p>
        </>
      )}
    </section>
  );
}

/**
 * Les trois decks proposés à partir des cartes possédées d'une extension (tous ses lots réels).
 * On les ouvre depuis l'onglet « Mes cartes ». Avec `?lot=`, ceux d'un seul lot simulé : les
 * 6 boosters d'un scellé, comme on construirait avec eux autour d'une table.
 */
export function ProposalsPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const lot = useLotParam();
  const { entry, reserve, pools, seed, ready } = useReserve(setCode, lot);
  const total = poolSize(reserve.map(({ card, qty }) => ({ cardId: card.id, qty })));
  const proposals = useProposals(reserve, seed, ready && total > 0);
  const saved = useKeptDecks(setCode);
  const lotName = lot === undefined ? undefined : pools[0]?.name;
  const back = useBackTo(
    lot !== undefined && lotName !== undefined
      ? { depuis: poolPath(setCode, lot), retour: lotName }
      : { depuis: myCardsPath(setCode), retour: 'Mes cartes' },
  );

  return (
    <section className="decks" aria-labelledby="titre-decks">
      <p>
        <Link to={back.depuis}>← {back.retour}</Link>
      </p>
      <h3 id="titre-decks">Decks proposés</h3>

      {entry?.status === 'error' && (
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      )}
      {!ready && entry?.status !== 'error' && <p role="status">Chargement…</p>}

      {ready && total === 0 && lot !== undefined && (
        <p>
          {lotName === undefined ? 'Ce lot n’existe plus' : 'Ce lot n’a aucune carte'} : rien à
          proposer. <Link to={myCardsPath(setCode)}>Revenir à Mes cartes</Link>
        </p>
      )}
      {ready && total === 0 && lot === undefined && (
        <p>
          Aucune carte saisie pour cette extension.{' '}
          <Link to={myCardsPath(setCode)}>Saisis tes cartes</Link> : l'appli te proposera ensuite
          trois decks.
        </p>
      )}

      {ready && total > 0 && (
        <>
          <p>
            {lotName !== undefined ? (
              <>
                Construits à partir des {formatCardCount(total)} de « {lotName} » (seulement ce lot
                simulé, sans tes vraies cartes).
              </>
            ) : (
              <>
                Construits à partir de{' '}
                {total > 1 ? `tes ${formatCardCount(total)}` : 'ta seule carte'} (tous tes lots de
                vraies cartes de cette extension).
              </>
            )}{' '}
            Suggestions indicatives, à adapter à ton jeu.
          </p>
          {total < MIN_RESERVE && (
            <p className="notice">
              Il faut au moins 23 sorts pour un deck de 40 cartes : les propositions seront
              incomplètes tant que tu n'as pas saisi plus de cartes.
            </p>
          )}
          {proposals === null ? (
            <p role="status">Calcul des decks en cours…</p>
          ) : proposals.length === 0 ? (
            <p>Aucun sort dans tes cartes : impossible de proposer un deck.</p>
          ) : (
            <>
              {proposals.length < 3 && (
                <p className="notice">
                  {proposals.length === 1 ? 'Une seule proposition' : 'Deux propositions'} : les
                  autres decks possibles reprenaient presque les mêmes cartes, ou manquaient de
                  sorts. Des cartes d'autres couleurs donneront plus de choix.
                </p>
              )}
              <ol className="decks__proposals">
                {proposals.map((p, i) => (
                  <li
                    key={p.id}
                    className="decks__proposal deck-aura"
                    style={deckAuraStyle(p.colors)}
                  >
                    <h3>
                      <span className="decks__rank">{i + 1}.</span>{' '}
                      <Link to={proposalPath(setCode, p.id, lot)}>{p.name}</Link>
                      {findSameDeck(saved, setCode, entriesOf(p)) && (
                        <span className="decks__kept"> Déjà gardé</span>
                      )}
                    </h3>
                    <ManaCurve curve={p.stats.curve} />
                    <ul className="deck__reasons">
                      {p.reasons.slice(0, 3).map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                    <p>
                      <Link to={proposalPath(setCode, p.id, lot)} className="button-like">
                        Voir le deck
                      </Link>
                    </p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </section>
  );
}
