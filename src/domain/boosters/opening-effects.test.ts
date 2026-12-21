import { describe, expect, it } from 'vitest';
import {
  RANDOM_EFFECTS,
  SEAL_TOUCHES,
  effectForGesture,
  gestureOutcome,
  minSignatures,
  sealedPlan,
  type BoosterPlan,
} from './opening-effects';

/** Des graines fictives, assez nombreuses pour que les proportions se voient. */
const graines = Array.from({ length: 400 }, (_, i) => `graine-${String(i)}`);

describe('plan d’un scellé', () => {
  it('donne le même plan pour la même graine', () => {
    expect(sealedPlan('soirée', 'bd')).toEqual(sealedPlan('soirée', 'bd'));
    expect(sealedPlan('soirée', 'bd', { firstEver: true })).toEqual(
      sealedPlan('soirée', 'bd', { firstEver: true }),
    );
    // Une autre graine donne (presque toujours) un autre plan.
    const differents = graines.filter(
      (g) => JSON.stringify(sealedPlan(g, 'bd')) !== JSON.stringify(sealedPlan('soirée', 'bd')),
    );
    expect(differents.length).toBeGreaterThan(300);
  });

  it('prévoit 6 boosters, dont au moins 2 signatures', () => {
    for (const graine of graines) {
      const plan = sealedPlan(graine, 'parchemin');
      expect(plan).toHaveLength(6);
      expect(plan.filter((b) => b.effect === 'parchemin').length).toBeGreaterThanOrEqual(2);
      for (const booster of plan) {
        expect(['parchemin', ...RANDOM_EFFECTS]).toContain(booster.effect);
      }
    }
  });

  it('donne la signature au tout premier booster jamais ouvert dans l’extension, sans sceau', () => {
    for (const graine of graines) {
      const [premier] = sealedPlan(graine, 'cristal', { firstEver: true });
      expect(premier).toEqual({ effect: 'cristal', seal: false });
    }
  });

  it('ne donne pas trop souvent la signature : une chance sur quatre au-delà du minimum', () => {
    const plans = graines.map((g) => sealedPlan(g, 'bd'));
    const signatures = plans.flat().filter((b) => b.effect === 'bd').length;
    // Environ 1/4 de 6, relevé par le minimum de 2 : autour de 2,3 par scellé, loin de la moitié.
    const parScelle = signatures / plans.length;
    expect(parScelle).toBeGreaterThan(2);
    expect(parScelle).toBeLessThan(2.8);
    // Les autres effets sortent tous.
    const autres = new Set(plans.flat().map((b) => b.effect));
    for (const effet of RANDOM_EFFECTS) expect(autres).toContain(effet);
  });

  it('pose un sceau de cire sur environ un booster sur six', () => {
    const boosters = graines.flatMap((g) => sealedPlan(g, 'bd'));
    const scelles = boosters.filter((b) => b.seal).length / boosters.length;
    expect(scelles).toBeGreaterThan(0.12);
    expect(scelles).toBeLessThan(0.22);
  });

  it('ramène le minimum de signatures au nombre de boosters', () => {
    expect(minSignatures(6)).toBe(2);
    expect(minSignatures(1)).toBe(1);
    expect(minSignatures(3)).toBe(1);
    expect(minSignatures(12)).toBe(4);
    const seul = sealedPlan('x', 'bd', { count: 1 });
    expect(seul).toHaveLength(1);
    expect(seul[0]?.effect).toBe('bd');
  });
});

describe('effet de chaque geste', () => {
  const prevu: BoosterPlan = { effect: 'bd', seal: false };
  const scelle: BoosterPlan = { effect: 'bd', seal: true };
  const bas = () => 0.1;
  const haut = () => 0.9;

  it('associe chaque glissement à son effet', () => {
    expect(effectForGesture('haut', prevu, bas)).toBe('tirer');
    expect(effectForGesture('haut', prevu, haut)).toBe('couper');
    expect(effectForGesture('travers', prevu, bas)).toBe('arracher');
    expect(effectForGesture('bas-haut', prevu, bas)).toBe('dematerialisation');
    expect(effectForGesture('fronde', prevu, bas)).toBe('fronde');
    expect(effectForGesture('appui-long', prevu, bas)).toBe('charge');
    expect(effectForGesture('secousse', prevu, bas)).toBe('secouer');
    expect(effectForGesture('sceau', scelle, bas)).toBe('sceau');
  });

  it('suit le plan pour le toucher et le bouton « Ouvrir »', () => {
    expect(effectForGesture('toucher', prevu, bas)).toBe('bd');
    expect(effectForGesture('ouvrir', { effect: 'fronde', seal: false }, bas)).toBe('fronde');
  });

  it('sur un booster scellé, le toucher va au sceau ; « Ouvrir » ouvre toujours', () => {
    expect(effectForGesture('toucher', scelle, bas)).toBeNull();
    expect(effectForGesture('ouvrir', scelle, bas)).toBe('bd');
  });
});

describe('sceau de cire', () => {
  const scelle: BoosterPlan = { effect: 'tirer', seal: true };
  const libre: BoosterPlan = { effect: 'tirer', seal: false };
  const bas = () => 0.1;

  it('se fissure à chaque toucher, puis se brise au troisième et ouvre le booster', () => {
    expect(SEAL_TOUCHES).toBe(3);
    expect(gestureOutcome('toucher', scelle, 0, bas)).toEqual({ kind: 'sceau', touches: 1 });
    expect(gestureOutcome('toucher', scelle, 1, bas)).toEqual({ kind: 'sceau', touches: 2 });
    expect(gestureOutcome('toucher', scelle, 2, bas)).toEqual({ kind: 'ouvrir', effect: 'sceau' });
  });

  it('laisse les autres gestes et « Ouvrir » ouvrir un booster scellé', () => {
    expect(gestureOutcome('travers', scelle, 1, bas)).toEqual({
      kind: 'ouvrir',
      effect: 'arracher',
    });
    expect(gestureOutcome('ouvrir', scelle, 0, bas)).toEqual({ kind: 'ouvrir', effect: 'tirer' });
  });

  it('ouvre au toucher, avec l’effet prévu, un booster sans sceau', () => {
    expect(gestureOutcome('toucher', libre, 0, bas)).toEqual({ kind: 'ouvrir', effect: 'tirer' });
  });
});
