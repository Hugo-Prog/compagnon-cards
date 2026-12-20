import { useState } from 'react';
import { NavLink } from 'react-router';
import { CardsLoadError } from './CardsLoadError';
import { Link, useParams, useSearchParams } from 'react-router';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import { formatShortDate } from '../format';
import { useCollectionStore, useServices } from '../app/services';
import { collectionOfSet } from '../collection/collection-store';
import { poolSize, quantityOf, type Pool } from '../../domain/collection/pool';
import { OfflineButton, OfflineDialog } from '../offline/OfflineDialog';
import { GalleryFilters } from './GalleryFilters';
import { useSetCards } from './use-set-cards';
import { cardPath, decksPath, myCardsPath, poolPath } from '../app/paths';
import { SetBanner } from '../banner/SetBanner';

/** Adresse de la fiche d'une carte. */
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

  // La recherche (et ses filtres) se déplie depuis la loupe du bandeau ; elle reste ouverte
  // tant qu'une recherche ou un filtre est en cours.
  const filtering =
    filters.query.trim() !== '' ||
    filters.colors.length +
      filters.rarities.length +
      filters.types.length +
      filters.manaValues.length >
      0;
  const [searchOpen, setSearchOpen] = useState(filtering);
  const [offlineOpen, setOfflineOpen] = useState(false);

  // Dernière carte ajoutée en mode ajout, pour l'annoncer et pouvoir l'annuler.
  const [lastAdded, setLastAdded] = useState<Card | null>(null);
  const add = (card: Card) => {
    if (!addingTo) return;
    void collectionStore.getState().add(addingTo.id, card.id);
    setLastAdded(card);
  };

  return (
    <section className="gallery" aria-labelledby="titre-galerie">
      <SetBanner
        key={setCode}
        setCode={setCode}
        setInfo={setInfo}
        cards={entry?.status === 'ready' ? entry.cards : undefined}
        title={title}
        titleId="titre-galerie"
        actions={
          <>
            <button
              type="button"
              className="bandeau__menu"
              aria-label="Recherche et filtres"
              aria-expanded={searchOpen || filtering}
              onClick={() => {
                setSearchOpen((v) => !v);
              }}
            >
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
            <OfflineButton
              setCode={setCode}
              className="bandeau__menu"
              disabled={entry?.status !== 'ready'}
              onOpen={() => {
                setOfflineOpen(true);
              }}
            />
          </>
        }
      />
      <nav className="extension-onglets" aria-label="Sections de l’extension">
        <NavLink to={`/extensions/${setCode}`} end>
          Galerie
        </NavLink>
        <NavLink to={myCardsPath(setCode)} className="gallery__my-cards">
          Mes cartes{owned > 0 ? ` (${String(owned)})` : ''}
        </NavLink>
        <NavLink to={decksPath(setCode)}>Decks</NavLink>
      </nav>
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
          {offlineOpen && (
            <OfflineDialog
              setCode={setCode}
              setName={title}
              cards={entry.cards}
              onClose={() => {
                setOfflineOpen(false);
              }}
            />
          )}
          {(searchOpen || filtering) && (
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
