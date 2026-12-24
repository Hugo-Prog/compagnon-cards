import { useCallback, useMemo, useRef, useState } from 'react';
import { CardsLoadError } from './CardsLoadError';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { frontImages, type Card } from '../../domain/cards/card';
import { cardTitle } from '../../domain/cards/card-faces';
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
import { GalleryImage } from './GalleryImage';
import { FineBar } from '../loading/LoadingBar';
import { LoadingWindow } from '../loading/LoadingWindow';
import { StopNotice } from '../loading/StopNotice';
import { useSetLoading } from '../loading/use-set-loading';
import { tileKeys } from './tile-keys';
import { KeepInPlace } from './KeepInPlace';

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
  // Cette page dans l'historique du navigateur : la même quand on y revient par « retour ».
  const place = useLocation().key;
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
  // Le premier chargement, au fil des pages : la barre fine, la fenêtre au centre, l'arrêt.
  const loading = useSetLoading(setCode, entry);
  // Les cartes s'affichent dès la première page reçue, sans attendre la liste complète.
  const showCards = entry !== undefined && (entry.status === 'ready' || loading.hasCards);
  const barLabel = `Chargement des cartes de ${setName}`;
  // Le copyright des illustrations seules affichées (les cartes entières portent le leur) : dès
  // que des illustrations se montrent, même sur une liste encore partielle.
  const allCards = showCards ? entry.cards : undefined;
  const copyright = useMemo(() => {
    if (!illustrations || !allCards) return undefined;
    const set = { code: setCode, name: setName };
    const universesBeyond = isUniversesBeyondSet(allCards, set);
    const illustrated = shown.filter((c) => illustrationOf(c) !== undefined);
    return illustrated.length > 0
      ? mergeCopyrights(illustrated.map((c) => cardCopyright(c, set, universesBeyond)))
      : undefined;
  }, [illustrations, allCards, shown, setCode, setName]);

  // Une clé par tuile, la même quand la carte française prend la place de sa jumelle anglaise.
  const keys = useMemo(() => tileKeys(shown), [shown]);
  // La place du compte définitif (« 409 cartes sur 409 »), gardée pendant le chargement : les
  // chiffres les plus larges, autant qu'en a le plus grand nombre connu.
  const widest = '8'.repeat(String(Math.max(total, loading.most, 10)).length);
  const countSizer = `${widest} cartes sur ${widest}`;
  // La galerie, mesurée (voir plus bas) et gardée pour `KeepInPlace`.
  const root = useRef<HTMLDivElement | null>(null);
  const attach = useCallback((node: HTMLDivElement | null) => {
    root.current = node;
    const stop = measureGallery(node);
    return () => {
      root.current = null;
      stop?.();
    };
  }, []);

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
    <div className={`gallery${loading.window ? ' gallery--fenetre' : ''}`} ref={attach}>
      {/* Tant que la liste se remplit, et quand elle prend son ordre définitif, même pendant qu'on
          lit une fiche : la carte qu'on regarde reste sous le doigt. */}
      <KeepInPlace root={root} place={place} active={showCards && entry.status !== 'ready'} />
      {/* La fenêtre d'abord : elle se tient au plus près des onglets, par-dessus la place
          (vide tant qu'elle est ouverte) de la barre fine. */}
      {loading.window && (
        <LoadingWindow
          title={`Chargement de ${setName}`}
          label={barLabel}
          view={loading.view}
          closable={loading.closable}
          onClose={loading.closeWindow}
        />
      )}
      {loading.bar !== 'none' && (
        <FineBar
          bar={loading.bar}
          view={loading.view}
          label={barLabel}
          masked={loading.window}
          hasCards={loading.hasCards}
          most={loading.most}
        />
      )}
      {/* Le clic « en dehors » sur les cartes : un voile transparent le reçoit, pour qu'il
          ferme la fenêtre sans ouvrir la carte touchée. Rien n'est assombri : les cartes se
          voient derrière la fenêtre, telles quelles. */}
      {loading.window && loading.closable && (
        <button
          type="button"
          className="chargement-fenetre__voile voile-plein"
          aria-label="Fermer la fenêtre de chargement"
          tabIndex={-1}
          onClick={loading.closeWindow}
        />
      )}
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
              Ajoutée : {cardTitle(lastAdded)}.{' '}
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

      {entry?.status === 'error' &&
        (loading.stoppedAt === null ? (
          <CardsLoadError setCode={setCode} message={entry.errorMessage ?? ''} />
        ) : (
          <StopNotice
            setCode={setCode}
            stage={loading.stoppedAt}
            message={entry.errorMessage ?? ''}
            shown={total}
          />
        ))}

      {showCards && (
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
              note={
                // Tant que le chargement n'est pas fini, une recherche peut manquer une carte :
                // elle le dit. Étape 1 : des cartes ne sont pas arrivées. Étape 2 : elles sont
                // toutes là, mais certaines portent encore leur nom anglais.
                !loading.partial
                  ? undefined
                  : loading.step === 1
                    ? `Recherche parmi les ${String(total)} cartes déjà reçues.${
                        loading.stoppedAt === null ? ' Les suivantes s’ajoutent toutes seules.' : ''
                      }`
                    : 'Certaines cartes sont encore en anglais : leur nom français arrive.'
              }
            />
          )}
          <div className="gallery__barre-compte">
            {/* Le compteur compte ce qui est affichable : sans les versions masquées. Pendant
                le chargement, il n'annonce pas chaque page : la barre a déjà dit que les
                premières cartes sont là. */}
            {loading.partial ? (
              <p className="gallery__count gallery__count--partiel" data-gabarit={countSizer}>
                <span className="gallery__pour-l-instant">Pour l’instant</span>
                <span>
                  {shown.length === total
                    ? `${String(total)} carte${total > 1 ? 's' : ''}`
                    : `${String(shown.length)} carte${shown.length > 1 ? 's' : ''} sur ${String(total)}`}
                </span>
              </p>
            ) : (
              <p className="gallery__count" aria-live="polite">
                {shown.length} carte{shown.length > 1 ? 's' : ''} sur {total}
              </p>
            )}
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
                  {shown.map((card, index) => {
                    const key = backdropKey(card);
                    const name = cardTitle(card);
                    return picking === 'favorites' ? (
                      <IllustrationTile
                        key={keys[index]}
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
                        key={keys[index]}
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
              {shown.map((card, index) => (
                <GalleryItem
                  key={keys[index]}
                  anchor={keys[index]}
                  card={card}
                  addingTo={addingTo}
                  onAdd={add}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function GalleryItem({
  card,
  anchor,
  addingTo,
  onAdd,
}: {
  card: Card;
  /** La clé de la tuile : le repère de `KeepInPlace`. */
  anchor: string | undefined;
  addingTo: Pool | undefined;
  onAdd: (card: Card) => void;
}) {
  const setCode = (useParams().code ?? card.set).toLowerCase();
  const images = frontImages(card);
  // Le nom d'une carte d'art une seule fois (et non « Nom // Nom »), comme dans sa fiche.
  const name = cardTitle(card);
  const content = (
    <>
      {images ? (
        <GalleryImage images={images} alt={name} />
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
      <li className="gallery__item" data-ancre={anchor}>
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
    <li className="gallery__item" data-ancre={anchor}>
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
