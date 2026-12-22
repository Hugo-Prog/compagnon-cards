import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultStyle } from '../../domain/sets/set-style';
import styles from '../app/styles.css?raw';
import { DEFAULT_IMAGE_FRAME, type ImageFrame } from './banner-prefs';
import { BannerFrame, FramedImage } from './FramedImage';
import { TRIM_SCALE } from './image-framing';
import { ScreenBackdrop } from './ScreenBackdrop';

const cadre = (patch: Partial<ImageFrame>): ImageFrame => ({ ...DEFAULT_IMAGE_FRAME, ...patch });

/** Une image « chargée » avec ses dimensions (jsdom ne charge aucune image). */
function charger(image: Element | null, largeur: number, hauteur: number) {
  if (!(image instanceof HTMLImageElement)) throw new Error('image introuvable');
  Object.defineProperty(image, 'naturalWidth', { value: largeur, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: hauteur, configurable: true });
  fireEvent.load(image);
}

/** Le corps de la première règle qui porte exactement ce sélecteur. */
function regle(selecteur: string): string {
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const corps = new RegExp(`(^|\\n)${echappe}\\s*\\{([^}]*)\\}`).exec(styles)?.[2];
  if (corps === undefined) throw new Error(`pas de règle ${selecteur}`);
  return corps;
}

describe('cadrage de « Mon image »', () => {
  it('remplit la zone autour du point gardé, agrandie au besoin', () => {
    const { container } = render(
      <FramedImage image="blob:image" frame={cadre({ fit: 'remplir', x: 30, y: 60, zoom: 2 })} />,
    );
    const image = container.querySelector('img');
    // Tant que ses proportions ne sont pas connues, l'image reste cachée (pas d'image mal placée).
    expect(image).toHaveClass('image-cadree', 'image-cadree--remplir', 'image-cadree--attente');
    charger(image, 1200, 800);
    expect(image).not.toHaveClass('image-cadree--attente');
    expect(image?.style.getPropertyValue('--r')).toBe('1.5');
    expect(image?.style.getPropertyValue('--z')).toBe('2');
    expect(image?.style.getPropertyValue('--x')).toBe('0.3');
    expect(image?.style.getPropertyValue('--y')).toBe('0.6');
    expect(image?.style.getPropertyValue('--t')).toBe('1');
    // L'image n'est ni déformée ni filtrée : sa hauteur suit sa largeur et ses proportions.
    expect(regle('.image-cadree')).toMatch(/--hauteur:\s*calc\(var\(--largeur\) \/ var\(--r\)\)/);
    expect(regle('.image-cadree')).not.toMatch(/filter|object-fit/);
    expect(regle('.image-cadree--remplir')).toMatch(
      /--base:\s*max\(100cqw, 100cqh \* var\(--r\)\)/,
    );
  });

  it('garde l’image entière, calée selon la position', () => {
    const { container } = render(
      <FramedImage
        image="blob:image"
        frame={cadre({ fit: 'entiere', x: 100, y: 50, zoom: 1 })}
        ratio={2 / 3}
      />,
    );
    const image = container.querySelector('img');
    // Ses proportions sont déjà connues : elle est placée sans attendre.
    expect(image).toHaveClass('image-cadree--entiere');
    expect(image).not.toHaveClass('image-cadree--attente');
    expect(image?.style.getPropertyValue('--x')).toBe('1');
    expect(image?.style.getPropertyValue('--y')).toBe('0.5');
    expect(image).toHaveAttribute('draggable', 'false');
    // Entière : elle tient dans la zone (la plus petite des deux mesures), calée par --x et --y.
    expect(regle('.image-cadree')).toMatch(/--base:\s*min\(100cqw, 100cqh \* var\(--r\)\)/);
    expect(regle('.image-cadree')).toMatch(
      /left:\s*calc\(\(100cqw - var\(--largeur\)\) \* var\(--x\)/,
    );
    expect(regle('.image-cadree')).toMatch(
      /top:\s*calc\(\(100cqh - var\(--hauteur\)\) \* var\(--y\)/,
    );
  });

  it('rogne les bords sans toucher à l’image : la marge sort du cadre', () => {
    const { container } = render(
      <FramedImage image="blob:image" frame={cadre({ trim: true })} ratio={1} />,
    );
    const image = container.querySelector('img');
    expect(image).toHaveClass('image-cadree--rognee');
    expect(image?.style.getPropertyValue('--t')).toBe(String(TRIM_SCALE));
    expect(regle('.image-cadree--rognee')).toMatch(/clip-path:\s*inset\(4%\)/);
  });

  it('repart de rien pour une autre image', () => {
    const { container, rerender } = render(<FramedImage image="blob:a" frame={cadre({})} />);
    charger(container.querySelector('img'), 600, 900);
    expect(container.querySelector('img')).not.toHaveClass('image-cadree--attente');
    rerender(<FramedImage image="blob:b" frame={cadre({})} />);
    expect(container.querySelector('img')).toHaveClass('image-cadree--attente');
    // Une image sans dimensions (cassée) reste cachée.
    charger(container.querySelector('img'), 0, 0);
    expect(container.querySelector('img')).toHaveClass('image-cadree--attente');
  });

  it('mesure la zone du bandeau comme celle de tout l’écran, avec le même rendu', () => {
    const bandeau = render(<BannerFrame image="blob:image" frame={cadre({})} ratio={2} />);
    const zone = bandeau.container.querySelector('.bandeau__cadre');
    expect(zone).toHaveAttribute('aria-hidden', 'true');
    expect(zone?.querySelector('.image-cadree')).toHaveAttribute('src', 'blob:image');
    expect(regle('.bandeau__cadre')).toMatch(/container-type:\s*size/);
    expect(regle('.bandeau__cadre')).toMatch(/overflow:\s*hidden/);

    const ecran = render(
      <ScreenBackdrop
        image="blob:image"
        frame={cadre({ format: 'ecran', fit: 'remplir' })}
        style={defaultStyle([])}
        className="fond-ecran"
      />,
    );
    const fond = ecran.container.querySelector('.fond-ecran');
    expect(fond).toHaveAttribute('aria-hidden', 'true');
    expect(fond?.querySelector('.image-cadree--remplir')).toHaveAttribute('src', 'blob:image');
    // Le dégradé vers la couleur de l'extension est posé par-dessus, l'image n'est pas filtrée.
    expect(fond?.querySelector('.fond-ecran__voile')).not.toBeNull();
    expect(regle('.fond-ecran')).toMatch(/container-type:\s*size/);
  });
});
