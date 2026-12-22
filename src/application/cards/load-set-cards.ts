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

/** Les cartes d'une extension telles qu'elles sont sur l'appareil, à jour ou non. */
export interface DeviceSetCards {
  cards: Card[];
  /** La vraie date de leur téléchargement. */
  fetchedAt: Date;
}

export interface LoadSetCardsOptions {
  /**
   * Pour montrer les cartes tout de suite : appelé au plus une fois, dès le cache lu, quand
   * l'extension a des cartes sur l'appareil, à jour ou non. Rien n'est attendu avant : ni la
   * liste des extensions (qui dit si des cartes bonus manquent, et peut elle-même attendre le
   * réseau), ni un téléchargement. Le résultat les remplace ensuite : les mêmes cartes si elles
   * étaient à jour (« cache ») ou si le réseau échoue (« stale-cache »), sinon les fraîches.
   * Sans ce rappel, rien ne change : l'appelant attend des cartes à jour (ouverture de
   * boosters, extension gardée hors ligne).
   */
  onDeviceCards?: ((device: DeviceSetCards) => void) | undefined;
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
 * donnent `onDeviceCards` : ils reçoivent d'abord les cartes de l'appareil, puis le résultat.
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

  return async (setCode, { onDeviceCards } = {}) => {
    const code = setCode.toLowerCase();
    // Le cache est lu en premier, et ses cartes remises aussitôt : à jour ou non, elles peuvent
    // être montrées sans attendre la liste des extensions (elle-même en cache d'abord : passé
    // 7 jours, elle attend le réseau) ni le téléchargement. Un cache sans aucune carte n'a rien
    // à montrer : l'appelant attend le résultat.
    const entry = await store.read(code).catch(() => null);
    if (entry && entry.cards.length > 0) {
      onDeviceCards?.({ cards: entry.cards, fetchedAt: entry.fetchedAt });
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
    });
    // Cache servi faute de réseau : sa vraie date, pas celle qui le rendait périmé.
    return {
      cards: data,
      fetchedAt: source === 'stale-cache' ? (entry?.fetchedAt ?? fetchedAt) : fetchedAt,
      source,
    };
  };
}
