import { z } from 'zod';
import keywordsJson from '../../../content/mots-cles.fr.json';
import type { KeywordDefinition } from '../../domain/keywords/keyword';

/** Schéma du fichier `content/mots-cles.fr.json`. */
export const keywordGlossarySchema = z.array(
  z.object({
    en: z.string().min(1),
    fr: z.string().min(1),
    definition: z.string().min(10),
    example: z.string().min(10),
    famille: z.enum(['capacite', 'action', 'mot-capacite', 'jeton']).default('capacite'),
  }),
);

/**
 * Charge les définitions des mots-clés rédigées par nous.
 * Le fichier est validé ici et par un test : une faute casse la CI, pas l'appli.
 */
export function loadKeywordGlossary(raw: unknown = keywordsJson): KeywordDefinition[] {
  return keywordGlossarySchema.parse(raw);
}
