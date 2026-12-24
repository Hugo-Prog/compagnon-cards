import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import styles from './styles.css?raw';
import { LOW_LANDSCAPE, PHONE_LANDSCAPE, usePhoneLandscape } from './use-phone-landscape';

/** Un écran qui dit ce qu'il est : téléphone tenu en paysage, ou non. */
function Ecran() {
  return <p>{usePhoneLandscape() ? 'téléphone couché' : 'autre écran'}</p>;
}

/** `matchMedia` simulé : seules les requêtes de `reponses` répondent ; l'écran peut tourner. */
function simulerRequetes(reponses: Set<string>) {
  const ecoutes = new Set<() => void>();
  const demandees: string[] = [];
  vi.stubGlobal('matchMedia', (query: string) => {
    demandees.push(query);
    return {
      get matches() {
        return reponses.has(query);
      },
      addEventListener: (_: string, ecoute: () => void) => ecoutes.add(ecoute),
      removeEventListener: (_: string, ecoute: () => void) => ecoutes.delete(ecoute),
    };
  });
  return {
    demandees,
    ecoutes,
    tourner(versPaysage: boolean) {
      if (versPaysage) reponses.add(PHONE_LANDSCAPE);
      else reponses.delete(PHONE_LANDSCAPE);
      act(() => {
        for (const ecoute of ecoutes) ecoute();
      });
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('usePhoneLandscape', () => {
  it('pose la requête de la feuille de style, et demande en plus un écran que l’on touche', () => {
    expect(LOW_LANDSCAPE).toBe('(orientation: landscape) and (max-height: 32rem)');
    // La même, mot pour mot, que celle des écrans que styles.css adapte au téléphone couché.
    expect(styles).toContain(`@media ${LOW_LANDSCAPE} {`);
    // Le doigt en plus : une fenêtre d'ordinateur basse n'est pas un téléphone couché.
    expect(PHONE_LANDSCAPE).toBe(
      '(orientation: landscape) and (max-height: 32rem) and (pointer: coarse)',
    );
  });

  it('reconnaît un téléphone tenu en paysage, et lui seul', () => {
    const ecran = simulerRequetes(new Set([PHONE_LANDSCAPE]));
    const { unmount } = render(<Ecran />);
    expect(screen.getByText('téléphone couché')).toBeInTheDocument();
    expect(new Set(ecran.demandees)).toEqual(new Set([PHONE_LANDSCAPE]));
    unmount();

    // Une tablette ou un ordinateur : larges, mais hauts ; un téléphone tenu droit.
    simulerRequetes(new Set(['(min-width: 48rem)', '(min-width: 64rem)']));
    const haut = render(<Ecran />);
    expect(screen.getByText('autre écran')).toBeInTheDocument();
    haut.unmount();

    // Une fenêtre d'ordinateur basse : large et basse, mais à la souris.
    simulerRequetes(new Set([LOW_LANDSCAPE, '(min-width: 48rem)', '(min-width: 64rem)']));
    render(<Ecran />);
    expect(screen.getByText('autre écran')).toBeInTheDocument();
  });

  it('suit l’écran quand il tourne, et cesse d’écouter en partant', () => {
    const ecran = simulerRequetes(new Set());
    const { unmount } = render(<Ecran />);
    expect(screen.getByText('autre écran')).toBeInTheDocument();
    expect(ecran.ecoutes.size).toBe(1);

    ecran.tourner(true);
    expect(screen.getByText('téléphone couché')).toBeInTheDocument();
    ecran.tourner(false);
    expect(screen.getByText('autre écran')).toBeInTheDocument();

    unmount();
    expect(ecran.ecoutes.size).toBe(0);
  });

  it('répond non sans `matchMedia` (navigateur très ancien)', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<Ecran />);
    expect(screen.getByText('autre écran')).toBeInTheDocument();
  });
});
