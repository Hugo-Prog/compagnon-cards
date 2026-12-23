import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { revealRarity } from '../../../domain/boosters/reveal-rarity';
import type { Card, CardImages } from '../../../domain/cards/card';
import { makeCard } from '../../../test/fixtures';
import { makeServices } from '../../../test/render-app';
import { ServicesProvider } from '../../app/services';
import { BoosterSummary } from './BoosterSummary';
import type { RevealCard } from './reveal-card';
import { RevealView } from './RevealView';

/*
 * La révélation et le résumé d'un booster, avec des cartes fictives écrites à la main : une
 * commune, une peu commune, une brillante, une carte recto verso, une rare et une mythique.
 */

const images = (n: string): CardImages => ({
  small: `https://cards.example.test/small/${n}.jpg`,
  normal: `https://cards.example.test/normal/${n}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${n}.jpg`,
});

const DOS = 'https://backs.example.test/dos.jpg';

function sortie(n: number, card: Card, foil = false): RevealCard {
  return {
    key: `${String(n)}-${card.id}`,
    cardId: card.id,
    card,
    foil,
    back: { kind: 'image', url: DOS },
    rarity: revealRarity(card.rarity, foil),
  };
}

const commune = makeCard({ id: 'c', name: 'Toile Tendue', rarity: 'common', images: images('c') });
const peuCommune = makeCard({ id: 'u', name: 'Venin', rarity: 'uncommon', images: images('u') });
const brillante = makeCard({ id: 'f', name: 'Course', rarity: 'common', images: images('f') });
const rectoVerso = makeCard({
  id: 'd',
  name: 'Loup // Homme',
  rarity: 'uncommon',
  layout: 'transform',
  images: undefined,
  faces: [
    { name: 'Loup', typeLine: 'Creature — Wolf', images: images('d1') },
    { name: 'Homme', typeLine: 'Creature — Human', images: images('d2') },
  ],
});
const rare = makeCard({ id: 'r', name: 'Peter', rarity: 'rare', images: images('r') });
const mythique = makeCard({ id: 'm', name: 'Miles', rarity: 'mythic', images: images('m') });

const booster: RevealCard[] = [
  sortie(0, commune),
  sortie(1, peuCommune),
  sortie(2, rectoVerso),
  sortie(3, brillante, true),
  sortie(4, rare),
  sortie(5, mythique),
];

/** La carte n du booster (elle existe : le booster est écrit ci-dessus). */
function nth(n: number): RevealCard {
  const item = booster[n];
  if (!item) throw new Error(`pas de carte ${String(n)}`);
  return item;
}

function revelation(cards: RevealCard[] = booster) {
  const onFinish = vi.fn();
  const onAnnounce = vi.fn();
  render(<RevealView cards={cards} onFinish={onFinish} onAnnounce={onAnnounce} />);
  return { onFinish, onAnnounce };
}

const carte = () =>
  screen.getByRole('button', { name: /face cachée : la retourner|Carte suivante|Voir le résumé/ });
const toucher = () => {
  fireEvent.click(carte());
};

describe('révélation, une carte à la fois', () => {
  it('montre la carte face cachée avec le dos de l’ouverture, puis la retourne', () => {
    const { onAnnounce } = revelation();
    expect(carte()).toHaveAccessibleName('Carte 1 sur 6, face cachée : la retourner');
    expect(carte()).toHaveFocus();
    expect(screen.getByText('Face cachée')).toBeVisible();
    expect(document.querySelector('.dos__image')).toHaveAttribute('src', DOS);
    expect(document.querySelector('.carte3d--retournee')).toBeNull();

    toucher();
    expect(document.querySelector('.carte3d--retournee')).not.toBeNull();
    expect(screen.getByText('Commune')).toBeVisible();
    expect(carte()).toHaveAccessibleName('Toile Tendue, Commune. Carte suivante');
    expect(onAnnounce).toHaveBeenLastCalledWith('Commune : Toile Tendue.');
    // L'image entière de la carte, telle quelle : ni style ni filtre.
    const image = document.querySelector('.carte-image');
    expect(image).toHaveAttribute('src', 'https://cards.example.test/normal/c.jpg');
    expect(image).not.toHaveAttribute('style');
    // Une commune : aucun effet.
    expect(document.querySelector('.fx-rev, .fx-rev-scene')).toBeNull();

    toucher();
    expect(carte()).toHaveAccessibleName('Carte 2 sur 6, face cachée : la retourner');
    expect(onAnnounce).toHaveBeenLastCalledWith('Carte 2 sur 6, face cachée.');
  });

  it('ne montre les effets de rareté qu’après le retournement, autour de la carte', () => {
    revelation(booster.slice(1));
    // Face cachée : aucun effet, même pour une peu commune.
    expect(document.querySelector('.fx-rev')).toBeNull();
    toucher();
    const effet = document.querySelector('.fx-rev');
    expect(effet).toHaveClass('fx-rev--peu-commune');
    expect(effet?.querySelector('.fx-rev-onde')).not.toBeNull();
    expect(effet?.querySelector('.fx-rev-halo')).not.toBeNull();
    // Les effets sont à côté du bouton de la carte, jamais dedans.
    expect(carte().querySelector('.fx-rev, .fx-rev-scene')).toBeNull();
  });

  it('donne à chaque rareté son effet : brillante, rare, mythique', () => {
    revelation(booster.slice(3));
    toucher();
    expect(screen.getByText('Brillante')).toBeVisible();
    expect(document.querySelector('.fx-rev-arc')).not.toBeNull();
    expect(document.querySelectorAll('.fx-rev-eclat')).toHaveLength(6);

    toucher();
    toucher();
    expect(screen.getByText('Rare')).toBeVisible();
    expect(document.querySelector('.fx-rev-scene--rare .fx-rev-eclair')).not.toBeNull();
    expect(document.querySelector('.fx-rev--rare .fx-rev-rayons')).not.toBeNull();
    expect(document.querySelector('.fx-rev-voile')).toBeNull();

    toucher();
    toucher();
    expect(screen.getByText('Mythique')).toBeVisible();
    expect(document.querySelector('.fx-rev-scene--mythique .fx-rev-voile')).not.toBeNull();
    expect(document.querySelectorAll('.fx-rev-braise')).toHaveLength(8);
    expect(document.querySelector('.fx-rev--mythique .fx-rev-rayons')).not.toBeNull();
  });

  it('retourne une carte recto verso autant de fois qu’on veut, une fois révélée', () => {
    const { onAnnounce } = revelation([nth(2)]);
    // Face cachée : le même dos que les autres, pas de bouton pour l'autre face.
    expect(screen.queryByRole('button', { name: /Voir l’autre face/ })).toBeNull();
    expect(document.querySelector('.dos__image')).toHaveAttribute('src', DOS);
    toucher();
    const image = () => document.querySelector('.carte-image');
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d1.jpg');
    expect(screen.getByText('Face 1 sur 2')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d2.jpg');
    expect(screen.getByText('Face 2 sur 2')).toBeVisible();
    expect(onAnnounce).toHaveBeenLastCalledWith('Face 2 sur 2 : Loup // Homme.');
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d1.jpg');
  });

  it('mène au résumé après la dernière carte', () => {
    const { onFinish } = revelation([nth(5)]);
    toucher();
    expect(carte()).toHaveAccessibleName('Miles, Mythique. Voir le résumé');
    expect(screen.getByText('Touche la carte pour voir le résumé du booster')).toBeVisible();
    toucher();
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it('prend le dos dessiné « CC » si l’image du dos ne se charge pas', () => {
    revelation();
    const dos = document.querySelector('.dos__image');
    if (!dos) throw new Error('dos absent');
    fireEvent.error(dos);
    expect(document.querySelector('.dos__image')).toBeNull();
    expect(document.querySelector('.dos__dessin')).toHaveTextContent('CC');
  });

  it('montre un cadre avec le nom quand l’image de la carte manque', () => {
    revelation([sortie(0, makeCard({ name: 'Sans Image', images: undefined }))]);
    toucher();
    expect(document.querySelector('.carte-vide')).toHaveTextContent('Sans Image');
  });
});

function resume(cards: RevealCard[] = booster) {
  const onReview = vi.fn();
  const onNext = vi.fn();
  const { unmount } = render(
    <ServicesProvider services={makeServices()}>
      <MemoryRouter>
        <BoosterSummary
          cards={cards}
          nextLabel="Booster 2 sur 6"
          onReview={onReview}
          onNext={onNext}
        />
      </MemoryRouter>
    </ServicesProvider>,
  );
  return { onReview, onNext, unmount };
}

describe('résumé d’un booster', () => {
  it('montre les cartes en grille, avec la légende des raretés et l’effet de chacune', () => {
    resume();
    const legende = screen.getByRole('list', { name: 'Raretés du booster' });
    expect(
      within(legende)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['1 mythique', '1 rare', '1 brillante', '2 peu communes', '1 commune']);
    expect(screen.getByRole('button', { name: 'Miles, Mythique' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Course, Brillante' })).toBeVisible();
    const tuile = (palier: string) =>
      document.querySelector(`.resume__carte[data-palier='${palier}']`);
    expect(tuile('commune')?.querySelector('.fx-rev')).toBeNull();
    expect(tuile('mythique')?.querySelector('.fx-rev-rayons')).not.toBeNull();
    expect(document.querySelectorAll('.resume__carte .fx-rev-arc')).toHaveLength(1);
  });

  it('ouvre la fiche d’une carte touchée, et passe aux voisines', () => {
    resume();
    fireEvent.click(screen.getByRole('button', { name: 'Peter, Rare' }));
    const fiche = screen.getByRole('dialog', { name: 'Peter' });
    expect(within(fiche).getByText('5 / 6')).toBeVisible();
    fireEvent.click(within(fiche).getByRole('button', { name: /Carte suivante : Miles/ }));
    expect(screen.getByRole('dialog', { name: 'Miles' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('retourne une carte recto verso du résumé', () => {
    resume();
    const bouton = screen.getByRole('button', { name: /Voir l’autre face de Loup \/\/ Homme/ });
    const image = () =>
      document.querySelector('.resume__carte:nth-child(3) .carte-image')?.getAttribute('src');
    expect(image()).toBe('https://cards.example.test/normal/d1.jpg');
    fireEvent.click(bouton);
    expect(image()).toBe('https://cards.example.test/normal/d2.jpg');
    expect(bouton).toHaveAccessibleName('Voir l’autre face de Loup // Homme (face 2 sur 2)');
  });

  it('ne propose pas l’autre face d’une carte d’art, ni au résumé ni à la révélation', () => {
    // Aucun booster simulé n'en sort aujourd'hui : la règle vaut si l'un d'eux en sortait.
    const art = makeCard({
      id: 'a',
      name: 'Poneys // Poneys',
      layout: 'art_series',
      typeLine: 'Card // Card',
      images: undefined,
      faces: [
        { name: 'Poneys', typeLine: 'Card', images: images('a1') },
        { name: 'Poneys', typeLine: 'Card', images: images('a2') },
      ],
    });
    const cartes = [sortie(0, art), sortie(1, rectoVerso)];
    const { unmount } = resume(cartes);
    expect(screen.queryByRole('button', { name: /Voir l’autre face de Poneys/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Voir l’autre face de Loup/ })).toBeVisible();
    expect(document.querySelector('.resume__carte:nth-child(1) .carte-image')).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/a1.jpg',
    );
    unmount();

    revelation(cartes);
    toucher();
    expect(document.querySelector('.carte-image')).toHaveAttribute(
      'src',
      'https://cards.example.test/normal/a1.jpg',
    );
    expect(screen.queryByRole('button', { name: /Voir l’autre face/ })).toBeNull();
    // La vraie carte recto verso, juste après, garde son bouton.
    toucher();
    toucher();
    expect(screen.getByRole('button', { name: /Voir l’autre face/ })).toBeVisible();
  });

  it('revoit les cartes une à une, ou passe au booster suivant', () => {
    const { onReview, onNext } = resume();
    fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
    expect(onReview).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Booster 2 sur 6' }));
    expect(onNext).toHaveBeenCalledOnce();
  });
});
