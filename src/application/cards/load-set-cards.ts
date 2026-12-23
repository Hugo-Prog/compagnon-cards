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
}

/**
 * Version du format des cartes gardées en cache. À augmenter quand une carte gagne un
 * champ utile ou change de contenu : les caches plus anciens sont alors renouvelés au
 * prochain chargement en ligne, et restent servis tels quels hors ligne.
 * - 2 : nom de collection (14 décembre 2026) ;
 * - 3 : adresses des images WebP (`thumb`, `grid`, `art`) à la place des images JPEG que
 *   Scryfall retire après le 1er janvier 2027 (0.4.0-beta.2, 22 décembre 2026) ;
 * - 3 à 6, sur la branche de la v0.5 avant qu'elle reçoive ce correctif : image du dos, marque
 *   « dans les boosters » d'une carte française qui vaut aussi celle de son impression
 *   anglaise, cadre et effets du cadre, grande image (21 et 22 décembre 2026) ;
 * - 7 : les deux lignées réunies (22 décembre 2026). Un cache au format 3 de la 0.4.0-beta.2
 *   n'a pas les champs de la v0.5, un cache aux formats 3 à 6 de la branche a encore des
 *   adresses JPEG : tous sont renouvelés.
 */
export const CARDS_FORMAT = 7;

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
}: LoadSetCardsDependencies): LoadSetCards {
  return async (setCode) => {
    const code = setCode.toLowerCase();
    // Liste des extensions indisponible (hors ligne sans cache) : pas de bonus.
    const sets = listSets ? await listSets().catch(() => []) : [];
    const bonus = bonusSetCodes(code, sets);
    let cachedAt: Date | undefined;
    let cachedFormat: number | undefined;
    const { data, fetchedAt, source } = await cacheFirst({
      read: async () => {
        const entry = await store.read(code);
        if (!entry) return null;
        cachedAt = entry.fetchedAt;
        cachedFormat = entry.format;
        // Un cache d'un ancien format ou sans les bonus attendus est périmé :
        // il reste servi hors ligne.
        const complete = entry.format === CARDS_FORMAT && sameCodes(entry.bonusSets ?? [], bonus);
        return { data: entry.cards, fetchedAt: complete ? entry.fetchedAt : new Date(0) };
      },
      write: ({ data, fetchedAt }) =>
        store.write(code, { cards: data, fetchedAt, bonusSets: bonus, format: CARDS_FORMAT }),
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
