import { useCallback, useMemo, useState } from 'react';
import { CardsLoadError } from './CardsLoadError';
import { Link, useParams, useSearchParams } from 'react-router';
import { displayName, frontImages, type Card, type CardImages } from '../../domain/cards/card';
import {
  backdropKey,
  cardCopyright,
  isUniversesBeyondSet,
  mergeCopyrights,
} from '../../domain/game/card-backdrop';
import { formatShortDate } from '../format';
import { useCollectionStore, useServices } from '../app/services';
import { quantityOf, type Pool } from '../../domain/collection/pool';
import { GalleryFilters } from './GalleryFilters';
import { useGalleryCards } from './use-set-cards';
import { setAllVersions } from './all-versions';
import { cardPath, poolPath } from '../app/paths';
import { useExtensionContext } from './ExtensionLayout';
import { loadFavorites, toggleFavoriteCard, useSetFavorites } from '../backdrop/backdrop-favorites';
import { CardZoom } from './CardZoom';
import { loadBannerPrefs, updateBannerPrefs } from '../banner/banner-prefs';
import {
  IllustrationTile,
  IllustrationsFooter,
  illustrationOf,
} from '../backdrop/IllustrationTile';
import { ImageQueueProvider } from '../backdrop/ImageQueueProvider';
import { measureGallery, useCardZoom } from './card-zoom';
import { currentGalleryScreen, galleryImageCandidates, galleryImageSize } from './gallery-image';

/**
 * Onglet « Galerie » d'une extension : ses cartes, filtrables, une seule impression par version
 * (voir `useGalleryCards`). Deux modes changent ce que fait un toucher sur une carte : l'ajout à
 * un lot, et le choix des cartes représentatives. Pour choisir un fond (étoiler ses favorites,
 * choisir la carte du bandeau), la grille ne montre que les illustrations, avec leur artiste et
 * leur copyright.
 */
export function GalleryPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { cardsStore, collectionStore } = useServices();
  const { searchOpen, searchField, closeSearch, picking, setPicking } = useExtensionContext();
  const representatives = useSetFavorites(setCode);
  const zoom = useCardZoom();
  // La carte déjà choisie pour le bandeau : un liseré l'entoure quand on en choisit une autre.
  // Relue à chaque ouverture du mode : elle a pu changer depuis la dernière fois.
  const chosenCard = useMemo(
    () => (picking === 'chosen' ? (loadBannerPrefs()[setCode]?.card ?? null) : null),
    [picking, setCode],
  );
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
  // Les favorites déjà étoilées à l'ouverture du mode. Relues à ce moment-là, et non suivies :
  // une tuile ne disparaît pas sous le doigt quand on retire son étoile.
  const starredAtOpening = useMemo(
    () => (picking === 'favorites' ? (loadFavorites()[setCode] ?? []) : []),
    [picking, setCode],
  );
  // Ce que le mode en cours montre sur une tuile reste à l'écran, même pour une version masquée
  // par défaut : la quantité déjà dans le lot qu'on remplit, l'étoile d'une favorite, le liseré
  // de la carte du bandeau.
  const pinned = useCallback(
    (card: Card) => {
      if (addingTo && quantityOf(addingTo.cards, card.id) > 0) return true;
      const key = backdropKey(card);
      return starredAtOpening.includes(key) || chosenCard === key;
    },
    [addingTo, starredAtOpening, chosenCard],
  );
  const { entry, filters, shown, total, hiddenCount, allVersions, setInfo } = useGalleryCards(
    setCode,
    pinned,
  );
  const illustrations = picking !== null;
  const setName = setInfo?.name ?? setCode.toUpperCase();
  // Le copyright des illustrations seules affichées (les cartes entières portent le leur).
  const allCards = entry?.status === 'ready' ? entry.cards : undefined;
  const copyright = useMemo(() => {
    if (!illustrations || !allCards) return undefined;
    const set = { code: setCode, name: setName };
    const universesBeyond = isUniversesBeyondSet(allCards, set);
    const illustrated = shown.filter((c) => illustrationOf(c) !== undefined);
    return illustrated.length > 0
      ? mergeCopyrights(illustrated.map((c) => cardCopyright(c, set, universesBeyond)))
      : undefined;
  }, [illustrations, allCards, shown, setCode, setName]);

  // Dernière carte ajoutée en mode ajout, pour l'annoncer et pouvoir l'annuler.
  const [lastAdded, setLastAdded] = useState<Card | null>(null);
  const add = (card: Card) => {
    if (!addingTo) return;
    void collectionStore.getState().add(addingTo.id, card.id);
    setLastAdded(card);
  };

  return (
    // La largeur de la galerie est mesurée : le zoom ne propose que les crans qui changent
    // le nombre de cartes par rangée.
    <div className="gallery" ref={measureGallery}>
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
              versions={{ hidden: hiddenCount, all: allVersions, onChange: setAllVersions }}
              fieldRef={searchField}
              onClose={closeSearch}
            />
          )}
          <div className="gallery__barre-compte">
            {/* Le compteur compte ce qui est affichable : sans les versions masquées. */}
            <p className="gallery__count" aria-live="polite">
              {shown.length} carte{shown.length > 1 ? 's' : ''} sur {total}
            </p>
            {/* Le zoom règle la taille des cartes entières, pas celle des illustrations. */}
            {!illustrations && <CardZoom />}
          </div>
          {shown.length === 0 ? (
            <p>Aucune carte ne correspond à ces filtres.</p>
          ) : illustrations ? (
            <>
              {/* Une file pour toute la grille : 6 images à la fois, dans l'ordre de l'écran. */}
              <ImageQueueProvider>
                <ul className="illustrations" aria-label={`Illustrations de ${setName}`}>
                  {shown.map((card) => {
                    const key = backdropKey(card);
                    const name = displayName(card);
                    return picking === 'favorites' ? (
                      <IllustrationTile
                        key={card.id}
                        card={card}
                        label={`Favorite : ${name}`}
                        pressed={representatives.includes(key)}
                        star
                        onClick={() => {
                          toggleFavoriteCard(setCode, key);
                        }}
                      />
                    ) : (
                      <IllustrationTile
                        key={card.id}
                        card={card}
                        label={`Mettre dans le bandeau : ${name}`}
                        current={chosenCard === key}
                        onClick={() => {
                          // Un choix fixe : cette carte, toujours, puis retour à la galerie.
                          updateBannerPrefs(setCode, { source: 'chosen', card: key });
                          setPicking(null);
                        }}
                      />
                    );
                  })}
                </ul>
              </ImageQueueProvider>
              {copyright !== undefined && <IllustrationsFooter copyright={copyright} />}
            </>
          ) : (
            <ul className="gallery__grid" data-zoom={zoom}>
              {shown.map((card) => (
                <GalleryItem key={card.id} card={card} addingTo={addingTo} onAdd={add} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * L'image d'une tuile, à la taille que demande le cran du zoom : la petite de Scryfall (146
 * pixels de large) aux crans serrés, la normale dès que les cartes grandissent, la grande aux
 * plus grands crans et sur les écrans denses, pour rester nette. L'image est affichée telle
 * quelle, sans retouche.
 *
 * Hors ligne, la taille demandée n'est pas toujours en cache : une extension gardée hors ligne
 * garde la petite et la normale, une galerie parcourue en grand n'a que la grande. À chaque
 * échec, la taille suivante prend sa place (grande ↔ normale, puis petite) ; les adresses déjà
 * échouées ne sont pas redemandées.
 */
function GalleryImage({ images, name }: { images: CardImages; name: string }) {
  const zoom = useCardZoom();
  const candidates = galleryImageCandidates(images, galleryImageSize(zoom, currentGalleryScreen()));
  const [failed, setFailed] = useState<readonly string[]>([]);
  // Toutes ont échoué : la dernière reste (son texte de remplacement donne le nom de la carte).
  const src = candidates.find((url) => !failed.includes(url)) ?? candidates.at(-1);
  return (
    <img
      src={src}
      alt={name}
      width={146}
      height={204}
      loading="lazy"
      onError={() => {
        if (src !== undefined && !failed.includes(src)) setFailed([...failed, src]);
      }}
    />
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
        <GalleryImage images={images} name={name} />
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
