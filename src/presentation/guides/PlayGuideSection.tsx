import { useMemo } from 'react';
import { playGuide } from '../../domain/guides/play-guide';
import type { DeckProposal } from '../../domain/recommendation/deck-proposals';

export const PLAY_GUIDE_ID = 'comment-jouer';

/** « Comment jouer ce deck » : plan de jeu, mulligan, cartes clés et pièges. */
export function PlayGuideSection({ proposal }: { proposal: DeckProposal }) {
  const guide = useMemo(() => playGuide(proposal), [proposal]);
  return (
    <section id={PLAY_GUIDE_ID} className="panel play-guide" aria-labelledby="titre-jouer">
      <h3 id="titre-jouer">Comment jouer ce deck</h3>
      <h4>Le plan de jeu</h4>
      <ul>
        {guide.plan.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <h4>Garder sa main ou remélanger</h4>
      <ul>
        {guide.mulligan.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <h4>Les cartes clés</h4>
      <ul>
        {guide.keyCards.map((k) => (
          <li key={k.cardId}>
            <strong>{k.name}</strong> : {k.advice}
          </li>
        ))}
      </ul>
      <h4>Les pièges à éviter</h4>
      <ul>
        {guide.pitfalls.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </section>
  );
}
