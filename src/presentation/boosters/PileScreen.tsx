import { useEffect, useRef } from 'react';
import { FaceDownPile, type PileCard } from './FaceDownPile';
import { revealAllName } from './reveal/reveal-card';
import { ignoreKeyRepeat, useTapGuard } from './reveal/tap-guard';

/*
 * Les cartes d'un booster ouvert, face cachée, en grand (maquette « La pile face cachée ») : la
 * pile est elle-même le bouton qui retourne la première carte. Un anneau pulse AUTOUR d'elle
 * pour inviter à la toucher (jamais sur un dos de carte) ; l'indication est écrite dessous.
 * Elle prend le focus du clavier à son arrivée : le bouton « Passer » vient de disparaître.
 * Sous l'indication, à côté du compte des cartes, « Tout dévoiler » mène droit au résumé du
 * booster, pour qui ne veut pas retourner ses cartes une à une.
 */

/** Ce que dit le bouton de la pile aux lecteurs d'écran. */
function pileName(count: number): string {
  if (count === 0) return 'Aucune carte dans ce booster : voir le résumé';
  if (count === 1) return '1 carte face cachée : la retourner';
  return `${String(count)} cartes face cachée : retourner la première carte`;
}

export function PileScreen({
  cards,
  onReveal,
  onRevealAll,
}: {
  /** Les cartes du booster, la première à révéler en tête. */
  cards: readonly PileCard[];
  /** La pile est touchée : la première carte se retourne. */
  onReveal: () => void;
  /** « Tout dévoiler » : le résumé du booster, sans retourner les cartes une à une. */
  onRevealAll: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);
  const count = cards.length;
  // « Tout dévoiler » arrive là où était « Passer » : le second appui d'un double appui sur
  // « Passer » (ou un appui parti juste avant la fin de l'effet) ne dévoile pas tout le booster.
  const tapReady = useTapGuard(0);

  let hint: string;
  if (count === 0) hint = 'Ce booster est vide : touche la pile pour voir son résumé';
  else if (count === 1) hint = 'Touche la carte pour la retourner';
  else hint = 'Touche la pile pour retourner la première carte';

  return (
    <section
      className="pile"
      aria-label="Cartes face cachée"
      data-appui={tapReady ? 'pret' : 'attente'}
    >
      <div className="pile__scene">
        <button
          ref={button}
          type="button"
          className="pile__bouton"
          aria-label={pileName(count)}
          onClick={onReveal}
          // Entrée maintenue depuis « Passer » ne retourne pas la première carte toute seule.
          onKeyDown={ignoreKeyRepeat}
        >
          <span className="pile__halo" aria-hidden="true" />
          <span className="pile__cartes">
            <FaceDownPile cards={cards} decorative />
          </span>
        </button>
      </div>
      <div className="pile__textes">
        <p className="pile__aide">{hint}</p>
        {/* Le compte des cartes et, à côté, « Tout dévoiler » : sur une ligne, la pile garde sa
            place. Avec une seule carte, la toucher revient au même : pas de second bouton. */}
        {count > 0 && (
          <div className="pile__bas">
            <p className="pile__compte">
              {count > 1 ? `${String(count)} cartes, face cachée` : '1 carte, face cachée'}
            </p>
            {count > 1 && (
              <button
                type="button"
                className="scelle__passer scelle__tout"
                aria-label={revealAllName(count)}
                onClick={() => {
                  if (tapReady) onRevealAll();
                }}
                onKeyDown={ignoreKeyRepeat}
              >
                Tout dévoiler
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
