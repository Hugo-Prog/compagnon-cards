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
  parent_set_code: z.string().optional(),
});

export type ScryfallSet = z.infer<typeof scryfallSetSchema>;

export const scryfallSetListSchema = scryfallListSchema(scryfallSetSchema);

/** Couleurs de Scryfall. */
const colorSchema = z.enum(['W', 'U', 'B', 'R', 'G']);

/** Adresses des images d'une carte (seuls les formats utilisés par l'appli). */
const imageUrisSchema = z.object({
  small: z.url(),
  normal: z.url(),
  large: z.url().optional(),
  art_crop: z.url(),
});

/** Une face d'une carte à plusieurs faces (recto verso, partagée, aventure…). */
export const scryfallCardFaceSchema = z.object({
  name: z.string(),
  printed_name: z.string().optional(),
  mana_cost: z.string().optional(),
  type_line: z.string().optional(),
  printed_type_line: z.string().optional(),
  oracle_text: z.string().optional(),
  printed_text: z.string().optional(),
  power: z.string().optional(),
  toughness: z.string().optional(),
  loyalty: z.string().optional(),
  defense: z.string().optional(),
  colors: z.array(colorSchema).optional(),
  illustration_id: z.string().optional(),
  image_uris: imageUrisSchema.optional(),
});

/** Objet « card » : une impression d'une carte. */
export const scryfallCardSchema = z.object({
  object: z.literal('card'),
  id: z.string(),
  oracle_id: z.string().optional(),
  lang: z.string(),
  set: z.string(),
  collector_number: z.string(),
  name: z.string(),
  printed_name: z.string().optional(),
  /** Nom de collection imprimé en gros sur certaines cartes (« Doc Ock… » sur une carte Lorthos). */
  flavor_name: z.string().optional(),
  mana_cost: z.string().optional(),
  cmc: z.number().optional(),
  colors: z.array(colorSchema).optional(),
  color_identity: z.array(colorSchema),
  type_line: z.string().optional(),
  printed_type_line: z.string().optional(),
  oracle_text: z.string().optional(),
  printed_text: z.string().optional(),
  power: z.string().optional(),
  toughness: z.string().optional(),
  loyalty: z.string().optional(),
  defense: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  rarity: z.enum(['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus']),
  booster: z.boolean(),
  artist: z.string().optional(),
  security_stamp: z.string().optional(),
  border_color: z.string().optional(),
  full_art: z.boolean().optional(),
  illustration_id: z.string().optional(),
  /*
   * Ce qui distingue les versions d'une même carte : cadre (« 2015 », « 1997 »…), effets du
   * cadre (« showcase », « extendedart »…), carte sans texte, numéros allumés d'une attraction.
   * Une valeur inattendue est ignorée (`catch`) : elle ne doit pas écarter la carte entière.
   */
  frame: z.string().optional().catch(undefined),
  frame_effects: z.array(z.string()).optional().catch(undefined),
  textless: z.boolean().optional().catch(undefined),
  attraction_lights: z.array(z.number()).optional().catch(undefined),
  layout: z.string(),
  /** « highres_scan », « lowres », « placeholder » ou « missing ». */
  image_status: z.string().optional(),
  image_uris: imageUrisSchema.optional(),
  card_faces: z.array(scryfallCardFaceSchema).optional(),
  /** Identifiant du dos imprimé de la carte ; absent d'une carte à deux faces. */
  card_back_id: z.string().optional(),
});

export type ScryfallCard = z.infer<typeof scryfallCardSchema>;
export type ScryfallCardFace = z.infer<typeof scryfallCardFaceSchema>;

/**
 * Page de résultats d'une recherche de cartes. Les cartes sont validées une par une
 * ensuite : une carte inattendue ne doit pas faire échouer toute l'extension.
 */
export const scryfallCardPageSchema = scryfallListSchema(z.unknown());

/** Objet « card_symbol » de `/symbology` : un symbole et son icône (parfois absente). */
export const scryfallSymbolSchema = z.object({
  object: z.literal('card_symbol'),
  symbol: z.string(),
  svg_uri: z.url().nullish(),
});

export const scryfallSymbolListSchema = scryfallListSchema(scryfallSymbolSchema);
