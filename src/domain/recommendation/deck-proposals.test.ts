import { describe, expect, it } from 'vitest';
import type { PoolCard } from '../collection/pool';
import { fakeCard, fictionalPool } from '../../test/fictional-pool';
import {
  createDeckAnalyzer,
  deckName,
  plural,
  recommendDecks,
  styleOf,
  toEntries,
  type DeckProposal,
} from './deck-proposals';

const spellCount = (d: DeckProposal) => d.spells.reduce((sum, c) => sum + c.qty, 0);
const landCount = (d: DeckProposal) =>
  Object.values(d.basics).reduce((a, b) => a + b, 0) +
  d.nonbasicLands.reduce((sum, c) => sum + c.qty, 0);

/** Réserve rouge-verte, une carte noire très forte et, au choix, un terrain qui produit du noir. */
function rgWithBlackBomb(withLand: boolean): PoolCard[] {
  const rg = fictionalPool().filter((p) => ['R', 'G'].includes(p.card.colors[0] ?? ''));
  const bomb = fakeCard(
    {
      name: 'Ombre Fatale',
      cmc: 4,
      type: 'Instant',
      text: 'Destroy target creature.',
      rarity: 'rare',
    },
    'B',
  );
  const land = fakeCard({
    name: 'Marais Sylvestre',
    cmc: 0,
    type: 'Land',
    text: '{T}: Add {B} or {G}.',
  });
  return [...rg, { card: bomb, qty: 1 }, ...(withLand ? [{ card: land, qty: 1 }] : [])];
}

describe('recommendDecks', () => {
  const pool = fictionalPool();
  const decks = recommendDecks(pool, 'graine');

  it('propose trois decks de 40 cartes, du meilleur au moins bon', () => {
    expect(decks).toHaveLength(3);
    expect(decks[0]?.id).toBe('RG');
    expect(decks[0]?.name).toMatch(/^Rouge-vert /);
    for (const d of decks) {
      expect(spellCount(d)).toBe(23);
      expect(landCount(d)).toBe(17);
    }
    const scores = decks.map((d) => d.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('donne des decks assez différents (15 cartes en commun au plus)', () => {
    const names = (d: DeckProposal) =>
      d.spells.flatMap((c) => Array<string>(c.qty).fill(c.card.id));
    for (const [i, a] of decks.entries()) {
      for (const b of decks.slice(i + 1)) {
        const rest = names(b);
        const common = names(a).filter((id) => {
          const k = rest.indexOf(id);
          if (k >= 0) rest.splice(k, 1);
          return k >= 0;
        });
        expect(common.length).toBeLessThanOrEqual(15);
      }
    }
    expect(new Set(decks.map((d) => d.id)).size).toBe(3);
  });

  it('explique chaque deck (3 à 5 raisons) et chaque carte', () => {
    for (const d of decks) {
      expect(d.reasons.length).toBeGreaterThanOrEqual(3);
      expect(d.reasons.length).toBeLessThanOrEqual(5);
      expect(d.reasons.some((r) => r.includes('% de chances'))).toBe(true);
      for (const c of d.spells) expect(c.reasons.length).toBeGreaterThan(0);
    }
    expect(decks[0]?.reasons.join(' ')).toMatch(/cartes de retrait/);
  });

  it('explique les bonnes cartes écartées', () => {
    const autre = decks.find((d) => !d.colors.includes('R'));
    expect(autre?.leftOut.find((l) => l.card.name === 'Braise Fin')?.reason).toBe(
      'Bonne carte, mais rouge, hors des couleurs du deck.',
    );
  });

  it('donne les statistiques du deck, simulation comprise', () => {
    const stats = decks[0]?.stats;
    expect(stats?.curve.reduce((a, b) => a + b, 0)).toBe(23);
    expect(stats?.creatures).toBeGreaterThanOrEqual(14);
    expect(stats?.colorsByTurnThree).toBeGreaterThan(0.6);
    expect(stats?.simulation.games).toBe(500);
  });

  it('se rejoue à l’identique avec la même graine', () => {
    expect(recommendDecks(pool, 'graine')).toEqual(decks);
  });

  it('ajoute une touche de couleur pour une carte forte quand un terrain produit ce mana', () => {
    const [first] = recommendDecks(rgWithBlackBomb(true), 'splash');
    expect(first?.id).toBe('RG+b');
    expect(first?.name).toMatch(/^Rouge-vert .*, touche de noir$/);
    expect(first?.nonbasicLands.map((l) => l.card.name)).toEqual(['Marais Sylvestre']);
    expect(first?.basics.B).toBe(2);
    expect(first?.reasons.join(' ')).toMatch(/Touche de noir pour Ombre Fatale, avec 3 sources/);
    const bomb = first?.spells.find((c) => c.card.name === 'Ombre Fatale');
    expect(bomb?.reasons).toContain(
      'Carte de la couleur légère : à jouer quand le mana le permet.',
    );
  });

  it('ne touche pas une couleur sans rien pour produire son mana', () => {
    const [first] = recommendDecks(rgWithBlackBomb(false), 'sans-terrain');
    expect(first?.id).toBe('RG');
    expect(first?.leftOut[0]).toMatchObject({
      reason: 'Bonne carte, mais seule carte noire du lot.',
    });
  });

  it('propose quand même un deck incomplet, en disant ce qui manque', () => {
    const few = fictionalPool()
      .filter((p) => p.card.colors[0] === 'R')
      .slice(0, 5);
    const result = recommendDecks(few, 'petit');
    expect(result).toHaveLength(1);
    expect(result[0]?.reasons[0]).toMatch(/^Il manque \d+ cartes jouables/);
  });

  it('ne propose rien sans aucun sort', () => {
    expect(recommendDecks([], 'vide')).toEqual([]);
    const land = fakeCard({ name: 'Plaine', cmc: 0, type: 'Basic Land — Plains' });
    expect(recommendDecks([{ card: land, qty: 3 }], 'terrains')).toEqual([]);
  });

  it('laisse les jetons hors des decks', () => {
    const jeton = {
      ...fakeCard({ name: 'Araignée', cmc: 0 }, 'G'),
      layout: 'token',
      typeLine: 'Token Creature — Spider',
    };
    expect(toEntries([{ card: jeton, qty: 3 }])).toEqual([]);
    const pool = [...fictionalPool(), { card: jeton, qty: 3 }];
    for (const deck of recommendDecks(pool, 'jetons')) {
      expect(deck.spells.some(({ card }) => card.id === jeton.id)).toBe(false);
    }
  });

  it('répond vite, même pour une grosse réserve', () => {
    const big = fictionalPool().map((p) => ({ ...p, qty: p.qty * 2 }));
    const start = performance.now();
    recommendDecks(big, 'gros');
    // Sur téléphone, l'objectif est moins de 2 s ; ici la machine de test est plus rapide.
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('style et nom', () => {
  const creatures = (n: number, cmc: number, keywords: string[] = []) =>
    Array.from({ length: n }, () => ({
      card: fakeCard({ name: 'Bête', cmc, stats: [cmc, cmc], keywords }, 'R'),
      qty: 1,
    }));
  const removal = (n: number) =>
    Array.from({ length: n }, () => ({
      card: fakeCard(
        { name: 'Fin', cmc: 3, type: 'Sorcery', text: 'Destroy target creature.' },
        'B',
      ),
      qty: 1,
    }));

  it('reconnaît les styles agressif, volant, contrôle et milieu de partie', () => {
    expect(styleOf(toEntries([...creatures(16, 2), ...removal(7)]))).toBe('aggro');
    expect(styleOf(toEntries([...creatures(8, 4, ['Flying']), ...creatures(8, 4)]))).toBe('flyers');
    expect(styleOf(toEntries([...creatures(12, 4), ...removal(6)]))).toBe('control');
    expect(styleOf(toEntries(creatures(16, 4)))).toBe('midrange');
  });

  it('compose le nom à partir des couleurs, du style et de la couleur légère', () => {
    expect(deckName(['W', 'U'], 'flyers')).toBe('Blanc-bleu volant');
    expect(deckName(['R'], 'aggro', 'B')).toBe('Rouge agressif, touche de noir');
    expect(deckName([], 'control')).toBe('Incolore de contrôle');
  });
});

describe('plural', () => {
  it('accorde le nom avec le nombre', () => {
    expect(plural(0, 'carte')).toBe('0 carte');
    expect(plural(1, 'carte')).toBe('1 carte');
    expect(plural(3, 'créature')).toBe('3 créatures');
  });
});

describe('createDeckAnalyzer', () => {
  const pool = fictionalPool();
  const analyzer = createDeckAnalyzer(pool, 'analyse');
  const [best] = recommendDecks(pool, 'analyse');
  const deck = (best?.spells ?? []).map(({ card, qty }) => ({ card, qty }));

  it('retrouve la même analyse qu’à la proposition', () => {
    const again = analyzer.analyze(deck);
    expect(again.id).toBe(best?.id);
    expect(again.basics).toEqual(best?.basics);
    expect(again.stats.curve).toEqual(best?.stats.curve);
    expect(again.adjustments).toEqual([]);
  });

  it('donne les mêmes chiffres de simulation, quel que soit l’ordre des cartes', () => {
    expect(analyzer.analyze(deck).stats.simulation).toEqual(best?.stats.simulation);
    expect(analyzer.analyze([...deck].reverse()).stats.simulation).toEqual(best?.stats.simulation);
  });

  it('calcule la réserve : le lot moins le deck', () => {
    const reserve = analyzer.reserve(deck);
    const total = (list: { qty: number }[]) => list.reduce((s, p) => s + p.qty, 0);
    expect(total(reserve)).toBe(total(pool) - 23);
    expect(reserve.every((p) => p.qty > 0)).toBe(true);
  });

  it('propose les meilleurs remplaçants d’une carte, du meilleur au moins bon', () => {
    const weakest = [...(best?.spells ?? [])].sort((a, b) => a.score - b.score)[0];
    const options = analyzer.swapOptions(deck, weakest?.card.id ?? '', 3);
    expect(options).toHaveLength(3);
    const deltas = options.map((o) => o.delta);
    expect([...deltas].sort((a, b) => b - a)).toEqual(deltas);
    for (const o of options) {
      if (o.delta > 0) expect(o.reason).toMatch(/ remplace /);
      else expect(o.reason).toBeUndefined();
    }
    expect(analyzer.swapOptions(deck, 'absente')).toEqual([]);
  });

  it('remarque une couleur légère dans un deck modifié à la main', () => {
    const black = pool.find((p) => p.card.name === 'Ombre Errant');
    if (black === undefined) throw new Error('carte manquante');
    const touched = analyzer.analyze([{ card: black.card, qty: 1 }, ...deck.slice(1)]);
    expect(touched.splash).toBe('B');
    expect(touched.id).toBe('RG+b');
    expect(touched.basics.B).toBeGreaterThanOrEqual(2);
  });
});
