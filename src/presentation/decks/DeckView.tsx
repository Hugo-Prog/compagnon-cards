import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { COLORS, displayName } from '../../domain/cards/card';
import type { PoolCard } from '../../domain/collection/pool';
import { basicLandLabel } from '../../domain/deck/deck';
import { checkDeck } from '../../domain/deck/deck-checks';
import type {
  DeckAnalyzer,
  DeckProposal,
  ProposedCard,
} from '../../domain/recommendation/deck-proposals';
import { ManaCost } from '../cards/ManaSymbols';
import { Thumbnail } from '../cards/Thumbnail';
import { cardPath } from '../cards/GalleryPage';
import { ManaCurve } from './ManaCurve';

const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const average = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** Libellé d'un groupe de coût : « 2 manas », « 6 manas ou plus ». */
function costGroupLabel(cost: number): string {
  if (cost <= 1) return '0 ou 1 mana';
  if (cost >= 6) return '6 manas ou plus';
  return `${String(cost)} manas`;
}

/** Cartes du deck rangées par coût (0-1, 2, 3, 4, 5, 6 et plus). */
function byCost(spells: readonly ProposedCard[]): [number, ProposedCard[]][] {
  const groups = new Map<number, ProposedCard[]>();
  for (const s of spells) {
    const cost = Math.min(6, Math.max(1, Math.round(s.card.cmc)));
    groups.set(cost, [...(groups.get(cost) ?? []), s]);
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]);
}

/** Cartes du deck à ranger : sorts et terrains spéciaux. */
export function deckCardsOf(proposal: DeckProposal): PoolCard[] {
  return [...proposal.spells, ...proposal.nonbasicLands].map(({ card, qty }) => ({ card, qty }));
}

/** Remplace un exemplaire de `outId` par un exemplaire de `inId`. */
export function swapCard(
  deck: readonly PoolCard[],
  outId: string,
  added: PoolCard['card'],
): PoolCard[] {
  const next = deck
    .map((p) => (p.card.id === outId ? { ...p, qty: p.qty - 1 } : p))
    .filter((p) => p.qty > 0);
  const existing = next.find((p) => p.card.id === added.id);
  return existing
    ? next.map((p) => (p === existing ? { ...p, qty: p.qty + 1 } : p))
    : [...next, { card: added, qty: 1 }];
}

/** Une carte du deck, avec sa raison et l'échange possible avec la réserve. */
function DeckCard({
  item,
  open,
  onToggle,
  analyzer,
  deckCards,
  onSwap,
}: {
  item: ProposedCard;
  open: boolean;
  onToggle: () => void;
  analyzer: DeckAnalyzer;
  deckCards: readonly PoolCard[];
  onSwap: (outId: string, added: PoolCard['card']) => void;
}) {
  const name = displayName(item.card);
  const [main, ...more] = item.reasons;
  return (
    <li className="deck-card">
      <div className="deck-card__row">
        <Thumbnail card={item.card} />
        <div className="deck-card__body">
          <p className="deck-card__name">
            {item.qty > 1 && <span className="deck-card__qty">{item.qty} × </span>}
            <Link to={cardPath(item.card)}>{name}</Link> <ManaCost cost={item.card.manaCost} />
          </p>
          {main && <p className="deck-card__reason">{main}</p>}
          {more.length > 0 && (
            <ul className="deck-card__more">
              {more.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          className="button-secondary deck-card__swap"
          aria-expanded={open}
          aria-label={`Échanger ${name}`}
          onClick={onToggle}
        >
          Échanger
        </button>
      </div>
      {open && (
        <SwapPanel
          outId={item.card.id}
          outName={name}
          analyzer={analyzer}
          deckCards={deckCards}
          onSwap={onSwap}
        />
      )}
    </li>
  );
}

/** Les meilleurs remplaçants dans la réserve, avec l'effet sur le deck. */
function SwapPanel({
  outId,
  outName,
  analyzer,
  deckCards,
  onSwap,
}: {
  outId: string;
  outName: string;
  analyzer: DeckAnalyzer;
  deckCards: readonly PoolCard[];
  onSwap: (outId: string, added: PoolCard['card']) => void;
}) {
  const options = useMemo(
    () => analyzer.swapOptions(deckCards, outId, 5),
    [analyzer, deckCards, outId],
  );
  if (options.length === 0) {
    return <p className="deck-swap">Aucune carte de ta réserve ne peut la remplacer.</p>;
  }
  return (
    <div className="deck-swap">
      <p>Remplacer {outName} par une carte de ta réserve :</p>
      <ul className="deck-swap__list">
        {options.map((o) => (
          <li key={o.card.id} className="deck-swap__item">
            <span>
              <strong>{displayName(o.card)}</strong>{' '}
              <span className={o.delta > 0 ? 'deck-swap__delta--up' : 'deck-swap__delta'}>
                (
                {o.delta === 0
                  ? 'équivalent'
                  : `${decimal.format(o.delta)} point${Math.abs(o.delta) >= 2 ? 's' : ''}`}
                )
              </span>
              {o.reason && <span className="deck-swap__reason"> {o.reason}</span>}
            </span>
            <button
              type="button"
              aria-label={`Prendre ${displayName(o.card)}`}
              onClick={() => {
                onSwap(outId, o.card);
              }}
            >
              Prendre
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Un deck de 40 cartes, expliqué : raisons, repères, courbe, terrains à ajouter, cartes par coût
 * avec leur raison et l'échange avec la réserve, bonnes cartes écartées et probabilités.
 */
export function DeckView({
  title,
  proposal,
  analyzer,
  deckCards,
  onSwap,
  children,
}: {
  title: ReactNode;
  proposal: DeckProposal;
  analyzer: DeckAnalyzer;
  deckCards: readonly PoolCard[];
  onSwap: (outId: string, added: PoolCard['card']) => void;
  /** Actions propres à l'écran (garder, copier, supprimer…). */
  children?: ReactNode;
}) {
  const [swapping, setSwapping] = useState<string | null>(null);
  const { stats } = proposal;
  const spellCount = proposal.spells.reduce((sum, c) => sum + c.qty, 0);
  const basicsTotal = COLORS.reduce((sum, c) => sum + proposal.basics[c], 0);
  const nonbasicTotal = proposal.nonbasicLands.reduce((sum, c) => sum + c.qty, 0);
  const checks = checkDeck({
    total: spellCount + basicsTotal + nonbasicTotal,
    mainColors: proposal.colors.length,
    creatures: stats.creatures,
    curve: stats.curve,
    averageCmc: stats.averageCmc,
  });
  const sim = stats.simulation;

  return (
    <article className="deck" aria-labelledby="titre-deck">
      <h2 id="titre-deck">{title}</h2>
      <p className="notice deck__indicative">Suggestion indicative, à adapter à ton jeu.</p>

      <section aria-labelledby="titre-raisons">
        <h3 id="titre-raisons">Pourquoi ce deck</h3>
        <ul className="deck__reasons">
          {proposal.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titre-reperes">
        <h3 id="titre-reperes">Repères</h3>
        <ul className="deck__checks">
          {checks.map((c) => (
            <li key={c.message} className={`deck__check deck__check--${c.level}`}>
              <span aria-hidden="true">
                {c.level === 'ok' ? '✓' : c.level === 'error' ? '✕' : '!'}
              </span>{' '}
              {c.message}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titre-courbe">
        <h3 id="titre-courbe">Courbe de mana</h3>
        <ManaCurve curve={stats.curve} />
        <p className="deck__summary">
          {stats.creatures} créatures, {spellCount - stats.creatures} autres sorts,{' '}
          {basicsTotal + nonbasicTotal} terrains · coût moyen {average.format(stats.averageCmc)}
        </p>
      </section>

      <section aria-labelledby="titre-terrains">
        <h3 id="titre-terrains">Terrains à ajouter</h3>
        <ul className="deck__lands">
          {COLORS.filter((c) => proposal.basics[c] > 0).map((c) => (
            <li key={c}>{basicLandLabel(c, proposal.basics[c])}</li>
          ))}
          {proposal.nonbasicLands.map((l) => (
            <li key={l.card.id}>
              {l.qty} {displayName(l.card)} <span className="deck__muted">(de ton lot)</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titre-cartes">
        <h3 id="titre-cartes">Les {spellCount} cartes</h3>
        {byCost(proposal.spells).map(([cost, items]) => (
          <div key={cost} className="deck__group">
            <h4>{costGroupLabel(cost)}</h4>
            <ul className="deck__cards">
              {items.map((item) => (
                <DeckCard
                  key={item.card.id}
                  item={item}
                  open={swapping === item.card.id}
                  onToggle={() => {
                    setSwapping(swapping === item.card.id ? null : item.card.id);
                  }}
                  analyzer={analyzer}
                  deckCards={deckCards}
                  onSwap={(outId, added) => {
                    setSwapping(null);
                    onSwap(outId, added);
                  }}
                />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="titre-probabilites">
        <h3 id="titre-probabilites">Probabilités</h3>
        <ul className="deck__probabilities">
          <li>
            {percent.format(stats.colorsByTurnThree)} de chances d'avoir{' '}
            {proposal.colors.length >= 2 ? 'ses deux couleurs' : 'sa couleur'} et 3 terrains au tour
            3 (calcul exact).
          </li>
          <li>
            Sur {sim.games} débuts de partie simulés : main de 7 gardée{' '}
            {percent.format(sim.keepRate)} du temps, moins de 3 terrains au tour 4 dans{' '}
            {percent.format(sim.screwRate)} des parties, trop de terrains dans{' '}
            {percent.format(sim.floodRate)}, une carte à 2 manas jouée au tour 2 dans{' '}
            {percent.format(sim.twoDropOnTurnTwo)}.
          </li>
        </ul>
      </section>

      {proposal.leftOut.length > 0 && (
        <section aria-labelledby="titre-ecartees">
          <h3 id="titre-ecartees">Bonnes cartes laissées de côté</h3>
          <ul className="deck__left-out">
            {proposal.leftOut.map((l) => (
              <li key={l.card.id}>
                <strong>{displayName(l.card)}</strong> : {l.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {proposal.adjustments.length > 0 && (
        <details className="deck__adjustments">
          <summary>Ajustements faits par l'appli ({proposal.adjustments.length})</summary>
          <ul>
            {proposal.adjustments.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </details>
      )}

      {children}
    </article>
  );
}
