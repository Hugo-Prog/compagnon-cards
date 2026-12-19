import type { RouteObject } from 'react-router';
import { CardPage } from '../cards/CardPage';
import { GalleryPage } from '../cards/GalleryPage';
import { COLLECTION_PATH, CollectionPage } from '../collection/CollectionPage';
import { MyCardsPage } from '../collection/MyCardsPage';
import { PoolPage } from '../collection/PoolPage';
import { ProposalPage, SavedDeckPage } from '../decks/DeckPages';
import { DecksPage } from '../decks/DecksPage';
import { LIFE_COUNTER_PATH, LifeCounterPage } from '../game/LifeCounterPage';
import { GatherDeckPage } from '../decks/GatherDeckPage';
import { BuildGuidePage } from '../guides/BuildGuidePage';
import { GuidesPage } from '../guides/GuidesPage';
import { LexiconPage } from '../guides/LexiconPage';
import { TurnGuidePage } from '../guides/TurnGuidePage';
import { SettingsPage } from '../offline/SettingsPage';
import { SetsPage } from '../sets/SetsPage';
import { Layout } from './Layout';
import { NotFoundPage } from './NotFoundPage';

/** Écrans de l'appli et leurs adresses (après le « # » en ligne). */
export const routes: RouteObject[] = [
  // Partie en cours : plein écran, sans menu, téléphone posé à plat entre les joueurs.
  { path: LIFE_COUNTER_PATH.slice(1), element: <LifeCounterPage /> },
  {
    element: <Layout />,
    children: [
      { index: true, element: <SetsPage /> },
      { path: COLLECTION_PATH.slice(1), element: <CollectionPage /> },
      { path: 'extensions/:code', element: <GalleryPage /> },
      { path: 'extensions/:code/cartes/:number', element: <CardPage /> },
      { path: 'extensions/:code/mes-cartes', element: <MyCardsPage /> },
      { path: 'extensions/:code/mes-cartes/:poolId', element: <PoolPage /> },
      { path: 'extensions/:code/decks', element: <DecksPage /> },
      { path: 'extensions/:code/decks/proposition/:proposalId', element: <ProposalPage /> },
      { path: 'extensions/:code/decks/:deckId', element: <SavedDeckPage /> },
      { path: 'extensions/:code/decks/:deckId/constituer', element: <GatherDeckPage /> },
      { path: 'guides', element: <GuidesPage /> },
      { path: 'guides/construire', element: <BuildGuidePage /> },
      { path: 'guides/tour-de-jeu', element: <TurnGuidePage /> },
      { path: 'guides/capacites', element: <LexiconPage /> },
      { path: 'reglages', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
