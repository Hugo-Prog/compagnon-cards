import type { Card } from '../../domain/cards/card';
import { bonusSetCodes } from '../../domain/sets/bonus-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import type { CardCatalog } from '../ports/card-catalog';
import type { CardStore } from '../ports/card-store';
import type { Clock } from '../ports/clock';
import { cacheFirst, isFresh, type DataSource } from '../shared/cache-first';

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

/** Les cartes périmées d'une extension, telles qu'elles sont sur l'appareil. */
export interface StaleSetCards {
  cards: Card[];
  /** La vraie date de leur téléchargement. */
  fetchedAt: Date;
}

export interface LoadSetCardsOptions {
  /**
   * Pour montrer les cartes tout de suite : appelé au plus une fois, avant tout téléchargement,
   * quand l'extension a sur l'appareil des cartes périmées (trop anciennes, d'un ancien format,
   * ou sans ses cartes bonus). Le résultat, qui attend le téléchargement, les remplace ensuite.
   * Sans ce rappel, rien ne change : l'appelant attend des cartes à jour (ouverture de
   * boosters, extension gardée hors ligne).
   */
  onStale?: ((cache: StaleSetCards) => void) | undefined;
}

export type LoadSetCards = (
  setCode: string,
  options?: LoadSetCardsOptions,
) => Promise<LoadSetCardsResult>;

/**
 * Cas d'usage « charger les cartes d'une extension », en cache d'abord (7 jours).
 * Les cartes de ses extensions bonus sont chargées avec elle : elles sortent aussi
 * de ses boosters et le joueur doit pouvoir les saisir dans son lot.
 *
 * Un cache périmé est renouvelé en ligne, et le résultat attend ce téléchargement (plusieurs
 * requêtes à la suite pour une grosse extension). Les écrans qui ne font que montrer les cartes
 * donnent `onStale` : ils reçoivent d'abord les cartes de l'appareil, puis les fraîches.
 */
export function createLoadSetCards({
  catalog,
  store,
  clock,
  maxAgeMs,
  listSets,
}: LoadSetCardsDependencies): LoadSetCards {
  // Un seul téléchargement à la fois par extension : qui la demande pendant qu'elle se
  // renouvelle (ouvrir des boosters ou la garder hors ligne, ses cartes déjà à l'écran) attend
  // ce téléchargement-là, au lieu d'en lancer un second derrière lui.
  const downloads = new Map<string, Promise<Card[]>>();
  const download = (code: string, bonus: string[]): Promise<Card[]> => {
    const key = [code, ...bonus].join(',');
    const running = downloads.get(key);
    if (running) return running;
    const started = catalog.fetchSetCards(code, bonus).finally(() => {
      downloads.delete(key);
    });
    downloads.set(key, started);
    return started;
  };

  return async (setCode, { onStale } = {}) => {
    const code = setCode.toLowerCase();
    // Le cache est lu en premier, avant la liste des extensions (qui peut elle-même attendre
    // le réseau) : des cartes périmées peuvent être montrées sans attendre quoi que ce soit.
    const entry = await store.read(code).catch(() => null);
    let shown = false;
    const showStale = () => {
      // Un cache sans aucune carte n'a rien à montrer : l'appelant attend le téléchargement.
      if (!entry || shown || entry.cards.length === 0) return;
      shown = true;
      onStale?.({ cards: entry.cards, fetchedAt: entry.fetchedAt });
    };
    // Ancien format, ou trop vieux : périmé quelle que soit la liste des extensions.
    if (
      entry &&
      (entry.format !== CARDS_FORMAT || !isFresh(entry.fetchedAt, clock.now(), maxAgeMs))
    ) {
      showStale();
    }
    // Liste des extensions indisponible (hors ligne sans cache) : pas de bonus.
    const sets = listSets ? await listSets().catch(() => []) : [];
    const bonus = bonusSetCodes(code, sets);
    const { data, fetchedAt, source } = await cacheFirst({
      read: () => {
        if (!entry) return Promise.resolve(null);
        // Un cache d'un ancien format ou sans les bonus attendus est périmé :
        // il reste servi hors ligne.
        const complete = entry.format === CARDS_FORMAT && sameCodes(entry.bonusSets ?? [], bonus);
        return Promise.resolve({
          data: entry.cards,
          fetchedAt: complete ? entry.fetchedAt : new Date(0),
        });
      },
      write: ({ data, fetchedAt }) =>
        store.write(code, { cards: data, fetchedAt, bonusSets: bonus, format: CARDS_FORMAT }),
      fetch: () => download(code, bonus),
      clock,
      ...(maxAgeMs === undefined ? {} : { maxAgeMs }),
      // Périmé seulement faute de ses cartes bonus : on ne le sait qu'ici, la liste connue.
      onStale: showStale,
    });
    // Cache servi faute de réseau : sa vraie date, pas celle qui le rendait périmé.
    return {
      cards: data,
      fetchedAt: source === 'stale-cache' ? (entry?.fetchedAt ?? fetchedAt) : fetchedAt,
      source,
    };
  };
}
