import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { countPips, evaluateCard, roundScore, rulesText } from './card-evaluation';

// Cartes fictives, écrites à la main pour chaque règle.
describe('evaluateCard', () => {
  it('reconnaît un retrait sans condition et lui donne une bonne note', () => {
    const e = evaluateCard(
      makeCard({
        name: 'Fin Brutale',
        typeLine: 'Instant',
        manaCost: '{1}{B}',
        cmc: 2,
        oracleText: 'Destroy target creature.',
        keywords: [],
        power: undefined,
        toughness: undefined,
      }),
    );
    expect(e.kind).toBe('spell');
    expect(e.roles).toEqual(['removal']);
    expect(e.score).toBe(3.5);
    expect(e.colors).toEqual(['B']);
    expect(e.reasons[0]).toMatch(/sans condition/);
  });

  it('distingue un retrait limité (blessures, -N/-N, aura qui neutralise)', () => {
    for (const oracleText of [
      'Fin Brutale deals 3 damage to any target.',
      'Target creature an opponent controls gets -2/-2 until end of turn.',
      'Enchant creature\nEnchanted creature can’t attack or block.'.replace('’', "'"),
      'Target creature you control fights target creature you don’t control.'.replace('’', "'"),
    ]) {
      const e = evaluateCard(
        makeCard({ name: 'Fin Brutale', typeLine: 'Sorcery', oracleText, keywords: [] }),
      );
      expect(e.roles, oracleText).toContain('removal');
    }
  });

  it('ne prend pas un effet sur le cimetière ou sa propre créature pour un retrait', () => {
    for (const oracleText of [
      'Exile target creature card from a graveyard.',
      'Exile target creature you control, then return it to the battlefield.',
    ]) {
      const e = evaluateCard(makeCard({ typeLine: 'Instant', oracleText, keywords: [] }));
      expect(e.roles, oracleText).not.toContain('removal');
    }
  });

  it('valorise le vol, un corps efficace et les capacités de combat', () => {
    const e = evaluateCard(
      makeCard({
        typeLine: 'Creature — Bird',
        manaCost: '{2}{W}',
        cmc: 3,
        power: '3',
        toughness: '4',
        keywords: ['Flying', 'Vigilance'],
        oracleText: 'Flying, vigilance',
      }),
    );
    expect(e.kind).toBe('creature');
    expect(e.roles).toEqual(['evasion', 'combat', 'efficient-body']);
    expect(e.score).toBe(3.5);
    expect(e.reasons.join(' ')).toMatch(/3\/4 pour 3/);
  });

  it('juge faibles un corps maigre, un défenseur et une carte trop chère', () => {
    const maigre = evaluateCard(
      makeCard({
        cmc: 4,
        manaCost: '{3}{G}',
        power: '1',
        toughness: '2',
        keywords: [],
        oracleText: '',
      }),
    );
    expect(maigre.roles).toEqual(['weak']);
    expect(maigre.score).toBe(1.5);

    const mur = evaluateCard(
      makeCard({ power: '0', toughness: '4', keywords: ['Defender'], oracleText: 'Defender' }),
    );
    expect(mur.roles).toContain('weak');

    const geant = evaluateCard(
      makeCard({
        cmc: 8,
        manaCost: '{7}{G}',
        power: '7',
        toughness: '7',
        keywords: [],
        oracleText: '',
      }),
    );
    expect(geant.reasons.join(' ')).toMatch(/Très chère/);
  });

  it('reconnaît pioche, jetons, mana, tour de combat, menace, piétinement et contresort', () => {
    const roles = (oracleText: string, typeLine = 'Sorcery', keywords: string[] = []) =>
      evaluateCard(makeCard({ oracleText, typeLine, keywords })).roles;
    expect(roles('Draw two cards.')).toEqual(['card-advantage']);
    expect(roles('Create two 1/1 white Soldier creature tokens.')).toEqual(['tokens']);
    expect(roles('Search your library for a basic land card.')).toEqual(['mana']);
    expect(roles('Target creature gets +3/+3 until end of turn.', 'Instant')).toEqual(['trick']);
    expect(roles("Target spell can't be countered.", 'Instant')).toEqual([]);
    expect(roles('Menace', 'Creature — Rogue', ['Menace'])).toContain('evasion');
    expect(roles('Trample', 'Creature — Beast', ['Trample'])).toContain('evasion');
    expect(roles('Test Bear can’t be blocked.'.replace('’', "'"), 'Creature — Bear')).toContain(
      'evasion',
    );
    expect(roles('Counter target spell unless its controller pays {3}.', 'Instant')).toEqual([
      'weak',
    ]);
  });

  it('ajoute un petit bonus de rareté', () => {
    const base = { oracleText: '', keywords: [] };
    expect(evaluateCard(makeCard({ ...base, rarity: 'mythic' })).score).toBeGreaterThan(
      evaluateCard(makeCard({ ...base, rarity: 'common' })).score,
    );
  });

  it('évalue les terrains : un terrain bicolore aide, un terrain de base ne compte pas', () => {
    const bicolore = evaluateCard(
      makeCard({
        typeLine: 'Land',
        manaCost: undefined,
        cmc: 0,
        oracleText: '{T}: Add {W} or {U}.',
        keywords: [],
      }),
    );
    expect(bicolore).toMatchObject({ kind: 'land', produces: ['W', 'U'], roles: ['mana'] });
    const plaine = evaluateCard(
      makeCard({ typeLine: 'Basic Land — Plains', cmc: 0, oracleText: '', keywords: [] }),
    );
    expect(plaine).toMatchObject({ isBasicLand: true, produces: ['W'], score: 0 });
  });

  it('lit le texte et le coût de la première face d’une carte recto verso', () => {
    const card = makeCard({
      name: 'Veilleur // Bête',
      manaCost: undefined,
      oracleText: undefined,
      typeLine: 'Creature — Human // Creature — Beast',
      faces: [
        {
          name: 'Veilleur',
          manaCost: '{1}{R}',
          typeLine: 'Creature — Human',
          oracleText: 'Veilleur deals 2 damage to any target.',
        },
        { name: 'Bête', typeLine: 'Creature — Beast', oracleText: 'Trample' },
      ],
    });
    expect(rulesText(card)).toBe('~ deals 2 damage to any target.\ntrample');
    expect(evaluateCard(card).colors).toEqual(['R']);
  });

  it('juge le corps d’une créature recto verso sur son recto', () => {
    const card = makeCard({
      name: 'Louveteau // Loup',
      cmc: 2,
      power: undefined,
      toughness: undefined,
      oracleText: undefined,
      typeLine: 'Creature — Wolf // Creature — Werewolf',
      faces: [
        {
          name: 'Louveteau',
          manaCost: '{1}{G}',
          typeLine: 'Creature — Wolf',
          power: '3',
          toughness: '3',
        },
        { name: 'Loup', typeLine: 'Creature — Werewolf', power: '4', toughness: '4' },
      ],
    });
    const reasons = evaluateCard(card).reasons.join(' ');
    expect(reasons).toContain('Corps efficace pour son coût (3/3 pour 2)');
    expect(reasons).not.toContain('0/0');
  });
});

describe('outils', () => {
  it('compte les symboles de couleur, hybrides pour moitié', () => {
    expect(countPips('{1}{B}{B}')).toMatchObject({ B: 2, W: 0 });
    expect(countPips('{W/U}{G}')).toMatchObject({ W: 0.5, U: 0.5, G: 1 });
    expect(countPips('')).toMatchObject({ W: 0, U: 0, B: 0, R: 0, G: 0 });
  });

  it('arrondit au demi-point entre 0 et 5', () => {
    expect(roundScore(3.26)).toBe(3.5);
    expect(roundScore(3.2)).toBe(3);
    expect(roundScore(-1)).toBe(0);
    expect(roundScore(9)).toBe(5);
  });
});
