import { z } from 'zod';
import {
  SIGNATURE_OPENINGS,
  STYLE_FONTS,
  STYLE_SHAPES,
  type SetStyleSheet,
} from '../../domain/sets/set-style';

const channel = z.number().int().min(0).max(255);
const cssColor = z
  .string()
  .regex(/^(#[0-9a-f]{3,8}|var\(--[a-z-]+\))$/i, 'couleur « #rrggbb » ou « var(--nom) »');

/** Schéma d'un fichier `ambiances/<code>.json`. */
export const setStyleSheetSchema = z.strictObject({
  set: z.string().regex(/^[a-z0-9]+$/, 'code d’extension en minuscules'),
  version: z.literal(1),
  styles: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]+$/),
        label: z.string().min(1),
        tone: z.enum(['sombre', 'clair']),
        gradient: z.tuple([channel, channel, channel]),
        background: cssColor,
        title: cssColor,
        accent: cssColor,
        font: z.enum(STYLE_FONTS).optional(),
        uppercase: z.boolean().optional(),
        shape: z.enum(STYLE_SHAPES).optional(),
      }),
    )
    .min(1),
  representatives: z.array(z.string().regex(/^[a-z0-9]+\/[^\s/]+$/, 'clé « code/numéro »')),
  /** L'ouverture signature de l'extension. */
  ouverture: z.enum(SIGNATURE_OPENINGS).optional(),
  /** Noms de personnages, lieux, vaisseaux qui évoquent l'extension. */
  motsCles: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .max(40)
        .regex(/[\p{L}\p{N}]/u, 'au moins une lettre ou un chiffre'),
    )
    .max(40)
    .optional(),
});

/** Lit et vérifie une fiche ; une faute de saisie lève une erreur claire. */
export function parseSetStyleSheet(raw: unknown): SetStyleSheet {
  return setStyleSheetSchema.parse(raw);
}

/** Fiches livrées avec l'appli, par chemin. */
const FILES = import.meta.glob<unknown>('/ambiances/*.json', { eager: true, import: 'default' });

/**
 * Fiches de style livrées avec l'appli, par code d'extension. Chaque fichier porte le nom de son
 * extension (`hob.json` pour `"set": "hob"`) ; le test des fiches le vérifie.
 */
export function bundledSetStyleSheets(
  files: Record<string, unknown> = FILES,
): Record<string, SetStyleSheet> {
  const sheets: Record<string, SetStyleSheet> = {};
  for (const [path, raw] of Object.entries(files)) {
    const sheet = parseSetStyleSheet(raw);
    const name = /([^/]+)\.json$/.exec(path)?.[1];
    if (name !== sheet.set) {
      throw new Error(`${path} : le fichier doit s’appeler ${sheet.set}.json`);
    }
    sheets[sheet.set] = sheet;
  }
  return sheets;
}
