import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { boundedDistance, recognizeCards, type ReadLine } from './card-scan';

const carte = (id: string, set: string, collectorNumber: string, printedName: string) =>
  makeCard({ id, set, collectorNumber, name: `${printedName} EN`, printedName, lang: 'fr' });

const CARTES = [
  carte('loup', 'bbb', '1', 'Loup des Brumes'),
  carte('golem', 'bbb', '2', 'Golem de Pierre'),
  carte('dragonnet', 'bbb', '7', 'Dragonnet'),
  carte('sphinx', 'bbb', '12', 'Sphinx des marées'),
  carte('druide', 'bbb', '13', 'Druide Sauvage'),
  carte('pieuvre', 'bbx', '1', 'Pieuvre bonus'),
];

/** Une ligne lue : chaque mot avec sa position (x de gauche à droite, 10 px par lettre). */
function ligne(...mots: [string, number][]): ReadLine {
  return {
    text: mots.map(([t]) => t).join(' '),
    words: mots.map(([text, x]) => ({ text, x0: x, x1: x + text.length * 10 })),
  };
}

/** Une ligne de texte courant, sans positions utiles. */
const texte = (t: string): ReadLine =>
  ligne(...t.split(' ').map((m, i): [string, number] => [m, i * 80]));

describe('recognizeCards', () => {
  it('trouve plusieurs cartes alignées sur une même ligne lue, par leur nom', () => {
    const rapport = recognizeCards(
      [
        texte('Loup des Brumes 2G Dragonnet 2G Sphinx des marées 2G'),
        texte('Créature : loup Créature : loup Créature : loup'),
        texte('Vol. Quand cette créature arrive, piochez une carte.'),
      ],
      CARTES,
      'bbb',
    );
    expect(rapport.findings.map((f) => [f.card.id, f.qty, f.evidence])).toEqual([
      ['loup', 1, ['nom']],
      ['dragonnet', 1, ['nom']],
      ['sphinx', 1, ['nom']],
    ]);
    expect(rapport.findings.every((f) => f.sure)).toBe(true);
  });

  it('accepte les fautes de lecture, et signale un nom seulement approché', () => {
    const rapport = recognizeCards([texte('Golern de Pierre 3 Druide Sauvaqe')], CARTES, 'bbb');
    expect(rapport.findings.map((f) => f.card.id)).toEqual(['golem', 'druide']);
    // « Golern de Pierre » est très proche : sûr ; « Druide Sauvaqe » aussi.
    expect(rapport.findings.map((f) => f.read)).toEqual([['golern de pierre'], ['druide sauvaqe']]);

    const approche = recognizeCards([texte('Dragonet')], CARTES, 'bbb');
    expect(approche.findings[0]).toMatchObject({ qty: 1, sure: false });
    expect(recognizeCards([texte('Dracula')], CARTES, 'bbb').findings).toEqual([]);
  });

  it('lit les lignes du bas et associe chaque numéro au code d’extension juste en dessous', () => {
    const rapport = recognizeCards(
      [
        ligne(['0001', 50], ['C', 100], ['0007', 650], ['R', 700], ['0001', 1250], ['R', 1300]),
        ligne(
          ['BBB', 55],
          ['FR', 100],
          ['BBB', 655],
          ['FR', 700],
          ['BBX', 1255],
          ['+', 1290],
          ['FR', 1310],
        ),
      ],
      CARTES,
      'bbb',
    );
    expect(rapport.findings.map((f) => [f.card.id, f.evidence, f.read])).toEqual([
      ['loup', ['numéro'], ['0001 C · BBB']],
      ['dragonnet', ['numéro'], ['0007 R · BBB']],
      ['pieuvre', ['numéro'], ['0001 R · BBX']],
    ]);
  });

  it('comprend l’ancien format « 12/286 R » et l’extension principale par défaut', () => {
    const rapport = recognizeCards([ligne(['12/286', 0], ['M', 80])], CARTES, 'bbb');
    expect(rapport.findings.map((f) => f.card.id)).toEqual(['sphinx']);
  });

  it('compte une carte vue par son nom et son numéro une seule fois, et les doubles deux fois', () => {
    const rapport = recognizeCards(
      [
        texte('Loup des Brumes 2G Loup des Brumes 2G'),
        ligne(['0001', 50], ['C', 100], ['0001', 650], ['C', 700]),
        ligne(['BBB', 55], ['FR', 100], ['BBB', 655], ['FR', 700]),
      ],
      CARTES,
      'bbb',
    );
    expect(rapport.findings).toHaveLength(1);
    expect(rapport.findings[0]).toMatchObject({ qty: 2, evidence: ['nom', 'numéro'], sure: true });
  });

  it('signale les numéros qui ne correspondent à aucune carte', () => {
    const rapport = recognizeCards(
      [ligne(['0999', 0], ['R', 50]), ligne(['BBB', 5], ['FR', 50])],
      CARTES,
      'bbb',
    );
    expect(rapport).toEqual({ findings: [], unknown: ['BBB 999'] });
  });
});

describe('boundedDistance', () => {
  it('calcule la distance d’édition, ou abandonne au-delà du maximum', () => {
    expect(boundedDistance('golem', 'golern', 3)).toBe(2);
    expect(boundedDistance('loup', 'loup', 0)).toBe(0);
    expect(boundedDistance('loup', 'dragonnet', 2)).toBe(Infinity);
    expect(boundedDistance('abcdef', 'uvwxyz', 2)).toBe(Infinity);
  });
});
