import { describe, expect, it } from 'vitest';
import { fakeScryfallCard } from '../../test/scryfall-fakes';
import { toCard } from './mappers';
import { scryfallCardSchema } from './schemas';

/** Carte Scryfall fictive, validée par le schéma comme le fait le catalogue. */
const parse = (overrides: Record<string, unknown> = {}) =>
  scryfallCardSchema.parse(fakeScryfallCard(overrides));

describe('toCard', () => {
  it('reporte le marquage « moment de l’histoire » de Scryfall', () => {
    expect(toCard(parse({ story_spotlight: true })).storySpotlight).toBe(true);
    expect(toCard(parse({ story_spotlight: false })).storySpotlight).toBe(false);
  });

  it('considère une carte sans ce champ comme hors de l’histoire', () => {
    const card = toCard(parse());
    expect(card.storySpotlight).toBe(false);
    // Toujours renseigné : seul un ancien cache n'a pas le champ.
    expect('storySpotlight' in card).toBe(true);
  });

  it('refuse un marquage qui n’est pas un booléen', () => {
    expect(scryfallCardSchema.safeParse(fakeScryfallCard({ story_spotlight: 'oui' })).success).toBe(
      false,
    );
  });
});
