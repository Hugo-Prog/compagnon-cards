import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { Card } from './card';
import { hiddenVersions, versionKey } from './card-versions';

/**
 * Impression fictive : par défaut, la version courante d'une carte (cadre « 2015 », bordure
 * noire), en anglais. `oeuvre` est son illustration.
 */
function impression(id: string, numero: string, oeuvre: string, extra: Partial<Card> = {}): Card {
  return makeCard({
    id,
    collectorNumber: numero,
    oracleId: 'oracle-carte',
    illustrationId: oeuvre,
    frame: '2015',
    borderColor: 'black',
    fullArt: false,
    lang: 'en',
    ...extra,
  });
}

/** Les identifiants masqués, triés, faciles à comparer. */
const masquees = (cartes: readonly Card[], keep?: (card: Card) => boolean) =>
  [...hiddenVersions(cartes, keep)].sort();

describe('versions d’une carte dans la galerie', () => {
  it('masque l’impression brillante en anglais d’une carte déjà là en français', () => {
    // Le cas vu par Hugo : « Plaine » n° 307 en français, « Plains » n° 482 brillante en
    // anglais seulement ; puis une autre plaine, à l'illustration différente, de même.
    const plaine = { oracleId: 'oracle-plaine', typeLine: 'Basic Land — Plains', fullArt: true };
    const cartes = [
      impression('plaine-307', '307', 'pics', { ...plaine, lang: 'fr', printedName: 'Plaine' }),
      impression('plains-482', '482', 'pics', plaine),
      impression('plaine-317', '317', 'coupole', { ...plaine, fullArt: false, lang: 'fr' }),
      impression('plains-559', '559', 'coupole', { ...plaine, fullArt: false }),
    ];
    expect(masquees(cartes)).toEqual(['plains-482', 'plains-559']);
  });

  it('garde tous les terrains de base aux illustrations différentes', () => {
    const plaine = { oracleId: 'oracle-plaine', typeLine: 'Basic Land — Plains', lang: 'fr' };
    const cartes = [
      impression('plaine-a', '307', 'oeuvre-a', plaine),
      impression('plaine-b', '308', 'oeuvre-b', plaine),
      impression('plaine-c', '309', 'oeuvre-c', plaine),
    ];
    expect(masquees(cartes)).toEqual([]);
  });

  it('garde l’impression française, même à un plus grand numéro', () => {
    const cartes = [
      impression('en-49', '49', 'tour'),
      impression('fr-89', '89', 'tour', { lang: 'fr' }),
      impression('en-120', '120', 'tour'),
    ];
    expect(masquees(cartes)).toEqual(['en-120', 'en-49']);
  });

  it('sans impression française, garde le plus petit numéro de collection', () => {
    // « 9 » avant « 10 » : les numéros se comparent comme des nombres.
    const cartes = [
      impression('dix', '10', 'tour'),
      impression('neuf', '9', 'tour'),
      impression('cent', '100', 'tour'),
    ];
    expect(masquees(cartes)).toEqual(['cent', 'dix']);
  });

  it('entre deux impressions françaises, garde le plus petit numéro', () => {
    const cartes = [
      impression('fr-482', '482', 'pics', { lang: 'fr' }),
      impression('fr-307', '307', 'pics', { lang: 'fr' }),
      impression('en-600', '600', 'pics'),
    ];
    expect(masquees(cartes)).toEqual(['en-600', 'fr-482']);
  });

  it('ne confond pas une vraie variante visuelle avec la version courante', () => {
    const cartes = [
      impression('courante', '12', 'ours', { lang: 'fr' }),
      impression('sans-bordure', '301', 'ours', { borderColor: 'borderless' }),
      impression('integrale', '302', 'ours', { fullArt: true }),
      impression('cadre-etendu', '303', 'ours', { frameEffects: ['extendedart'] }),
      impression('vitrine', '304', 'ours', { frameEffects: ['showcase'] }),
      impression('ancien-cadre', '305', 'ours', { frame: '1997' }),
      impression('sans-texte', '306', 'ours', { textless: true }),
      impression('autre-oeuvre', '307', 'ours-de-nuit'),
      impression('autre-carte', '308', 'ours', { oracleId: 'oracle-autre' }),
    ];
    expect(masquees(cartes)).toEqual([]);
    // Chacune a sa clé.
    expect(new Set(cartes.map(versionKey)).size).toBe(cartes.length);
  });

  it('regroupe les variantes entre elles : deux impressions sans bordure n’en font qu’une', () => {
    const cartes = [
      impression('courante', '12', 'ours', { lang: 'fr' }),
      impression('sans-bordure', '301', 'ours', { borderColor: 'borderless' }),
      impression('sans-bordure-brillante', '401', 'ours', { borderColor: 'borderless' }),
      impression('vitrine', '304', 'ours', { frameEffects: ['legendary', 'showcase'] }),
      // Les mêmes effets, dans un autre ordre.
      impression('vitrine-brillante', '404', 'ours', { frameEffects: ['showcase', 'legendary'] }),
    ];
    expect(masquees(cartes)).toEqual(['sans-bordure-brillante', 'vitrine-brillante']);
  });

  it('tient la gravure (« etched ») pour un effet de cadre : une carte gravée reste à part', () => {
    const cartes = [
      impression('courante', '12', 'ours', { frameEffects: ['legendary'] }),
      impression('gravee', '412', 'ours', { frameEffects: ['legendary', 'etched'] }),
      impression('autre-courante', '13', 'loup', { oracleId: 'oracle-loup' }),
      impression('autre-gravee', '413', 'loup', {
        oracleId: 'oracle-loup',
        frameEffects: ['etched'],
      }),
    ];
    // Les effets de cadre diffèrent : aucune n'est masquée, chacune a sa clé.
    expect(masquees(cartes)).toEqual([]);
    expect(new Set(cartes.map(versionKey)).size).toBe(cartes.length);
  });

  it('regroupe deux impressions gravées entre elles, sans toucher à la version courante', () => {
    const cartes = [
      impression('courante', '12', 'ours', { frameEffects: ['legendary'], lang: 'fr' }),
      impression('gravee', '412', 'ours', { frameEffects: ['legendary', 'etched'] }),
      impression('gravee-bis', '512', 'ours', { frameEffects: ['etched', 'legendary'] }),
    ];
    expect(masquees(cartes)).toEqual(['gravee-bis']);
  });

  it('ne regroupe jamais une carte dont une clé manque', () => {
    const cartes = [
      // Carte réversible : pas de texte de règles commun.
      impression('sans-oracle-1', '1', 'ours', { oracleId: undefined }),
      impression('sans-oracle-2', '2', 'ours', { oracleId: undefined }),
      // Illustration pas encore connue.
      impression('sans-oeuvre-1', '3', 'x', { illustrationId: undefined }),
      impression('sans-oeuvre-2', '4', 'x', { illustrationId: undefined }),
      // Gardée avant que l'appli ne retienne le cadre : variante ou non, on ne sait pas.
      impression('sans-cadre-1', '5', 'loup', { frame: undefined }),
      impression('sans-cadre-2', '6', 'loup', { frame: undefined }),
      // Bordure inconnue : avec ou sans bordure, on ne sait pas.
      impression('sans-bordure-dite-1', '7', 'cerf', { borderColor: undefined }),
      impression('sans-bordure-dite-2', '8', 'cerf', { borderColor: undefined }),
      // Illustration intégrale ou non : pas dit.
      impression('integrale-non-dite-1', '9', 'lynx', { fullArt: undefined }),
      impression('integrale-non-dite-2', '10', 'lynx', { fullArt: undefined }),
    ];
    expect(cartes.map(versionKey)).toEqual(cartes.map(() => undefined));
    expect(masquees(cartes)).toEqual([]);
  });

  it('ne regroupe pas une carte dont une clé manque avec celle qui les a toutes', () => {
    const cartes = [
      impression('complete', '12', 'ours', { lang: 'fr' }),
      impression('sans-bordure-dite', '112', 'ours', { borderColor: undefined }),
      impression('integrale-non-dite', '212', 'ours', { fullArt: undefined }),
      impression('sans-cadre', '312', 'ours', { frame: undefined }),
      impression('sans-oeuvre', '412', 'ours', { illustrationId: undefined }),
      impression('sans-oracle', '512', 'ours', { oracleId: undefined }),
    ];
    expect(masquees(cartes)).toEqual([]);
  });

  it('regroupe des cartes sans effet de cadre : c’est le seul trait qui peut manquer', () => {
    const cartes = [
      impression('fr', '12', 'ours', { lang: 'fr', frameEffects: undefined }),
      impression('en-liste-vide', '212', 'ours', { frameEffects: [] }),
    ];
    expect(masquees(cartes)).toEqual(['en-liste-vide']);
  });

  it('ne regroupe que dans une même extension', () => {
    const cartes = [
      impression('extension', '12', 'ours', { set: 'tst' }),
      impression('feuille-bonus', '12', 'ours', { set: 'bon' }),
      impression('extension-brillante', '212', 'ours', { set: 'TST' }),
    ];
    expect(masquees(cartes)).toEqual(['extension-brillante']);
  });

  it('ne masque jamais une impression gardée : une carte possédée reste à l’écran', () => {
    const cartes = [
      impression('fr-307', '307', 'pics', { lang: 'fr' }),
      impression('en-482', '482', 'pics'),
      impression('en-600', '600', 'pics'),
    ];
    const possedees = new Set(['en-482']);
    // La brillante possédée reste, à côté de la française ; l'autre est toujours masquée.
    expect(masquees(cartes, (carte) => possedees.has(carte.id))).toEqual(['en-600']);
    // Tout garder ne masque rien.
    expect(masquees(cartes, () => true)).toEqual([]);
  });

  it('distingue les variantes d’une attraction, qui n’allument pas les mêmes numéros', () => {
    const cartes = [
      impression('stand-a', '200a', 'stand', { attractionLights: [2, 6] }),
      impression('stand-b', '200b', 'stand', { attractionLights: [3, 6] }),
      // Les mêmes numéros, donnés dans un autre ordre : la même variante.
      impression('stand-a-brillante', '500a', 'stand', { attractionLights: [6, 2] }),
    ];
    expect(masquees(cartes)).toEqual(['stand-a-brillante']);
  });

  it('donne le même résultat quel que soit l’ordre des cartes', () => {
    const cartes = [
      impression('fr-307', '307', 'pics', { lang: 'fr' }),
      impression('en-482', '482', 'pics'),
      impression('en-49', '49', 'tour'),
      impression('en-89', '89', 'tour'),
      impression('seule', '5', 'ours'),
    ];
    const attendu = ['en-482', 'en-89'];
    expect(masquees(cartes)).toEqual(attendu);
    expect(masquees([...cartes].reverse())).toEqual(attendu);
    // La même carte chargée deux fois n'est pas son propre doublon.
    expect(masquees([...cartes, ...cartes])).toEqual(attendu);
  });
});
