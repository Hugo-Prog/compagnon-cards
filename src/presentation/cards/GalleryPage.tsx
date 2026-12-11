import { Link, useParams } from 'react-router';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import { formatShortDate } from '../format';
import { useServices } from '../app/services';
import { KeepOffline } from '../offline/KeepOffline';
import { GalleryFilters } from './GalleryFilters';
import { useSetCards } from './use-set-cards';

/** Adresse de la fiche d'une carte. */
export function cardPath(card: Pick<Card, 'set' | 'collectorNumber'>): string {
  return `/extensions/${card.set}/cartes/${encodeURIComponent(card.collectorNumber)}`;
}

/** Écran « Galerie » : toutes les cartes d'une extension, filtrables. */
export function GalleryPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { cardsStore } = useServices();
  const { entry, filters, visible, setInfo } = useSetCards(setCode);
  const title = setInfo?.name ?? setCode.toUpperCase();

  return (
    <section className="gallery" aria-labelledby="titre-galerie">
      <p>
        <Link to="/">← Extensions</Link>
      </p>
      <h2 id="titre-galerie">{title}</h2>

      {(!entry || entry.status === 'loading') && <p role="status">Chargement des cartes…</p>}

      {entry?.status === 'error' && (
        <div role="alert" className="notice notice--error">
          <p>{entry.errorMessage}</p>
          <button
            type="button"
            onClick={() => {
              cardsStore.setState((s) => ({ bySet: { ...s.bySet, [setCode]: undefined } }));
              void cardsStore.getState().load(setCode);
            }}
          >
            Réessayer
          </button>
        </div>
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
                <GalleryItem key={card.id} card={card} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function GalleryItem({ card }: { card: Card }) {
  const images = frontImages(card);
  const name = displayName(card);
  return (
    <li className="gallery__item">
      <Link to={cardPath(card)} className="gallery__link">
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
      </Link>
    </li>
  );
}
