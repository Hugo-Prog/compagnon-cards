import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../../domain/cards/card';
import { makeCard } from '../../test/fixtures';
import { lastObserver, stubIntersectionObserver } from '../../test/fake-intersection-observer';
import { IllustrationTile, RETRY_DELAYS_MS } from './IllustrationTile';
import { STALL_MS } from './image-queue';
import { ImageQueueProvider } from './ImageQueueProvider';

/** Images fictives d'une carte, reconnaissables à son identifiant. */
const imagesOf = (id: string) => ({
  small: `https://cards.example.test/small/${id}.jpg`,
  normal: `https://cards.example.test/normal/${id}.jpg`,
  artCrop: `https://cards.example.test/art_crop/${id}.jpg`,
});

const card = (n: number, overrides: Partial<Card> = {}) =>
  makeCard({
    id: `c${String(n)}`,
    collectorNumber: String(n),
    name: `Carte ${String(n)}`,
    artist: `Peintre ${String(n)}`,
    images: imagesOf(`c${String(n)}`),
    ...overrides,
  });

function renderGrid(cards: readonly Card[]) {
  return render(
    <ImageQueueProvider>
      <ul aria-label="Illustrations">
        {cards.map((c) => (
          <IllustrationTile key={c.id} card={c} label={c.name} onClick={() => undefined} />
        ))}
      </ul>
    </ImageQueueProvider>,
  );
}

/** Le cadre de la tuile d'une carte. */
const frameOf = (name: string) => {
  const frame = screen.getByRole('button', { name }).querySelector('.illustrations__cadre');
  if (!(frame instanceof HTMLElement)) throw new Error(`cadre introuvable : ${name}`);
  return frame;
};
const imageOf = (name: string) => frameOf(name).querySelector('img');
/** L'image de la tuile, qui doit avoir reçu sa place. */
const loadedImage = (name: string) => {
  const image = imageOf(name);
  if (!image) throw new Error(`image absente : ${name}`);
  return image;
};
/** Les adresses des images qui ont reçu leur place. */
const loadingSources = () =>
  [...document.querySelectorAll('.illustrations__cadre img')].map((img) => img.getAttribute('src'));

describe('IllustrationTile : chargement robuste', () => {
  beforeEach(() => {
    stubIntersectionObserver();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('6 images à la fois, dans l’ordre de l’écran ; les autres attendent sans adresse', () => {
    const cards = Array.from({ length: 9 }, (_, i) => card(i + 1));
    renderGrid(cards);
    // Avant que l'observateur ne parle, aucune image n'est demandée : un fond neutre.
    expect(loadingSources()).toEqual([]);
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'attente');

    act(() => {
      lastObserver().report([...document.querySelectorAll('.illustrations__cadre')]);
    });
    expect(loadingSources()).toEqual(cards.slice(0, 6).map((c) => c.images?.artCrop));
    expect(frameOf('Carte 7')).toHaveAttribute('data-image', 'attente');
    expect(imageOf('Carte 7')).toBeNull();

    // Une illustration arrivée rend sa place : la suivante se charge.
    fireEvent.load(loadedImage('Carte 2'));
    expect(imageOf('Carte 7')).toHaveAttribute('src', imagesOf('c7').artCrop);
    expect(imageOf('Carte 8')).toBeNull();
    // L'illustration arrivée reste affichée, sans retouche, avec son artiste dessous.
    expect(frameOf('Carte 2')).toHaveAttribute('data-image', 'illustration');
    expect(frameOf('Carte 2')).not.toHaveClass('illustrations__cadre--entiere');
    expect(screen.getByText('Illustration : Peintre 2')).toBeInTheDocument();
  });

  it('réessaie une illustration après 2 s puis 5 s, puis montre la carte entière, puis le nom', () => {
    vi.useFakeTimers();
    renderGrid([card(1)]);
    act(() => {
      lastObserver().report([frameOf('Carte 1')]);
    });
    const art = imagesOf('c1').artCrop;
    expect(imageOf('Carte 1')).toHaveAttribute('src', art);

    // Premier échec : plus d'image (aucune image cassée), un fond neutre pendant 2 s.
    fireEvent.error(loadedImage('Carte 1'));
    expect(imageOf('Carte 1')).toBeNull();
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'attente');
    act(() => {
      vi.advanceTimersByTime(RETRY_DELAYS_MS[0] - 1);
    });
    expect(imageOf('Carte 1')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
      // Le nouvel essai reprend une place dans la file : il faut redire qu'il est visible.
      lastObserver().report([frameOf('Carte 1')]);
    });
    const second = loadedImage('Carte 1');
    expect(second).toHaveAttribute('src', art);

    // Deuxième échec : nouvel essai 5 s plus tard, avec une nouvelle image (nouvelle requête).
    fireEvent.error(second);
    act(() => {
      vi.advanceTimersByTime(RETRY_DELAYS_MS[1]);
      lastObserver().report([frameOf('Carte 1')]);
    });
    const third = loadedImage('Carte 1');
    expect(third).toHaveAttribute('src', art);
    expect(third).not.toBe(second);

    // Troisième échec : la carte entière, tout de suite, jamais rognée.
    fireEvent.error(third);
    act(() => {
      lastObserver().report([frameOf('Carte 1')]);
    });
    expect(imageOf('Carte 1')).toHaveAttribute('src', imagesOf('c1').small);
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'carte');
    expect(frameOf('Carte 1')).toHaveClass('illustrations__cadre--entiere');
    // Le nom et l'artiste restent sous la tuile.
    expect(screen.getByText('Carte 1', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('Illustration : Peintre 1')).toBeInTheDocument();

    // La carte entière échoue aussi : son nom prend la place de l'image.
    fireEvent.error(loadedImage('Carte 1'));
    expect(imageOf('Carte 1')).toBeNull();
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'nom');
    expect(frameOf('Carte 1')).toHaveTextContent('Carte 1');
  });

  it('une carte sans artiste connu est montrée entière ; son échec donne le nom', () => {
    renderGrid([card(1, { artist: undefined })]);
    act(() => {
      lastObserver().report([frameOf('Carte 1')]);
    });
    expect(imageOf('Carte 1')).toHaveAttribute('src', imagesOf('c1').small);
    expect(frameOf('Carte 1')).toHaveClass('illustrations__cadre--entiere');
    fireEvent.error(loadedImage('Carte 1'));
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'nom');
  });

  it('un artiste vide vaut absence : la carte entière, jamais « Illustration : » sans nom', () => {
    // Certaines fiches françaises de Scryfall portent un nom d'artiste vide.
    renderGrid([card(1, { artist: '' }), card(2)]);
    act(() => {
      lastObserver().report([frameOf('Carte 1'), frameOf('Carte 2')]);
    });
    expect(imageOf('Carte 1')).toHaveAttribute('src', imagesOf('c1').small);
    expect(frameOf('Carte 1')).toHaveClass('illustrations__cadre--entiere');
    // Un seul crédit dans la grille : celui de la carte dont l'artiste est connu.
    const credits = [...document.querySelectorAll('.illustrations__artiste')];
    expect(credits.map((c) => c.textContent)).toEqual(['Illustration : Peintre 2']);
  });

  it('une carte sans image montre son nom', () => {
    renderGrid([card(1, { images: undefined })]);
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'nom');
    expect(frameOf('Carte 1')).toHaveTextContent('Carte 1');
  });

  it('un échec rend sa place à l’image suivante', () => {
    const cards = Array.from({ length: 7 }, (_, i) => card(i + 1));
    renderGrid(cards);
    act(() => {
      lastObserver().report([...document.querySelectorAll('.illustrations__cadre')]);
    });
    expect(imageOf('Carte 7')).toBeNull();
    fireEvent.error(loadedImage('Carte 1'));
    expect(imageOf('Carte 7')).toHaveAttribute('src', imagesOf('c7').artCrop);
  });

  it('une illustration bloquée perd son adresse avant de rendre sa place : jamais plus de 6', () => {
    vi.useFakeTimers();
    const cards = Array.from({ length: 13 }, (_, i) => card(i + 1));
    renderGrid(cards);
    act(() => {
      lastObserver().report([...document.querySelectorAll('.illustrations__cadre')]);
    });
    const first = cards.slice(0, 6).map((c) => c.images?.artCrop);
    expect(loadingSources()).toEqual(first);
    const stuck = loadedImage('Carte 1');

    // Aucune réponse pendant 15 s (proxy qui laisse la connexion pendue) : chaque tuile retire
    // l'adresse de son image, ce qui annule la requête, puis rend sa place aux suivantes.
    act(() => {
      vi.advanceTimersByTime(STALL_MS);
    });
    expect(stuck).not.toHaveAttribute('src');
    expect(imageOf('Carte 1')).toBeNull();
    expect(frameOf('Carte 1')).toHaveAttribute('data-image', 'attente');
    expect(loadingSources()).toEqual(cards.slice(6, 12).map((c) => c.images?.artCrop));

    // Les suivantes restent pendues aussi : toujours 6 requêtes au plus, jamais 12 ni 18.
    for (let round = 0; round < 4; round++) {
      act(() => {
        vi.advanceTimersByTime(RETRY_DELAYS_MS[0]);
        lastObserver().report([...document.querySelectorAll('.illustrations__cadre')]);
      });
      expect(loadingSources().length).toBeLessThanOrEqual(6);
      act(() => {
        vi.advanceTimersByTime(STALL_MS);
      });
      expect(loadingSources().length).toBeLessThanOrEqual(6);
    }
  });

  it('libère la file au démontage : l’observateur est coupé, plus aucune minuterie', () => {
    vi.useFakeTimers();
    const { unmount } = renderGrid([card(1), card(2)]);
    act(() => {
      lastObserver().report([...document.querySelectorAll('.illustrations__cadre')]);
    });
    // Un échec programme un nouvel essai ; le démontage l'annule.
    fireEvent.error(loadedImage('Carte 1'));
    const observer = lastObserver();
    unmount();
    expect(observer.disconnected).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refuse une tuile hors d’une grille munie de sa file', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() =>
      render(<IllustrationTile card={card(1)} label="Carte 1" onClick={() => undefined} />),
    ).toThrow(/ImageQueueProvider/);
  });
});
