import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Color } from '../../domain/cards/card';
import {
  change,
  flipCoin,
  formatDelta,
  hasLost,
  newGame,
  rollDie,
  undo,
  type Counter,
} from '../../domain/game/life-counter';
import { FAN_CONTENT_NOTICE } from '../app/Layout';
import { useExtensionAmbiance } from '../app/use-extension-ambiance';
import { COLOR_LABELS } from '../labels';
import { loadSavedGame, storeSavedGame, type SavedGame } from './life-game-storage';

export const LIFE_COUNTER_PATH = '/partie';

const COLORS: Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Garde l'écran allumé pendant la partie, si le navigateur le permet. */
function useWakeLock() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    const { wakeLock } = navigator;
    let sentinel: WakeLockSentinel | null = null;
    const request = () => {
      wakeLock.request('screen').then(
        (s) => {
          sentinel = s;
        },
        () => undefined,
      );
    };
    // Revenir dans l'appli redemande le verrou, que le navigateur lâche en arrière-plan.
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };
    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release();
    };
  }, []);
}

/**
 * Compteur de points de vie pour une partie réelle : écran coupé en deux, la moitié du haut
 * retournée pour l'adversaire assis en face. Une grande zone « − » et une « + » par joueur,
 * des boutons ±5, le poison en option, l'historique, pile ou face et dé.
 */
export function LifeCounterPage() {
  const [saved, setSaved] = useState<SavedGame>(loadSavedGame);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draw, setDraw] = useState<string | null>(null);
  useWakeLock();
  // Lancée depuis un deck (?extension=spm), la partie prend l'ambiance de son extension.
  const [params] = useSearchParams();
  useExtensionAmbiance(params.get('extension')?.toLowerCase() ?? undefined);
  useEffect(() => {
    storeSavedGame(saved);
  }, [saved]);

  const { game, sides, showPoison } = saved;
  const update = (next: Partial<SavedGame>) => {
    setSaved((s) => ({ ...s, ...next }));
  };
  const apply = (player: number, counter: Counter, delta: number) => {
    setSaved((s) => ({ ...s, game: change(s.game, player, counter, delta) }));
  };
  const last = game.history[game.history.length - 1];

  const renderPlayer = (player: number) => {
    const count = game.players[player];
    const side = sides[player];
    if (!count || !side) return null;
    const lost = hasLost(count);
    return (
      <section
        key={player}
        className={`partie__joueur${player === 1 ? ' partie__joueur--face' : ''}`}
        style={{ '--couleur-joueur': `var(--mana-${side.color})` } as React.CSSProperties}
        aria-label={side.name}
      >
        <button
          type="button"
          className="partie__zone partie__zone--moins"
          aria-label={`Retirer un point de vie : ${side.name}`}
          onClick={() => {
            apply(player, 'life', -1);
          }}
        >
          <span aria-hidden="true">−</span>
        </button>
        <div className="partie__centre">
          <p className="partie__nom">{side.name}</p>
          <p
            className="partie__vie"
            aria-live="polite"
            aria-label={`${side.name} : ${String(count.life)} points de vie`}
          >
            {count.life}
          </p>
          {lost && <p className="partie__perdu">a perdu</p>}
          <div className="partie__petits">
            <button
              type="button"
              aria-label={`Retirer 5 points de vie : ${side.name}`}
              onClick={() => {
                apply(player, 'life', -5);
              }}
            >
              −5
            </button>
            <button
              type="button"
              aria-label={`Ajouter 5 points de vie : ${side.name}`}
              onClick={() => {
                apply(player, 'life', 5);
              }}
            >
              +5
            </button>
          </div>
          {showPoison && (
            <div className="partie__poison">
              <button
                type="button"
                aria-label={`Retirer un marqueur poison : ${side.name}`}
                onClick={() => {
                  apply(player, 'poison', -1);
                }}
              >
                −
              </button>
              <span aria-live="polite">Poison {count.poison}</span>
              <button
                type="button"
                aria-label={`Ajouter un marqueur poison : ${side.name}`}
                onClick={() => {
                  apply(player, 'poison', 1);
                }}
              >
                +
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className="partie__zone partie__zone--plus"
          aria-label={`Ajouter un point de vie : ${side.name}`}
          onClick={() => {
            apply(player, 'life', 1);
          }}
        >
          <span aria-hidden="true">+</span>
        </button>
      </section>
    );
  };

  return (
    <div className="partie">
      {renderPlayer(1)}
      <div className="partie__barre" role="toolbar" aria-label="Partie">
        <button
          type="button"
          onClick={() => {
            setDraw(flipCoin(Math.random) === 'pile' ? 'Pile !' : 'Face !');
          }}
        >
          Pile ou face
        </button>
        <button
          type="button"
          onClick={() => {
            setDraw(`Dé : ${String(rollDie(Math.random))}`);
          }}
        >
          Dé
        </button>
        <button
          type="button"
          disabled={!last}
          aria-label={
            last
              ? `Annuler ${formatDelta(last.delta)} ${last.counter === 'poison' ? 'poison' : 'points de vie'} de ${sides[last.player]?.name ?? ''}`
              : 'Annuler'
          }
          onClick={() => {
            update({ game: undo(game) });
          }}
        >
          Annuler
        </button>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="menu-partie"
          onClick={() => {
            setMenuOpen((o) => !o);
            setConfirmReset(false);
          }}
        >
          Menu
        </button>
        <p className="partie__tirage" role="status">
          {draw}
        </p>
      </div>

      {renderPlayer(0)}

      {menuOpen && (
        <div
          id="menu-partie"
          className="partie__menu"
          role="region"
          aria-label="Menu de la partie"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMenuOpen(false);
          }}
        >
          <p className="partie__fermer">
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setMenuOpen(false);
              }}
            >
              Fermer le menu
            </button>
          </p>
          <div className="pool__buttons">
            {confirmReset ? (
              <>
                <span>Recommencer à 20 points de vie ?</span>
                <button
                  type="button"
                  onClick={() => {
                    update({ game: newGame() });
                    setConfirmReset(false);
                    setDraw(null);
                  }}
                >
                  Oui, nouvelle partie
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setConfirmReset(false);
                  }}
                >
                  Non
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(true);
                }}
              >
                Nouvelle partie
              </button>
            )}
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setDraw(`Dé à 20 faces : ${String(rollDie(Math.random, 20))}`);
              }}
            >
              Dé à 20 faces
            </button>
          </div>

          <label className="partie__option">
            <input
              type="checkbox"
              checked={showPoison}
              onChange={(e) => {
                update({ showPoison: e.target.checked });
              }}
            />{' '}
            Marqueurs poison (Toxique, Infection)
          </label>

          <fieldset className="partie__cotes">
            <legend>Les deux côtés</legend>
            {sides.map((side, i) => (
              <div key={i} className="partie__cote">
                <label>
                  Nom
                  <input
                    type="text"
                    value={side.name}
                    maxLength={20}
                    onChange={(e) => {
                      const name = e.target.value;
                      update({ sides: sides.map((s, j) => (j === i ? { ...s, name } : s)) });
                    }}
                  />
                </label>
                <span
                  className="partie__couleurs"
                  role="group"
                  aria-label={`Couleur de ${side.name}`}
                >
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-dot color-dot--${c} partie__couleur`}
                      aria-label={COLOR_LABELS[c]}
                      aria-pressed={side.color === c}
                      onClick={() => {
                        update({ sides: sides.map((s, j) => (j === i ? { ...s, color: c } : s)) });
                      }}
                    />
                  ))}
                </span>
              </div>
            ))}
          </fieldset>

          <section aria-label="Historique">
            <h2 className="partie__titre">Historique</h2>
            {game.history.length === 0 ? (
              <p>Aucun changement pour l'instant.</p>
            ) : (
              <ol className="partie__historique">
                {game.history.map((h, i) => (
                  <li key={i}>
                    {sides[h.player]?.name} : {formatDelta(h.delta)}{' '}
                    {h.counter === 'poison' ? 'poison' : 'points de vie'}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <p>
            <Link to="/">Quitter la partie</Link> (le compte est gardé sur cet appareil)
          </p>
          <p className="partie__mention">{FAN_CONTENT_NOTICE}</p>
        </div>
      )}
    </div>
  );
}
