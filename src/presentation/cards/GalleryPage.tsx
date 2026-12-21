import { useState } from 'react';
import { CardsLoadError } from './CardsLoadError';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  displayName,
  frontImages,
  lacksStoryInfo,
  storyCards,
  type Card,
} from '../../domain/cards/card';
import { backdropKey } from '../../domain/game/card-backdrop';
import { formatShortDate } from '../format';
import { useCollectionStore, useServices } from '../app/services';
import { quantityOf, type Pool } from '../../domain/collection/pool';
import { GalleryFilters } from './GalleryFilters';
import { useSetCards } from './use-set-cards';
import { cardPath, poolPath, storyPath } from '../app/paths';
import { useExtensionContext } from './ExtensionLayout';
import { toggleFavoriteCard, useSetFavorites } from '../backdrop/backdrop-favorites';
import { CardZoom } from './CardZoom';
import { updateBannerPrefs } from '../banner/banner-prefs';
import { useCardZoom } from './card-zoom';

/**
 * Onglet « Galerie » d'une extension : toutes ses cartes, filtrables. Deux modes changent ce que
 * fait un toucher sur une carte : l'ajout à un lot, et le choix des cartes représentatives.
 */
export function GalleryPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { cardsStore, collectionStore } = useServices();
  const { entry, filters, visible } = useSetCards(setCode);
  const { searchOpen, picking, setPicking } = useExtensionContext();
  const representatives = useSetFavorites(setCode);
  const zoom = useCardZoom();
  // Mode « ajouter à mon lot » : un toucher sur une carte l'ajoute au lot au lieu d'ouvrir sa fiche.
  const [searchParams] = useSearchParams();
  const addingTo = useCollectionStore((s) =>
    // Le lot peut être d'une autre extension, dont celle-ci est une extension complémentaire.
    s.pools.find(
      (p) =>
        p.id === searchParams.get('ajouter') &&
        (p.set === setCode || p.extraSets.includes(setCode)),
    ),
  );

  // Dernière carte ajoutée en mode ajout, pour l'annoncer et pouvoir l'annuler.
  const [lastAdded, setLastAdded] = useState<Card | null>(null);
  const add = (card: Card) => {
    if (!addingTo) return;
    void collectionStore.getState().add(addingTo.id, card.id);
    setLastAdded(card);
  };

  return (
    <div className="gallery">
      {picking === 'chosen' && (
        <div role="status" className="notice notice--adding">
          <p>Touche la carte dont l’illustration restera dans le bandeau de l’extension.</p>
          <button
            type="button"
            className="button-secondary"
            onClick={() => {
              setPicking(null);
            }}
          >
            Annuler
          </button>
        </div>
      )}
      {picking === 'favorites' && (
        <div role="status" className="notice notice--adding">
          <p>
            Étoile tes cartes favorites : leurs illustrations servent au bandeau de l’extension et
            au fond de la Partie ({representatives.length} favorite
            {representatives.length > 1 ? 's' : ''}).
          </p>
          <button
            type="button"
            onClick={() => {
              setPicking(null);
            }}
          >
            Terminé
          </button>
        </div>
      )}
      {addingTo && picking === null && (
        <div role="status" className="notice notice--adding">
          <p>Ajout au lot « {addingTo.name} » : touche une carte pour en ajouter un exemplaire.</p>
          {lastAdded && (
            <p>
              Ajoutée : {displayName(lastAdded)}.{' '}
              <button
                type="button"
                className="button-link"
                onClick={() => {
                  void collectionStore.getState().add(addingTo.id, lastAdded.id, -1);
                  setLastAdded(null);
                }}
              >
                Annuler
              </button>
            </p>
          )}
          <Link to={poolPath(addingTo.set, addingTo.id)}>Terminer</Link>
        </div>
      )}

      {(!entry || entry.status === 'loading') && <p role="status">Chargement des cartes…</p>}

      {entry?.status === 'error' && (
        <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
      )}

      {entry?.status === 'ready' && (
        <>
          {entry.source === 'stale-cache' && entry.fetchedAt && (
            <p role="status" className="notice notice--warning">
              Scryfall est injoignable : cartes en cache du {formatShortDate(entry.fetchedAt)}.
            </p>
          )}
          {searchOpen && (
            <GalleryFilters
              filters={filters}
              onChange={(patch) => {
                cardsStore.getState().setFilters(setCode, patch);
              }}
              onReset={() => {
                cardsStore.getState().resetFilters(setCode);
              }}
            />
          )}
          <div className="gallery__barre-compte">
            <div className="gallery__compte">
              <p className="gallery__count" aria-live="polite">
                {visible.length} carte{visible.length > 1 ? 's' : ''} sur {entry.cards.length}
              </p>
              {picking === null && !addingTo && <StoryLink cards={entry.cards} setCode={setCode} />}
            </div>
            <CardZoom />
          </div>
          {visible.length === 0 ? (
            <p>Aucune carte ne correspond à ces filtres.</p>
          ) : (
            <ul className="gallery__grid" data-zoom={zoom}>
              {visible.map((card) =>
                picking === 'favorites' ? (
                  <RepresentativeItem
                    key={card.id}
                    card={card}
                    chosen={representatives.includes(backdropKey(card))}
                    onToggle={() => {
                      toggleFavoriteCard(setCode, backdropKey(card));
                    }}
                  />
                ) : picking === 'chosen' ? (
                  <RepresentativeItem
                    key={card.id}
                    card={card}
                    chosen={false}
                    label="Mettre dans le bandeau"
                    onToggle={() => {
                      // Un choix fixe : cette carte, toujours, puis retour à la galerie.
                      updateBannerPrefs(setCode, { source: 'chosen', card: backdropKey(card) });
                      setPicking(null);
                    }}
                  />
                ) : (
                  <GalleryItem key={card.id} card={card} addingTo={addingTo} onAdd={add} />
                ),
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Lien discret vers les cartes qui racontent l'histoire de l'extension. Toujours affiché (c'est
 * un écran de contrôle) : avec leur nombre, même zéro, ou sans nombre si l'on ne sait pas encore
 * (cartes gardées avant ce marquage).
 */
function StoryLink({ cards, setCode }: { cards: readonly Card[]; setCode: string }) {
  const unknown = lacksStoryInfo(cards);
  const count = storyCards(cards).length;
  return (
    <Link to={storyPath(setCode)} className="gallery__histoire">
      Cartes de l’histoire{unknown ? '' : ` (${String(count)})`}
    </Link>
  );
}

/**
 * L'image d'une tuile : la petite de Scryfall (146 pixels de large) pour les crans de zoom
 * serrés, la normale dès que les cartes grandissent, pour rester nette. Une extension gardée
 * hors ligne garde les deux.
 */
function useGalleryImage(images: ReturnType<typeof frontImages>): string | undefined {
  const zoom = useCardZoom();
  return zoom >= 2 ? images?.normal : images?.small;
}

/** Une tuile en mode « étoiler ses favorites » : un toucher l'étoile ou la retire. */
function RepresentativeItem(props: {
  card: Card;
  chosen: boolean;
  onToggle: () => void;
  /** Ce que fait le toucher, lu avant le nom de la carte. */
  label?: string;
}) {
  const images = frontImages(props.card);
  const src = useGalleryImage(images);
  const name = displayName(props.card);
  return (
    <li className="gallery__item">
      <button
        type="button"
        className={`gallery__link gallery__add${props.chosen ? ' gallery__choisie' : ''}`}
        aria-pressed={props.label ? undefined : props.chosen}
        aria-label={`${props.label ?? 'Favorite'} : ${name}`}
        onClick={props.onToggle}
      >
        {images ? (
          <img src={src} alt="" width={146} height={204} loading="lazy" />
        ) : (
          <span className="gallery__placeholder">{name}</span>
        )}
        {props.chosen && (
          <span className="gallery__qty" aria-hidden="true">
            ★
          </span>
        )}
      </button>
    </li>
  );
}

function GalleryItem({
  card,
  addingTo,
  onAdd,
}: {
  card: Card;
  addingTo: Pool | undefined;
  onAdd: (card: Card) => void;
}) {
  const setCode = (useParams().code ?? card.set).toLowerCase();
  const images = frontImages(card);
  const src = useGalleryImage(images);
  const name = displayName(card);
  const content = (
    <>
      {images ? (
        // Image de la carte servie par Scryfall, affichée sans retouche.
        <img src={src} alt={name} width={146} height={204} loading="lazy" />
      ) : (
        <span className="gallery__placeholder">{name}</span>
      )}
      {card.lang !== 'fr' && (
        <span className="lang-badge" title="Carte disponible seulement en anglais">
          EN
        </span>
      )}
    </>
  );

  if (addingTo) {
    const qty = quantityOf(addingTo.cards, card.id);
    return (
      <li className="gallery__item">
        <button
          type="button"
          className="gallery__link gallery__add"
          aria-label={addLabel(name, card.lang !== 'fr', qty)}
          onClick={() => {
            onAdd(card);
          }}
        >
          {content}
          {qty > 0 && <span className="gallery__qty">×{qty}</span>}
        </button>
      </li>
    );
  }
  return (
    <li className="gallery__item">
      <Link to={cardPath(card, setCode)} className="gallery__link">
        {content}
      </Link>
    </li>
  );
}

/**
 * Nom du bouton d'ajout d'une tuile. Il reprend le texte visible de la tuile (« EN », « ×2 »),
 * pour qu'une commande vocale qui lit l'écran trouve le bouton.
 */
function addLabel(name: string, english: boolean, qty: number): string {
  const lang = english ? ' (EN)' : '';
  return `Ajouter ${name} au lot${lang}${qty > 0 ? ` : déjà ×${String(qty)}` : ''}`;
}
