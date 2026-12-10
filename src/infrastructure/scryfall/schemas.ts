import { z } from 'zod';

/**
 * Schémas zod des réponses Scryfall utilisées par l'appli.
 * Seuls les champs utiles sont décrits ; zod ignore les autres.
 * Référence : https://scryfall.com/docs/api
 */

/** Objet « error » renvoyé par Scryfall avec un code HTTP d'erreur. */
export const scryfallErrorSchema = z.object({
  object: z.literal('error'),
  status: z.number().int(),
  code: z.string(),
  details: z.string(),
});

/** Objet « list » : une page de résultats, éventuellement suivie d'autres. */
export function scryfallListSchema<T extends z.ZodType>(item: T) {
  return z.object({
    object: z.literal('list'),
    data: z.array(item),
    has_more: z.boolean(),
    next_page: z.url().optional(),
  });
}

/** Objet « set » : une extension. */
export const scryfallSetSchema = z.object({
  object: z.literal('set'),
  code: z.string().min(1),
  name: z.string().min(1),
  released_at: z.iso.date().optional(),
  set_type: z.string(),
  card_count: z.number().int().nonnegative(),
  digital: z.boolean(),
  icon_svg_uri: z.url(),
});

export type ScryfallSet = z.infer<typeof scryfallSetSchema>;

export const scryfallSetListSchema = scryfallListSchema(scryfallSetSchema);
