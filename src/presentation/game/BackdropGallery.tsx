import { useId, useState } from 'react';
import { collectorLabel, displayName, type Card } from '../../domain/cards/card';
import {
  backdropCandidates,
  copyrightOf,
  galleryThumbnail,
  isEmblematic,
} from '../../domain/game/card-backdrop';

interface BackdropGalleryProps {
  /** L'extension du joueur. */
  set: { code: string; name: string };
  /** Toutes les cartes chargées de l'extension (feuilles bonus comprises). */
  cards: readonly Card[];
  universesBeyond: boolean;
  /** La carte choisie à la main, ou null : tirée au hasard. */
  chosen: string | null;
  /** La carte affichée en fond en ce moment. */
  current: string | undefined;
  favorites: readonly string[];
  onChoose: (cardId: string) => void;
  onRandom: () => void;
  onToggleFavorite: (cardId: string) => void;
  onClose: () => void;
}

const RARITY_ORDER: Record<string, number> = { mythic: 0, rare: 1, uncommon: 2, common: 3 };

/** Les emblématiques d'abord (rares, mythiques, légendaires), puis par numéro de collection. */
function galleryOrder(a: Card, b: Card): number {
  const emblem = Number(isEmblematic(b)) - Number(isEmblematic(a));
  if (emblem !== 0) return emblem;
  const rarity = (RARITY_ORDER[a.rarity] ?? 4) - (RARITY_ORDER[b.rarity] ?? 4);
  if (rarity !== 0) return rarity;
  return a.collectorNumber.localeCompare(b.collectorNumber, 'fr', { numeric: true });
}

/**
 * Galerie des illustrations d'une extension, pour le fond d'un joueur : on en choisit une précise,
 * on marque ses favorites (le hasard ne tire alors que parmi elles), ou on revient au hasard.
 * Vignettes selon les règles des images : l'illustration seule d'une carte classique, avec son
 * artiste et le copyright ; la carte entière pour Universes Beyond.
 */
export function BackdropGallery(props: BackdropGalleryProps) {
  const titleId = useId();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const favorites = new Set(props.favorites);
  const all = backdropCandidates(props.cards).sort(galleryOrder);
  const favoriteCount = all.filter((c) => favorites.has(c.id)).length;
  const shown = onlyFavorites && favoriteCount > 0 ? all.filter((c) => favorites.has(c.id)) : all;
  const randomHint =
    favoriteCount > 0
      ? `parmi tes ${String(favoriteCount)} favorite${favoriteCount > 1 ? 's' : ''}`
      : 'parmi les cartes rares, mythiques et légendaires';

  return (
    <section className="galerie" aria-labelledby={titleId}>
      <div className="galerie__entete">
        <h3 id={titleId} className="galerie__titre">
          Illustrations : {props.set.name}
        </h3>
        <button type="button" className="button-secondary" onClick={props.onClose}>
          Terminé
        </button>
      </div>

      <div className="galerie__outils">
        <div className="galerie__filtres" role="group" aria-label="Illustrations affichées">
          <button
            type="button"
            className="galerie__filtre"
            aria-pressed={!onlyFavorites || favoriteCount === 0}
            onClick={() => {
              setOnlyFavorites(false);
            }}
          >
            Toutes ({all.length})
          </button>
          <button
            type="button"
            className="galerie__filtre"
            aria-pressed={onlyFavorites && favoriteCount > 0}
            disabled={favoriteCount === 0}
            onClick={() => {
              setOnlyFavorites(true);
            }}
          >
            Favorites ({favoriteCount})
          </button>
        </div>
        <button
          type="button"
          className="galerie__hasard"
          aria-pressed={props.chosen === null}
          onClick={props.onRandom}
        >
          Au hasard <small>{randomHint}</small>
        </button>
      </div>

      {all.length === 0 ? (
        <p className="galerie__vide">Aucune illustration pour cette extension.</p>
      ) : (
        <ul className="galerie__grille">
          {shown.map((card) => {
            const thumb = galleryThumbnail(card, props.universesBeyond, props.set.name);
            const name = displayName(card);
            const favorite = favorites.has(card.id);
            const selected = props.chosen === card.id;
            return (
              <li
                key={card.id}
                className="galerie__tuile"
                data-actuelle={props.current === card.id || undefined}
              >
                <button
                  type="button"
                  className={`galerie__choix galerie__choix--${thumb?.kind ?? 'illustration'}`}
                  aria-pressed={selected}
                  aria-label={`Choisir l'illustration : ${name}`}
                  onClick={() => {
                    props.onChoose(card.id);
                  }}
                >
                  {thumb && <img src={thumb.url} alt="" loading="lazy" decoding="async" />}
                  <span className="galerie__nom">{name}</span>
                  <span className="galerie__artiste">
                    {card.artist ?? collectorLabel(card, props.set.code)}
                  </span>
                </button>
                <button
                  type="button"
                  className="galerie__favori"
                  aria-pressed={favorite}
                  aria-label={`${favorite ? 'Retirer des favorites' : 'Ajouter aux favorites'} : ${name}`}
                  onClick={() => {
                    props.onToggleFavorite(card.id);
                  }}
                >
                  <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="galerie__mention">
        Illustrations {copyrightOf(props.universesBeyond, props.set.name)}.
      </p>
    </section>
  );
}
