import { describe, expect, it } from 'vitest';
import type { SetCardsProgress } from '../../application/cards/load-set-cards';
import { fakeProgress, fakeStage, WAITING_STAGE } from '../../test/manual-catalog';
import {
  arrivedNote,
  DONE_TEXT,
  finishedView,
  mostCards,
  progressView,
  runningView,
  stoppedView,
  widestLines,
  type ProgressWords,
} from './loading-progress';

/** Un avancement fictif : les nombres sont ceux d'une extension de 409 cartes, en trois pages. */
const enCours = (
  english = WAITING_STAGE,
  french = WAITING_STAGE,
  state: SetCardsProgress['state'] = 'running',
): SetCardsProgress => ({ state, ...fakeProgress(english, french) });

describe('progressView : ce que la barre dit d’un téléchargement', () => {
  it('ne promet rien tant qu’aucune réponse n’est arrivée', () => {
    for (const vue of [progressView(undefined), progressView(enCours())]) {
      expect(vue.indeterminate).toBe(true);
      expect(vue.before).toBe('Chargement des cartes…');
      expect(vue.pill).toBeNull();
      expect(vue.valueNow).toBeUndefined();
      expect(vue.pages).toEqual([]);
    }
  });

  it('étape 1 : les cartes en anglais, reçues sur attendues, une petite carte par page', () => {
    const vue = progressView(enCours(fakeStage(175, 409, 1, 3)));
    expect(vue.state).toBe('running');
    expect(vue.step).toBe(1);
    expect(vue.pill).toBe('Étape 1/2');
    expect(`${vue.before}${vue.count ?? ''}${vue.after}`).toBe(
      'En anglais : 175 cartes reçues sur 409',
    );
    expect(vue.english).toBeCloseTo(175 / 409);
    expect(vue.french).toBe(0);
    // La moitié gauche de la barre : 175 / 409 de 50 %.
    expect(vue.valueNow).toBe(21);
    expect(vue.valueText).toBe('Étape 1 sur 2, cartes en anglais : 175 reçues sur 409');
    expect(vue.pages).toEqual([
      { stage: 'english', received: true },
      { stage: 'english', received: false },
      { stage: 'english', received: false },
    ]);
  });

  it('accorde « carte reçue » au singulier', () => {
    const vue = progressView(enCours(fakeStage(1, 3, 1, 3)));
    expect(`${vue.before}${vue.count ?? ''}${vue.after}`).toBe('En anglais : 1 carte reçue sur 3');
    expect(vue.valueText).toBe('Étape 1 sur 2, cartes en anglais : 1 reçue sur 3');
  });

  it('étape 2 sans réponse : la moitié gauche est pleine, la droite attend', () => {
    const vue = progressView(enCours(fakeStage(409, 409, 3, 3)));
    expect(vue.step).toBe(2);
    expect(vue.pill).toBe('Étape 2/2');
    expect(vue.before).toBe('Cartes en français…');
    expect(vue.frenchWaiting).toBe(true);
    expect(vue.english).toBe(1);
    expect(vue.valueNow).toBe(50);
    // Les places de l'étape 2 ne sont pas encore connues : aucune n'est dessinée.
    expect(vue.pages.filter((page) => page.stage === 'french')).toEqual([]);
  });

  it('étape 2 : les cartes en français, sur leur propre total', () => {
    const vue = progressView(enCours(fakeStage(409, 409, 3, 3), fakeStage(175, 350, 1, 2)));
    expect(vue.pill).toBe('Étape 2/2');
    expect(`${vue.before}${vue.count ?? ''}${vue.after}`).toBe(
      'En français : 175 cartes reçues sur 350',
    );
    expect(vue.english).toBe(1);
    expect(vue.french).toBe(0.5);
    expect(vue.valueNow).toBe(75);
    expect(vue.frenchWaiting).toBe(false);
    expect(vue.pages).toHaveLength(5);
  });

  it('fini : barre pleine, toutes les petites cartes posées', () => {
    const vue = progressView(enCours(fakeStage(409, 409, 3, 3), fakeStage(350, 350, 2, 2), 'done'));
    expect(vue.state).toBe('done');
    expect(vue.before).toBe(`✓ ${DONE_TEXT}`);
    expect(vue.valueNow).toBe(100);
    expect(vue.pages.every((page) => page.received)).toBe(true);
  });

  it('arrêté à l’étape 1 : il manque des cartes, la ligne dit combien sont là', () => {
    const vue = progressView(enCours(fakeStage(350, 464, 2, 3), WAITING_STAGE, 'stopped'));
    expect(vue.state).toBe('stopped');
    expect(vue.step).toBe(1);
    expect(vue.pill).toBeNull();
    expect(vue.valueText).toBe('Chargement arrêté : 350 cartes reçues sur 464');
    expect(vue.indeterminate).toBe(false);
  });

  it('arrêté à l’étape 2 : toutes les cartes sont là, seul le français manque', () => {
    const vue = progressView(
      enCours(fakeStage(409, 409, 3, 3), fakeStage(175, 350, 1, 2), 'stopped'),
    );
    expect(vue.step).toBe(2);
    expect(vue.valueText).toBe('Cartes en français : chargement arrêté');
    expect(vue.english).toBe(1);
    expect(vue.french).toBe(0.5);
  });

  it('ne dessine jamais plus de huit petites cartes par étape', () => {
    const vue = progressView(enCours(fakeStage(175, 5250, 1, 30)));
    expect(vue.pages).toHaveLength(8);
  });
});

describe('les vues selon le moment', () => {
  it('runningView ignore l’avancement d’un arrêt qu’on vient de relancer', () => {
    const arrete = enCours(fakeStage(350, 464, 2, 3), WAITING_STAGE, 'stopped');
    expect(runningView(arrete).indeterminate).toBe(true);
    expect(runningView(arrete).state).toBe('running');
    expect(runningView(enCours(fakeStage(175, 409, 1, 3))).pill).toBe('Étape 1/2');
  });

  it('stoppedView fige la barre, même si l’avancement de l’arrêt s’est perdu', () => {
    const perdu = stoppedView(undefined);
    expect(perdu.state).toBe('stopped');
    expect(perdu.indeterminate).toBe(false);
    expect(perdu.before).toBe('Chargement arrêté');
    expect(stoppedView(enCours(fakeStage(350, 464, 2, 3), WAITING_STAGE, 'stopped')).count).toBe(
      '350',
    );
  });

  it('finishedView : la barre pleine, quel que soit le dernier avancement connu', () => {
    for (const vue of [finishedView(undefined), finishedView(enCours(fakeStage(175, 409, 1, 3)))]) {
      expect(vue.state).toBe('done');
      expect(vue.english).toBe(1);
      expect(vue.french).toBe(1);
      expect(vue.valueNow).toBe(100);
      expect(vue.valueText).toBe(DONE_TEXT);
      expect(vue.indeterminate).toBe(false);
    }
  });
});

describe('arrivedNote : les cartes d’un lot déjà arrivées', () => {
  const lot = [
    { cardId: 'a', qty: 3 },
    { cardId: 'b', qty: 1 },
    { cardId: 'c', qty: 2 },
  ];

  it('compte les exemplaires, pas les lignes', () => {
    expect(arrivedNote(lot, [{ id: 'a' }, { id: 'z' }])).toBe(
      '3 de tes 6 cartes sont déjà là, les autres arrivent.',
    );
    expect(arrivedNote(lot, [{ id: 'b' }])).toBe(
      '1 de tes 6 cartes est déjà là, les autres arrivent.',
    );
  });

  it('dit quand aucune n’est encore là, et quand elles le sont toutes', () => {
    expect(arrivedNote(lot, [])).toBe('Les 6 cartes de ton lot arrivent.');
    expect(arrivedNote(lot, [{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toBe(
      'Toutes les cartes de ton lot sont là, les dernières de l’extension arrivent.',
    );
  });
});

describe('widestLines : la place gardée pour la ligne la plus longue', () => {
  /** Une ligne ne tient dans un gabarit que si chacun de ses morceaux y tient. */
  const tientDans = (ligne: ProgressWords, gabarit: ProgressWords) =>
    (ligne.pill === null || gabarit.pill !== null) &&
    `${ligne.before}${ligne.count ?? ''}${ligne.after}`.length <=
      `${gabarit.before}${gabarit.count ?? ''}${gabarit.after}`.length;

  it('toute ligne d’un chargement de 409 cartes tient dans un des gabarits', () => {
    const lignes = [
      progressView(undefined),
      progressView(enCours(fakeStage(175, 409, 1, 3))),
      progressView(enCours(fakeStage(409, 409, 3, 3), { ...WAITING_STAGE, status: 'running' })),
      progressView(enCours(fakeStage(409, 409, 3, 3), fakeStage(175, 409, 1, 3))),
      progressView(enCours(fakeStage(409, 409, 3, 3), fakeStage(409, 409, 3, 3))),
      progressView(enCours(fakeStage(175, 409, 1, 3), WAITING_STAGE, 'stopped')),
      progressView(enCours(fakeStage(409, 409, 3, 3), fakeStage(175, 409, 1, 3), 'stopped')),
      stoppedView(undefined),
      finishedView(undefined),
    ];
    const gabarits = widestLines(409);
    for (const ligne of lignes) {
      expect(
        gabarits.some((gabarit) => tientDans(ligne, gabarit)),
        `${ligne.pill ?? ''} ${ligne.before}${ligne.count ?? ''}${ligne.after}`,
      ).toBe(true);
    }
  });

  it('autant de chiffres que le plus grand nombre, trois au moins, les plus larges', () => {
    const mots = (most: number) =>
      widestLines(most).map((l) => `${l.pill ?? ''}|${l.before}${l.count ?? ''}${l.after}`);
    expect(mots(0)).toEqual([
      'Étape 2/2|En français : 888 cartes reçues sur 888',
      '|Chargement arrêté : 888 cartes reçues sur 888',
    ]);
    expect(mots(40)).toEqual(mots(0));
    expect(mots(1203)[0]).toBe('Étape 2/2|En français : 8888 cartes reçues sur 8888');
  });

  it('mostCards : le plus grand nombre de cartes d’un avancement', () => {
    expect(mostCards(undefined)).toBe(0);
    expect(mostCards(enCours())).toBe(0);
    expect(mostCards(enCours(fakeStage(175, 409, 1, 3)))).toBe(409);
    expect(mostCards(enCours(fakeStage(409, 409, 3, 3), fakeStage(0, 1002, 0, 6)))).toBe(1002);
  });
});
