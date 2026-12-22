import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DRAWN_BACK } from '../../domain/boosters/card-back';
import { FaceDownPile } from './FaceDownPile';

describe('paquet de cartes face cachée', () => {
  it('montre le dos de chaque carte, la première à révéler sur le dessus', () => {
    const { container } = render(
      <FaceDownPile
        cards={[
          { key: 'a', back: { kind: 'image', url: 'https://backs.example.test/dos.jpg' } },
          { key: 'b', back: DRAWN_BACK },
        ]}
      />,
    );
    expect(
      screen.getByRole('img', { name: '2 cartes face cachée, prêtes à être révélées' }),
    ).toBeVisible();
    const cartes = container.querySelectorAll('.paquet__carte');
    expect(cartes).toHaveLength(2);
    // Dessinées à rebours : la première carte est la dernière dessinée, donc dessus.
    expect(cartes[1]?.querySelector('img')).toHaveAttribute(
      'src',
      'https://backs.example.test/dos.jpg',
    );
    expect(cartes[0]).toHaveTextContent('CC');
  });

  it('se tait dans un bouton qui dit déjà ce qu’il contient', () => {
    const { container } = render(
      <FaceDownPile
        decorative
        cards={[
          { key: 'a', back: DRAWN_BACK },
          { key: 'b', back: DRAWN_BACK },
        ]}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    const paquet = container.querySelector('.paquet');
    expect(paquet).toHaveAttribute('aria-hidden', 'true');
    expect(paquet).not.toHaveAttribute('aria-label');
    // Du contenu de phrase seulement : le paquet peut être dessiné dans un bouton.
    expect(paquet?.tagName).toBe('SPAN');
    expect(container.querySelectorAll('.paquet__carte')).toHaveLength(2);
  });

  it('dessine le dos « CC » quand l’image du dos ne se charge pas', () => {
    const { container } = render(
      <FaceDownPile
        cards={[{ key: 'a', back: { kind: 'image', url: 'https://backs.example.test/x.jpg' } }]}
      />,
    );
    const image = container.querySelector('img');
    if (!image) throw new Error('image absente');
    fireEvent.error(image);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.dos__dessin')).toHaveTextContent('CC');
  });
});
