import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revealRarity } from '../../../domain/boosters/reveal-rarity';
import type { Card, CardImages } from '../../../domain/cards/card';
import { makeCard } from '../../../test/fixtures';
import { makeServices } from '../../../test/render-app';
import { ServicesProvider } from '../../app/services';
import { BoosterSummary } from './BoosterSummary';
import type { RevealCard } from './reveal-card';
import { RevealView } from './RevealView';
import { TAP_DELAY_MS } from './tap-guard';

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
  const onRevealAll = vi.fn();
  const onAnnounce = vi.fn();
  render(
    <RevealView
      cards={cards}
      onFinish={onFinish}
      onRevealAll={onRevealAll}
      onAnnounce={onAnnounce}
    />,
  );
  return { onFinish, onRevealAll, onAnnounce };
}

/** « Tout dévoiler », sous la carte (absent devant la dernière carte). */
const toutDevoiler = () => screen.queryByRole('button', { name: /^Tout dévoiler/ });

const carte = () => screen.getByRole('button', { name: /Carte suivante$|Voir le résumé$/ });
/** Laisse passer le délai après lequel un appui compte (voir `tap-guard`). */
const attendre = () => {
  act(() => {
    vi.advanceTimersByTime(TAP_DELAY_MS);
  });
};
/** Un toucher de la carte, une fois qu'elle est posée. */
const toucher = () => {
  attendre();
  fireEvent.click(carte());
};
/** La pile des cartes encore face cachée (absente quand il n'en reste plus). */
const pile = () => screen.queryByRole('button', { name: /restantes? : retourner la suivante$/ });

describe('révélation, une carte à la fois', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('montre la première carte déjà retournée, puis retourne la suivante à chaque toucher', () => {
    const { onAnnounce } = revelation();
    // La pile vient d'être touchée : la première carte est retournée, sans autre toucher.
    expect(carte()).toHaveAccessibleName('Toile Tendue, Commune. Carte suivante');
    expect(carte()).toHaveFocus();
    expect(screen.getByText('Commune')).toBeVisible();
    expect(screen.getByText('Carte 1 sur 6')).toBeVisible();
    expect(screen.queryByText('Face cachée')).toBeNull();
    expect(document.querySelector('.carte3d--retournee')).not.toBeNull();
    // Elle arrive par son dos, celui de l'ouverture, puis se retourne.
    expect(document.querySelector('.carte3d__dos .dos__image')).toHaveAttribute('src', DOS);
    // L'image entière de la carte, telle quelle : ni style ni filtre.
    const image = () => document.querySelector('.carte-image');
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/c.jpg');
    expect(image()).not.toHaveAttribute('style');
    expect(image()).not.toHaveAttribute('srcset');
    // Une commune : aucun effet.
    expect(document.querySelector('.fx-rev, .fx-rev-scene')).toBeNull();
    expect(screen.getByText('Touche la carte pour passer à la suivante')).toBeVisible();

    toucher();
    expect(carte()).toHaveAccessibleName('Venin, Peu commune. Carte suivante');
    expect(screen.getByText('Peu commune')).toBeVisible();
    expect(screen.getByText('Carte 2 sur 6')).toBeVisible();
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/u.jpg');
    expect(document.querySelector('.carte3d--retournee')).not.toBeNull();
    expect(onAnnounce).toHaveBeenLastCalledWith('Carte 2 sur 6. Peu commune : Venin.');
    expect(onAnnounce).toHaveBeenCalledOnce();
  });

  it('garde la pile des cartes restantes en vue, avec leur compte', () => {
    const { onAnnounce, onFinish } = revelation();
    const reste = () => document.querySelectorAll('.revelation__reste .paquet__carte');
    expect(pile()).toHaveAccessibleName('5 cartes restantes : retourner la suivante');
    expect(pile()).toHaveTextContent('5 cartes restantes');
    expect(reste()).toHaveLength(5);
    // Les dos de la pile ne sont pas lus un à un : le bouton dit ce qu'il contient.
    expect(document.querySelector('.revelation__reste .paquet')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(screen.queryByRole('img')).toBeNull();
    // La pile est à côté du bouton de la carte, jamais dedans ni dessus.
    expect(carte().querySelector('.revelation__reste')).toBeNull();

    // Toucher la pile retourne la carte suivante, comme toucher la carte.
    for (let restantes = 4; restantes >= 1; restantes -= 1) {
      const bouton = pile();
      if (!bouton) throw new Error('pile absente');
      attendre();
      fireEvent.click(bouton);
      expect(screen.getByText(`Carte ${String(6 - restantes)} sur 6`)).toBeVisible();
      expect(pile()).toHaveTextContent(
        restantes > 1 ? `${String(restantes)} cartes restantes` : '1 carte restante',
      );
      expect(reste()).toHaveLength(restantes);
    }
    expect(pile()).toHaveAccessibleName('1 carte restante : retourner la suivante');
    expect(onAnnounce).toHaveBeenLastCalledWith('Carte 5 sur 6. Rare : Peter.');

    // La dernière carte : la pile disparaît (rien à zéro), le focus revient à la carte.
    const derniere = pile();
    if (!derniere) throw new Error('pile absente');
    derniere.focus();
    attendre();
    fireEvent.click(derniere);
    expect(pile()).toBeNull();
    expect(screen.queryByText(/restante/)).toBeNull();
    expect(document.querySelector('.revelation__reste')).toBeNull();
    expect(carte()).toHaveAccessibleName('Miles, Mythique. Voir le résumé');
    expect(carte()).toHaveFocus();
    expect(onFinish).not.toHaveBeenCalled();
  });

  it('retourne la carte suivante au clavier, depuis la carte comme depuis la pile', async () => {
    // Les frappes simulées attendent de vrais minuteurs : l'horloge factice avance avec le temps.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    revelation();
    expect(carte()).toHaveFocus();
    attendre();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Carte 2 sur 6')).toBeVisible();
    attendre();
    await user.keyboard(' ');
    expect(screen.getByText('Carte 3 sur 6')).toBeVisible();
    // La carte recto verso : la tabulation passe par « Voir l'autre face », puis par la pile.
    await user.tab();
    expect(screen.getByRole('button', { name: /Voir l’autre face/ })).toHaveFocus();
    await user.tab();
    expect(pile()).toHaveFocus();
    attendre();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Carte 4 sur 6')).toBeVisible();
    expect(pile()).toHaveFocus();
  });

  it('ignore un second appui trop rapproché : la carte qui arrive est toujours vue', () => {
    const { onAnnounce, onFinish } = revelation(booster.slice(0, 3));
    const zone = screen.getByRole('region', { name: 'Révélation des cartes' });
    // La carte vient d'arriver là où était la pile : le second appui d'un double clic ou d'un
    // double toucher tombe sur elle, et ne la passe pas.
    expect(zone).toHaveAttribute('data-appui', 'attente');
    fireEvent.click(carte());
    expect(screen.getByText('Carte 1 sur 3')).toBeVisible();
    act(() => {
      vi.advanceTimersByTime(TAP_DELAY_MS - 1);
    });
    fireEvent.click(pile() ?? carte());
    expect(screen.getByText('Carte 1 sur 3')).toBeVisible();
    expect(onAnnounce).not.toHaveBeenCalled();
    // Le délai passé, l'appui compte.
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(zone).toHaveAttribute('data-appui', 'pret');
    fireEvent.click(carte());
    expect(screen.getByText('Carte 2 sur 3')).toBeVisible();
    // Un double clic sur la carte : le second clic tombe sur la carte suivante, et ne la passe
    // pas non plus, ni par la carte ni par la pile restante.
    expect(zone).toHaveAttribute('data-appui', 'attente');
    fireEvent.click(carte());
    fireEvent.click(pile() ?? carte());
    expect(screen.getByText('Carte 2 sur 3')).toBeVisible();
    expect(onAnnounce).toHaveBeenCalledOnce();
    // La dernière carte aussi reste en vue : le résumé ne vient pas d'un appui en trop.
    toucher();
    expect(screen.getByText('Carte 3 sur 3')).toBeVisible();
    fireEvent.click(carte());
    expect(onFinish).not.toHaveBeenCalled();
    // « Voir l'autre face » attend aussi (sur un téléphone couché, il est là où était la pile) :
    // la carte qui arrive montre d'abord sa première face.
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(screen.getByText('Face 1 sur 2')).toBeVisible();
    attendre();
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(screen.getByText('Face 2 sur 2')).toBeVisible();
    fireEvent.click(carte());
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it('ne retourne pas les cartes à la chaîne quand Entrée reste enfoncée', () => {
    revelation();
    attendre();
    // La répétition automatique de la touche est annulée : le bouton n'est pas activé.
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(carte(), { key, repeat: true })).toBe(false);
      expect(fireEvent.keyDown(pile() ?? carte(), { key, repeat: true })).toBe(false);
    }
    // Un vrai appui, lui, passe ; les autres touches ne sont pas retenues.
    expect(fireEvent.keyDown(carte(), { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(carte(), { key: 'Tab', repeat: true })).toBe(true);
  });

  it('avance les points de progression avec les cartes retournées', () => {
    revelation();
    const vus = () => document.querySelectorAll('.revelation__point--vu');
    expect(document.querySelectorAll('.revelation__point')).toHaveLength(6);
    expect(vus()).toHaveLength(1);
    toucher();
    toucher();
    expect(vus()).toHaveLength(3);
  });

  it('montre les effets de rareté autour de la carte, jamais sur elle', () => {
    revelation(booster.slice(1));
    const effet = document.querySelector('.fx-rev');
    expect(effet).toHaveClass('fx-rev--peu-commune');
    expect(effet?.querySelector('.fx-rev-onde')).not.toBeNull();
    expect(effet?.querySelector('.fx-rev-halo')).not.toBeNull();
    // Les effets sont à côté du bouton de la carte, jamais dedans ; ni dans la pile.
    expect(carte().querySelector('[class*="fx-rev"]')).toBeNull();
    expect(pile()?.querySelector('[class*="fx-rev"]')).toBeNull();
  });

  it('dessine le filet de rareté entre la pile restante et la carte', () => {
    revelation(booster.slice(1));
    // Le filet de la peu commune est dans une couche à part (le cerne), placée après la pile
    // restante : il fait le tour de la carte même là où la pile dépasse derrière elle.
    const cerne = document.querySelector('.fx-rev-cerne');
    expect(cerne).toHaveClass('fx-rev-cerne--peu-commune');
    expect(cerne).toHaveAttribute('aria-hidden', 'true');
    expect(cerne?.querySelector('.fx-rev-filet')).not.toBeNull();
    const reste = pile();
    if (!cerne || !reste) throw new Error('cerne ou pile absents');
    expect(reste.compareDocumentPosition(cerne) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cerne.parentElement).toBe(reste.parentElement);
    // Il n'est ni dans la carte ni dans la pile, et le halo diffus reste derrière (`.fx-rev`).
    expect(carte().contains(cerne)).toBe(false);
    expect(document.querySelector('.fx-rev .fx-rev-filet')).toBeNull();
    expect(document.querySelector('.fx-rev-cerne .fx-rev-halo')).toBeNull();
  });

  it('ne dessine aucun cerne autour d’une commune', () => {
    revelation();
    expect(document.querySelector('.fx-rev-cerne')).toBeNull();
  });

  it('donne à chaque rareté son effet : brillante, rare, mythique', () => {
    revelation(booster.slice(3));
    expect(screen.getByText('Brillante')).toBeVisible();
    // Le liseré arc-en-ciel est dans le cerne, au ras de la carte ; une commune brillante n'a pas
    // de filet de rareté.
    expect(document.querySelector('.fx-rev-cerne--commune .fx-rev-arc')).not.toBeNull();
    expect(document.querySelector('.fx-rev .fx-rev-arc')).toBeNull();
    expect(document.querySelector('.fx-rev-filet')).toBeNull();
    // Six éclats, placés par la feuille de style selon la place libre à l'écran (aucune place
    // écrite sur l'élément : un petit écran en montre moins, ailleurs).
    const eclats = [...document.querySelectorAll<HTMLElement>('.fx-rev .fx-rev-eclat')];
    expect(eclats.map((e) => e.className)).toEqual(
      [1, 2, 3, 4, 5, 6].map((n) => `fx-rev-eclat fx-rev-eclat--${String(n)}`),
    );
    for (const eclat of eclats) {
      expect(eclat.style.left).toBe('');
      expect(eclat.style.top).toBe('');
    }

    toucher();
    expect(screen.getByText('Rare')).toBeVisible();
    expect(document.querySelector('.fx-rev-scene--rare .fx-rev-eclair')).not.toBeNull();
    expect(document.querySelector('.fx-rev--rare .fx-rev-rayons')).not.toBeNull();
    expect(document.querySelector('.fx-rev-voile')).toBeNull();
    // Les effets de la carte précédente ont disparu avec elle.
    expect(document.querySelector('.fx-rev-arc')).toBeNull();

    toucher();
    expect(screen.getByText('Mythique')).toBeVisible();
    expect(document.querySelector('.fx-rev-scene--mythique .fx-rev-voile')).not.toBeNull();
    expect(document.querySelectorAll('.fx-rev-braise')).toHaveLength(8);
    expect(document.querySelector('.fx-rev--mythique .fx-rev-rayons')).not.toBeNull();
    expect(document.querySelector('.fx-rev-cerne--mythique .fx-rev-filet')).not.toBeNull();
  });

  describe('images demandées d’avance', () => {
    /** Les images que l'écran demande au navigateur sans les afficher. */
    let demandees: { src: string; srcset: string; sizes: string }[];
    beforeEach(() => {
      demandees = [];
      vi.stubGlobal(
        'Image',
        class {
          src = '';
          srcset = '';
          sizes = '';
          constructor() {
            demandees.push(this);
          }
        },
      );
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('demande l’image de la carte suivante pendant qu’on regarde celle-ci', () => {
      const grande = makeCard({
        id: 'g',
        name: 'Grande',
        images: { ...images('g'), large: 'https://cards.example.test/large/g.jpg' },
      });
      revelation([nth(0), nth(1), sortie(2, grande), nth(2)]);
      // Devant la première carte : l'image de la deuxième, et elle seule.
      expect(demandees.map((image) => image.src)).toEqual([
        'https://cards.example.test/normal/u.jpg',
      ]);
      expect(demandees[0]?.srcset).toBe('');
      // Une carte qui a une grande image : les mêmes adresses que celles de la carte affichée.
      toucher();
      expect(demandees).toHaveLength(2);
      expect(demandees[1]?.src).toBe('https://cards.example.test/normal/g.jpg');
      expect(demandees[1]?.srcset).toBe(
        'https://cards.example.test/normal/g.jpg 488w, https://cards.example.test/large/g.jpg 672w',
      );
      expect(demandees[1]?.sizes).not.toBe('');
      // Une carte recto verso : sa première face.
      toucher();
      expect(demandees[2]?.src).toBe('https://cards.example.test/normal/d1.jpg');
      // La dernière carte : plus rien à demander.
      toucher();
      expect(demandees).toHaveLength(3);
    });
  });

  it('retourne une carte recto verso autant de fois qu’on veut', () => {
    const { onAnnounce } = revelation([nth(1), nth(2)]);
    // Une carte ordinaire : pas de bouton pour l'autre face.
    expect(screen.queryByRole('button', { name: /Voir l’autre face/ })).toBeNull();
    toucher();
    // Elle arrive par le même dos que les autres.
    expect(document.querySelector('.carte3d__dos .dos__image')).toHaveAttribute('src', DOS);
    const image = () => document.querySelector('.carte-image');
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d1.jpg');
    expect(screen.getByText('Face 1 sur 2')).toBeVisible();

    attendre();
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d2.jpg');
    expect(screen.getByText('Face 2 sur 2')).toBeVisible();
    expect(onAnnounce).toHaveBeenLastCalledWith('Face 2 sur 2 : Loup // Homme.');
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face/ }));
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/d1.jpg');
  });

  it('mène au résumé après la dernière carte', () => {
    const { onFinish } = revelation([nth(5)]);
    expect(carte()).toHaveAccessibleName('Miles, Mythique. Voir le résumé');
    expect(screen.getByText('Touche la carte pour voir le résumé du booster')).toBeVisible();
    expect(pile()).toBeNull();
    // Une seule carte, déjà retournée : pas de « Tout dévoiler ».
    expect(toutDevoiler()).toBeNull();
    toucher();
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it('garde « Tout dévoiler » sous la carte tant qu’il reste des cartes face cachée', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { onRevealAll, onFinish, onAnnounce } = revelation(booster.slice(0, 3));
    const bouton = toutDevoiler();
    if (!bouton) throw new Error('« Tout dévoiler » absent');
    expect(bouton.tagName).toBe('BUTTON');
    expect(bouton).toHaveAttribute('type', 'button');
    expect(bouton).toHaveTextContent('Tout dévoiler');
    expect(bouton).toHaveAccessibleName('Tout dévoiler : voir les 3 cartes du booster d’un coup');
    // Le bouton texte de l'écran, dans le pied, à côté de l'indication : jamais sur la carte ni
    // sur la pile restante.
    expect(bouton).toHaveClass('scelle__passer');
    const ligne = document.querySelector('.revelation__pied > .revelation__bas');
    expect(bouton.parentElement).toBe(ligne);
    expect(bouton.previousElementSibling).toHaveTextContent(
      'Touche la carte pour passer à la suivante',
    );
    expect(document.querySelector('.revelation__scene')).not.toContainElement(bouton);
    // Un appui trop rapproché de l'arrivée de la carte ne compte pas (le second appui d'un
    // double appui sur « Revoir une à une » tombe ici).
    fireEvent.click(bouton);
    expect(onRevealAll).not.toHaveBeenCalled();
    // Au clavier : après la carte et la pile restante ; Entrée l'active, pas la répétition.
    attendre();
    await user.tab();
    expect(pile()).toHaveFocus();
    await user.tab();
    expect(bouton).toHaveFocus();
    expect(fireEvent.keyDown(bouton, { key: 'Enter', repeat: true })).toBe(false);
    await user.keyboard('{Enter}');
    expect(onRevealAll).toHaveBeenCalledOnce();
    // Il ne retourne aucune carte et n'annonce rien lui-même : l'écran annonce le résumé.
    expect(screen.getByText('Carte 1 sur 3')).toBeVisible();
    expect(onAnnounce).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();

    // Encore là devant la deuxième carte, et il répond aussitôt : le délai ne vaut pour lui
    // qu'à l'arrivée de l'écran. Il n'est jamais à la place de la carte qu'on vient de toucher,
    // et un appui pendant le retournement de la carte ne doit pas se perdre.
    fireEvent.click(carte());
    expect(screen.getByText('Carte 2 sur 3')).toBeVisible();
    expect(toutDevoiler()).toBeVisible();
    expect(screen.getByRole('region', { name: 'Révélation des cartes' })).toHaveAttribute(
      'data-appui',
      'attente',
    );
    fireEvent.click(bouton);
    expect(onRevealAll).toHaveBeenCalledTimes(2);
    // Devant la dernière, il n'y a plus rien à dévoiler : le bouton disparaît, sa ligne reste,
    // avec l'indication (la carte garde sa taille).
    toucher();
    expect(screen.getByText('Carte 3 sur 3')).toBeVisible();
    expect(toutDevoiler()).toBeNull();
    expect(ligne).toHaveTextContent('Touche la carte pour voir le résumé du booster');
    expect(ligne?.children).toHaveLength(1);
  });

  it('prend le dos dessiné « CC » si l’image du dos ne se charge pas', () => {
    revelation();
    const dos = document.querySelector('.carte3d__dos .dos__image');
    if (!dos) throw new Error('dos absent');
    fireEvent.error(dos);
    expect(document.querySelector('.carte3d__dos .dos__image')).toBeNull();
    expect(document.querySelector('.carte3d__dos .dos__dessin')).toHaveTextContent('CC');
  });

  it('montre un cadre avec le nom quand l’image de la carte manque', () => {
    revelation([sortie(0, makeCard({ name: 'Sans Image', images: undefined }))]);
    expect(document.querySelector('.carte-vide')).toHaveTextContent('Sans Image');
  });

  it('dit « Carte inconnue » quand les données de la carte ne sont pas chargées', () => {
    const inconnue: RevealCard = { ...nth(0), key: '0-x', cardId: 'x', card: undefined };
    const { onAnnounce } = revelation([nth(1), inconnue]);
    toucher();
    expect(carte()).toHaveAccessibleName('Carte inconnue, Commune. Voir le résumé');
    expect(document.querySelector('.carte-vide')).toHaveTextContent('Carte inconnue');
    expect(onAnnounce).toHaveBeenLastCalledWith('Carte 2 sur 2. Commune : Carte inconnue.');
  });

  it('propose la grande image d’une carte montrée en grand, et revient à la normale sinon', () => {
    const grande = makeCard({
      id: 'g',
      name: 'Grande',
      rarity: 'common',
      images: { ...images('g'), large: 'https://cards.example.test/large/g.jpg' },
    });
    revelation([sortie(0, grande)]);
    const image = () => document.querySelector('.carte-image');
    // Les deux formats sont l'image entière de la carte : le navigateur choisit selon l'écran.
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/g.jpg');
    expect(image()).toHaveAttribute(
      'srcset',
      'https://cards.example.test/normal/g.jpg 488w, https://cards.example.test/large/g.jpg 672w',
    );
    expect(image()).toHaveAttribute('sizes');
    expect(image()).not.toHaveAttribute('style');

    // La grande image ne se charge pas (hors ligne) : la normale seule, puis le cadre de l'appli.
    const premiere = image();
    if (!premiere) throw new Error('image absente');
    fireEvent.error(premiere);
    expect(image()).toHaveAttribute('src', 'https://cards.example.test/normal/g.jpg');
    expect(image()).not.toHaveAttribute('srcset');
    const seconde = image();
    if (!seconde) throw new Error('image absente');
    fireEvent.error(seconde);
    expect(image()).toBeNull();
    expect(document.querySelector('.carte-vide')).toHaveTextContent('Grande');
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
  // Le résumé compte ses appuis à l'horloge (un appui trop tôt après son arrivée ne compte
  // pas) : elle est simulée, comme dans les tests de la révélation.
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Le résumé, une fois posé : ses cartes et ses boutons répondent. */
  const resumePose = (cards?: RevealCard[]) => {
    const rendu = resume(cards);
    attendre();
    return rendu;
  };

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
    resumePose();
    fireEvent.click(screen.getByRole('button', { name: 'Peter, Rare' }));
    const fiche = screen.getByRole('dialog', { name: 'Peter' });
    expect(within(fiche).getByText('5 / 6')).toBeVisible();
    fireEvent.click(within(fiche).getByRole('button', { name: /Carte suivante : Miles/ }));
    expect(screen.getByRole('dialog', { name: 'Miles' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignore un appui sur une carte trop rapproché de l’arrivée du résumé', () => {
    resume();
    const image = () =>
      document.querySelector('.resume__carte:nth-child(3) .carte-image')?.getAttribute('src');
    // Le résumé arrive là où l'on vient de toucher « Tout dévoiler » ou la dernière carte : le
    // second appui d'un double appui tombe sur une de ses cartes. Il n'ouvre aucune fiche et
    // ne retourne aucune carte recto verso.
    fireEvent.click(screen.getByRole('button', { name: 'Peter, Rare' }));
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face de Loup \/\/ Homme/ }));
    act(() => {
      vi.advanceTimersByTime(TAP_DELAY_MS - 1);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Miles, Mythique' }));
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face de Loup \/\/ Homme/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(image()).toBe('https://cards.example.test/normal/d1.jpg');
    // Le délai passé, les cartes répondent.
    act(() => {
      vi.advanceTimersByTime(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /Voir l’autre face de Loup \/\/ Homme/ }));
    expect(image()).toBe('https://cards.example.test/normal/d2.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Miles, Mythique' }));
    expect(screen.getByRole('dialog', { name: 'Miles' })).toBeVisible();
  });

  it('retourne une carte recto verso du résumé', () => {
    resumePose();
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

    // La révélation compte ses appuis à l'horloge (un appui trop tôt après une carte ne
    // compte pas) : elle est simulée, comme dans les tests de la révélation.
    vi.useFakeTimers();
    try {
      // La pile vient d'être touchée : la carte d'art est déjà retournée.
      revelation(cartes);
      expect(document.querySelector('.carte-image')).toHaveAttribute(
        'src',
        'https://cards.example.test/normal/a1.jpg',
      );
      expect(screen.queryByRole('button', { name: /Voir l’autre face/ })).toBeNull();
      // La vraie carte recto verso, juste après, garde son bouton.
      toucher();
      expect(document.querySelector('.carte-image')).toHaveAttribute(
        'src',
        'https://cards.example.test/normal/d1.jpg',
      );
      expect(screen.getByRole('button', { name: /Voir l’autre face/ })).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('revoit les cartes une à une, ou passe au booster suivant', () => {
    vi.useFakeTimers();
    try {
      const { onReview, onNext } = resume();
      const zone = screen.getByRole('region', { name: 'Les 6 cartes du booster' });
      // Le résumé vient d'arriver là où l'on a touché « Tout dévoiler » (ou la dernière carte) :
      // le second appui d'un double appui tombe sur ses boutons, et ne compte pas.
      expect(zone).toHaveAttribute('data-appui', 'attente');
      fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
      act(() => {
        vi.advanceTimersByTime(TAP_DELAY_MS - 1);
      });
      fireEvent.click(screen.getByRole('button', { name: 'Booster 2 sur 6' }));
      expect(onReview).not.toHaveBeenCalled();
      expect(onNext).not.toHaveBeenCalled();
      // Le délai passé, les deux boutons répondent.
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(zone).toHaveAttribute('data-appui', 'pret');
      fireEvent.click(screen.getByRole('button', { name: 'Revoir une à une' }));
      expect(onReview).toHaveBeenCalledOnce();
      fireEvent.click(screen.getByRole('button', { name: 'Booster 2 sur 6' }));
      expect(onNext).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('place le focus sur son titre à l’arrivée', () => {
    resume();
    const titre = screen.getByRole('heading', { name: 'Les 6 cartes du booster' });
    expect(titre).toHaveFocus();
  });

  describe('rangement de la grille dans la place libre', () => {
    /** La place de la grille à l'écran, que jsdom ne calcule pas : elle est donnée ici. */
    let taille = { largeur: 0, hauteur: 0 };
    let surChangement: (() => void) | undefined;
    const arrets = vi.fn();
    const grille = () => {
      const liste = document.querySelector<HTMLElement>('.resume__grille');
      if (!liste) throw new Error('grille absente');
      return liste;
    };

    beforeEach(() => {
      taille = { largeur: 0, hauteur: 0 };
      surChangement = undefined;
      arrets.mockClear();
      const estLaGrille = (element: Element) => element.classList.contains('resume__grille');
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (
        this: Element,
      ) {
        return estLaGrille(this) ? taille.largeur : 0;
      });
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (
        this: Element,
      ) {
        return estLaGrille(this) ? taille.hauteur : 0;
      });
      // Le bouton « autre face » : 44 px de haut, sous sa carte.
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.classList.contains('resume__autre-face') ? 44 : 0;
      });
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(rappel: () => void) {
            surChangement = rappel;
          }
          observe() {
            // Rien à suivre : le test appelle `surChangement` lui-même.
          }
          disconnect() {
            arrets();
          }
        },
      );
    });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it('sans place mesurée, laisse la feuille de style ranger les cartes', () => {
      resume();
      expect(grille()).not.toHaveAttribute('data-rangement');
      expect(grille()).not.toHaveAttribute('style');
    });

    it('range les cartes dans la place mesurée, et suit ses changements', () => {
      // Six cartes, dont une recto verso, dans 320 × 360 : deux rangées de trois. (La liste a
      // ici les 40 px de marge intérieure que jsdom donne à toute liste : 280 px de large.)
      taille = { largeur: 320, hauteur: 360 };
      const { unmount } = resume();
      expect(grille()).toHaveAttribute('data-rangement', 'ajuste');
      expect(grille().style.getPropertyValue('--colonnes')).toBe('3');
      expect(grille().style.getPropertyValue('--carte-l')).toBe('93px');

      // L'écran devient plus bas (téléphone qui tourne) : trois colonnes de plus.
      taille = { largeur: 320, hauteur: 150 };
      act(() => {
        surChangement?.();
      });
      expect(grille()).toHaveAttribute('data-rangement', 'ajuste');
      expect(grille().style.getPropertyValue('--colonnes')).toBe('6');
      expect(grille().style.getPropertyValue('--carte-l')).toBe('46px');

      // Trop bas pour des cartes qui se reconnaissent : la grille défile, les cartes restent
      // à une largeur lisible.
      taille = { largeur: 320, hauteur: 60 };
      act(() => {
        surChangement?.();
      });
      expect(grille()).toHaveAttribute('data-rangement', 'defile');
      expect(grille().style.getPropertyValue('--carte-l')).toBe('46px');

      unmount();
      expect(arrets).toHaveBeenCalledOnce();
    });
  });
});
