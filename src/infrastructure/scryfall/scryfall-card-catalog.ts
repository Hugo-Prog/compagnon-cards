import type { CardCatalog } from '../../application/ports/card-catalog';
import type { Card } from '../../domain/cards/card';
import { pickLocalized, toCard } from './mappers';
import type { ScryfallClient } from './scryfall-client';
import { scryfallCardPageSchema, scryfallCardSchema, type ScryfallCard } from './schemas';
import { ScryfallError } from './scryfall-error';

/** Garde-fou contre une pagination sans fin (175 cartes par page). */
const MAX_PAGES = 30;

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
 */
export function pairPrints(
  english: readonly ScryfallCard[],
  french: readonly ScryfallCard[],
  codes: readonly string[],
): PrintPair[] {
  const englishBySlot = new Map(english.map((card) => [slotOf(card), card]));
  const frenchBySlot = new Map(french.map((card) => [slotOf(card), card]));

  /** Les françaises appariées par le repli, rangées à l'emplacement de leur jumelle. */
  const fallbackFrench = new Map<string, ScryfallCard[]>();
  const viaFallback = new Set<ScryfallCard>();
  for (const print of frenchBySlot.values()) {
    if (englishBySlot.has(slotOf(print))) continue;
    const bare = print.collector_number.replace(TRAILING_SIGNS, '');
    const slot = slotKey(print.set, bare);
    if (bare === print.collector_number || frenchBySlot.has(slot)) continue;
    const candidate = englishBySlot.get(slot);
    if (!candidate || oracleOf(candidate) !== oracleOf(print)) continue;
    fallbackFrench.set(slot, [...(fallbackFrench.get(slot) ?? []), print]);
    viaFallback.add(print);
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

/**
 * Adaptateur : réalise le port CardCatalog avec la recherche de Scryfall.
 * Deux recherches par extension : les impressions anglaises, puis les françaises.
 * Les extensions bonus sont cherchées en même temps : « (set:spm or set:mar) ».
 * Chaque française est ensuite appariée à sa jumelle anglaise (`pairPrints`), qui dit l'aspect
 * de la carte (`pickLocalized`) et lui laisse son identifiant (`englishId`).
 *
 * Deux façons de ne rendre aucune carte, à ne pas confondre : Scryfall ne trouve rien (deux
 * réponses 404 : une extension numérique, ou sans impression anglaise ni française) et la liste
 * est vide ; Scryfall envoie des fiches dont le schéma ne garde aucune, et c'est une erreur
 * « invalid-response ».
 */
export class ScryfallCardCatalog implements CardCatalog {
  private readonly client: ScryfallClient;

  constructor(client: ScryfallClient) {
    this.client = client;
  }

  async fetchSetCards(setCode: string, bonusSetCodes: readonly string[] = []): Promise<Card[]> {
    const codes = [setCode, ...bonusSetCodes];
    const sets =
      codes.length === 1 ? `set:${setCode}` : `(${codes.map((c) => `set:${c}`).join(' or ')})`;
    const english = await this.search(`${sets} lang:en game:paper`);
    const french = await this.search(`${sets} lang:fr game:paper`);
    // Des fiches reçues et aucune de lisible : ce n'est pas une extension vide, c'est une réponse
    // que l'appli ne sait plus lire (Scryfall a changé la forme de ses fiches). Rendre une liste
    // vide la ferait passer pour une extension sans carte, gardée 7 jours.
    const received = english.received + french.received;
    if (received > 0 && english.cards.length + french.cards.length === 0) {
      throw new ScryfallError(
        'invalid-response',
        `Aucune des ${String(received)} fiches reçues pour « ${setCode} » n'est lisible`,
      );
    }

    return pairPrints(english.cards, french.cards, codes).flatMap(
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
   * Toutes les pages d'une recherche : les fiches lisibles, et le nombre de fiches reçues. Une
   * recherche sans résultat rend une liste vide et zéro fiche reçue.
   */
  private async search(query: string): Promise<{ cards: ScryfallCard[]; received: number }> {
    const params = new URLSearchParams({
      q: query,
      unique: 'prints',
      order: 'set',
      include_extras: 'false',
    });
    const cards: ScryfallCard[] = [];
    let received = 0;
    let next: string | undefined = `/cards/search?${params.toString()}`;

    for (let page = 0; next !== undefined; page++) {
      if (page >= MAX_PAGES) {
        throw new ScryfallError('invalid-response', 'Trop de pages dans la recherche de cartes');
      }
      const json = await this.getJsonOrEmpty(next);
      if (json === null) return { cards, received };

      const parsed = scryfallCardPageSchema.safeParse(json);
      if (!parsed.success) {
        throw new ScryfallError('invalid-response', 'Page de recherche de cartes invalide');
      }
      received += parsed.data.data.length;
      for (const item of parsed.data.data) {
        const card = scryfallCardSchema.safeParse(item);
        // Une carte inattendue est ignorée plutôt que de bloquer toute l'extension.
        if (card.success) cards.push(card.data);
      }
      next = parsed.data.has_more ? parsed.data.next_page : undefined;
    }
    return { cards, received };
  }

  /** Scryfall répond 404 à une recherche sans résultat : ce n'est pas une erreur ici. */
  private async getJsonOrEmpty(url: string): Promise<unknown> {
    try {
      return await this.client.getJson(url);
    } catch (error) {
      if (error instanceof ScryfallError && error.status === 404) return null;
      throw error;
    }
  }
}
