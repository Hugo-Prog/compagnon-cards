import { describe, expect, it } from 'vitest';
import { MAX_SET_NAME, setNameSize, shortSetName } from './set-name';

describe('shortSetName', () => {
  it('laisse entier un nom qui tient dans la limite', () => {
    expect(shortSetName('Brumes de Test')).toBe('Brumes de Test');
    const juste = 'a'.repeat(MAX_SET_NAME);
    expect(shortSetName(juste)).toBe(juste);
    // Le nom de 58 caractères de la maquette.
    const long = 'Chroniques des Royaumes engloutis : l’Appel des profondeurs';
    // Seule l'espace avant les deux-points change : insécable, le signe reste avec son mot.
    expect(shortSetName(long)).toBe(long.replace(' :', '\u00a0:'));
  });

  it('coupe un nom trop long à la fin d’un mot, sans ponctuation qui traîne', () => {
    const nom = 'Chroniques des Royaumes engloutis : l’Appel des profondeurs et des marées';
    const court = shortSetName(nom);
    expect(court).toBe('Chroniques des Royaumes engloutis\u00a0: l’Appel des profondeurs…');
    expect(Array.from(court).length).toBeLessThanOrEqual(MAX_SET_NAME);
    expect(shortSetName('Brumes : retour', 9)).toBe('Brumes…');
    // La coupe tombe juste à la fin d'un mot : il est gardé.
    expect(shortSetName('Brumes de Test', 7)).toBe('Brumes…');
  });

  it('coupe net un mot démesuré, sans casser un caractère', () => {
    expect(shortSetName('x'.repeat(80), 10)).toBe(`${'x'.repeat(9)}…`);
    expect(shortSetName('🜂'.repeat(12), 5)).toBe('🜂🜂🜂🜂…');
  });
});

describe('setNameSize', () => {
  it('baisse d’un palier, puis de deux, quand le nom s’allonge', () => {
    expect(setNameSize('Brumes de Test')).toBe('entiere');
    expect(setNameSize('n'.repeat(34))).toBe('entiere');
    expect(setNameSize('n'.repeat(35))).toBe('reduite');
    expect(setNameSize('n'.repeat(60))).toBe('reduite');
    expect(setNameSize('n'.repeat(61))).toBe('petite');
  });

  it('compte la largeur de la police', () => {
    expect(setNameSize('n'.repeat(30), 1.5)).toBe('reduite');
    expect(setNameSize('n'.repeat(41), 1.5)).toBe('petite');
  });

  it('écrit les noms longs de la maquette à −15 % dans une tuile, à −28 % dans un bandeau', () => {
    const chroniques = 'Chroniques des Royaumes engloutis : l’Appel des profondeurs';
    const anneaux = 'The Lord of the Rings: Tales of Middle-earth';
    expect([setNameSize(chroniques), setNameSize(anneaux, 1.25)]).toEqual(['reduite', 'reduite']);
    expect(setNameSize(chroniques, 1, 'bandeau')).toBe('petite');
    expect(setNameSize(anneaux, 1.25, 'bandeau')).toBe('petite');
    // Michroma, la police la plus large de l'appli : deux paliers partout.
    expect(setNameSize('Star Trek : Voyages aux confins de la galaxie', 1.6)).toBe('petite');
  });
});
