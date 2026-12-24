import type { Card } from '../../domain/cards/card';
import { bonusSetCodes } from '../../domain/sets/bonus-sets';
import type { SetInfo } from '../../domain/sets/set-info';
import { isUnavailableSet } from '../../domain/sets/unavailable-sets';
import type { CardCatalog } from '../ports/card-catalog';
import type { CardStore } from '../ports/card-store';
import type { Clock } from '../ports/clock';
import { cacheFirst, DEFAULT_MAX_AGE_MS, type DataSource } from '../shared/cache-first';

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
 *   adresses JPEG : tous sont renouvelés ;
 * - 8 : caractéristiques lues sur la fiche anglaise (23 décembre 2026). L'illustration, le
 *   cadre, ses effets, la bordure, l'illustration intégrale, « sans texte » et les numéros
 *   allumés d'une carte française sont ceux de son impression anglaise, plus fiable ; un
 *   artiste vide sur la fiche française est celui de l'anglaise. Un cache au format 7 garde
 *   les caractéristiques des fiches françaises, qui faisaient montrer deux fois la même carte
 *   et masquaient de vraies variantes : il est renouvelé. Avec ce format, une carte montrée en
 *   français garde l'identifiant de sa jumelle anglaise (`englishId`) : les lots et les decks
 *   qui le tenaient retrouvent leur carte.
 */
export const CARDS_FORMAT = 8;

/**
 * L'extension revient sans aucune carte alors que l'appareil en garde : ce n'est pas une
 * réponse à mettre à leur place. Une extension qui avait des cartes n'en a pas perdu la
 * totalité ; c'est la réponse qui est en cause. La tenir pour un chargement échoué laisse en
 * place les cartes de l'appareil, et fait redemander l'extension à la prochaine visite. Cette
 * erreur ne sort pas du cas d'usage : il y a toujours des cartes à servir à sa place.
 */
class EmptySetError extends Error {
  constructor(setCode: string) {
    super(`Aucune carte reçue pour l'extension « ${setCode} », qui en a sur l'appareil`);
    this.name = 'EmptySetError';
  }
}

/**
 * L'extension demandée est de celles que l'appli ne propose pas (`isUnavailableSet`) : rien
 * n'est lu ni demandé pour elle. L'écran en fait un message clair, pas une erreur de réseau.
 */
export class UnavailableSetError extends Error {
  readonly setCode: string;

  constructor(setCode: string) {
    super(`L'extension « ${setCode} » n'est pas proposée par l'appli`);
    this.name = 'UnavailableSetError';
    this.setCode = setCode;
  }
}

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
 *
 * Une extension revenue sans aucune carte ne remplace jamais les cartes de l'appareil
 * (`EmptySetError`) : c'est un chargement échoué, elles restent servies (« stale-cache ») et
 * leur cache n'est pas touché. Sans carte sur l'appareil, la liste vide est gardée comme une
 * autre : c'est une extension que Scryfall dit sans carte anglaise ni française (93 des 1 070
 * extensions de sa liste le 23 décembre 2026, numériques pour la plupart), et la redemander à
 * chaque visite n'apprendrait rien. Le cas à craindre, des fiches reçues dont aucune n'est
 * lisible, n'arrive pas ici en liste vide : le catalogue en fait une erreur.
 *
 * Une liste vide gardée n'est jamais un repli : passé ses 7 jours, si le chargement échoue
 * (réseau, fiches illisibles), l'erreur remonte comme s'il n'y avait pas de cache. Un cache sans
 * carte n'a rien à sauver, et le servir ferait passer un chargement échoué pour une extension
 * vide.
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
    // Une extension non proposée (adresse tapée à la main, ancien lien) : ni cache ni réseau.
    if (isUnavailableSet(code)) throw new UnavailableSetError(code);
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
        const fetchedAt = complete ? entry.fetchedAt : new Date(0);
        // Une liste vide n'est jamais un repli : périmée, elle est tenue pour absente. Si le
        // chargement échoue, son erreur remonte ; s'il réussit, son résultat la remplace.
        const fresh =
          clock.now().getTime() - fetchedAt.getTime() < (maxAgeMs ?? DEFAULT_MAX_AGE_MS);
        if (entry.cards.length === 0 && !fresh) return Promise.resolve(null);
        return Promise.resolve({ data: entry.cards, fetchedAt });
      },
      write: ({ data, fetchedAt }) =>
        store.write(code, { cards: data, fetchedAt, bonusSets: bonus, format: CARDS_FORMAT }),
      fetch: async () => {
        const cards = await download(code, bonus);
        if (cards.length === 0 && entry && entry.cards.length > 0) throw new EmptySetError(code);
        return cards;
      },
      clock,
      ...(maxAgeMs === undefined ? {} : { maxAgeMs }),
    });
    // Cache servi faute de réseau : sa vraie date, pas celle qui le rendait périmé.
    return {
      cards: data,
      fetchedAt: source === 'stale-cache' ? (entry?.fetchedAt ?? fetchedAt) : fetchedAt,
      source,
      ...(source === 'stale-cache' && entry?.format !== CARDS_FORMAT ? { outdated: true } : {}),
    };
  };
}
