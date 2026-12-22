import type { ReactNode } from 'react';
import type { Deck, DeckSummary } from '../../domain/deck/deck';
import { formatShortDate } from '../format';

const COLOR_NAMES = { W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert' } as const;

/**
 * Ce qu'une ligne dit d'un deck gardé, sous son nom : ses couleurs (des pastilles, et leurs noms
 * pour les lecteurs d'écran), son nombre de cartes et la date où il a été gardé.
 *
 * `curve` : sa courbe de mana en petit, posée au bout de la ligne des pastilles. Dans une tuile
 * étroite (Decks, toutes extensions), le nom et la date gardent ainsi toute la largeur.
 */
export function DeckFacts({
  deck,
  summary,
  curve,
}: {
  deck: Deck;
  summary: DeckSummary;
  curve?: ReactNode;
}) {
  return (
    <span className="deck-faits">
      {summary.colors.length > 0 && (
        <span className="all-decks__couleurs">
          {summary.colors.map((c) => (
            <span
              key={c}
              className="all-decks__pastille"
              style={{ background: `var(--mana-${c})` }}
              aria-hidden="true"
            />
          ))}
          <span className="visually-hidden">
            {summary.colors.map((c) => COLOR_NAMES[c]).join(', ')}
          </span>
        </span>
      )}
      {curve}
      <span className="collection__meta">
        {`${String(summary.total)} carte${summary.total > 1 ? 's' : ''}`} hors terrains de base ·
        gardé le {formatShortDate(deck.createdAt)}
      </span>
    </span>
  );
}
