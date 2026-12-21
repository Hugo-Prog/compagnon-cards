import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_FRAME } from './banner-prefs';
import { frameStyle } from './ScreenBackdrop';

describe('cadrage de « Mon image »', () => {
  it('remplit le cadre autour du point gardé, agrandie au besoin', () => {
    expect(frameStyle({ ...DEFAULT_IMAGE_FRAME, fit: 'remplir', x: 30, y: 60, zoom: 2 })).toEqual({
      objectFit: 'cover',
      objectPosition: '30% 60%',
      transform: 'scale(2)',
      transformOrigin: '30% 60%',
    });
  });

  it('garde l’image entière, calée selon la position', () => {
    const style = frameStyle({ ...DEFAULT_IMAGE_FRAME, fit: 'entiere', x: 100, y: 50, zoom: 1 });
    expect(style).toMatchObject({
      left: '100%',
      top: '50%',
      maxWidth: '100%',
      maxHeight: '100%',
      transform: 'translate(-100%, -50%)',
    });
  });
});
