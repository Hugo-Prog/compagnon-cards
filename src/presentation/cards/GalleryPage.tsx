import { useState } from 'react';
import { CardsLoadError } from './CardsLoadError';
import { Link, useParams, useSearchParams } from 'react-router';
import { collectorLabel, displayName, frontImages, type Card } from '../../domain/cards/card';
import { formatShortDate } from '../format';
import { useCollectionStore, useServices } from '../app/services';
import { collectionOfSet } from '../collection/collection-store';
import { myCardsPath, poolPath } from '../collection/MyCardsPage';
import { poolSize, quantityOf, type Pool } from '../../domain/collection/pool';
import { KeepOffline } from '../offline/KeepOffline';
import { GalleryFilters } from './GalleryFilters';
import { useSetCards } from './use-set-cards';

/** Adresse de la fiche d'une carte. */
/**
 * Adresse de la fiche d'une carte, vue depuis une extension (la sienne par défaut).
 * Une carte bonus garde l'extension principale : « …/spm/cartes/MAR%2012 ».
 */
export function cardPath(card: Pick<Card, 'set' | 'collectorNumber'>, setCode = card.set): string {
  return `/extensions/${setCode}/cartes/${encodeURIComponent(collectorLabel(card, setCode))}`;
}

/** Écran « Galerie » : toutes les cartes d'une extension, filtrables. */
export function GalleryPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { cardsStore, collectionStore } = useServices();
  const { entry, filters, visible, setInfo } = useSetCards(setCode);
  const title = setInfo?.name ?? setCode.toUpperCase();
  const owned = useCollectionStore((s) => poolSize(collectionOfSet(s, setCode)));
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
    <section className="gallery" aria-labelledby="titre-galerie">
      <p>
        <Link to="/">← Extensions</Link>
      </p>
      <h2 id="titre-galerie">{title}</h2>
      <p>
        <Link to={myCardsPath(setCode)} className="gallery__my-cards">
          Mes cartes{owned > 0 ? ` (${String(owned)})` : ''}
        </Link>
      </p>
      {addingTo && (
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
          <KeepOffline setCode={setCode} cards={entry.cards} />
          <GalleryFilters
            filters={filters}
            onChange={(patch) => {
              cardsStore.getState().setFilters(setCode, patch);
            }}
            onReset={() => {
              cardsStore.getState().resetFilters(setCode);
            }}
          />
          <p className="gallery__count" aria-live="polite">
            {visible.length} carte{visible.length > 1 ? 's' : ''} sur {entry.cards.length}
          </p>
          {visible.length === 0 ? (
            <p>Aucune carte ne correspond à ces filtres.</p>
          ) : (
            <ul className="gallery__grid">
              {visible.map((card) => (
                <GalleryItem key={card.id} card={card} addingTo={addingTo} onAdd={add} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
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
  const name = displayName(card);
  const content = (
    <>
      {images ? (
        // Image de la carte servie par Scryfall, affichée sans retouche.
        <img src={images.small} alt={name} width={146} height={204} loading="lazy" />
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
