import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OpeningEffect } from '../../../domain/boosters/opening-effects';
import { CHARGED_EFFECT_MS, FADE_EFFECT_MS, OPENING_EFFECTS } from './effects';
import { OpeningStage } from './OpeningStage';

/*
 * La scène d'ouverture, seule : l'effet se déclenche (classe et décors), finit à sa durée
 * (`onDone`) et ne laisse rien derrière lui si la scène disparaît avant la fin.
 */

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function jouer(effect: OpeningEffect, options: { motion?: boolean; charged?: boolean } = {}) {
  const onDone = vi.fn();
  const view = render(
    <OpeningStage
      effect={effect}
      motion={options.motion ?? true}
      charged={options.charged}
      styleVariables={{ '--bandeau-rgb': '20 26 58' }}
      sachet={<div className="sachet">sachet</div>}
      pile={<div className="paquet">cartes</div>}
      onDone={onDone}
    />,
  );
  const stage = view.container.querySelector<HTMLElement>('.ouverture');
  if (!stage) throw new Error('scène absente');
  return { ...view, stage, onDone };
}

describe('scène d’ouverture', () => {
  it.each<OpeningEffect>(['tirer', 'arracher', 'bd', 'cristal'])(
    'joue l’effet « %s » puis annonce la fin, à sa durée',
    (effect) => {
      const { stage, onDone } = jouer(effect);
      expect(stage).toHaveClass(`ouverture--${effect}`);
      expect(stage).toHaveAttribute('data-effet', effect);
      const duration = OPENING_EFFECTS[effect].duration;
      expect(stage.style.getPropertyValue('--duree')).toBe(`${String(duration)}ms`);
      expect(stage.style.getPropertyValue('--bandeau-rgb')).toBe('20 26 58');
      expect(stage.querySelector('.ouverture__fx')).toHaveAttribute('aria-hidden', 'true');
      // Le sachet par-dessus les cartes face cachée.
      expect(stage.querySelector('.ouverture__sachet .sachet')).toBeInTheDocument();
      expect(stage.querySelector('.ouverture__cartes .paquet')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(duration - 1);
      });
      expect(onDone).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(onDone).toHaveBeenCalledOnce();
    },
  );

  it('dessine les décors propres à chaque effet', () => {
    expect(jouer('arracher').stage.querySelectorAll('.fx-morceau')).toHaveLength(8);
    expect(jouer('cinq-couleurs').stage.querySelectorAll('.fx-orbe')).toHaveLength(5);
    expect(jouer('cristal').stage.querySelectorAll('.fx-cristal__facette')).toHaveLength(48);
    expect(jouer('bd').stage.querySelector('.fx-bulle')).toHaveTextContent('CRAC !');
    expect(jouer('sceau').stage.querySelectorAll('.fx-cire__morceau')).toHaveLength(6);
  });

  it('ne joue que l’éclat après un appui long qui a rempli l’anneau', () => {
    const { stage, onDone } = jouer('charge', { charged: true });
    expect(stage).toHaveClass('ouverture--charge', 'ouverture--chargee');
    expect(stage.querySelector('.fx-anneau')).toHaveClass('fx-anneau--plein');
    act(() => {
      vi.advanceTimersByTime(CHARGED_EFFECT_MS);
    });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('devient un simple fondu, sans décor, quand on réduit les animations', () => {
    const { stage, onDone } = jouer('fronde', { motion: false });
    expect(stage).toHaveClass('ouverture--fondu');
    expect(stage).not.toHaveClass('ouverture--fronde');
    expect(stage.querySelector('.ouverture__fx')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(FADE_EFFECT_MS);
    });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('s’arrête sans rien annoncer si la scène disparaît avant la fin', () => {
    const { unmount, onDone } = jouer('secouer');
    act(() => {
      vi.advanceTimersByTime(500);
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(OPENING_EFFECTS.secouer.duration);
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('appelle la dernière fonction de fin reçue, sans relancer l’effet', () => {
    const first = vi.fn();
    const second = vi.fn();
    const props = {
      effect: 'couper' as const,
      motion: true,
      sachet: <div />,
      pile: <div />,
    };
    const { rerender } = render(<OpeningStage {...props} onDone={first} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    rerender(<OpeningStage {...props} onDone={second} />);
    act(() => {
      vi.advanceTimersByTime(OPENING_EFFECTS.couper.duration - 1000);
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
