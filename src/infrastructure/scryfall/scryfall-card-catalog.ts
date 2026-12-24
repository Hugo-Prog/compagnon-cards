import type {
  CardCatalog,
  CardFetchOptions,
  CardFetchProgress,
  CardFetchStageProgress,
} from '../../application/ports/card-catalog';
import type { Card } from '../../domain/cards/card';
import { pickLocalized, toCard } from './mappers';
import type { ScryfallClient } from './scryfall-client';
import { scryfallCardPageSchema, scryfallCardSchema, type ScryfallCard } from './schemas';
import { ScryfallError } from './scryfall-error';

/** Garde-fou contre une pagination sans fin (175 cartes par page). */
const MAX_PAGES = 30;

/**
 * Durée pendant laquelle un téléchargement arrêté en route peut être repris là où il s'est
 * arrêté : 15 minutes depuis son départ. C'est plus que le plus long arrêt qui suit un 429
 * (10 minutes), et assez court pour que les pages déjà reçues et les suivantes décrivent la même
 * liste (Scryfall met ses données à jour une fois par jour). Passé ce délai, la demande suivante
 * repart de la première page.
 */
export const RESUME_MAX_AGE_MS = 15 * 60_000;

/** Un emplacement de collection : l'impression française, sa jumelle anglaise, ou les deux. */
interface PrintPair {
  english: ScryfallCard | undefined;
  french: ScryfallCard | undefined;
}

/** Signes typographiques en fin de numéro (« 177† », « 12★ ») : tout sauf lettres et chiffres. */
const TRAILING_SIGNS = /[^0-9A-Za-z]+$/;

/** Deux extensions peuvent avoir le même numéro : la clé est « extension/numéro ». */
const slotKey = (set: string, collectorNumber: string) => `${set}/${collectorNumber}`;
const slotOf = (card: ScryfallCard) => slotKey(card.set, card.collector_number);

/**
 * La carte (son texte de règles) que dit une fiche : l'`oracle_id` de la racine, sinon celui de sa
 * première face. Une carte réversible ne le porte que sur ses faces, et son impression française
 * peut être une fiche ordinaire, qui le porte à la racine : c'est pourtant la même carte.
 */
const oracleOf = (card: ScryfallCard) => card.oracle_id ?? card.card_faces?.[0]?.oracle_id;

/**
 * Apparie chaque impression française à sa jumelle anglaise, pour que `pickLocalized` lise
 * l'aspect de la carte sur la fiche anglaise.
 *
 * - La jumelle est l'anglaise de même extension et de même numéro de collection.
 * - À défaut, celle du même numéro sans signe typographique final (« 177† » → « 177 »), si
 *   aucune française ne porte déjà ce numéro. Jamais une lettre retirée : « 551a » et « 551b »
 *   sont deux cartes.
 * - Dans les deux cas, elle n'est retenue que si c'est la même carte : même `oracle_id`, lu à la
 *   racine de la fiche ou, à défaut, sur sa première face (`oracleOf`).
 * - Un seul emplacement par paire : l'anglaise appariée n'est jamais rendue à part ; la carte
 *   rendue garde son identifiant (`englishId`, voir `fetchSetCards`). Une anglaise
 *   de même numéro qu'une française mais d'une autre carte ne l'est pas non plus : un numéro de
 *   collection ne désigne qu'une carte, et la française garde alors ses propres champs.
 *
 * L'ordre : l'extension demandée d'abord, puis ses bonus, chacune dans l'ordre de Scryfall
 * (les anglaises, la française prenant la place de sa jumelle, puis les françaises seules).
 *
 * `frenchComplete` : faux tant que des pages de fiches françaises sont encore attendues (les
 * cartes montrées pendant le téléchargement). Tout ce qui est apparié alors l'est pour de bon,
 * et aucune carte déjà rangée ne change de place quand la suite arrive. Un seul appariement
 * dépend des pages à venir, le repli : « 177† » n'est la jumelle de l'anglaise « 177 » que si
 * aucune française ne porte ce numéro, ce qui ne se sait qu'à la fin. D'ici là, cette française
 * attend (elle n'est pas rendue) et l'anglaise reste à sa place : la carte ne bouge pas, et
 * aucun lot ne prend un identifiant qu'il faudrait lui reprendre.
 */
export function pairPrints(
  english: readonly ScryfallCard[],
  french: readonly ScryfallCard[],
  codes: readonly string[],
  frenchComplete = true,
): PrintPair[] {
  const englishBySlot = new Map(english.map((card) => [slotOf(card), card]));
  const frenchBySlot = new Map(french.map((card) => [slotOf(card), card]));

  /** Les françaises appariées par le repli, rangées à l'emplacement de leur jumelle. */
  const fallbackFrench = new Map<string, ScryfallCard[]>();
  /** Celles que le repli retient, ou retiendra peut-être : jamais rendues comme françaises seules. */
  const viaFallback = new Set<ScryfallCard>();
  for (const print of frenchBySlot.values()) {
    if (englishBySlot.has(slotOf(print))) continue;
    const bare = print.collector_number.replace(TRAILING_SIGNS, '');
    const slot = slotKey(print.set, bare);
    if (bare === print.collector_number || frenchBySlot.has(slot)) continue;
    const candidate = englishBySlot.get(slot);
    if (!candidate || oracleOf(candidate) !== oracleOf(print)) continue;
    viaFallback.add(print);
    // Des françaises sont encore attendues : celle du numéro nu peut arriver. L'anglaise reste.
    if (!frenchComplete) continue;
    fallbackFrench.set(slot, [...(fallbackFrench.get(slot) ?? []), print]);
  }

  const pairs: PrintPair[] = [];
  for (const [slot, card] of englishBySlot) {
    const print = frenchBySlot.get(slot);
    if (print) {
      const twin = oracleOf(card) === oracleOf(print) ? card : undefined;
      pairs.push({ english: twin, french: print });
    } else {
      const prints = fallbackFrench.get(slot);
      if (prints) for (const french of prints) pairs.push({ english: card, french });
      else pairs.push({ english: card, french: undefined });
    }
  }
  for (const [slot, print] of frenchBySlot) {
    if (!englishBySlot.has(slot) && !viaFallback.has(print)) {
      pairs.push({ english: undefined, french: print });
    }
  }

  const rank = (pair: PrintPair) => codes.indexOf((pair.french ?? pair.english)?.set ?? '');
  return pairs.sort((a, b) => rank(a) - rank(b));
}

/** Une des deux recherches d'un téléchargement : ce qu'elle a reçu, et où elle en est. */
interface SearchState {
  status: CardFetchStageProgress['status'];
  /** Les fiches lisibles reçues, dans l'ordre de Scryfall. */
  cards: ScryfallCard[];
  /** Le nombre de fiches reçues, lisibles ou non. */
  received: number;
  pages: number;
  /** Le total annoncé par Scryfall (`total_cards`), s'il l'a donné. */
  total: number | undefined;
  /** Le nombre de fiches de la première page : la taille d'une page. */
  pageSize: number | undefined;
  /** L'adresse de la prochaine page ; absente une fois la recherche finie. */
  next: string | undefined;
}

/** Un téléchargement en cours, ou arrêté en route et gardé pour être repris. */
interface FetchState {
  /** L'instant de son départ (millisecondes) : il ne se reprend que pendant `RESUME_MAX_AGE_MS`. */
  startedAt: number;
  english: SearchState;
  french: SearchState;
}

function newSearch(query: string): SearchState {
  const params = new URLSearchParams({
    q: query,
    unique: 'prints',
    order: 'set',
    include_extras: 'false',
  });
  return {
    status: 'waiting',
    cards: [],
    received: 0,
    pages: 0,
    total: undefined,
    pageSize: undefined,
    next: `/cards/search?${params.toString()}`,
  };
}

function stageProgress(search: SearchState): CardFetchStageProgress {
  const { status, received, pages, total, pageSize } = search;
  const base = { status, cardsReceived: received, pagesReceived: pages };
  if (status === 'done') return { ...base, cardsExpected: received, pagesExpected: pages };
  if (status === 'waiting') return { ...base, cardsExpected: undefined, pagesExpected: undefined };
  return {
    ...base,
    cardsExpected: total === undefined ? undefined : Math.max(total, received),
    // Une page au moins est encore attendue, quoi que dise le total.
    pagesExpected:
      total === undefined || !pageSize
        ? undefined
        : Math.max(Math.ceil(total / pageSize), pages + 1),
  };
}

function progressOf(state: FetchState): CardFetchProgress {
  return {
    stage: state.english.status === 'done' ? 'french' : 'english',
    english: stageProgress(state.english),
    french: stageProgress(state.french),
  };
}

/**
 * Vrai si le téléchargement peut être repris après cette erreur : Scryfall n'a pas répondu, a
 * répondu par un code d'erreur (429, 500…), ou ses appels sont à l'arrêt. Une réponse illisible
 * n'est pas une coupure : ce qui a été reçu avec elle n'est pas gardé.
 */
function canResumeAfter(error: unknown): boolean {
  return error instanceof ScryfallError && error.kind !== 'invalid-response';
}

/**
 * Adaptateur : réalise le port CardCatalog avec la recherche de Scryfall.
 * Deux recherches par extension : les impressions anglaises, puis les françaises.
 * Les extensions bonus sont cherchées en même temps : « (set:spm or set:mar) ».
 * Chaque française est ensuite appariée à sa jumelle anglaise (`pairPrints`), qui dit l'aspect
 * de la carte (`pickLocalized`) et lui laisse son identifiant (`englishId`).
 *
 * Au fil des pages (`onProgress`) : les mêmes requêtes, dans le même ordre, une à la fois. Après
 * chaque page, l'adaptateur dit où il en est et remet les cartes déjà affichables, appariées
 * par la même règle que le résultat final (`pairPrints`, les françaises encore en route).
 *
 * Arrêt en route (réseau coupé, réponse 429, appels à l'arrêt) : l'erreur remonte comme avant,
 * et ce qui était reçu est gardé en mémoire, jamais sur l'appareil. La demande suivante de la
 * même extension reprend à la page qui manquait, au lieu de tout redemander à Scryfall ; passé
 * `RESUME_MAX_AGE_MS`, ou la page rechargée, elle repart de la première page.
 *
 * Une liste n'est rendue que complète : une page introuvable après la première, ou une recherche
 * qui finit avec moins de fiches que le total annoncé (`total_cards`), est une erreur, jamais
 * une liste plus courte.
 *
 * Deux façons de ne rendre aucune carte, à ne pas confondre : Scryfall ne trouve rien (deux
 * réponses 404 : une extension numérique, ou sans impression anglaise ni française) et la liste
 * est vide ; Scryfall envoie des fiches dont le schéma ne garde aucune, et c'est une erreur
 * « invalid-response ».
 */
export class ScryfallCardCatalog implements CardCatalog {
  private readonly client: ScryfallClient;
  private readonly now: () => number;
  /** Les téléchargements arrêtés en route, par « extension,bonus… ». */
  private readonly interrupted = new Map<string, FetchState>();

  constructor(client: ScryfallClient, now: () => number = () => Date.now()) {
    this.client = client;
    this.now = now;
  }

  async fetchSetCards(
    setCode: string,
    bonusSetCodes: readonly string[] = [],
    { onProgress }: CardFetchOptions = {},
  ): Promise<Card[]> {
    const codes = [setCode, ...bonusSetCodes];
    const key = codes.join(',');
    const state = this.takeInterrupted(key) ?? this.start(codes);
    const tell = () => onProgress?.(progressOf(state), this.cardsOf(state, codes));

    try {
      tell();
      await this.search(state.english, tell);
      await this.search(state.french, tell);
    } catch (error) {
      // Au moins une page reçue, et une coupure : la demande suivante reprendra ici.
      if (canResumeAfter(error) && state.english.pages + state.french.pages > 0) {
        this.interrupted.set(key, state);
      }
      throw error;
    }

    // Des fiches reçues et aucune de lisible : ce n'est pas une extension vide, c'est une réponse
    // que l'appli ne sait plus lire (Scryfall a changé la forme de ses fiches). Rendre une liste
    // vide la ferait passer pour une extension sans carte, gardée 7 jours.
    const received = state.english.received + state.french.received;
    if (received > 0 && state.english.cards.length + state.french.cards.length === 0) {
      throw new ScryfallError(
        'invalid-response',
        `Aucune des ${String(received)} fiches reçues pour « ${setCode} » n'est lisible`,
      );
    }
    return this.cardsOf(state, codes);
  }

  private start(codes: readonly string[]): FetchState {
    const sets =
      codes.length === 1
        ? `set:${codes[0] ?? ''}`
        : `(${codes.map((c) => `set:${c}`).join(' or ')})`;
    return {
      startedAt: this.now(),
      english: newSearch(`${sets} lang:en game:paper`),
      french: newSearch(`${sets} lang:fr game:paper`),
    };
  }

  /** Le téléchargement arrêté en route pour cette demande, s'il peut encore être repris. */
  private takeInterrupted(key: string): FetchState | undefined {
    const now = this.now();
    // Les téléchargements trop anciens sont oubliés, quelle que soit l'extension demandée.
    for (const [other, state] of this.interrupted) {
      const age = now - state.startedAt;
      if (age < 0 || age >= RESUME_MAX_AGE_MS) this.interrupted.delete(other);
    }
    const state = this.interrupted.get(key);
    this.interrupted.delete(key);
    return state;
  }

  /**
   * Les cartes affichables avec ce qui est reçu : les mêmes que le résultat final une fois les
   * deux recherches finies.
   */
  private cardsOf(state: FetchState, codes: readonly string[]): Card[] {
    const frenchComplete = state.french.status === 'done';
    return pairPrints(state.english.cards, state.french.cards, codes, frenchComplete).flatMap(
      ({ english: twin, french: print }) => {
        const chosen = pickLocalized(twin, print);
        if (!chosen) return [];
        const card = toCard(chosen);
        // La française montrée à la place de sa jumelle en garde l'identifiant : un lot ou un
        // deck qui tenait l'anglaise retrouve sa carte.
        return [twin && print ? { ...card, englishId: twin.id } : card];
      },
    );
  }

  /**
   * Les pages d'une recherche qui restent à recevoir, une à une ; `tell` est appelé après
   * chacune. Une recherche sans résultat (réponse 404) est finie, sans aucune fiche.
   */
  private async search(search: SearchState, tell: () => void): Promise<void> {
    // Déjà finie avant l'arrêt d'un téléchargement repris : rien à demander, rien à redire.
    if (search.status === 'done') return;
    while (search.next !== undefined) {
      if (search.pages >= MAX_PAGES) {
        throw new ScryfallError('invalid-response', 'Trop de pages dans la recherche de cartes');
      }
      // Seule la première page peut dire « aucun résultat ». Plus loin, une page introuvable
      // est une page qui manque : l'erreur remonte, et la demande suivante la redemandera.
      const json =
        search.pages === 0
          ? await this.getJsonOrEmpty(search.next)
          : await this.client.getJson(search.next);
      if (json === null) {
        search.next = undefined;
        break;
      }

      const parsed = scryfallCardPageSchema.safeParse(json);
      if (!parsed.success) {
        throw new ScryfallError('invalid-response', 'Page de recherche de cartes invalide');
      }
      const { data, has_more: hasMore, next_page: nextPage, total_cards: total } = parsed.data;
      search.received += data.length;
      search.pages += 1;
      search.pageSize ??= data.length;
      search.total = total ?? search.total;
      for (const item of data) {
        const card = scryfallCardSchema.safeParse(item);
        // Une carte inattendue est ignorée plutôt que de bloquer toute l'extension.
        if (card.success) search.cards.push(card.data);
      }
      search.next = hasMore ? nextPage : undefined;
      if (search.next !== undefined) {
        search.status = 'running';
        tell();
      }
    }
    // Moins de fiches qu'annoncé : la pagination s'est coupée (une page vide, une suite qui
    // manque). Rendue telle quelle, la liste tronquée passerait pour complète et serait gardée
    // 7 jours. C'est une réponse que l'appli ne sait pas lire : rien n'en est gardé.
    if (search.total !== undefined && search.received < search.total) {
      throw new ScryfallError(
        'invalid-response',
        `Recherche de cartes incomplète : ${String(search.received)} fiches reçues sur ${String(search.total)} annoncées`,
      );
    }
    search.status = 'done';
    tell();
  }

  /**
   * Scryfall répond 404 à une recherche sans résultat : pour la première page d'une recherche,
   * ce n'est pas une erreur.
   */
  private async getJsonOrEmpty(url: string): Promise<unknown> {
    try {
      return await this.client.getJson(url);
    } catch (error) {
      if (error instanceof ScryfallError && error.status === 404) return null;
      throw error;
    }
  }
}
