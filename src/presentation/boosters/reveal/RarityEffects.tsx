import type { CSSProperties } from 'react';
import type { RevealRarity } from '../../../domain/boosters/reveal-rarity';

/*
 * Les effets de rareté d'une carte révélée, posés AUTOUR d'elle ou DERRIÈRE elle, jamais sur
 * elle : la carte reste telle que Scryfall la donne. Ils n'apparaissent qu'une fois la carte
 * retournée (le composant n'est monté qu'à ce moment-là).
 * - commune : rien ;
 * - peu commune : une onde argentée part du bord, un halo argenté respire ;
 * - rare : un éclair doré derrière la carte, des rayons qui tournent, un halo qui respire ;
 * - mythique : un éclair orangé, la scène s'assombrit, rayons et braises ;
 * - brillante (en plus) : un liseré arc-en-ciel qui tourne et des éclats autour.
 * En grand (révélation), ils sont en trois couches : la scène (`RarityBackdrop`), les effets
 * derrière la carte et la pile restante (`RarityFrame`), et le cerne au ras de la carte, devant
 * la pile restante (`RarityRing`). En vignette (résumé), `RarityFrame` porte tout.
 * En animations réduites, tout apparaît en fondu, sans mouvement (CSS, `.scelle--fondu`).
 */

/**
 * Les éclats d'une carte brillante révélée en grand : six au plus. Leur place est dans la
 * feuille de style (`.fx-rev-eclat--1` à `--6`) : elle dépend de la place libre à l'écran, et
 * un petit écran en montre moins.
 */
const SPARK_COUNT = 6;

/** L'éclat d'une carte brillante en vignette (résumé) : un seul, au coin de la carte. */
const SMALL_SPARK: CSSProperties = { left: '108%', top: '20%' };

/** Les braises d'une mythique : leur place (en largeur) et leur décalage. */
const EMBERS: readonly CSSProperties[] = [
  { left: '22%', animationDelay: '0s' },
  { left: '34%', animationDelay: '0.7s' },
  { left: '48%', animationDelay: '1.3s' },
  { left: '60%', animationDelay: '0.4s' },
  { left: '72%', animationDelay: '1s' },
  { left: '80%', animationDelay: '1.7s' },
  { left: '28%', animationDelay: '1.9s' },
  { left: '66%', animationDelay: '1.5s' },
];

/**
 * Les effets de la scène, derrière la carte : voile sombre, éclair et braises. Seules la rare
 * et la mythique en ont.
 */
export function RarityBackdrop({ rarity }: { rarity: RevealRarity }) {
  if (rarity.tier !== 'rare' && rarity.tier !== 'mythique') return null;
  const mythic = rarity.tier === 'mythique';
  return (
    <span className={`fx-rev-scene fx-rev-scene--${rarity.tier}`} aria-hidden="true">
      {mythic && <span className="fx-rev-voile" />}
      <span className="fx-rev-eclair" />
      {mythic && EMBERS.map((style, i) => <span key={i} className="fx-rev-braise" style={style} />)}
    </span>
  );
}

/**
 * Les effets autour de la carte, derrière elle : rayons (rare, mythique), halo, onde (peu
 * commune) et éclats (brillante). `small` : la version du résumé, en vignette, qui porte aussi
 * le liseré arc-en-ciel (en grand, il est dans le cerne : `RarityRing`).
 */
export function RarityFrame({ rarity, small = false }: { rarity: RevealRarity; small?: boolean }) {
  const { tier, foil } = rarity;
  if (tier === 'commune' && !foil) return null;
  const rays = tier === 'mythique' || (tier === 'rare' && !small);
  return (
    <span
      className={`fx-rev fx-rev--${tier}${small ? ' fx-rev--petit' : ''}`}
      aria-hidden="true"
      data-palier={tier}
    >
      {rays && <span className="fx-rev-rayons" />}
      {foil && small && (
        <span className="fx-rev-arc">
          <span />
        </span>
      )}
      {tier !== 'commune' && <span className="fx-rev-halo" />}
      {tier === 'peu-commune' && !small && <span className="fx-rev-onde" />}
      {foil && small && (
        <span className="fx-rev-eclat" style={SMALL_SPARK}>
          ✦
        </span>
      )}
      {foil &&
        !small &&
        Array.from({ length: SPARK_COUNT }, (_, i) => (
          <span
            key={i}
            className={`fx-rev-eclat fx-rev-eclat--${String(i + 1)}`}
            style={{ animationDelay: `${String(i * 0.3)}s` }}
          >
            ✦
          </span>
        ))}
    </span>
  );
}

/**
 * Le cerne d'une carte révélée en grand : le liseré arc-en-ciel d'une brillante et le filet de
 * sa rareté, au ras de la carte. Il est dessiné entre la pile des cartes restantes et la carte :
 * il fait le tour de la carte même là où la pile dépasse derrière elle, et la carte, au-dessus
 * de lui, n'est jamais touchée.
 */
export function RarityRing({ rarity }: { rarity: RevealRarity }) {
  const { tier, foil } = rarity;
  if (tier === 'commune' && !foil) return null;
  return (
    <span className={`fx-rev-cerne fx-rev-cerne--${tier}`} aria-hidden="true">
      {foil && (
        <span className="fx-rev-arc">
          <span />
        </span>
      )}
      {tier !== 'commune' && <span className="fx-rev-filet" />}
    </span>
  );
}
