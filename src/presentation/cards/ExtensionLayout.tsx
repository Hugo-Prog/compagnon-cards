import { useState, type RefObject } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';
import { poolSize } from '../../domain/collection/pool';
import { unavailableSet } from '../../domain/sets/unavailable-sets';
import { decksPath, myCardsPath } from '../app/paths';
import { useCollectionStore } from '../app/services';
import { useBackTo } from '../app/use-back-to';
import { useSearchToggle } from '../app/use-search-toggle';
import { SetBanner } from '../banner/SetBanner';
import { collectionOfSet } from '../collection/collection-store';
import { OfflineButton, OfflineDialog } from '../offline/OfflineDialog';
import { unavailableSetMessage } from './cards-store';
import { UnavailableSetNotice } from './CardsLoadError';
import { useOpeningGallery, useSetCards } from './use-set-cards';

export type PickingMode = 'favorites' | 'chosen' | null;

/** Ce que le cadre d'une extension partage avec ses onglets. */
export interface ExtensionContext {
  /** La recherche de la galerie, dépliée par la loupe du bandeau. */
  searchOpen: boolean;
  /** À poser sur le champ de recherche de la galerie : la loupe y met le focus en l'ouvrant. */
  searchField: RefObject<HTMLInputElement | null>;
  /** Replie la recherche, si rien ne la retient, et rend le focus à la loupe. */
  closeSearch: () => void;
  /**
   * Ce que fait un toucher sur une carte de la galerie, ouverte depuis le menu du bandeau :
   * l'étoiler (« favorites »), la choisir pour le bandeau (« chosen »), ou rien de spécial.
   */
  picking: PickingMode;
  setPicking: (picking: PickingMode) => void;
}

/** Le contexte du cadre, pour un onglet (Galerie, Mes cartes, Decks). */
export function useExtensionContext(): ExtensionContext {
  return useOutletContext<ExtensionContext>();
}

/**
 * L'écran d'une extension, à tous ses onglets. Une extension que l'appli ne propose pas (une
 * adresse tapée à la main, un ancien lien) n'a ni bandeau ni onglets : son nom, la raison, et
 * un lien vers les extensions. Rien n'est chargé pour elle.
 */
export function ExtensionLayout() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const unavailable = unavailableSet(setCode);
  if (unavailable) {
    return (
      <section aria-labelledby="titre-extension-indisponible">
        <h2 id="titre-extension-indisponible">{unavailable.name}</h2>
        <UnavailableSetNotice message={unavailableSetMessage(setCode)} />
      </section>
    );
  }
  return <AvailableExtensionLayout setCode={setCode} />;
}

/**
 * Le cadre commun des onglets d'une extension : le bandeau (illustration, titre, boutons) et les
 * onglets Galerie, Mes cartes et Decks restent en place ; seul le contenu dessous change. Le fond
 * et les couleurs de l'extension ne bougent donc pas d'un onglet à l'autre.
 */
function AvailableExtensionLayout({ setCode }: { setCode: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { entry, setInfo, filters } = useSetCards(setCode);
  const title = setInfo?.name ?? setCode.toUpperCase();
  const cards = entry?.status === 'ready' ? entry.cards : undefined;
  // La page que l'aperçu de « Cadrer mon image » reproduit : la galerie telle qu'elle s'ouvre.
  const galleryCards = useOpeningGallery(setCode, cards);
  const owned = useCollectionStore((s) => poolSize(collectionOfSet(s, setCode)));
  const onGallery = /^\/extensions\/[^/]+\/?$/.test(pathname);
  // « Mes cartes » reste l'onglet actif dans un lot et sur les decks proposés, qu'on ouvre
  // depuis ses lots.
  const onMyCards = /\/(mes-cartes(\/[^/]+)?|decks\/propositions)\/?$/.test(pathname);
  const onPool = /\/mes-cartes\/[^/]+\/?$/.test(pathname);
  // Dans un lot, le retour en haut ramène à Mes cartes (toute la collection si l'on en vient).
  const poolBack = useBackTo({ depuis: myCardsPath(setCode), retour: 'Mes cartes' });

  // La recherche (et ses filtres) reste ouverte tant qu'une recherche ou un filtre est en cours.
  const filtering =
    filters.query.trim() !== '' ||
    filters.colors.length +
      filters.rarities.length +
      filters.types.length +
      filters.manaValues.length >
      0;
  const {
    open: searchOpen,
    button: searchButton,
    field: searchField,
    toggle: toggleSearch,
    close: closeSearch,
  } = useSearchToggle(filtering, filtering);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [picking, setPicking] = useState<PickingMode>(null);

  const context: ExtensionContext = {
    searchOpen,
    searchField,
    closeSearch,
    picking,
    setPicking,
  };

  return (
    <section className="extension" aria-labelledby="titre-galerie">
      <SetBanner
        key={setCode}
        setCode={setCode}
        setInfo={setInfo}
        cards={cards}
        galleryCards={galleryCards}
        title={title}
        titleId="titre-galerie"
        compact={onPool}
        tab={onGallery ? 'galerie' : onMyCards ? 'mes-cartes' : 'decks'}
        back={onPool ? { to: poolBack.depuis, label: poolBack.retour } : undefined}
        onPickRepresentatives={() => {
          // On étoile dans la galerie : elle s'ouvre si l'on était sur un autre onglet.
          setPicking('favorites');
          if (!onGallery) void navigate(`/extensions/${setCode}`);
        }}
        onPickCard={() => {
          setPicking('chosen');
          if (!onGallery) void navigate(`/extensions/${setCode}`);
        }}
        actions={
          <>
            {onGallery && (
              <button
                ref={searchButton}
                type="button"
                className="bandeau__menu"
                aria-label="Recherche et filtres"
                aria-expanded={searchOpen}
                // Inactive tant qu'aucune carte n'est là : le champ n'existe pas encore, et un
                // focus donné après coup n'ouvrirait pas le clavier d'un téléphone. Dès la
                // première page reçue, on peut chercher parmi les cartes déjà là.
                disabled={entry?.status !== 'ready' && (entry?.cards.length ?? 0) === 0}
                // Ouvre la recherche, le focus dans son champ ; la replie, le focus sur la loupe.
                onClick={toggleSearch}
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
            )}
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
        <Link
          to={myCardsPath(setCode)}
          className="gallery__my-cards"
          aria-current={onMyCards ? 'page' : undefined}
        >
          Mes cartes{owned > 0 ? ` (${String(owned)})` : ''}
        </Link>
        <NavLink to={decksPath(setCode)} end>
          Decks
        </NavLink>
      </nav>
      {offlineOpen && entry?.status === 'ready' && (
        <OfflineDialog
          setCode={setCode}
          setName={title}
          cards={entry.cards}
          onClose={() => {
            setOfflineOpen(false);
          }}
        />
      )}
      <Outlet context={context} />
    </section>
  );
}
