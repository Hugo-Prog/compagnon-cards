import { act, renderHook } from '@testing-library/react';
import type { SyntheticEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { isTallImage, useImageShape } from './use-image-shape';

const chargement = (width: number, height: number) =>
  ({
    currentTarget: { naturalWidth: width, naturalHeight: height },
  }) as unknown as SyntheticEvent<HTMLImageElement>;

describe('format des illustrations', () => {
  it('reconnaît une illustration haute ou presque carrée', () => {
    expect(isTallImage(626, 457)).toBe(false);
    expect(isTallImage(600, 800)).toBe(true);
    expect(isTallImage(560, 500)).toBe(true);
    expect(isTallImage(0, 0)).toBe(false);
  });

  it('mesure l’image affichée, et l’oublie quand elle change', () => {
    const { result, rerender } = renderHook(({ src }) => useImageShape(src), {
      initialProps: { src: 'a.jpg' },
    });
    expect(result.current.tall).toBe(false);
    act(() => {
      result.current.onLoad(chargement(600, 800));
    });
    expect(result.current.tall).toBe(true);
    rerender({ src: 'b.jpg' });
    expect(result.current.tall).toBe(false);
  });
});
