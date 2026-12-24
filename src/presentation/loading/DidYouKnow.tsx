import { useEffect, useState } from 'react';
import { tipAt, tipOrder, withNoBreakSpaces } from './did-you-know';
import { TIP_PERIOD_MS } from './loading-display';

/**
 * « Le savais-tu ? » : une phrase pour occuper l'attente, qui change toutes les 7 secondes.
 * Elle ne s'annonce pas aux lecteurs d'écran à chaque changement (ce serait du bruit), s'arrête
 * tant qu'on la survole ou qu'on y a le focus, et « Suivante » passe à une autre tout de suite.
 *
 * `seed` fixe l'ordre des phrases (pour un test) ; sans elle, chaque attente tire le sien.
 */
export function DidYouKnow({ seed }: { seed?: string | undefined }) {
  const [order] = useState(() => tipOrder(seed ?? String(Date.now())));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // La minuterie repart à chaque phrase : après « Suivante », la nouvelle a ses 7 secondes.
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => {
      setIndex((i) => i + 1);
    }, TIP_PERIOD_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [paused, index]);

  return (
    <aside
      className="savais-tu"
      aria-label="Le savais-tu ?"
      onPointerEnter={() => {
        setPaused(true);
      }}
      onPointerLeave={() => {
        setPaused(false);
      }}
      onFocus={() => {
        setPaused(true);
      }}
      onBlur={() => {
        setPaused(false);
      }}
    >
      <div className="savais-tu__tete">
        <p className="savais-tu__titre">Le savais-tu ?</p>
        <button
          type="button"
          className="savais-tu__suivante"
          aria-label="Phrase suivante"
          onClick={() => {
            setIndex((i) => i + 1);
          }}
        >
          Suivante <span aria-hidden="true">›</span>
        </button>
      </div>
      {/* La clé rejoue le fondu à chaque phrase (coupé avec « réduire les animations »). */}
      <p key={index} className="savais-tu__phrase">
        {withNoBreakSpaces(tipAt(order, index))}
      </p>
    </aside>
  );
}
