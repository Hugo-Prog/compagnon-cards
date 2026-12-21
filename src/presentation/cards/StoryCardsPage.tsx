import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  allFaceImages,
  displayName,
  lacksStoryInfo,
  storyCards,
  type Card,
} from '../../domain/cards/card';
import { cardPath } from '../app/paths';
import { useServices } from '../app/services';
import { formatShortDate } from '../format';
import { FROM_SHEET } from './CardSheet';
import { CardsLoadError } from './CardsLoadError';
import { useSetCards } from './use-set-cards';

/**
 * Écran de contrôle « Cartes de l'histoire » d'une extension : seulement les cartes que Scryfall
 * marque comme moments clés de son histoire (`story_spotlight`), en entier, pour vérifier si
 * leurs illustrations représentent bien l'extension.
 */
export function StoryCardsPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { cardsStore } = useServices();
  const { entry } = useSetCards(setCode);
  // Vrai après un rechargement demandé ici : s'il n'a rien changé, on le dit.
  const [reloaded, setReloaded] = useState(false);

  return (
    <section className="histoire" aria-labelledby="titre-histoire">
      <p>
        <Link to={`/extensions/${setCode}`}>← Galerie</Link>
      </p>
      <h3 id="titre-histoire">Cartes de l’histoire</h3>
      <p className="histoire__intro">
        Scryfall marque certaines cartes comme des moments clés de l’histoire de l’extension. Leurs
        illustrations sont de bonnes candidates pour la représenter : vérifie-les ici.
      </p>

      {(!entry || entry.status === 'loading') && <p role="status">Chargement des cartes…</p>}

      {entry?.status === 'error' && (
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      )}

      {entry?.status === 'ready' &&
        (lacksStoryInfo(entry.cards) ? (
          <div role="status" className="notice notice--warning histoire__ancien">
            <p>
              Les cartes gardées sur cet appareil datent d’avant ce marquage : on ne sait pas encore
              lesquelles racontent l’histoire. Elles se mettent à jour d’elles-mêmes à la prochaine
              ouverture avec une connexion ; tu peux aussi les recharger maintenant.
            </p>
            {reloaded && entry.source === 'stale-cache' && entry.fetchedAt && (
              <p>
                Scryfall est injoignable : les cartes restent celles du{' '}
                {formatShortDate(entry.fetchedAt)}. Réessaie avec une connexion.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setReloaded(true);
                void cardsStore.getState().reload(setCode);
              }}
            >
              Recharger les cartes de l’extension
            </button>
          </div>
        ) : (
          <StoryGrid cards={storyCards(entry.cards)} setCode={setCode} />
        ))}
    </section>
  );
}

/** Le nombre de cartes trouvées et leur grille, ou un message s'il n'y en a aucune. */
function StoryGrid({ cards, setCode }: { cards: Card[]; setCode: string }) {
  if (cards.length === 0) {
    return <p>Aucune carte de cette extension n’est marquée comme moment de l’histoire.</p>;
  }
  return (
    <>
      <p className="histoire__compte" aria-live="polite">
        {cards.length} carte{cards.length > 1 ? 's' : ''} trouvée{cards.length > 1 ? 's' : ''}
      </p>
      <ul className="histoire__grille">
        {cards.map((card) => (
          <StoryItem key={card.id} card={card} setCode={setCode} />
        ))}
      </ul>
    </>
  );
}

/**
 * Une carte de l'histoire : son image entière (chaque face d'une recto verso), son nom et son
 * illustrateur. Un toucher ouvre sa fiche ; « Retour » y ramène à cet écran.
 */
function StoryItem({ card, setCode }: { card: Card; setCode: string }) {
  const name = displayName(card);
  const images = allFaceImages(card);
  const faceName = (i: number) => {
    const face = card.faces?.[i];
    return face ? (face.printedName ?? face.name) : name;
  };
  return (
    <li className="histoire__carte" data-faces={images.length > 1 ? images.length : undefined}>
      <Link to={cardPath(card, setCode)} state={FROM_SHEET} className="histoire__lien">
        {images.length === 0 ? (
          <span className="gallery__placeholder">{name}</span>
        ) : (
          images.map((image, i) => (
            // Image entière servie par Scryfall, sans retouche : artiste et copyright y restent.
            <img
              key={image.normal}
              src={image.normal}
              alt={images.length > 1 ? faceName(i) : name}
              width={488}
              height={680}
              loading="lazy"
            />
          ))
        )}
      </Link>
      <p className="histoire__nom">{name}</p>
      <p className="histoire__artiste">Illustration : {card.artist ?? 'artiste inconnu'}</p>
    </li>
  );
}
