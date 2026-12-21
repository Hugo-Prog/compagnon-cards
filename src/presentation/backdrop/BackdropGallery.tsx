import { useEffect, useMemo, useRef, useState } from 'react';
import { displayName, type Card } from '../../domain/cards/card';
import {
  backdropKey,
  cardCopyright,
  galleryCards,
  isUniversesBeyondSet,
  mergeCopyrights,
  searchCards,
} from '../../domain/game/card-backdrop';
import { ofName, ofPlayer } from '../labels';
import { IllustrationTile, IllustrationsFooter, illustrationOf } from './IllustrationTile';
import { ImageQueueProvider } from './ImageQueueProvider';

interface BackdropGalleryProps {
  /** L'extension du joueur. */
  set: { code: string; name: string };
  /** Toutes les cartes chargées de l'extension (feuilles bonus comprises). */
  cards: readonly Card[];
  sideName: string;
  /** La clé de la carte affichée en fond en ce moment. */
  current: string | undefined;
  favorites: readonly string[];
  onChoose: (key: string) => void;
  onToggleFavorite: (key: string) => void;
  onBack: () => void;
  onClose: () => void;
}

/**
 * Galerie des illustrations d'une extension, pour le fond d'un joueur. Toucher une illustration
 * la met en fond tout de suite (la moitié du joueur reste visible : elle sert de cabine
 * d'essayage) ; l'étoile la met dans le tirage au hasard. Seules les illustrations sont
 * montrées (`art_crop`, sans retouche), avec leur artiste dessous et le copyright dans le pied
 * (CLAUDE.md, « Images des cartes ») ; une carte sans artiste connu est montrée entière.
 */
export function BackdropGallery(props: BackdropGalleryProps) {
  // À l'ouverture, le focus va sur le titre de la galerie.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  // Calculs mémorisés : la page se redessine à chaque point de vie, même galerie ouverte.
  const all = useMemo(
    () => galleryCards(props.cards, props.set.code),
    [props.cards, props.set.code],
  );
  const favorites = useMemo(() => new Set(props.favorites), [props.favorites]);
  const favoriteCards = useMemo(
    () => all.filter((c) => favorites.has(backdropKey(c))),
    [all, favorites],
  );
  const shown = useMemo(
    () => searchCards(onlyFavorites ? favoriteCards : all, query),
    [onlyFavorites, favoriteCards, all, query],
  );
  const favoriteCount = favoriteCards.length;
  // Le copyright des illustrations seules affichées (les cartes entières portent le leur).
  const universesBeyond = useMemo(
    () => isUniversesBeyondSet(props.cards, props.set),
    [props.cards, props.set],
  );
  const copyright = useMemo(() => {
    const illustrated = shown.filter((c) => illustrationOf(c) !== undefined);
    return illustrated.length > 0
      ? mergeCopyrights(illustrated.map((c) => cardCopyright(c, props.set, universesBeyond)))
      : undefined;
  }, [shown, props.set, universesBeyond]);
  // Retirer une favorite dans la vue « Favorites » fait disparaître sa tuile, et son étoile qui
  // avait le focus : le focus passe à l'étoile voisine, ou au filtre s'il n'en reste aucune.
  const grid = useRef<HTMLUListElement>(null);
  const favoritesFilter = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<{ key: string | null } | null>(null);
  useEffect(() => {
    const pending = focusAfter.current;
    if (!pending) return;
    focusAfter.current = null;
    const stars = grid.current?.querySelectorAll<HTMLButtonElement>('.galerie__favori') ?? [];
    const target = [...stars].find((star) => star.dataset.cle === pending.key);
    (target ?? favoritesFilter.current)?.focus();
  });

  return (
    <>
      <div className="partie__menu-tete">
        <button
          type="button"
          className="partie__menu-retour"
          aria-label={`Retour aux réglages ${ofPlayer(props.sideName)}`}
          onClick={props.onBack}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <h2 ref={heading} tabIndex={-1} className="partie__menu-titre">
          Illustrations
          <small>
            {props.set.name} · {all.length} cartes
          </small>
        </h2>
        <button
          type="button"
          className="partie__fermer"
          aria-label="Fermer le menu"
          onClick={props.onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>

      <div className="partie__menu-corps">
        <div className="galerie__barre">
          <div className="galerie__filtres" role="group" aria-label="Illustrations affichées">
            <button
              type="button"
              aria-pressed={!onlyFavorites}
              onClick={() => {
                setOnlyFavorites(false);
              }}
            >
              Toutes ({all.length})
            </button>
            <button
              ref={favoritesFilter}
              type="button"
              aria-pressed={onlyFavorites}
              onClick={() => {
                setOnlyFavorites(true);
              }}
            >
              ★ Favorites ({favoriteCount})
            </button>
          </div>
          <label className="galerie__recherche">
            <span className="visually-hidden">Chercher une carte</span>
            <input
              type="search"
              placeholder="Chercher une carte"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                // Échap vide d'abord la recherche, avant de revenir en arrière.
                if (e.key === 'Escape' && query !== '') {
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation();
                  setQuery('');
                }
              }}
            />
          </label>
        </div>
        <p className="galerie__aide">
          Touche une illustration : elle passe en fond. ★ : elle entre dans le tirage au hasard.
        </p>

        {shown.length === 0 ? (
          <p className="galerie__vide">
            {onlyFavorites && favoriteCount === 0
              ? 'Aucune favorite pour l’instant : touche l’étoile d’une carte pour ne tirer qu’entre tes favorites.'
              : 'Aucune carte ne porte ce nom.'}
          </p>
        ) : (
          // Une file pour toute la grille : 6 images à la fois, dans l'ordre de l'écran.
          <ImageQueueProvider>
            <ul
              ref={grid}
              className="illustrations illustrations--etroite"
              aria-label={`Illustrations ${ofName(props.set.name, 'l’extension')}`}
            >
              {shown.map((card, index) => {
                const key = backdropKey(card);
                const name = displayName(card);
                const favorite = favorites.has(key);
                return (
                  <IllustrationTile
                    key={key}
                    card={card}
                    current={props.current === key}
                    label={`Mettre en fond : ${name}${card.artist ? ` (illustration ${ofName(card.artist, '')})` : ''}`}
                    onClick={() => {
                      props.onChoose(key);
                      setStatus(`Fond ${ofPlayer(props.sideName)} : ${name}.`);
                    }}
                  >
                    <button
                      type="button"
                      className="galerie__favori"
                      data-cle={key}
                      aria-pressed={favorite}
                      aria-label={`Favorite : ${name}`}
                      onClick={() => {
                        if (onlyFavorites && favorite) {
                          const next = shown[index + 1] ?? shown[index - 1];
                          focusAfter.current = { key: next ? backdropKey(next) : null };
                        }
                        props.onToggleFavorite(key);
                        setStatus(
                          `${name} : ${favorite ? 'retirée des favorites' : 'ajoutée aux favorites'}.`,
                        );
                      }}
                    >
                      <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
                    </button>
                  </IllustrationTile>
                );
              })}
            </ul>
          </ImageQueueProvider>
        )}
        {shown.length > 0 && copyright !== undefined && (
          <IllustrationsFooter copyright={copyright} />
        )}
        <p className="visually-hidden" role="status">
          {status}
        </p>
      </div>
    </>
  );
}
