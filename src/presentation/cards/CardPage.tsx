import { CardsLoadError } from './CardsLoadError';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import {
  displayName,
  gameName,
  type Card,
  type CardFace,
  type CardImages,
} from '../../domain/cards/card';
import { findByCollectorNumber, parseCollectorInput } from '../../domain/collection/pool';
import { RARITY_LABELS } from '../labels';
import { FROM_SHEET, isFromSheet } from './CardSheet';
import { KeywordList } from './KeywordList';
import { CardText, ManaCost } from './ManaSymbols';
import { useCardSwipe } from './swipe';
import { useGalleryCards } from './use-set-cards';
import { cardPath } from '../app/paths';

/** Écran « Fiche » : une carte en grand, avec tout son texte. */
export function CardPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const number = params.number ?? '';
  const { entry, visible, shown } = useGalleryCards(setCode);
  const navigate = useNavigate();
  // Venue de la fiche d'un écran (deck, lot, collection) : voir `back` plus bas.
  const fromSheet = isFromSheet(useLocation().state);
  const card =
    entry?.status === 'ready' ? findByCollectorNumber(entry.cards, number, setCode) : undefined;
  // Précédente et suivante parmi les cartes que montre la galerie, filtres compris. Une version
  // que la galerie masque (ouverte par son adresse) garde ses voisines parmi toutes les versions.
  const neighbours = card && !shown.some((c) => c.id === card.id) ? visible : shown;
  const index = card ? neighbours.findIndex((c) => c.id === card.id) : -1;
  const previous = index > 0 ? neighbours[index - 1] : undefined;
  const next = index >= 0 ? neighbours[index + 1] : undefined;
  // Balayage et flèches du clavier : la carte voisine remplace celle-ci dans l'historique,
  // pour que « retour » ramène à la galerie et non à chaque carte vue.
  const swipe = useCardSwipe((direction) => {
    const target = direction === 'next' ? next : previous;
    // L'état de navigation suit : venue d'une fiche, la page garde son « Retour ».
    if (target)
      void navigate(cardPath(target, setCode), {
        replace: true,
        state: fromSheet ? FROM_SHEET : null,
      });
  });
  // Venue de la fiche d'un écran (deck, lot, collection) : « Retour » y ramène, fiche rouverte
  // sur la carte (elle est gardée dans l'adresse de l'écran). Sinon, lien vers la galerie.
  const back = (
    <p>
      {fromSheet ? (
        <button
          type="button"
          className="button-link"
          onClick={() => {
            void navigate(-1);
          }}
        >
          ← Retour
        </button>
      ) : (
        <Link to={`/extensions/${setCode}`}>← Galerie</Link>
      )}
    </p>
  );

  if (!entry || entry.status === 'loading') {
    return (
      <section>
        {back}
        <p role="status">Chargement de la carte…</p>
      </section>
    );
  }

  if (entry.status === 'error') {
    return (
      <section>
        {back}
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      </section>
    );
  }

  // Absente des cartes de l'appareil, encore en cours de renouvellement : elle peut arriver avec
  // les cartes fraîches (une carte bonus, « BON 12 » comprise, ou une carte parue depuis). On
  // attend avant de conclure, et avant de mener à une autre extension.
  if (!card && entry.refreshing) {
    return (
      <section>
        {back}
        <p role="status">Chargement de la carte…</p>
      </section>
    );
  }
  // Carte d'une extension complémentaire d'un lot (« MAR 12 ») : sa fiche est dans son extension.
  const other = parseCollectorInput(number).set;
  if (!card && other !== undefined && other !== setCode) {
    const target = `/extensions/${other}/cartes/${encodeURIComponent(parseCollectorInput(number).number)}`;
    return <Navigate to={target} replace />;
  }
  if (!card) {
    return (
      <section>
        {back}
        <h2>Carte introuvable</h2>
        <p>Cette extension n'a pas de carte numéro « {number} ».</p>
      </section>
    );
  }

  return (
    <section className="card-page" aria-labelledby="titre-carte">
      {back}
      {/* La clé remet la face visible au recto quand on change de carte. */}
      <div className="card-page__swipe" {...swipe}>
        <CardDetails key={card.id} card={card} />
      </div>
      {(previous ?? next) && (
        <p className="card-page__hint">
          Glisse la carte vers la gauche ou la droite (ou utilise les flèches du clavier) pour
          passer à la suivante.
        </p>
      )}
      <nav className="card-page__nav" aria-label="Cartes voisines">
        {previous && (
          <Link to={cardPath(previous, setCode)} rel="prev">
            ← {displayName(previous)}
          </Link>
        )}
        {next && (
          <Link to={cardPath(next, setCode)} rel="next">
            {displayName(next)} →
          </Link>
        )}
      </nav>
    </section>
  );
}

/** Les faces à montrer une à une : celles qui ont leur propre image (cartes recto verso). */
function flippableFaces(card: Card): (CardFace & { images: CardImages })[] {
  return (card.faces ?? []).filter((f): f is CardFace & { images: CardImages } => !!f.images);
}

function CardDetails({ card }: { card: Card }) {
  const [faceIndex, setFaceIndex] = useState(0);
  const faces = flippableFaces(card);
  const face = faces.length > 1 ? faces[faceIndex % faces.length] : undefined;
  const image = face?.images ?? card.images;
  // Faces décrites ensemble (cartes partagées, aventures) ou une seule face visible.
  const textFaces: (CardFace | Card)[] = face ? [face] : (card.faces ?? [card]);

  return (
    <div className="card-details">
      <div className="card-details__image">
        {image ? (
          // Image de la carte servie par Scryfall, sans recadrage, filtre ni retouche.
          <img src={image.normal} alt={displayName(face ?? card)} width={488} height={680} />
        ) : (
          <p className="gallery__placeholder">Image indisponible</p>
        )}
        {faces.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setFaceIndex((i) => i + 1);
            }}
          >
            Retourner la carte
          </button>
        )}
      </div>

      <div className="card-details__text">
        <h2 id="titre-carte">
          {displayName(card)}
          {card.lang !== 'fr' && (
            <>
              {/* Pour un lecteur d'écran : « …, en anglais » plutôt que « …BBB-3EN ». */}
              <span className="visually-hidden">, en anglais</span>
              <span
                className="lang-badge"
                title="Carte disponible seulement en anglais"
                aria-hidden="true"
              >
                EN
              </span>
            </>
          )}
        </h2>
        {gameName(card) !== undefined && (
          <p className="card-details__game-name">
            Nom de jeu : <strong>{gameName(card)}</strong>
          </p>
        )}
        {textFaces.map((f, i) => (
          <FaceText key={i} face={f} showName={textFaces.length > 1 || f !== card} />
        ))}
        {card.printedText !== undefined && card.oracleText !== undefined && (
          <details className="oracle">
            <summary>Texte de référence (anglais)</summary>
            <div lang="en">
              <p>
                <strong>{card.name}</strong> — {card.typeLine}
              </p>
              <CardText text={card.oracleText} />
            </div>
          </details>
        )}
        <KeywordList keywords={card.keywords} />
        <dl className="card-details__meta">
          <dt>Rareté</dt>
          <dd>{RARITY_LABELS[card.rarity]}</dd>
          <dt>Numéro</dt>
          <dd>
            {card.set.toUpperCase()} {card.collectorNumber}
          </dd>
          {card.artist && (
            <>
              <dt>Illustration</dt>
              <dd>{card.artist}</dd>
            </>
          )}
        </dl>
      </div>
    </div>
  );
}

function FaceText({ face, showName }: { face: CardFace | Card; showName: boolean }) {
  const stats =
    face.power !== undefined
      ? `${face.power}/${face.toughness ?? ''}`
      : face.loyalty !== undefined
        ? `Loyauté : ${face.loyalty}`
        : face.defense !== undefined
          ? `Défense : ${face.defense}`
          : undefined;
  return (
    <div className="face">
      {showName && <h3>{displayName(face)}</h3>}
      <p className="face__cost">
        <ManaCost cost={face.manaCost} />
      </p>
      <p className="face__type">{face.printedTypeLine ?? face.typeLine}</p>
      <CardText text={face.printedText ?? face.oracleText} />
      {stats && <p className="face__stats">{stats}</p>}
    </div>
  );
}
