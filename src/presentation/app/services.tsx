import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from 'zustand';
import type { SealedUseCases } from '../../application/boosters/sealed';
import type { ListDeviceSets } from '../../application/cards/list-device-sets';
import type { ReadDeviceCards } from '../../application/cards/read-device-cards';
import type { BackgroundImages } from '../../application/game/background-images';
import type { PoolFileCodec } from '../../application/ports/pool-file-codec';
import type { ScanCards } from '../../application/scan/scan-cards';
import type { KeywordDefinition } from '../../domain/keywords/keyword';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import type { CardsState, CardsStore } from '../cards/cards-store';
import type { SymbolsState, SymbolsStore } from '../cards/symbols-store';
import type { CollectionState, CollectionStore } from '../collection/collection-store';
import type { DecksState, DecksStore } from '../decks/decks-store';
import type { OfflineState, OfflineStore } from '../offline/offline-store';
import type { SetsState, SetsStore } from '../sets/sets-store';

/**
 * Tout ce dont l'interface a besoin, fourni par la racine de composition.
 * La présentation ne connaît que ces stores et ces données, jamais l'infrastructure.
 */
export interface AppServices {
  setsStore: SetsStore;
  cardsStore: CardsStore;
  symbolsStore: SymbolsStore;
  offlineStore: OfflineStore;
  collectionStore: CollectionStore;
  decksStore: DecksStore;
  /** Écriture et lecture des fichiers d'export des lots. */
  poolFiles: PoolFileCodec;
  keywords: readonly KeywordDefinition[];
  /** Scan d'une photo de cartes posées à plat. */
  scanCards: ScanCards;
  /**
   * Images choisies sur l'appareil et gardées dessus : fonds de partie et bandeaux, par
   * extension, et logos importés.
   */
  backgroundImages: BackgroundImages;
  /** Fiches de style des extensions (`ambiances/<code>.json`), par code d'extension. */
  setStyles: Readonly<Record<string, SetStyleSheet>>;
  /**
   * Scellé simulé : savoir si une extension a un profil de booster, commencer un scellé (lot
   * simulé créé aussitôt) et le rejouer avec sa graine.
   */
  sealed: SealedUseCases;
  /**
   * Les extensions dont les cartes sont déjà sur l'appareil (ouvertes ou gardées hors ligne) :
   * les Réglages y montrent les mots-clés de chacune.
   */
  listDeviceSets: ListDeviceSets;
  /**
   * Les cartes d'une de ces extensions, lues sur l'appareil sans jamais rien télécharger : de
   * quoi compter ses mots dans les Réglages sans l'ouvrir (seule l'extension dépliée est
   * chargée pour de bon, par `cardsStore`).
   */
  readDeviceCards: ReadDeviceCards;
}

const ServicesContext = createContext<AppServices | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return <ServicesContext value={services}>{children}</ServicesContext>;
}

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error('useServices doit être utilisé dans un ServicesProvider');
  }
  return services;
}

/** Lit une partie de l'état des extensions ; le composant suit ses changements. */
export function useSetsStore<T>(selector: (state: SetsState) => T): T {
  return useStore(useServices().setsStore, selector);
}

export function useCardsStore<T>(selector: (state: CardsState) => T): T {
  return useStore(useServices().cardsStore, selector);
}

export function useSymbolsStore<T>(selector: (state: SymbolsState) => T): T {
  return useStore(useServices().symbolsStore, selector);
}

export function useOfflineStore<T>(selector: (state: OfflineState) => T): T {
  return useStore(useServices().offlineStore, selector);
}

export function useCollectionStore<T>(selector: (state: CollectionState) => T): T {
  return useStore(useServices().collectionStore, selector);
}

export function useDecksStore<T>(selector: (state: DecksState) => T): T {
  return useStore(useServices().decksStore, selector);
}
