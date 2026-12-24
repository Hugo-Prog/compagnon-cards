import { CardsLoadError } from './CardsLoadError';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { displayName, gameName, type Card, type CardFace } from '../../domain/cards/card';
import { cardTitle, isArtCard, readFaces, shownFaces } from '../../domain/cards/card-faces';
import { arrivalTurn, canRotate } from '../../domain/cards/card-orientation';
import { findByCollectorNumber, parseCollectorInput } from '../../domain/collection/pool';
import { cardCopyright, isUniversesBeyondSet } from '../../domain/game/card-backdrop';
import { ART_CARD_TYPE, RARITY_LABELS } from '../labels';
import { FROM_SHEET, isFromSheet } from './CardSheet';
import { KeywordList } from './KeywordList';
import { CardText, ManaCost } from './ManaSymbols';
import {
  POSITION_LABELS,
  positionOf,
  restored,
  shownQuarts,
  turned,
  UNTURNED,
} from './card-rotation';
import { useCardSwipe } from './swipe';
import { useGalleryCards } from './use-set-cards';
import { cardPath } from '../app/paths';
import { useSetsStore } from '../app/services';
import { usePhoneLandscape } from '../app/use-phone-landscape';

/** Écran « Fiche » : une carte en grand, avec tout son texte. */
export function CardPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const number = params.number ?? '';
  const { entry, visible, shown } = useGalleryCards(setCode);
  const navigate = useNavigate();
  // Venue de la fiche d'un écran (deck, lot, collection) : voir `back` plus bas.
  const fromSheet = isFromSheet(useLocation().state);
  // Cherchée parmi les cartes déjà là : pendant un premier chargement au fil des pages (ou
  // après son arrêt en route), une carte reçue s'ouvre sans attendre les autres.
  const card = entry ? findByCollectorNumber(entry.cards, number, setCode) : undefined;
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

  if (!card && (!entry || entry.status === 'loading')) {
    return (
      <section>
        {back}
        <p role="status">Chargement de la carte…</p>
      </section>
    );
  }

  if (!card && entry?.status === 'error') {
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
  if (!card && entry?.refreshing) {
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
      {/* La clé remet la face visible au recto, et la carte à sa position d'arrivée, quand on
          change de carte. C'est l'adresse de la fiche, pas l'identifiant de la carte : pendant
          un chargement au fil des pages, la carte française prend la place de sa jumelle
          anglaise sous la même adresse, et la fiche garde la face et la position choisies. */}
      <div className="card-page__swipe" {...swipe}>
        <CardDetails key={`${setCode}/${number}`} card={card} />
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
            ← {cardTitle(previous)}
          </Link>
        )}
        {next && (
          <Link to={cardPath(next, setCode)} rel="next">
            {cardTitle(next)} →
          </Link>
        )}
      </nav>
    </section>
  );
}

function CardDetails({ card }: { card: Card }) {
  const [faceIndex, setFaceIndex] = useState(0);
  // Les faces à montrer une à une (règle du domaine) : deux ou plus, la carte se retourne. Une
  // carte d'art n'a que sa face avant (pas de bouton, une image, un seul bloc de texte), sauf
  // les quelques-unes dont le verso est une vraie face imprimée, qui se retournent.
  const faces = shownFaces(card);
  const flippable = faces.length > 1;
  const face = flippable ? faces[faceIndex % faces.length] : undefined;
  const image = face?.images ?? card.images ?? faces[0]?.images;
  const art = isArtCard(card);
  const title = cardTitle(card);
  // Le recto d'une carte d'art est une illustration nue : la ligne de l'artiste et le copyright
  // sont imprimés à son verso, que la fiche ne montre pas. Ils sont donc écrits dans la fiche :
  // Wizards et, pour Universes Beyond, l'ayant droit de la licence (CLAUDE.md, « Images des
  // cartes »). L'extension de la carte, lue dans la liste, dit de quelle licence il s'agit.
  const setName = useSetsStore((s) => s.sets.find((set) => set.code === card.set)?.name) ?? '';
  const set = { code: card.set, name: setName };
  const copyright = art ? cardCopyright(card, set, isUniversesBeyondSet([card], set)) : undefined;
  // La face visible d'une carte qui se retourne ; sinon les faces qui se lisent ensemble
  // (cartes partagées, aventures), ou la carte.
  const textFaces: (CardFace | Card)[] = face ? [face] : readFaces(card);
  // Toutes les cartes arrivent droites, en portrait (décision de Hugo du 22 décembre 2026).
  // Celles qui ne se lisent pas ainsi (règle du domaine : cartes d'art, cartes partagées, plans,
  // face avant d'une bataille, cartes « flip ») peuvent se tourner, par quarts de tour : à
  // gauche, à droite, jusqu'à la carte à l'envers ; « Rétablir » les remet à leur position
  // d'arrivée.
  const shownFace = flippable ? faceIndex % faces.length : 0;
  const rotatable = image !== undefined && canRotate(card, shownFace);
  // Sur un téléphone tenu en paysage (idée de Hugo), une carte dont le sens de lecture est connu
  // arrive couchée dans ce sens : pour qui a tourné son téléphone, elle « n'a pas tourné » et se
  // lit. Les cartes d'art et les cartes « flip », sans sens connu d'un quart de tour, restent
  // droites, comme les cartes à « Aftermath », dont la première moitié se lit droite ; sur
  // tablette et sur ordinateur, rien ne change.
  const phoneLandscape = usePhoneLandscape();
  const lyingTurn = phoneLandscape && rotatable ? arrivalTurn(card, shownFace) : undefined;
  const arrival = lyingTurn === 'horaire' ? 1 : lyingTurn === 'antihoraire' ? -1 : 0;
  // Sur ce téléphone couché, l'écran est trop bas pour une carte droite en grand. Une carte qui
  // peut se tourner (l'une de ses faces au moins) y reçoit donc une place à la hauteur libre de
  // l'écran, la même quelle que soit sa position ou sa face : couchée, elle la remplit ; droite,
  // elle y tient réduite. Rien ne bouge sous elle quand elle tourne ou se retourne.
  const fitsScreen =
    phoneLandscape &&
    image !== undefined &&
    (flippable ? faces.some((_, index) => canRotate(card, index)) : canRotate(card));
  // Cette place est amenée en haut de l'écran quand la carte arrive et quand le téléphone se
  // couche : la carte se voit alors d'un coup, entière au-dessus de la barre d'onglets, sans
  // faire défiler. L'effet passe après la remise en haut de page du routeur.
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = place.current;
    if (fitsScreen && element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [fitsScreen]);
  const [rotation, setRotation] = useState(UNTURNED);
  // La rotation ne se fait à vue (transition) qu'après un appui sur l'un de ces boutons.
  // « Retourner la carte » l'éteint : l'autre face d'une carte tournée arrive à sa position
  // d'arrivée d'un coup, au lieu de se redresser sous les yeux.
  const [turningInView, setTurningInView] = useState(false);
  // L'écran qui tourne l'éteint aussi : la position d'arrivée change alors sans appui, et la
  // carte la rejoint d'un coup, sans rien annoncer, même si un bouton a déjà servi sur cette
  // carte. La position d'arrivée du dernier rendu est gardée pour le voir, et l'état est remis
  // pendant le rendu : la transition est retirée dans le rendu même où l'angle change.
  const [lastArrival, setLastArrival] = useState(arrival);
  if (lastArrival !== arrival) {
    setLastArrival(arrival);
    setTurningInView(false);
  }
  const quarts = rotatable ? shownQuarts(rotation, arrival) : 0;
  const position = positionOf(quarts);
  // Couchée : un quart de tour, ou trois. Le cadre et la fiche lui font alors sa place.
  const lying = position % 2 === 1;
  // Tournée, ou remise droite par un bouton : l'image suit le nombre de quarts de tour posé sur
  // son cadre. Une carte qui arrive droite n'a rien de tout cela.
  const turnedFrame = quarts !== 0 || (rotatable && turningInView);
  const turn = (step: 1 | -1) => {
    setRotation(turned(rotation, arrival, step));
    setTurningInView(true);
  };
  // « Rétablir » s'éteint dès que la carte est à sa position d'arrivée. Éteint alors qu'il porte
  // le focus (on vient de l'actionner, au clavier ou au doigt), il le perdrait : le navigateur le
  // rend au document, et un lecteur d'écran y perd sa place. Le focus passe donc à son voisin,
  // « Tourner à droite », toujours actif. L'effet passe avant que le navigateur ne s'en charge.
  const restorable = rotatable && position !== positionOf(arrival);
  const turnRightButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!restorable && document.activeElement === restoreButton.current) {
      turnRightButton.current?.focus({ preventScroll: true });
    }
  }, [restorable]);

  return (
    <div
      className={`card-details${lying ? ' card-details--couchee' : ''}${
        fitsScreen ? ' card-details--telephone-couche' : ''
      }`}
    >
      <div className="card-details__image">
        {image ? (
          // Image de la carte servie par Scryfall, sans recadrage, filtre ni retouche. Tournée,
          // elle reste entière : une rotation, dans un cadre qui lui réserve sa place (couchée
          // aux quarts de tour, en portrait droite ou à l'envers). Le nombre de quarts de tour
          // passe à la feuille de style par une variable, cumulé : la rotation continue dans le
          // sens du bouton.
          // Autour du cadre, la place de la carte dans la fiche : pour une carte qui peut se
          // tourner, elle garde la hauteur de la carte droite, et la carte couchée y est centrée.
          // Rien ne bouge donc sous la carte quand elle tourne : les boutons restent sous le
          // doigt d'un appui à l'autre.
          <div
            ref={place}
            className={`card-details__place${rotatable ? ' card-details__place--tournable' : ''}`}
          >
            <div
              className={`card-details__cadre${turnedFrame ? ' card-details__cadre--tournee' : ''}${
                lying ? ' card-details__cadre--couchee' : ''
              }`}
              style={
                turnedFrame ? ({ '--quarts-de-tour': String(quarts) } as CSSProperties) : undefined
              }
            >
              <img
                className={turningInView ? 'card-details__quart-de-tour' : undefined}
                src={image.normal}
                alt={face ? displayName(face) : title}
                width={488}
                height={680}
              />
            </div>
          </div>
        ) : (
          <p className="gallery__placeholder">Image indisponible</p>
        )}
        {flippable && (
          <button
            type="button"
            onClick={() => {
              setFaceIndex((i) => i + 1);
              // L'autre face arrive à sa position d'arrivée, comme toute carte, et sans transition.
              setRotation(UNTURNED);
              setTurningInView(false);
            }}
          >
            Retourner la carte
          </button>
        )}
        {rotatable && (
          <>
            <div className="card-details__tourner" role="group" aria-label="Tourner la carte">
              {/* Les flèches sont décoratives : le libellé dit déjà le sens. */}
              <button
                type="button"
                onClick={() => {
                  turn(-1);
                }}
              >
                <span aria-hidden="true">↺</span> Tourner à gauche
              </button>
              <button
                ref={turnRightButton}
                type="button"
                onClick={() => {
                  turn(1);
                }}
              >
                <span aria-hidden="true">↻</span> Tourner à droite
              </button>
              {/* Toujours là, pour que les deux autres ne changent pas de place ; éteint tant
                  que la carte est à sa position d'arrivée. */}
              <button
                ref={restoreButton}
                type="button"
                disabled={!restorable}
                onClick={() => {
                  setRotation(restored(rotation, arrival));
                  setTurningInView(true);
                }}
              >
                Rétablir
              </button>
            </div>
            {/* La position, dite à un lecteur d'écran après chaque appui (rien à l'arrivée). */}
            <p className="visually-hidden" role="status">
              {turningInView ? POSITION_LABELS[position] : ''}
            </p>
          </>
        )}
      </div>

      <div className="card-details__text">
        <h2 id="titre-carte">
          {title}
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
          // Le nom d'une face ne se répète pas sous le titre quand il n'y a qu'elle à lire.
          <FaceText
            key={i}
            face={f}
            showName={flippable || textFaces.length > 1}
            typeLine={art ? ART_CARD_TYPE : undefined}
          />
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
          {copyright !== undefined && (
            <>
              <dt>Copyright</dt>
              <dd>{copyright}</dd>
            </>
          )}
        </dl>
      </div>
    </div>
  );
}

function FaceText({
  face,
  showName,
  typeLine,
}: {
  face: CardFace | Card;
  showName: boolean;
  /** Le type à afficher à la place de celui de la face (carte d'art). */
  typeLine?: string | undefined;
}) {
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
      <p className="face__type">{typeLine ?? face.printedTypeLine ?? face.typeLine}</p>
      <CardText text={face.printedText ?? face.oracleText} />
      {stats && <p className="face__stats">{stats}</p>}
    </div>
  );
}
