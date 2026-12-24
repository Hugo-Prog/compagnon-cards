import { describe, expect, it } from 'vitest';
import { DID_YOU_KNOW, MAX_TIP_LENGTH, tipAt, tipOrder, withNoBreakSpaces } from './did-you-know';

describe('« Le savais-tu ? » : les phrases', () => {
  it('en propose une trentaine', () => {
    expect(DID_YOU_KNOW.length).toBeGreaterThanOrEqual(30);
    expect(DID_YOU_KNOW.length).toBeLessThanOrEqual(45);
  });

  it('chacune est courte, et finit par un point', () => {
    for (const tip of DID_YOU_KNOW) {
      expect(tip.length, tip).toBeGreaterThanOrEqual(30);
      expect(tip.length, tip).toBeLessThanOrEqual(MAX_TIP_LENGTH);
      expect(tip, tip).toMatch(/\.$/);
      expect(tip.trim(), tip).toBe(tip);
    }
  });

  it('aucune n’est en double, même à la casse et à la ponctuation près', () => {
    const cle = (tip: string) =>
      tip
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    expect(new Set(DID_YOU_KNOW.map(cle)).size).toBe(DID_YOU_KNOW.length);
  });

  it('aucune ne commence comme une autre (deux phrases sur le même sujet se distinguent)', () => {
    const debuts = DID_YOU_KNOW.map((tip) => tip.slice(0, 24));
    expect(new Set(debuts).size).toBe(DID_YOU_KNOW.length);
  });

  it('écrit en typographie française : apostrophes courbes, pas de nom de l’appli ni du jeu', () => {
    for (const tip of DID_YOU_KNOW) {
      expect(tip, tip).not.toContain("'");
      expect(tip, tip).not.toMatch(/magic|gathering|wizards|scryfall/i);
      // Aucun prix : l'appli est un pur compagnon de jeu.
      expect(tip, tip).not.toMatch(/€|\$|euro|prix|cote/i);
    }
  });

  it('rien de repris d’un texte de rappel, rien d’inexact à la lettre (relecture du 24 décembre 2026)', () => {
    const toutes = DID_YOU_KNOW.join('\n');
    // Le flash et le lien de vie étaient presque mot pour mot ceux des cartes.
    expect(toutes).not.toMatch(/à tout moment où tu pourrais/);
    expect(toutes).not.toMatch(/te font gagner autant/);
    // « Autant » dit de quoi : autant de points de vie que de blessures.
    expect(toutes).not.toMatch(/tu gagnes autant de points de vie\./);
    expect(toutes).toMatch(/autant de points de vie que la créature inflige de blessures/);
    // Il y a cinq types de terrain de base, pas cinq terrains de base.
    expect(toutes).not.toMatch(/Cinq terrains de base/);
    expect(toutes).toMatch(/Cinq types de terrain de base/);
    // Une créature qui vient d'arriver peut être engagée pour un coût (convocation, équipage).
    expect(toutes).not.toMatch(/ni s’engager pour une capacité/);
    // Les cartes recto verso n'ont pas ce dos, et les formats limitent les époques.
    expect(toutes).not.toMatch(/toutes les époques/);
  });
});

describe('« Le savais-tu ? » : les espaces insécables', () => {
  it('avant « : », « ; », « ? », « ! » et à l’intérieur des guillemets ; ailleurs, rien ne change', () => {
    expect(withNoBreakSpaces('Une, deux : trois ; quatre ? Cinq ! « Six sept ».')).toBe(
      'Une, deux\u00a0: trois\u00a0; quatre\u00a0? Cinq\u00a0! «\u00a0Six sept\u00a0».',
    );
    expect(withNoBreakSpaces('Rien à changer, ici.')).toBe('Rien à changer, ici.');
  });

  it('dans les phrases de la liste, aucun signe double ne peut passer seul à la ligne', () => {
    for (const tip of DID_YOU_KNOW) {
      const shown = withNoBreakSpaces(tip);
      expect(shown, tip).not.toMatch(/ [:;?!»]|« /);
      // Chaque signe double a bien son espace (une phrase écrite sans se verrait ici).
      expect(shown, tip).not.toMatch(/[^\u00a0][:;?!»]|«[^\u00a0]/);
      // Seules les espaces changent : pas une lettre de plus ni de moins.
      expect(shown.replaceAll('\u00a0', ' '), tip).toBe(tip);
    }
  });
});

describe('« Le savais-tu ? » : l’ordre', () => {
  it('la même graine donne le même ordre, une autre graine un autre', () => {
    expect(tipOrder('hob:0')).toEqual(tipOrder('hob:0'));
    expect(tipOrder('hob:0')).not.toEqual(tipOrder('hob:1'));
  });

  it('garde toutes les phrases, une fois chacune', () => {
    const ordre = tipOrder('graine');
    expect(ordre).toHaveLength(DID_YOU_KNOW.length);
    expect([...ordre].sort()).toEqual([...DID_YOU_KNOW].sort());
  });

  it('ne montre jamais deux fois la même à la suite, même en reprenant au début', () => {
    for (const graine of ['a', 'b', 'c', 'hob:0', 'spm:3']) {
      const ordre = tipOrder(graine);
      for (let i = 0; i < ordre.length * 2 + 3; i++) {
        expect(tipAt(ordre, i + 1)).not.toBe(tipAt(ordre, i));
      }
    }
  });

  it('reprend au début après la dernière, et ne renvoie rien d’une liste vide', () => {
    const ordre = ['un', 'deux', 'trois'];
    expect(tipAt(ordre, 0)).toBe('un');
    expect(tipAt(ordre, 3)).toBe('un');
    expect(tipAt(ordre, 5)).toBe('trois');
    expect(tipAt(ordre, -1)).toBe('trois');
    expect(tipAt([], 2)).toBe('');
  });
});
