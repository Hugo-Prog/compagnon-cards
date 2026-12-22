import type { Card } from '../../domain/cards/card';
import { bonusSetCodes } from '../../domain/sets/bonus-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import type { CardCatalog } from '../ports/card-catalog';
import type { CardStore } from '../ports/card-store';
import type { Clock } from '../ports/clock';
import { cacheFirst, type DataSource } from '../shared/cache-first';

export interface LoadSetCardsResult {
  cards: Card[];
  fetchedAt: Date;
  source: DataSource;
  /**
   * Vrai si ces cartes viennent d'un cache d'un ancien format, servi faute de réseau :
   * elles s'affichent comme avant, mais leurs adresses d'images ne sont plus celles que
   * Scryfall sert. Absent quand les cartes sont au format courant.
   */
  outdated?: boolean;
}

export interface LoadSetCardsDependencies {
  catalog: CardCatalog;
  store: CardStore;
  clock: Clock;
  maxAgeMs?: number;
  /**
   * Liste des extensions, pour trouver les extensions bonus de celle demandée
   * (« Marvel Universe » pour Spider-Man…). Sans elle, aucune carte bonus.
   */
  listSets?: () => Promise<readonly SetInfo[]>;
  /**
   * Appelé quand des cartes fraîchement téléchargées viennent de remplacer celles du cache,
   * une fois l'enregistrement réussi : ce qui ne tenait qu'aux anciennes cartes (leurs
   * images gardées hors ligne) peut alors être nettoyé. Un échec ici ne bloque rien.
   */
  onCardsReplaced?: (previous: readonly Card[], next: readonly Card[]) => Promise<void>;
}

/**
 * Version du format des cartes gardées en cache. À augmenter quand une carte gagne un
 * champ utile ou change de contenu : les caches plus anciens sont alors renouvelés au
 * prochain chargement en ligne, et restent servis tels quels hors ligne.
 * - 2 : nom de collection (14 décembre 2026) ;
 * - 3 : adresses des images WebP (`thumb`, `grid`, `art`) à la place des images JPEG que
 *   Scryfall retire après le 1er janvier 2027 (22 décembre 2026).
 */
export const CARDS_FORMAT = 3;

/** Vrai si les deux listes de codes sont identiques. */
function sameCodes(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((code, i) => code === b[i]);
}

export type LoadSetCards = (setCode: string) => Promise<LoadSetCardsResult>;

/**
 * Cas d'usage « charger les cartes d'une extension », en cache d'abord (7 jours).
 * Les cartes de ses extensions bonus sont chargées avec elle : elles sortent aussi
 * de ses boosters et le joueur doit pouvoir les saisir dans son lot.
 */
export function createLoadSetCards({
  catalog,
  store,
  clock,
  maxAgeMs,
  listSets,
  onCardsReplaced,
}: LoadSetCardsDependencies): LoadSetCards {
  return async (setCode) => {
    const code = setCode.toLowerCase();
    // Liste des extensions indisponible (hors ligne sans cache) : pas de bonus.
    const sets = listSets ? await listSets().catch(() => []) : [];
    const bonus = bonusSetCodes(code, sets);
    let cachedAt: Date | undefined;
    let cachedCards: Card[] | undefined;
    let cachedFormat: number | undefined;
    const { data, fetchedAt, source } = await cacheFirst({
      read: async () => {
        const entry = await store.read(code);
        if (!entry) return null;
        cachedAt = entry.fetchedAt;
        cachedCards = entry.cards;
        cachedFormat = entry.format;
        // Un cache d'un ancien format ou sans les bonus attendus est périmé :
        // il reste servi hors ligne.
        const complete = entry.format === CARDS_FORMAT && sameCodes(entry.bonusSets ?? [], bonus);
        return { data: entry.cards, fetchedAt: complete ? entry.fetchedAt : new Date(0) };
      },
      write: async ({ data, fetchedAt }) => {
        await store.write(code, {
          cards: data,
          fetchedAt,
          bonusSets: bonus,
          format: CARDS_FORMAT,
        });
        // Seulement après un enregistrement réussi : sinon l'ancien cache sert encore.
        if (cachedCards) await onCardsReplaced?.(cachedCards, data);
      },
      fetch: () => catalog.fetchSetCards(code, bonus),
      clock,
      ...(maxAgeMs === undefined ? {} : { maxAgeMs }),
    });
    // Cache servi faute de réseau : sa vraie date, pas celle qui le rendait périmé.
    return {
      cards: data,
      fetchedAt: source === 'stale-cache' ? (cachedAt ?? fetchedAt) : fetchedAt,
      source,
      ...(source === 'stale-cache' && cachedFormat !== CARDS_FORMAT ? { outdated: true } : {}),
    };
  };
}
