import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultStyle, type SetStyle } from '../../domain/sets/set-style';
import { makeCard } from '../../test/fixtures';
import { Sachet, type SachetProps } from './Sachet';

const style: SetStyle = { ...defaultStyle([]), font: 'bangers', uppercase: true };
const carte = makeCard({ artist: 'Artiste Fictif', set: 'tst' });

function dessiner(props: Partial<SachetProps> = {}) {
  return render(
    <Sachet
      art={{ kind: 'card', card: carte }}
      setCode="tst"
      setName="Terres de Test"
      iconSvgUri="https://example.test/sets/tst.svg"
      style={style}
      universesBeyond={false}
      cardCount={14}
      {...props}
    />,
  );
}

describe('sachet d’un booster simulé', () => {
  it('montre l’illustration seule sous un dégradé, avec son artiste et le copyright', () => {
    const { container } = dessiner();
    expect(container.querySelector('.sachet__image')).toHaveAttribute(
      'src',
      'https://cards.example.test/art/front/c/0/c001.webp?1700000000',
    );
    expect(container.querySelector('.sachet__degrade')).toBeInTheDocument();
    expect(
      screen.getByText('Illustration : Artiste Fictif · ™ & © Wizards of the Coast'),
    ).toBeVisible();
    // Le dessin de l'appli : sa bande, le titre dans la police de la fiche, le nombre de cartes.
    expect(screen.getByText('COMPAGNON CARDS')).toBeInTheDocument();
    expect(screen.getByText('Terres de Test')).toHaveClass('sachet__titre--capitales');
    expect(screen.getByText('Booster simulé · 14 cartes')).toBeVisible();
    const sachet = container.querySelector<HTMLElement>('.sachet');
    expect(sachet?.style.getPropertyValue('--bandeau-police')).toContain('Bangers');
  });

  it('cite l’ayant droit d’une licence Universes Beyond', () => {
    dessiner({ universesBeyond: true, setName: 'Licence Inconnue' });
    expect(
      screen.getByText(
        'Illustration : Artiste Fictif · ™ & © Wizards of the Coast, © leurs ayants droit respectifs',
      ),
    ).toBeVisible();
  });

  it('remplace l’illustration par « Mon image », sans crédit', () => {
    const { container } = dessiner({ art: { kind: 'image' }, ownImage: 'blob:mon-image' });
    expect(container.querySelector('.sachet__image')).toHaveAttribute('src', 'blob:mon-image');
    expect(screen.queryByText(/^Illustration :/)).not.toBeInTheDocument();
  });

  it('laisse la fenêtre vide pour une carte sans artiste connu, ou une image cassée', () => {
    const { container, rerender } = dessiner({
      art: { kind: 'card', card: makeCard({ artist: undefined }) },
    });
    expect(container.querySelector('.sachet__image')).toBeNull();
    rerender(
      <Sachet
        art={{ kind: 'card', card: carte }}
        setCode="tst"
        setName="Terres de Test"
        style={style}
        universesBeyond={false}
        cardCount={14}
      />,
    );
    const image = container.querySelector('.sachet__image');
    if (!image) throw new Error('image absente');
    fireEvent.error(image);
    expect(container.querySelector('.sachet__image')).toBeNull();
    expect(screen.queryByText(/^Illustration :/)).not.toBeInTheDocument();
  });

  it('perd sa bande du haut une fois ouvert', () => {
    const { container } = dessiner({ opened: true, art: undefined });
    expect(container.querySelector('.sachet')).toHaveClass('sachet--ouvert');
    expect(screen.queryByText('COMPAGNON CARDS')).not.toBeInTheDocument();
  });

  it('porte un sceau de cire qui se fissure à chaque toucher', () => {
    const { container, rerender } = dessiner({ seal: 0 });
    expect(container.querySelector('.sachet__sceau')).toBeInTheDocument();
    expect(container.querySelectorAll('.sachet__sceau-fissure')).toHaveLength(0);
    expect(container.querySelectorAll('.sachet__sceau-points span')).toHaveLength(3);
    rerender(
      <Sachet
        art={{ kind: 'card', card: carte }}
        setCode="tst"
        setName="Terres de Test"
        style={style}
        universesBeyond={false}
        cardCount={14}
        seal={2}
      />,
    );
    expect(container.querySelectorAll('.sachet__sceau-fissure')).toHaveLength(2);
    expect(container.querySelectorAll('.sachet__sceau-point--allume')).toHaveLength(2);
  });

  it('n’a pas de sceau sans plan de sceau, ni une fois ouvert', () => {
    expect(dessiner().container.querySelector('.sachet__sceau')).toBeNull();
    expect(
      dessiner({ seal: 1, opened: true }).container.querySelector('.sachet__sceau'),
    ).toBeNull();
  });
});
