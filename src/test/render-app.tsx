import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { routes } from '../presentation/app/routes';
import { ServicesProvider, type AppServices } from '../presentation/app/services';
import { createCardsStore } from '../presentation/cards/cards-store';
import { createSymbolsStore } from '../presentation/cards/symbols-store';
import { createOfflineStore } from '../presentation/offline/offline-store';
import { createCollectionStore } from '../presentation/collection/collection-store';
import { createPoolUseCases } from '../application/collection/pools';
import { createDeckUseCases } from '../application/decks/decks';
import { createDecksStore } from '../presentation/decks/decks-store';
import { MemoryDeckStore } from './memory-deck-store';
import { jsonPoolFiles } from '../infrastructure/collection/pool-file';
import { MemoryPoolStore, sequentialIds } from './memory-pool-store';
import { createSetsStore } from '../presentation/sets/sets-store';
import { createBackgroundImages } from '../application/game/background-images';
import type { BackgroundImageStore } from '../application/ports/background-image-store';

/** Promesse qui ne se résout jamais : un chargement « en cours » pour toujours. */
export const never = <T,>() => new Promise<T>(() => undefined);

/** Images de fond gardées en mémoire, à la place d'IndexedDB. */
function memoryBackgrounds(): BackgroundImageStore {
  const images = new Map<string, Blob>();
  return {
    get: (key) => Promise.resolve(images.get(key)),
    put: (key, image) => {
      images.set(key, image);
      return Promise.resolve();
    },
    remove: (key) => {
      images.delete(key);
      return Promise.resolve();
    },
  };
}

/** Services de test : rien ne se charge, sauf ce que le test fournit. */
export function makeServices(overrides: Partial<AppServices> = {}): AppServices {
  return {
    setsStore: createSetsStore(never),
    cardsStore: createCardsStore(never),
    symbolsStore: createSymbolsStore(() => Promise.resolve([])),
    offlineStore: createOfflineStore({
      keepSetOffline: never,
      removeOfflineSet: never,
      getOfflineOverview: () =>
        Promise.resolve({ sets: [], totalBytes: 0, storage: null, persisted: false }),
    }),
    collectionStore: createCollectionStore(
      createPoolUseCases({
        store: new MemoryPoolStore(),
        clock: { now: () => new Date(2026, 11, 11, 10) },
        ids: sequentialIds(),
      }),
    ),
    decksStore: createDecksStore(
      createDeckUseCases({
        store: new MemoryDeckStore(),
        clock: { now: () => new Date(2026, 11, 11, 10) },
        ids: sequentialIds('deck'),
      }),
    ),
    poolFiles: jsonPoolFiles,
    keywords: [],
    scanCards: () => Promise.resolve({ findings: [], unknown: [] }),
    backgroundImages: createBackgroundImages(memoryBackgrounds()),
    setStyles: {},
    sealed: {
      hasProfile: () => false,
      sourceOf: () => undefined,
      start: () => Promise.resolve({ kind: 'no-profile' }),
      replay: never,
    },
    listDeviceSets: () => Promise.resolve([]),
    readDeviceCards: () => Promise.resolve(null),
    ...overrides,
  };
}

/**
 * Routes dont les écrans sont déjà chargés : dans l'appli, chaque écran arrive à la demande
 * (`lazy`) ; ici, on les charge une fois pour toutes, pour que l'écran s'affiche dès le rendu.
 * Le chargement à la demande lui-même est vérifié par `routes.test.tsx`.
 */
export async function resolveLazyRoutes(list: RouteObject[]): Promise<RouteObject[]> {
  return Promise.all(
    list.map(async (route) => {
      const { lazy, children, ...rest } = route;
      const loaded = typeof lazy === 'function' ? await lazy() : {};
      const resolved = { ...rest, ...loaded } as RouteObject;
      if (children) resolved.children = await resolveLazyRoutes(children);
      return resolved;
    }),
  );
}

const loadedRoutes = await resolveLazyRoutes(routes);

/** Affiche l'appli à une adresse donnée, avec un routeur en mémoire. */
export function renderRoute(path: string, services: AppServices = makeServices()) {
  const router = createMemoryRouter(loadedRoutes, { initialEntries: [path] });
  const view = render(
    <ServicesProvider services={services}>
      <RouterProvider router={router} />
    </ServicesProvider>,
  );
  return { ...view, router, services };
}
