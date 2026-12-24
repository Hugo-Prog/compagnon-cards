import { useEffect, useRef, type ReactNode } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { motionAllowed } from './appearance';
import { useMentionLine } from './use-mention-line';
import { useSetName } from './use-set-name';
import { useWideScreen } from './use-wide-screen';
import { useAmbianceFiche } from '../banner/use-fiche-theme';
import { useServices, useSetsStore } from './services';
import { COLLECTION_PATH, TAB_PATHS, tabRootOf, type TabId } from './paths';

/** Mention exigée par la Politique des contenus de fans de Wizards. */
export const FAN_CONTENT_NOTICE =
  'Compagnon Cards est un contenu de fan non officiel autorisé dans le cadre de la Politique des contenus de fans. Ni approuvé, ni promu par Wizards. Certaines parties des matériaux utilisés sont la propriété de Wizards of the Coast. ©Wizards of the Coast LLC.';

/** La même mention en bref, sous le menu de gauche (grand écran). */
export const FAN_CONTENT_SHORT = 'Contenu de fan non officiel. Ni approuvé ni promu par Wizards.';

/** Les onglets d'une extension, sous son bandeau : galerie, mes cartes, decks (gardés, proposés). */
const EXTENSION_TABS = /^\/extensions\/[^/]+(\/(mes-cartes|decks|decks\/propositions))?\/?$/;

/**
 * Rubrique du menu correspondant à l'adresse courante. La liste des extensions est toujours la
 * rubrique « Extensions », même ouverte depuis Mes cartes ou Decks pour y choisir une extension
 * (`/?pour=cartes`) : son en-tête dit « Extensions » (maquette v20, planche « B · Depuis Decks »).
 */
export function sectionOf(pathname: string): TabId {
  if (pathname.startsWith('/reglages')) return 'reglages';
  if (pathname.startsWith(COLLECTION_PATH)) return 'cartes';
  if (pathname.startsWith('/guides')) return 'guides';
  if (pathname.startsWith('/decks')) return 'decks';
  // Les onglets d'une extension (Galerie, Mes cartes, Decks) font partie de l'extension.
  if (EXTENSION_TABS.test(pathname)) return 'extensions';
  if (/^\/extensions\/[^/]+\/mes-cartes/.test(pathname)) return 'cartes';
  if (/^\/extensions\/[^/]+\/decks/.test(pathname)) return 'decks';
  return 'extensions';
}

/** Code de l'extension dans l'adresse (`/extensions/fdn/…`), en minuscules. */
export function setCodeOf(pathname: string): string | undefined {
  return /^\/extensions\/([^/]+)/.exec(pathname)?.[1]?.toLowerCase();
}

/** Icônes du menu : traits simples, dessinés ici. */
const ICONS: Record<TabId, ReactNode> = {
  extensions: <path d="M3 5h14M3 10h14M3 15h9" />,
  cartes: (
    <>
      <path d="M5 2h8l2 2v14H5z" />
      <path d="M8 7h5M8 11h5" />
    </>
  ),
  decks: (
    <>
      <path d="M4 6h10v12H4z" />
      <path d="M7 3h10v12" />
    </>
  ),
  guides: (
    <>
      <path d="M4 3h9l3 3v11H4z" />
      <path d="M7 9h6M7 13h4" />
    </>
  ),
  reglages: (
    <>
      <circle cx="10" cy="10" r="3" />
      <path d="M10 1v3M10 16v3M1 10h3M16 10h3M3.6 3.6l2.1 2.1M14.3 14.3l2.1 2.1M3.6 16.4l2.1-2.1M14.3 5.7l2.1-2.1" />
    </>
  ),
};

/** Menu principal : barre d'onglets en bas sur téléphone, colonne à gauche sur grand écran. */
export function MainNav({ pathname }: { pathname: string }) {
  const current = sectionOf(pathname);
  const items: { id: TabId; label: string }[] = [
    { id: 'extensions', label: 'Extensions' },
    // « Mes cartes » montre toute la collection, rangée par extension.
    { id: 'cartes', label: 'Mes cartes' },
    // « Decks » montre tous les decks gardés, rangés par extension.
    { id: 'decks', label: 'Decks' },
    { id: 'guides', label: 'Guides' },
    { id: 'reglages', label: 'Réglages' },
  ];
  return (
    <nav aria-label="Menu principal" className="main-nav">
      {/* Liens directement dans le menu, sans liste : les écrans gardent leurs listes à eux. */}
      <div className="main-nav__list">
        {items.map((item) => (
          <Link
            key={item.id}
            to={TAB_PATHS[item.id]}
            className="main-nav__link"
            aria-current={item.id === current ? 'page' : undefined}
          >
            <svg
              className="main-nav__icon"
              viewBox="0 0 20 20"
              width="22"
              height="22"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {ICONS[item.id]}
            </svg>
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Nom de l'extension de l'écran courant, pour le rappeler dans l'en-tête. */
function CurrentSetName({ pathname }: { pathname: string }) {
  const code = setCodeOf(pathname);
  const name = useSetsStore((s) => s.sets.find((set) => set.code === code)?.name);
  return name ? <p className="layout__set">{name}</p> : null;
}

/** Mise en page commune : en-tête et menu, écran courant, pied de page avec les mentions. */
export function Layout() {
  const { symbolsStore, offlineStore, collectionStore, decksStore } = useServices();
  const { pathname } = useLocation();
  // Le nom de l'extension ouverte, pour l'en-tête (la liste se charge au besoin).
  useSetName(setCodeOf(pathname));
  // Le style d'une extension sur toute l'appli, si le réglage « Ambiance » le veut.
  useAmbianceFiche();

  // Icônes de mana, extensions gardées hors ligne, lots de cartes et decks gardés servent sur
  // plusieurs écrans : on les charge une fois.
  useEffect(() => {
    void symbolsStore.getState().load();
    void offlineStore.getState().refresh();
    void collectionStore.getState().load();
    void decksStore.getState().load();
  }, [symbolsStore, offlineStore, collectionStore, decksStore]);

  // Changement d'écran : l'écran apparaît en fondu. Opacité seule : une transformation ferait
  // de <main> le repère des panneaux en position fixe (fiche d'une carte) pendant l'animation.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = main.current;
    if (!el || typeof el.animate !== 'function' || !motionAllowed()) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }, [pathname]);

  // Les cinq onglets portent le même en-tête (`TabHeader`), dont le titre est celui de la page :
  // le nom de l'appli n'y est plus un titre. Sur téléphone, il tient avec la mention « contenu
  // de fan non officiel » sur une petite ligne, collée en haut quand l'écran défile.
  const tab = tabRootOf(pathname);
  // La galerie d'une extension a son propre bandeau (titre, symbole) : sur téléphone, l'en-tête
  // de l'appli y serait redondant.
  const ownHeader =
    tab !== undefined ||
    EXTENSION_TABS.test(pathname) ||
    /^\/extensions\/[^/]+\/mes-cartes\/[^/]+\/?$/.test(pathname);
  const AppName = tab === undefined ? 'h1' : 'p';
  // Le nom n'y est qu'un texte : trop bas pour une cible de toucher (44 px), et le menu du bas
  // mène déjà aux extensions. Sur ordinateur, c'est un lien, en haut de la colonne de gauche.
  const wide = useWideScreen();
  const smallLine = tab !== undefined && !wide;
  const { layout, line } = useMentionLine(smallLine);

  return (
    <div
      ref={layout}
      className={`layout${ownHeader ? ' layout--bandeau' : ''}${tab === undefined ? '' : ' layout--onglet'}`}
    >
      <header ref={line} className="layout__side">
        <div className="layout__brand">
          <svg
            className="layout__logo"
            viewBox="0 0 36 36"
            width="36"
            height="36"
            aria-hidden="true"
          >
            <rect x="6" y="4" width="18" height="25" rx="3" fill="none" strokeWidth="2" />
            <rect x="12" y="8" width="18" height="25" rx="3" strokeWidth="2" />
          </svg>
          <div>
            <AppName className="layout__nom">
              {smallLine ? (
                <span className="layout__home">Compagnon Cards</span>
              ) : (
                <Link to="/" className="layout__home">
                  Compagnon Cards
                </Link>
              )}
              {tab !== undefined && (
                <span className="layout__mention"> · contenu de fan non officiel</span>
              )}
            </AppName>
            <p className="layout__tagline">Apprendre et s'entraîner au format limité</p>
          </div>
        </div>
        <CurrentSetName pathname={pathname} />
        <MainNav pathname={pathname} />
        {/* Grand écran : la mention reste sous le menu, sur tous les écrans. */}
        <p className="layout__fan">{FAN_CONTENT_SHORT}</p>
      </header>
      <div className="layout__content">
        <main ref={main} className="layout__main">
          <Outlet />
        </main>
        <footer className="layout__footer">
          <p>{FAN_CONTENT_NOTICE}</p>
          <p>
            Données et images des cartes : Scryfall. Cette appli n'est ni produite ni soutenue par
            Scryfall. Les images restent la propriété de leurs auteurs et de Wizards of the Coast.
          </p>
        </footer>
      </div>
      <ScrollRestoration />
    </div>
  );
}
