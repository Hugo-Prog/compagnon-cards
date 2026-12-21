import { useState } from 'react';
import { CardsLoadError } from './CardsLoadError';
import { Link, useParams, useSearchParams } from 'react-router';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import { backdropKey } from '../../domain/game/card-backdrop';
import { formatShortDate } from '../format';
import { useCollectionStore, useServices } from '../app/services';
import { quantityOf, type Pool } from '../../domain/collection/pool';
import { GalleryFilters } from './GalleryFilters';
import { useSetCards } from './use-set-cards';
import { cardPath, poolPath } from '../app/paths';
import { useExtensionContext } from './ExtensionLayout';
import { toggleRepresentative, useRepresentatives } from '../banner/representatives';
import { CardZoom } from './CardZoom';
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
  const representatives = useRepresentatives(setCode);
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
      {picking && (
        <div role="status" className="notice notice--adding">
          <p>
            Touche les cartes qui représentent le mieux l’extension : leurs illustrations serviront
            au bandeau ({representatives.length} choisie
            {representatives.length > 1 ? 's' : ''}).
          </p>
          <button
            type="button"
            onClick={() => {
              setPicking(false);
            }}
          >
            Terminé
          </button>
        </div>
      )}
      {addingTo && !picking && (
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
            <p className="gallery__count" aria-live="polite">
              {visible.length} carte{visible.length > 1 ? 's' : ''} sur {entry.cards.length}
            </p>
            <CardZoom />
          </div>
          {visible.length === 0 ? (
            <p>Aucune carte ne correspond à ces filtres.</p>
          ) : (
            <ul className="gallery__grid" data-zoom={zoom}>
              {visible.map((card) =>
                picking ? (
                  <RepresentativeItem
                    key={card.id}
                    card={card}
                    chosen={representatives.includes(backdropKey(card))}
                    onToggle={() => {
                      toggleRepresentative(setCode, backdropKey(card));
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
 * L'image d'une tuile : la petite de Scryfall (146 pixels de large) pour les crans de zoom
 * serrés, la normale dès que les cartes grandissent, pour rester nette. Une extension gardée
 * hors ligne garde les deux.
 */
function useGalleryImage(images: ReturnType<typeof frontImages>): string | undefined {
  const zoom = useCardZoom();
  return zoom >= 2 ? images?.normal : images?.small;
}

/** Une tuile en mode « choisir les représentatives » : un toucher la choisit ou la retire. */
function RepresentativeItem(props: { card: Card; chosen: boolean; onToggle: () => void }) {
  const images = frontImages(props.card);
  const src = useGalleryImage(images);
  const name = displayName(props.card);
  return (
    <li className="gallery__item">
      <button
        type="button"
        className={`gallery__link gallery__add${props.chosen ? ' gallery__choisie' : ''}`}
        aria-pressed={props.chosen}
        aria-label={`Représentative : ${name}`}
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
