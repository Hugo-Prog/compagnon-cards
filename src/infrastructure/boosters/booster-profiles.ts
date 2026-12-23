import { z } from 'zod';
import type { BoosterProfile } from '../../domain/boosters/booster-profile';
import { SLOT_BORDERS, SLOT_FILTERS, SLOT_PRINTINGS } from '../../domain/boosters/booster-profile';

const RARITIES = ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus'] as const;

/** Schéma d'un fichier `booster-profiles/<code>.json`. */
export const boosterProfileSchema = z.strictObject({
  set: z.string().regex(/^[a-z0-9]+$/, 'code d’extension en minuscules'),
  version: z.literal(1),
  source: z.url({ protocol: /^https$/ }),
  notes: z.string().trim().min(1).optional(),
  slots: z
    .array(
      z.strictObject({
        label: z.string().min(1),
        count: z.number().int().min(1),
        options: z
          .array(
            z.strictObject({
              weight: z.number().positive(),
              rarity: z.array(z.enum(RARITIES)).min(1).optional(),
              foil: z.boolean().optional(),
              filter: z.enum(SLOT_FILTERS).optional(),
              printing: z.enum(SLOT_PRINTINGS).optional(),
              border: z.enum(SLOT_BORDERS).optional(),
              // Nom d'un effet de cadre chez Scryfall : des minuscules, sans espace ni tiret.
              frameEffect: z
                .string()
                .regex(/^[a-z]+$/)
                .optional(),
              fullArt: z.boolean().optional(),
              set: z
                .string()
                .regex(/^[a-z0-9]+$/)
                .optional(),
              collectorNumbers: z
                .strictObject({ from: z.number().int().min(1), to: z.number().int().min(1) })
                .refine((r) => r.from <= r.to, 'plage de numéros à l’envers')
                .optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});

/**
 * Lit et vérifie un profil ; une faute de saisie (clé mal orthographiée comprise) lève une
 * erreur claire.
 */
export function parseBoosterProfile(raw: unknown): BoosterProfile {
  return boosterProfileSchema.parse(raw) as BoosterProfile;
}

/** Fichiers de profils livrés avec l'appli, par chemin. */
const FILES = import.meta.glob<unknown>('/booster-profiles/*.json', {
  eager: true,
  import: 'default',
});

/**
 * Profils de boosters livrés avec l'appli, par code d'extension. Chaque fichier doit porter le
 * nom de son extension (`fdn.json` pour `"set": "fdn"`) ; le test des profils le vérifie, pour
 * qu'une faute casse la CI et non l'appli.
 */
export function bundledBoosterProfiles(
  files: Record<string, unknown> = FILES,
): Map<string, BoosterProfile> {
  const profiles = new Map<string, BoosterProfile>();
  for (const [path, raw] of Object.entries(files)) {
    const profile = parseBoosterProfile(raw);
    const name = /([^/]+)\.json$/.exec(path)?.[1];
    if (name !== profile.set) {
      throw new Error(`${path} : le fichier doit s’appeler ${profile.set}.json`);
    }
    profiles.set(profile.set, profile);
  }
  return profiles;
}
