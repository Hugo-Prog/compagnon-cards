import { describe, expect, it } from 'vitest';
import { DRAWN_BACK, openingBacks } from './card-back';

const DOS = 'https://backs.test/large/a/b/dos-courant.jpg';
const AUTRE = 'https://backs.test/large/c/d/autre-dos.jpg';

describe('dos des cartes à l’ouverture', () => {
  it('montre le dos de la carte quand il est connu', () => {
    const dos = openingBacks([
      { id: 'a', backImage: DOS },
      { id: 'b', backImage: AUTRE },
    ]);
    expect(dos('a')).toEqual({ kind: 'image', url: DOS });
    expect(dos('b')).toEqual({ kind: 'image', url: AUTRE });
  });

  it('prête le dos le plus courant de l’ouverture à une carte qui n’en a pas', () => {
    const dos = openingBacks([
      { id: 'a', backImage: AUTRE },
      { id: 'b', backImage: DOS },
      { id: 'c', backImage: DOS },
      { id: 'recto-verso', backImage: undefined },
    ]);
    expect(dos('recto-verso')).toEqual({ kind: 'image', url: DOS });
    // Une carte inconnue de l'ouverture aussi.
    expect(dos('ailleurs')).toEqual({ kind: 'image', url: DOS });
  });

  it('dessine le dos « CC » quand aucune carte de l’ouverture n’a de dos connu', () => {
    const dos = openingBacks([{ id: 'a', backImage: undefined }, { id: 'b' }]);
    expect(dos('a')).toBe(DRAWN_BACK);
    expect(dos('b')).toEqual({ kind: 'dessine' });
  });
});
