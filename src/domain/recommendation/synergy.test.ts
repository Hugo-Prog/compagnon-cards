import { describe, expect, it } from 'vitest';
import type { Card } from '../cards/card';
import { makeCard } from '../../test/fixtures';
import { creatureTypes, findSynergies, synergyBonusByCard } from './synergy';

let next = 0;
const card = (overrides: Partial<Card>) => {
  next += 1;
  return makeCard({
    id: `c${next}`,
    name: `Carte ${next}`,
    oracleText: '',
    keywords: [],
    ...overrides,
  });
};
const spiders = (n: number) =>
  Array.from({ length: n }, () => card({ typeLine: 'Creature — Human Spider' }));

describe('creatureTypes', () => {
  it('lit les types de créature, faces comprises', () => {
    expect(creatureTypes(card({ typeLine: 'Creature — Human Spider' }))).toEqual([
      'Human',
      'Spider',
    ]);
    expect(creatureTypes(card({ typeLine: 'Instant' }))).toEqual([]);
    expect(
      creatureTypes(
        card({
          typeLine: 'Creature — Human // Creature — Beast',
          faces: [
            { name: 'A', typeLine: 'Creature — Human' },
            { name: 'B', typeLine: 'Creature — Beast' },
          ],
        }),
      ),
    ).toEqual(['Human', 'Beast']);
  });
});

describe('findSynergies', () => {
  it('trouve une synergie tribale à partir de trois cartes du type', () => {
    const chef = card({
      typeLine: 'Creature — Spider',
      oracleText: 'Other Spiders you control get +1/+1.',
    });
    expect(findSynergies([chef, ...spiders(2)])).toEqual([]);
    const s = findSynergies([chef, ...spiders(4)]);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ cardId: chef.id, bonus: 0.45 });
    expect(s[0]?.reason).toMatch(/Récompense les Spider : 4 cartes/);
  });

  it('reconnaît les thèmes vol, marqueurs +1/+1, éphémères et artefacts', () => {
    const volants = Array.from({ length: 3 }, () => card({ keywords: ['Flying'] }));
    const marqueurs = Array.from({ length: 3 }, () =>
      card({ oracleText: 'When this enters, put a +1/+1 counter on target creature.' }),
    );
    const sorts = Array.from({ length: 3 }, () => card({ typeLine: 'Instant' }));
    const artefacts = Array.from({ length: 3 }, () => card({ typeLine: 'Artifact' }));
    const payoffs = [
      card({ oracleText: 'Creatures you control with flying get +1/+0.' }),
      card({ oracleText: 'Each creature you control with a +1/+1 counter on it has trample.' }),
      card({ oracleText: 'Whenever you cast an instant or sorcery spell, scry 1.' }),
      card({ oracleText: 'This gets +1/+1 for each artifact you control.' }),
    ];
    const s = findSynergies([...volants, ...marqueurs, ...sorts, ...artefacts, ...payoffs]);
    const reasons = payoffs.map((p) => s.find((x) => x.cardId === p.id)?.reason);
    expect(reasons[0]).toMatch(/le vol/);
    expect(reasons[1]).toMatch(/marqueurs \+1\/\+1/);
    expect(reasons[2]).toMatch(/éphémères/);
    expect(reasons[3]).toMatch(/artefacts/);
  });

  it('pénalise une aura sans assez de créatures, mais pas une aura de retrait', () => {
    const aura = card({
      typeLine: 'Enchantment — Aura',
      oracleText: 'Enchanted creature gets +2/+2.',
    });
    const prison = card({
      typeLine: 'Enchantment — Aura',
      oracleText: "Enchanted creature can't attack or block.",
    });
    const s = findSynergies([aura, prison, ...spiders(5)]);
    expect(s).toEqual([expect.objectContaining({ cardId: aura.id, bonus: -0.5 })]);
    expect(findSynergies([aura, ...spiders(13)])).toEqual([]);
  });

  it('ne compte qu’une fois une carte présente en plusieurs exemplaires et plafonne le bonus', () => {
    const chef = card({
      typeLine: 'Creature — Spider',
      oracleText: 'Spiders you control get +1/+1.',
    });
    const s = findSynergies([chef, chef, ...spiders(12)]);
    expect(s.filter((x) => x.cardId === chef.id)).toHaveLength(1);
    expect(synergyBonusByCard(s).get(chef.id)).toBe(0.8);
  });
});
