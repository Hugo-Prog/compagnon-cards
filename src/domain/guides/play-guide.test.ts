import { describe, expect, it } from 'vitest';
import { fakeCard, fictionalPool } from '../../test/fictional-pool';
import { recommendDecks, type DeckProposal } from '../recommendation/deck-proposals';
import { playGuide } from './play-guide';

const pool = fictionalPool();
const decks = recommendDecks(pool, 'guide');

function premier<T>(items: readonly T[]): T {
  const [first] = items;
  if (first === undefined) throw new Error('liste vide');
  return first;
}

describe('playGuide', () => {
  it('compose un plan, des conseils de mulligan, des cartes clés et des pièges', () => {
    const deck = premier(decks);
    const guide = playGuide(deck);
    expect(guide.plan.length).toBeGreaterThanOrEqual(2);
    expect(guide.mulligan[0]).toMatch(/^Avec 17 terrains sur 40 cartes/);
    expect(guide.keyCards).toHaveLength(4);
    const ids = new Set(deck.spells.map((s) => s.card.id));
    for (const k of guide.keyCards) {
      expect(ids.has(k.cardId)).toBe(true);
      expect(k.advice.length).toBeGreaterThan(10);
    }
    expect(guide.pitfalls.length).toBeGreaterThanOrEqual(2);
  });

  it('donne le même guide pour le même deck', () => {
    const deck = premier(decks);
    expect(playGuide(deck)).toEqual(playGuide(deck));
  });

  it('cite les deux couleurs du deck dans le conseil de mulligan', () => {
    const deck = premier(decks.filter((d) => d.colors.length === 2));
    const text = playGuide(deck).mulligan.join(' ');
    expect(text).toContain('un terrain de chaque couleur');
  });

  it('adapte les textes au style du deck', () => {
    const base = premier(decks);
    const styles: DeckProposal['style'][] = ['aggro', 'flyers', 'control', 'midrange'];
    const plans = styles.map((style) => playGuide({ ...base, style }).plan[0]);
    expect(new Set(plans).size).toBe(4);
    expect(playGuide({ ...base, style: 'flyers' }).pitfalls[0]).toMatch(
      /Ne bloque pas avec tes créatures volantes/,
    );
  });

  it('prévient pour la couleur légère et le manque d’élimination', () => {
    const base = premier(decks);
    const sansElimination = {
      ...base,
      splash: 'B' as const,
      spells: base.spells.map((s) => ({
        ...s,
        card: { ...s.card, oracleText: '', keywords: [] },
      })),
    };
    const pitfalls = playGuide(sansElimination).pitfalls.join(' ');
    expect(pitfalls).toMatch(/Ta couleur légère \(noir\)/);
    expect(pitfalls).toMatch(/n'a pas d'élimination/);
  });

  it('signale les volants et les tours de combat d’un deck qui n’est pas volant', () => {
    const base = premier(decks);
    const volant = (name: string) =>
      fakeCard({ name, cmc: 3, keywords: ['Flying'], stats: [2, 2] }, 'R');
    const trick = (name: string) =>
      fakeCard(
        { name, cmc: 1, type: 'Instant', text: 'Target creature gets +3/+3 until end of turn.' },
        'R',
      );
    const deck: DeckProposal = {
      ...base,
      style: 'midrange',
      spells: [
        ...['Aile 1', 'Aile 2', 'Aile 3', 'Aile 4'].map((n) => ({
          card: volant(n),
          qty: 1,
          score: 3,
          reasons: [],
        })),
        ...['Ruse 1', 'Ruse 2'].map((n) => ({ card: trick(n), qty: 1, score: 2, reasons: [] })),
      ],
    };
    const guide = playGuide(deck);
    expect(guide.plan.join(' ')).toMatch(/4 créatures difficiles à bloquer/);
    expect(guide.pitfalls.join(' ')).toMatch(/garde du mana libre/);
  });
});
