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
 * champ utile ou qu'un champ change de sens (2 : nom de collection, 14 décembre 2026 ; 3 : image
 * du dos, 21 décembre 2026 ; 4 : la marque « dans les boosters » d'une carte française vaut
 * aussi celle de son impression anglaise, 21 décembre 2026 ; 5 : cadre, effets du cadre et carte
 * sans texte, pour reconnaître les impressions d'une même version, 22 décembre 2026 ; 6 : grande
 * image, pour les plus grands crans de la galerie, 22 décembre 2026) : les caches plus anciens
 * sont alors renouvelés au prochain chargement en ligne.
 */
export const CARDS_FORMAT = 6;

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
    const { data, fetchedAt, source } = await cacheFirst({
      read: async () => {
        const entry = await store.read(code);
        if (!entry) return null;
        cachedAt = entry.fetchedAt;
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
    };
  };
}
