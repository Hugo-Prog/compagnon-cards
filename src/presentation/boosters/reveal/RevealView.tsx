import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBackFace, FaceDownPile } from '../FaceDownPile';
import { CardFace } from './CardFace';
import { usePreloadedImage } from './preload-image';
import { RarityBackdrop, RarityFrame, RarityRing } from './RarityEffects';
import {
  cardSides,
  rarityLabel,
  remainingLabel,
  revealAllName,
  revealAnnouncement,
  revealName,
  type RevealCard,
} from './reveal-card';
import { ignoreKeyRepeat, useTapGuard } from './tap-guard';

/*
 * La révélation d'un booster, une carte à la fois et en grand, dans l'ordre de révélation (la
 * rare ou la mythique en dernier). La première carte est déjà retournée à l'arrivée : c'est le
 * toucher de la pile qui l'a demandée. Ensuite, chaque toucher (ou Entrée) retourne la carte
 * suivante : elle arrive avec le dos de l'ouverture et se retourne aussitôt. Un appui trop
 * rapproché du précédent (double clic, double toucher, touche maintenue) est ignoré : aucune
 * carte n'est passée sans avoir été vue (`tap-guard`). Les cartes encore face cachée restent en
 * vue, en pile (derrière la carte sur un écran étroit, à côté sur un écran large), avec leur
 * compte ; toucher la pile retourne aussi la suivante. Les effets de rareté sont autour de la
 * carte ou derrière elle, jamais sur elle : halo, rayons et éclats derrière la pile restante,
 * le filet de rareté entre la pile et la carte. Une carte recto verso se retourne avec « Voir
 * l'autre face », autant de fois qu'on veut. Tant qu'il reste des cartes face cachée, « Tout
 * dévoiler », sous la carte, à côté de l'indication, mène droit au résumé du booster. Il n'est
 * jamais à la place de la carte ni de la pile restante : il répond pendant qu'une carte se
 * retourne, et n'attend qu'à l'arrivée de l'écran.
 */

export function RevealView({
  cards,
  onFinish,
  onRevealAll,
  onAnnounce,
}: {
  cards: readonly RevealCard[];
  /** Après la dernière carte : le résumé du booster. */
  onFinish: () => void;
  /** « Tout dévoiler » : le résumé du booster, sans retourner les cartes restantes. */
  onRevealAll: () => void;
  /** Ce que la zone d'annonce doit lire (lecteurs d'écran). */
  onAnnounce: (message: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [side, setSide] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const total = cards.length;
  const item = cards[index];
  const remaining = total - index - 1;
  const last = remaining <= 0;
  // Faux juste après l'arrivée d'une carte : un second appui trop rapproché ne la passe pas.
  const tapReady = useTapGuard(index);
  // Faux juste après l'arrivée de l'écran seulement : « Tout dévoiler » est là où l'on vient
  // de toucher « Revoir une à une ». Ensuite il répond sans attendre, carte après carte.
  const screenReady = useTapGuard(0);

  // Le focus du clavier va à la carte : Entrée retourne la suivante.
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);

  // L'image de la carte suivante se charge pendant qu'on regarde celle-ci (celle de la première
  // carte a été demandée dès l'ouverture du booster, par l'écran).
  usePreloadedImage(cardSides(cards[index + 1]?.card)[0]);

  if (!item) return null;
  const name = revealName(item);
  const label = rarityLabel(item.card?.rarity, item.rarity);
  const sides = cardSides(item.card).length;
  const position = `Carte ${String(index + 1)} sur ${String(total)}`;

  /** La carte ou la pile est touchée : la carte suivante se retourne ; après la dernière, le résumé. */
  const next = () => {
    if (!tapReady) return;
    const following = cards[index + 1];
    if (!following) {
      onFinish();
      return;
    }
    setIndex(index + 1);
    setSide(0);
    onAnnounce(revealAnnouncement(following, index + 2, total));
    // La pile disparaît avec sa dernière carte : le focus du clavier revient à la carte.
    if (index + 2 >= total) button.current?.focus({ preventScroll: true });
  };

  const otherSide = () => {
    // Sur un téléphone couché, « Voir l'autre face » est là où l'on vient de toucher la pile : le
    // second appui d'un double toucher ne retourne pas la carte qui arrive.
    if (!tapReady) return;
    const following = (side + 1) % sides;
    setSide(following);
    onAnnounce(`Face ${String(following + 1)} sur ${String(sides)} : ${name}.`);
  };

  return (
    <section
      className={`revelation${sides > 1 ? ' revelation--deux-faces' : ''}`}
      aria-label="Révélation des cartes"
      data-palier={item.rarity.tier}
      data-appui={tapReady ? 'pret' : 'attente'}
    >
      <div className="revelation__tete">
        {/* La clé rejoue l'apparition du libellé à chaque carte. */}
        <p key={item.key} className="revelation__rarete" data-palier={item.rarity.tier}>
          {label}
        </p>
        <p className="revelation__position">{position}</p>
      </div>
      <div className="revelation__scene">
        <RarityBackdrop key={`fond-${item.key}`} rarity={item.rarity} />
        <div className="revelation__place">
          <RarityFrame key={`cadre-${item.key}`} rarity={item.rarity} />
          <button
            ref={button}
            type="button"
            className="revelation__carte"
            aria-label={`${name}, ${label}. ${last ? 'Voir le résumé' : 'Carte suivante'}`}
            onClick={next}
            onKeyDown={ignoreKeyRepeat}
          >
            {/* La clé rejoue l'arrivée et le retournement de chaque carte ; le bouton, lui, reste. */}
            <span key={item.key} className="revelation__entree">
              <span className="carte3d carte3d--retournee">
                <span className="carte3d__dos">
                  <CardBackFace back={item.back} />
                </span>
                <span className="carte3d__recto">
                  <span key={side} className="carte3d__face">
                    <CardFace item={item} side={side} large />
                  </span>
                </span>
              </span>
            </span>
          </button>
          {sides > 1 && (
            <div className="revelation__faces">
              <button
                type="button"
                className="button-secondary revelation__autre-face"
                onClick={otherSide}
              >
                <span aria-hidden="true">↻ </span>
                <span className="revelation__autre-face-nom">Voir l’autre face</span>
              </button>
              {/* Des espaces insécables : sur un téléphone couché, la pastille tient en deux lignes. */}
              <small>
                Face&nbsp;{side + 1} sur&nbsp;{sides}
              </small>
            </div>
          )}
          {remaining > 0 && (
            <button
              type="button"
              className="revelation__reste"
              aria-label={`${remainingLabel(remaining)} : retourner la suivante`}
              onClick={next}
              onKeyDown={ignoreKeyRepeat}
            >
              <span className="revelation__reste-cartes">
                <FaceDownPile cards={cards.slice(index + 1)} decorative />
              </span>
              <span className="revelation__reste-compte">
                <span className="revelation__reste-icone" aria-hidden="true" />
                {remainingLabel(remaining)}
              </span>
            </button>
          )}
          {/* Le filet de rareté : devant la pile restante, sous la carte (voir la feuille de style). */}
          <RarityRing key={`cerne-${item.key}`} rarity={item.rarity} />
        </div>
      </div>
      <div className="revelation__pied">
        <ol className="revelation__points" aria-hidden="true">
          {cards.map((c, i) => (
            <li
              key={c.key}
              className={
                i <= index ? 'revelation__point revelation__point--vu' : 'revelation__point'
              }
              style={{ '--i': i } as CSSProperties}
            />
          ))}
        </ol>
        {/* L'indication et, à côté, « Tout dévoiler ». Devant la dernière carte, il n'y a plus
            rien à dévoiler : le bouton s'en va, sa ligne garde sa hauteur (la carte ne change pas
            de taille en fin de booster). */}
        <div className="revelation__bas">
          <p className="revelation__aide">
            {last
              ? 'Touche la carte pour voir le résumé du booster'
              : 'Touche la carte pour passer à la suivante'}
          </p>
          {!last && (
            <button
              type="button"
              className="scelle__passer scelle__tout"
              aria-label={revealAllName(total)}
              onClick={() => {
                // Un appui trop rapproché de l'arrivée de l'écran ne compte pas : le second
                // appui d'un double appui sur « Revoir une à une » tomberait ici.
                if (screenReady) onRevealAll();
              }}
              onKeyDown={ignoreKeyRepeat}
            >
              Tout dévoiler
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
