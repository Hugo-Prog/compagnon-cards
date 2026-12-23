import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { artistOf, displayName, frontImages, type Card } from '../../domain/cards/card';
import type { ImageSlot } from './image-queue';
import { useImageQueue } from './ImageQueueProvider';

/*
 * Les grilles où l'on choisit un fond (favorites du bandeau et de la Partie, carte choisie) ne
 * montrent que les illustrations : l'`art_crop` de Scryfall, telle quelle, sans retouche ni
 * filtre (CLAUDE.md, « Images des cartes »). Le nom de l'artiste est écrit sous chaque
 * illustration, et le copyright dans le pied de la grille : ils restent dans la même vue.
 *
 * Chargement robuste (décisions de Hugo, 21 décembre 2026) : les images passent par la file de
 * la grille (6 à la fois, dans l'ordre de l'écran) ; une illustration qui échoue est réessayée
 * après 2 s puis 5 s ; si elle échoue encore, la tuile montre la carte entière (souvent déjà en
 * cache), jamais rognée ; si la carte échoue aussi, son nom. Pendant l'attente, le cadre garde
 * un fond neutre, sans image cassée.
 */

/** Les délais avant chaque nouvel essai d'une illustration qui a échoué. */
export const RETRY_DELAYS_MS = [2_000, 5_000] as const;

/** Un essai de chargement : l'adresse, et s'il s'agit de la carte entière. */
interface Attempt {
  src: string;
  whole: boolean;
  /** L'attente avant de demander une place dans la file. */
  delay: number;
}

/** Les essais d'une tuile, dans l'ordre : l'illustration (et ses nouveaux essais), la carte. */
function attemptsFor(art: string | undefined, small: string | undefined): Attempt[] {
  const attempts: Attempt[] = [];
  if (art !== undefined) {
    attempts.push({ src: art, whole: false, delay: 0 });
    for (const delay of RETRY_DELAYS_MS) attempts.push({ src: art, whole: false, delay });
  }
  if (small !== undefined && small !== '') attempts.push({ src: small, whole: true, delay: 0 });
  return attempts;
}

/** L'essai qui suit `index`, sans effet si la tuile y est déjà passée (mise à jour d'état). */
function after(index: number) {
  return (current: { index: number; granted: boolean }) =>
    current.index === index ? { index: index + 1, granted: false } : current;
}

/** Ce que montre le cadre, pour les tests et le style. */
type FrameState = 'attente' | 'illustration' | 'carte' | 'nom';

/**
 * L'illustration seule d'une carte, ou undefined si la carte doit être montrée entière : sans
 * artiste connu (nom absent ou vide), c'est la ligne du bas de la carte qui le nomme (CLAUDE.md).
 */
export function illustrationOf(card: Card): string | undefined {
  if (artistOf(card) === undefined) return undefined;
  const art = frontImages(card)?.artCrop;
  return art === undefined || art === '' ? undefined : art;
}

export function IllustrationTile(props: {
  card: Card;
  /** Le nom du bouton qui couvre l'illustration : ce que fait un toucher, puis la carte. */
  label: string;
  onClick: () => void;
  /** Bouton à bascule (étoiler) : pressé ou non. */
  pressed?: boolean | undefined;
  /** La carte retenue en ce moment : un liseré autour de l'illustration, jamais dessus. */
  current?: boolean | undefined;
  /** Une étoile ronde dans le coin, qui dit si le bouton est pressé. */
  star?: boolean | undefined;
  /** Une commande posée sur le coin de l'illustration (l'étoile de la Partie). */
  children?: ReactNode;
}) {
  const { card } = props;
  const name = displayName(card);
  // Jamais « Illustration : » sans nom : un artiste vide vaut absence.
  const artist = artistOf(card);
  const queue = useImageQueue();
  const art = illustrationOf(card);
  const small = frontImages(card)?.small;
  const attempts = useMemo(() => attemptsFor(art, small), [art, small]);
  // L'essai en cours, et s'il a reçu sa place dans la file (alors l'image a son adresse).
  const [attempt, setAttempt] = useState({ index: 0, granted: false });
  const frame = useRef<HTMLSpanElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const slot = useRef<ImageSlot | undefined>(undefined);
  const step = attempts[attempt.index];

  useEffect(() => {
    const element = frame.current;
    if (!element || attempts[attempt.index] === undefined) return;
    const index = attempt.index;
    let taken: ImageSlot | undefined;
    const ask = () => {
      taken = queue.request(
        element,
        () => {
          setAttempt({ index, granted: true });
        },
        () => {
          // Image bloquée (connexion pendue) : on retire son adresse, ce qui annule la requête,
          // puis on passe à l'essai suivant ; le nettoyage de l'effet rend alors la place.
          image.current?.removeAttribute('src');
          setAttempt(after(index));
        },
      );
      slot.current = taken;
    };
    const delay = attempts[index]?.delay ?? 0;
    const timer = delay > 0 ? setTimeout(ask, delay) : undefined;
    if (delay === 0) ask();
    return () => {
      clearTimeout(timer);
      taken?.release();
    };
  }, [queue, attempts, attempt.index]);

  /** L'image est arrivée, ou a échoué : sa place revient à la suivante. */
  const settle = () => {
    slot.current?.release();
    slot.current = undefined;
  };
  const state: FrameState =
    step === undefined
      ? 'nom'
      : !attempt.granted
        ? 'attente'
        : step.whole
          ? 'carte'
          : 'illustration';

  return (
    <li className="illustrations__tuile">
      <div className="illustrations__zone">
        <button
          type="button"
          className="illustrations__bouton"
          aria-pressed={props.pressed}
          aria-current={props.current ? 'true' : undefined}
          aria-label={props.label}
          onClick={props.onClick}
        >
          <span
            ref={frame}
            className={`illustrations__cadre${step?.whole === false ? '' : ' illustrations__cadre--entiere'}`}
            data-image={state}
          >
            {step === undefined ? (
              <span className="illustrations__vide">{name}</span>
            ) : (
              attempt.granted && (
                // Illustration seule servie par Scryfall, sans retouche, qui remplit le cadre ;
                // ou carte entière, jamais rognée : son artiste et son copyright restent
                // lisibles. Une clé par essai : un nouvel essai est une nouvelle requête.
                <img
                  ref={image}
                  key={attempt.index}
                  src={step.src}
                  alt=""
                  decoding="async"
                  draggable={false}
                  onLoad={settle}
                  onError={() => {
                    settle();
                    setAttempt(after(attempt.index));
                  }}
                />
              )
            )}
          </span>
          {props.star && (
            <span className="illustrations__etoile" aria-hidden="true">
              {props.pressed ? '★' : '☆'}
            </span>
          )}
        </button>
        {props.children}
      </div>
      <strong className="illustrations__nom">{name}</strong>
      {artist !== undefined && (
        <small className="illustrations__artiste">Illustration : {artist}</small>
      )}
    </li>
  );
}

/** Le pied d'une grille d'illustrations : ce qu'on voit, et le copyright de ces illustrations. */
export function IllustrationsFooter({ copyright }: { copyright: string }) {
  return <p className="illustrations__pied">Illustrations seules, non modifiées · {copyright}</p>;
}
