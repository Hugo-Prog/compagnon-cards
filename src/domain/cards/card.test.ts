import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { displayName, frontImages } from './card';

describe('Card', () => {
  it('affiche le nom imprimé (français) en priorité', () => {
    expect(displayName({ name: 'Test Bear', printedName: 'Ours de test' })).toBe('Ours de test');
    expect(displayName({ name: 'Test Bear' })).toBe('Test Bear');
  });

  it('prend les images de la première face pour une carte recto verso', () => {
    const recto = makeCard().images;
    const carte = makeCard({
      images: undefined,
      faces: [
        { name: 'Recto', typeLine: 'Creature', images: recto },
        { name: 'Verso', typeLine: 'Creature' },
      ],
    });
    expect(frontImages(carte)).toBe(recto);
    expect(frontImages(makeCard({ images: undefined }))).toBeUndefined();
  });
});
