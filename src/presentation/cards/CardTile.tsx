import { frontImages, type Card } from '../../domain/cards/card';
import { cardTitle } from '../../domain/cards/card-faces';
import { colorGroupOf } from '../../domain/collection/pool';

/**
 * Une carte en tuile, au format d'une vraie carte : l'image entière (jamais recadrée, pour garder
 * l'artiste et le copyright), avec la quantité en pastille. Sans image, un cadre de sa couleur
 * avec son nom. Toucher la tuile ouvre sa fiche.
 */
export function CardTile({
  card,
  qty,
  label,
  onOpen,
}: {
  card: Card;
  /** Quantité affichée en pastille (rien si absente). */
  qty?: number;
  /** Nom du bouton pour les lecteurs d'écran. */
  label: string;
  onOpen: () => void;
}) {
  const images = frontImages(card);
  return (
    <button
      type="button"
      className="tile"
      data-rarity={card.rarity}
      aria-label={label}
      onClick={onOpen}
    >
      {images ? (
        <img
          className="tile__image"
          src={images.small}
          alt=""
          width={146}
          height={204}
          loading="lazy"
        />
      ) : (
        <span className={`tile__frame tile__frame--${colorGroupOf(card)}`} aria-hidden="true">
          <span className="tile__name">{cardTitle(card)}</span>
        </span>
      )}
      {qty !== undefined && (
        <span key={qty} className="tile__qty" aria-hidden="true">
          ×{qty}
        </span>
      )}
    </button>
  );
}
