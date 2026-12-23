import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/cards/card';
import { makeCard } from '../../test/fixtures';
import { makeServices } from '../../test/render-app';
import { ServicesProvider } from '../app/services';
import { CardSheet } from './CardSheet';

function renderSheet(onClose = vi.fn()) {
  render(
    <ServicesProvider services={makeServices()}>
      <MemoryRouter>
        <button type="button">Tuile</button>
        <CardSheet card={makeCard({ name: 'Ours de test' })} onClose={onClose}>
          <button type="button">Ajouter</button>
        </CardSheet>
      </MemoryRouter>
    </ServicesProvider>,
  );
  return onClose;
}

describe('CardSheet', () => {
  it('prend le focus, le garde à l’intérieur et bloque le défilement de la page', async () => {
    const user = userEvent.setup();
    renderSheet();

    const dialog = screen.getByRole('dialog', { name: 'Ours de test' });
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');

    // Tab depuis le panneau : premier élément ; Maj+Tab depuis le premier : le dernier.
    await user.tab();
    const boutons = [...dialog.querySelectorAll('a[href], button')];
    expect(boutons[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(boutons[boutons.length - 1]).toHaveFocus();
    await user.tab();
    expect(boutons[0]).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Tuile' })).not.toHaveFocus();
  });

  it('se referme avec Échap', async () => {
    const user = userEvent.setup();
    const onClose = renderSheet();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('passe d’une carte à l’autre : boutons, flèches et balayage', async () => {
    const user = userEvent.setup();
    const cartes: Card[] = ['Ours', 'Loup', 'Aigle'].map((name, i) =>
      makeCard({ id: name, name, collectorNumber: String(i + 1) }),
    );
    function Liste() {
      const [i, setI] = useState(0);
      const voisine = (j: number) => {
        const card = cartes[j];
        return card
          ? {
              card,
              open: () => {
                setI(j);
              },
            }
          : undefined;
      };
      const card = cartes[i];
      if (!card) return null;
      return (
        <CardSheet
          card={card}
          onClose={vi.fn()}
          previous={voisine(i - 1)}
          next={voisine(i + 1)}
          position={`${String(i + 1)} / ${String(cartes.length)}`}
        />
      );
    }
    render(
      <ServicesProvider services={makeServices()}>
        <MemoryRouter>
          <Liste />
        </MemoryRouter>
      </ServicesProvider>,
    );

    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Précédente' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Carte suivante : Loup' }));
    expect(screen.getByRole('dialog', { name: 'Loup' })).toBeInTheDocument();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('dialog', { name: 'Aigle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suivante →' })).toBeDisabled();

    // Balayage vers la droite : la carte précédente.
    const fiche = screen.getByRole('dialog');
    fireEvent.touchStart(fiche, { touches: [{ clientX: 50, clientY: 100 }] });
    fireEvent.touchEnd(fiche, { changedTouches: [{ clientX: 200, clientY: 105 }] });
    expect(screen.getByRole('dialog', { name: 'Loup' })).toBeInTheDocument();
  });

  it('nomme une carte d’art une seule fois, avec « Carte d’art » pour type', () => {
    // Une carte d'art fictive, décrite comme Scryfall décrit les siennes : deux faces du même
    // nom, de type « Card ».
    const art = (id: string, nom: string, numero: string) =>
      makeCard({
        id,
        collectorNumber: numero,
        name: `${nom} // ${nom}`,
        layout: 'art_series',
        typeLine: 'Card // Card',
        manaCost: undefined,
        keywords: [],
        images: undefined,
        faces: [
          { name: nom, typeLine: 'Card', images: makeCard().images },
          { name: nom, typeLine: 'Card', images: makeCard().images },
        ],
      });
    const voisine = (card: Card) => ({ card, open: vi.fn() });
    render(
      <ServicesProvider services={makeServices()}>
        <MemoryRouter>
          <CardSheet
            card={art('a2', 'Test Ponies', '2')}
            onClose={vi.fn()}
            previous={voisine(art('a1', 'Test Harbor', '1'))}
            next={voisine(makeCard({ id: 'c3', name: 'Fire // Ice', layout: 'split' }))}
          />
        </MemoryRouter>
      </ServicesProvider>,
    );
    const fiche = screen.getByRole('dialog', { name: 'Test Ponies' });
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/^Test Ponies$/);
    expect(screen.getByRole('link', { name: 'Fiche complète : Test Ponies' })).toBeVisible();
    expect(screen.getByText('Carte d’art · n° 2')).toBeVisible();
    expect(fiche).not.toHaveTextContent('Card');
    expect(screen.getByRole('button', { name: 'Carte précédente : Test Harbor' })).toBeVisible();
    // Une vraie carte à deux noms garde les deux.
    expect(screen.getByRole('button', { name: 'Carte suivante : Fire // Ice' })).toBeVisible();
  });

  it('garde sa ligne de type à une carte ordinaire', () => {
    render(
      <ServicesProvider services={makeServices()}>
        <MemoryRouter>
          <CardSheet
            card={makeCard({ name: 'Ours de test', typeLine: 'Creature — Bear' })}
            onClose={vi.fn()}
          />
        </MemoryRouter>
      </ServicesProvider>,
    );
    expect(screen.getByText('Creature — Bear · n° 1')).toBeVisible();
  });

  it('explique les capacités de la carte', async () => {
    const user = userEvent.setup();
    render(
      <ServicesProvider
        services={makeServices({
          keywords: [
            {
              en: 'Haste',
              fr: 'Célérité',
              definition: 'Peut attaquer dès le tour où elle arrive.',
              example: 'Un gobelin attaque aussitôt joué.',
            },
          ],
        })}
      >
        <MemoryRouter>
          <CardSheet card={makeCard({ name: 'Gobelin', keywords: ['Haste'] })} onClose={vi.fn()} />
        </MemoryRouter>
      </ServicesProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Célérité' }));
    expect(screen.getByRole('region', { name: 'Célérité' })).toHaveTextContent(
      'Peut attaquer dès le tour où elle arrive.',
    );
    expect(
      screen.getByRole('link', { name: 'Voir dans le lexique des capacités' }),
    ).toHaveAttribute('href', '/guides/capacites?q=C%C3%A9l%C3%A9rit%C3%A9');
  });
});
