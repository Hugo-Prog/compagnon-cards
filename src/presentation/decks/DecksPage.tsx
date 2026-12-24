import { useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { poolSize } from '../../domain/collection/pool';
import { deckSummary, findSameDeck } from '../../domain/deck/deck';
import type { DeckProposal } from '../../domain/recommendation/deck-proposals';
import { useDeletion } from '../app/Deletion';
import { RowChevron, TrashButton } from '../app/ListRow';
import { useDecksStore, useServices } from '../app/services';
import { formatCardCount } from '../format';
import { CardsLoadError } from '../cards/CardsLoadError';
import { SetLoadingBlock } from '../loading/SetLoadingBlock';
import { deckAuraStyle } from './aura';
import { DeckFacts } from './DeckFacts';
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
 * porte déjà son nom. Chaque deck a sa ligne (couleurs, cartes, date, courbe de mana) et, au
 * bout, sa poubelle.
 */
export function KeptDecksPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { decksStore } = useServices();
  const saved = useKeptDecks(setCode);
  // Les cartes de l'extension, pour les couleurs et la courbe de chaque deck ; la réserve, pour
  // dire avec combien de cartes les decks proposés sont construits.
  const { cards, reserve, ready } = useReserve(setCode);
  const owned = poolSize(reserve.map(({ card, qty }) => ({ cardId: card.id, qty })));
  const zone = useRef<HTMLElement>(null);
  const deletion = useDeletion(zone);

  return (
    <section ref={zone} tabIndex={-1} className="decks" aria-labelledby="titre-decks">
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
            {saved.map((d) => {
              const summary = deckSummary(d.cards, cards ?? []);
              return (
                <li key={d.id} className="ligne">
                  {/* Le lien ne porte que le nom, mais toute la ligne (hors poubelle) y mène. */}
                  <div className="ligne__corps">
                    <span className="ligne__texte">
                      <Link
                        to={savedDeckPath(setCode, d.id)}
                        className="ligne__lien ligne__nom"
                        data-ligne={d.id}
                      >
                        {d.name}
                      </Link>
                      <DeckFacts deck={d} summary={summary} />
                    </span>
                    {cards && <ManaCurve curve={summary.curve} compact />}
                    <RowChevron />
                  </div>
                  <TrashButton
                    label={`Supprimer le deck « ${d.name} »`}
                    hint="Supprimer le deck"
                    onClick={() => {
                      void deletion.remove({
                        id: d.id,
                        message: `Deck « ${d.name} » supprimé`,
                        plural: 'decks',
                        remove: () => decksStore.getState().remove(d.id),
                        restore: () => decksStore.getState().restore(d),
                      });
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <p className="decks__vers-proposes">
            <Link to={proposalsPath(setCode)} className="button-like decks__proposes">
              <span className="decks__proposes-texte">
                <strong>Voir les decks proposés</strong>
                <small>
                  trois decks de 40 cartes{' '}
                  {ready && owned > 1 ? `avec tes ${formatCardCount(owned)}` : 'avec tes cartes'}
                </small>
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          </p>
        </>
      )}
      {deletion.notice}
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
  const { entry, setInfo, reserve, pools, seed, ready } = useReserve(setCode, lot);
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
      {/* L'attente bloque : trois decks ne se calculent pas sur une liste partielle. Si les
          cartes se téléchargent (lot importé, extension jamais ouverte), la barre le dit. */}
      {!ready && entry?.status !== 'error' && (
        <SetLoadingBlock
          setCode={setCode}
          setName={setInfo?.name ?? setCode.toUpperCase()}
          active
          idle={<p role="status">Chargement…</p>}
          panel={{
            title: 'Préparation de tes decks',
            text: 'L’appli a besoin de toutes les cartes de l’extension pour proposer trois decks.',
          }}
        />
      )}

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
