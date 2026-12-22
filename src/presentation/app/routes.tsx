import type { RouteObject } from 'react-router';
import { SetsPage } from '../sets/SetsPage';
import { Layout } from './Layout';
import { lazyPage } from './lazy-page';
import { NotFoundPage } from './NotFoundPage';
import { COLLECTION_PATH, LIFE_COUNTER_PATH } from './paths';
import { RouteError } from './RouteError';
import { RouteLoading } from './RouteLoading';

/*
 * Chaque écran, sauf l'accueil, est chargé seulement quand on l'ouvre : l'appli démarre plus
 * vite. Tous les morceaux restent gardés par la PWA pour le hors ligne.
 */
const page = {
  card: lazyPage(() => import('../cards/CardPage').then((m) => m.CardPage)),
  gallery: lazyPage(() => import('../cards/GalleryPage').then((m) => m.GalleryPage)),
  collection: lazyPage(() => import('../collection/CollectionPage').then((m) => m.CollectionPage)),
  myCards: lazyPage(() => import('../collection/MyCardsPage').then((m) => m.MyCardsPage)),
  pool: lazyPage(() => import('../collection/PoolPage').then((m) => m.PoolPage)),
  extension: lazyPage(() => import('../cards/ExtensionLayout').then((m) => m.ExtensionLayout)),
  decks: lazyPage(() => import('../decks/DecksPage').then((m) => m.KeptDecksPage)),
  proposals: lazyPage(() => import('../decks/DecksPage').then((m) => m.ProposalsPage)),
  allDecks: lazyPage(() => import('../decks/AllDecksPage').then((m) => m.AllDecksPage)),
  proposal: lazyPage(() => import('../decks/DeckPages').then((m) => m.ProposalPage)),
  savedDeck: lazyPage(() => import('../decks/DeckPages').then((m) => m.SavedDeckPage)),
  gather: lazyPage(() => import('../decks/GatherDeckPage').then((m) => m.GatherDeckPage)),
  lifeCounter: lazyPage(() => import('../game/LifeCounterPage').then((m) => m.LifeCounterPage)),
  guides: lazyPage(() => import('../guides/GuidesPage').then((m) => m.GuidesPage)),
  buildGuide: lazyPage(() => import('../guides/BuildGuidePage').then((m) => m.BuildGuidePage)),
  turnGuide: lazyPage(() => import('../guides/TurnGuidePage').then((m) => m.TurnGuidePage)),
  lexicon: lazyPage(() => import('../guides/LexiconPage').then((m) => m.LexiconPage)),
  settings: lazyPage(() => import('../offline/SettingsPage').then((m) => m.SettingsPage)),
  sealed: lazyPage(() => import('../boosters/SealedOpeningPage').then((m) => m.SealedOpeningPage)),
};

/*
 * À l'ouverture de l'appli sur un écran chargé à la demande, le routeur montre l'élément
 * d'attente (`hydrateFallbackElement`) de la route la plus proche qui en a un, le temps que le
 * code de l'écran arrive. Sans lui, la page reste vide et le routeur le signale dans la console.
 */
const fullScreenLoading = <RouteLoading fullScreen />;

/** Écrans de l'appli et leurs adresses (après le « # » en ligne). */
export const routes: RouteObject[] = [
  // Partie en cours : plein écran, sans menu, téléphone posé à plat entre les joueurs.
  {
    path: LIFE_COUNTER_PATH.slice(1),
    lazy: page.lifeCounter,
    errorElement: <RouteError />,
    hydrateFallbackElement: fullScreenLoading,
  },
  // Ouverture d'un scellé simulé : plein écran, sans menu ni cadre de l'extension ; un bouton
  // ramène au lot.
  {
    path: 'extensions/:code/scelle/:poolId',
    lazy: page.sealed,
    errorElement: <RouteError />,
    hydrateFallbackElement: fullScreenLoading,
  },
  {
    element: <Layout />,
    children: [
      {
        // Un écran qui ne s'ouvre pas laisse le menu et la mention de contenu de fan en place.
        errorElement: <RouteError />,
        // Un écran dont le code arrive : le menu est déjà là, « Chargement… » à sa place.
        hydrateFallbackElement: <RouteLoading />,
        children: [
          { index: true, element: <SetsPage /> },
          { path: COLLECTION_PATH.slice(1), lazy: page.collection },
          {
            // Les onglets d'une extension : le bandeau et les onglets restent, le contenu change.
            path: 'extensions/:code',
            lazy: page.extension,
            children: [
              { index: true, lazy: page.gallery },
              { path: 'mes-cartes', lazy: page.myCards },
              // Un lot s'ouvre dans le cadre de son extension (bandeau compact, onglets).
              { path: 'mes-cartes/:poolId', lazy: page.pool },
              { path: 'decks', lazy: page.decks },
              { path: 'decks/propositions', lazy: page.proposals },
            ],
          },
          { path: 'extensions/:code/cartes/:number', lazy: page.card },
          { path: 'decks', lazy: page.allDecks },
          { path: 'extensions/:code/decks/proposition/:proposalId', lazy: page.proposal },
          { path: 'extensions/:code/decks/:deckId', lazy: page.savedDeck },
          { path: 'extensions/:code/decks/:deckId/constituer', lazy: page.gather },
          { path: 'guides', lazy: page.guides },
          { path: 'guides/construire', lazy: page.buildGuide },
          { path: 'guides/tour-de-jeu', lazy: page.turnGuide },
          { path: 'guides/capacites', lazy: page.lexicon },
          { path: 'reglages', lazy: page.settings },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
