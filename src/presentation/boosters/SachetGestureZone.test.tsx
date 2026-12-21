import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecognizedGesture } from '../../domain/boosters/gestures';
import { SachetGestureZone } from './SachetGestureZone';
import { CHARGE_FULL_MS, CHARGE_SHOW_MS } from './use-sachet-gestures';

/* La zone des gestes du sachet : du pointeur au geste reconnu, et l'anneau de l'appui long. */

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function zone(options: { enabled?: boolean; guide?: boolean; motion?: boolean } = {}) {
  const onGesture = vi.fn<(gesture: RecognizedGesture) => void>();
  const onParentDown = vi.fn();
  const view = render(
    <div onPointerDown={onParentDown}>
      <SachetGestureZone
        enabled={options.enabled ?? true}
        onGesture={onGesture}
        motion={options.motion ?? true}
        guide={options.guide ?? false}
      >
        <div className="sachet" />
      </SachetGestureZone>
    </div>,
  );
  const element = view.container.querySelector<HTMLElement>('.geste');
  const sachet = view.container.querySelector<HTMLElement>('.sachet');
  if (!element || !sachet) throw new Error('zone absente');
  sachet.getBoundingClientRect = () => new DOMRect(0, 0, 200, 300);
  return { ...view, element, onGesture, onParentDown };
}

const appuyer = (element: HTMLElement, x: number, y: number, id = 1) => {
  fireEvent.pointerDown(element, { pointerId: id, button: 0, clientX: x, clientY: y });
};
const bouger = (element: HTMLElement, x: number, y: number, id = 1) => {
  fireEvent.pointerMove(element, { pointerId: id, clientX: x, clientY: y });
};
const lacher = (element: HTMLElement, x: number, y: number, id = 1) => {
  fireEvent.pointerUp(element, { pointerId: id, clientX: x, clientY: y });
};

describe('zone des gestes du sachet', () => {
  it('reconnaît un toucher et un glissement le long du haut, sans faire tourner le carrousel', () => {
    const { element, onGesture, onParentDown } = zone();
    appuyer(element, 100, 150);
    lacher(element, 102, 151);
    expect(onGesture).toHaveBeenLastCalledWith('toucher');

    appuyer(element, 10, 20);
    bouger(element, 100, 22);
    lacher(element, 190, 24);
    expect(onGesture).toHaveBeenLastCalledWith('haut');
    // Le geste part du sachet : le carrousel autour ne reçoit pas l'appui.
    expect(onParentDown).not.toHaveBeenCalled();
  });

  it('reconnaît un trait en travers, même s’il sort du sachet', () => {
    const { element, onGesture } = zone();
    appuyer(element, 10, 200);
    bouger(element, 120, 220);
    lacher(element, 260, 240);
    expect(onGesture).toHaveBeenCalledWith('travers');
  });

  it('remplit l’anneau pendant un appui long, et ouvre quand il est plein', () => {
    const { element, onGesture } = zone();
    appuyer(element, 100, 150);
    expect(element).not.toHaveClass('geste--charge');
    act(() => {
      vi.advanceTimersByTime(CHARGE_SHOW_MS);
    });
    expect(element).toHaveClass('geste--charge');
    act(() => {
      vi.advanceTimersByTime(CHARGE_FULL_MS - CHARGE_SHOW_MS);
    });
    expect(onGesture).toHaveBeenCalledExactlyOnceWith('appui-long');
    expect(element).not.toHaveClass('geste--charge');
    // Le relâchement ne compte plus.
    lacher(element, 100, 150);
    expect(onGesture).toHaveBeenCalledOnce();
  });

  it('vide l’anneau si on lâche trop tôt ou si le doigt bouge', () => {
    const { element, onGesture } = zone();
    appuyer(element, 100, 150);
    act(() => {
      vi.advanceTimersByTime(900);
    });
    lacher(element, 100, 150);
    expect(element).not.toHaveClass('geste--charge');
    expect(onGesture).not.toHaveBeenCalled();

    appuyer(element, 100, 150, 2);
    act(() => {
      vi.advanceTimersByTime(CHARGE_SHOW_MS);
    });
    bouger(element, 100, 190, 2);
    expect(element).not.toHaveClass('geste--charge');
    act(() => {
      vi.advanceTimersByTime(CHARGE_FULL_MS);
    });
    expect(onGesture).not.toHaveBeenCalled();
    fireEvent.pointerCancel(element, { pointerId: 2 });
    expect(onGesture).not.toHaveBeenCalled();
  });

  it('n’ouvre pas le menu contextuel pendant un appui long', () => {
    const { element } = zone();
    // `fireEvent` rend faux quand l'action par défaut (le menu) est empêchée.
    expect(fireEvent.contextMenu(element)).toBe(false);
  });

  it('ne reconnaît rien quand elle est inactive, et ne laisse aucun minuteur au démontage', () => {
    const { element, onGesture, onParentDown } = zone({ enabled: false });
    appuyer(element, 100, 150);
    lacher(element, 100, 150);
    expect(onGesture).not.toHaveBeenCalled();
    expect(onParentDown).toHaveBeenCalled();

    const active = zone();
    appuyer(active.element, 100, 150);
    active.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('dessine les tracés du guide quand on le demande, en fondu si on réduit les animations', () => {
    const { element } = zone({ guide: true, motion: false });
    expect(element.querySelectorAll('.geste__trace')).toHaveLength(2);
    expect(element).toHaveClass('geste--fondu');
  });
});
