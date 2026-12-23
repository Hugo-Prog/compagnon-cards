import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LoadSetCards } from '../../application/cards/load-set-cards';
import type { Card } from '../../domain/cards/card';
import type { KeywordDefinition } from '../../domain/keywords/keyword';
import { makeCard } from '../../test/fixtures';
import { makeServices, never, renderRoute } from '../../test/render-app';
import { reloadAllVersions } from './all-versions';
import { createCardsStore } from './cards-store';

const vol: KeywordDefinition = {
  en: 'Flying',
  fr: 'Vol',
  definition: 'Ne peut être bloquée que par des créatures avec le vol ou la portée.',
  example: 'Un dragon passe au-dessus de tes ours.',
};

const image = (nom: string) => ({
  small: `https://cards.example.test/thumb/${nom}.webp`,
  normal: `https://cards.example.test/grid/${nom}.webp`,
  artCrop: `https://cards.example.test/art/${nom}.webp`,
});

const ours = makeCard({
  id: 'c1',
  collectorNumber: '1',
  lang: 'fr',
  name: 'Test Bear',
  printedName: 'Ours de test',
  printedTypeLine: 'Créature : ours',
  printedText: 'Vol\n{T} : ajoutez {G}.',
  oracleText: 'Flying\n{T}: Add {G}.',
  keywords: ['Flying', 'Mystery'],
  rarity: 'uncommon',
});
const loup = makeCard({
  id: 'c2',
  collectorNumber: '2',
  name: 'Villager // Werewolf',
  layout: 'transform',
  images: undefined,
  keywords: [],
  faces: [
    {
      name: 'Villager',
      typeLine: 'Creature — Human',
      oracleText: 'At night, transform.',
      power: '1',
      toughness: '1',
      images: image('recto'),
    },
    {
      name: 'Werewolf',
      typeLine: 'Creature — Wolf',
      oracleText: 'Trample',
      power: '4',
      toughness: '4',
      images: image('verso'),
    },
  ],
});
const planeswalker = makeCard({
  id: 'c3',
  collectorNumber: '3',
  name: 'Walker',
  power: undefined,
  toughness: undefined,
  loyalty: '4',
  keywords: [],
});

function renderCard(number: string, cards: Card[] = [ours, loup, planeswalker]) {
  const cardsStore = createCardsStore(() =>
    Promise.resolve({ cards, fetchedAt: new Date(), source: 'cache' as const }),
  );
  return renderRoute(
    `/extensions/tst/cartes/${number}`,
    makeServices({ cardsStore, keywords: [vol] }),
  );
}

describe('CardPage', () => {
  it('distingue les mots-clés expliqués de ceux que le lexique n’a pas encore', async () => {
    renderCard('1');
    expect(await screen.findByRole('button', { name: 'Vol' })).toBeVisible();
    expect(screen.getByText('Mystery')).toHaveAttribute(
      'title',
      'Pas encore expliqué dans le lexique de l’appli',
    );
    expect(screen.getByText(/ceux en pointillés ne sont pas encore dans le lexique/)).toBeVisible();
  });

  it('dit que Scryfall est injoignable, sans parler de carte introuvable, et réessaie', async () => {
    const user = userEvent.setup();
    let essais = 0;
    const cardsStore = createCardsStore(() => {
      essais += 1;
      return essais === 1
        ? Promise.reject(new Error('Scryfall est injoignable.'))
        : Promise.resolve({ cards: [ours], fetchedAt: new Date(), source: 'cache' as const });
    });
    renderRoute('/extensions/tst/cartes/1', makeServices({ cardsStore, keywords: [vol] }));

    const alerte = await screen.findByRole('alert');
    expect(screen.queryByText('Carte introuvable')).not.toBeInTheDocument();
    await user.click(within(alerte).getByRole('button', { name: 'Réessayer' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Ours de test' }),
    ).toBeInTheDocument();
  });

  it('montre l’image sans retouche et le texte français de la carte', async () => {
    renderCard('1');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Ours de test' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ours de test' })).toHaveAttribute(
      'src',
      ours.images?.normal,
    );
    expect(screen.getByText('Créature : ours')).toBeInTheDocument();
    expect(screen.getByText('2/2')).toBeInTheDocument();
    expect(screen.getByText('Inhabituelle')).toBeInTheDocument();
    expect(screen.getByText('TST 1')).toBeInTheDocument();
    expect(screen.getByText('Artiste Fictif')).toBeInTheDocument();
    expect(screen.getByText('Texte de référence (anglais)')).toBeInTheDocument();
  });

  it('ouvre et referme la définition d’un mot-clé', async () => {
    const user = userEvent.setup();
    renderCard('1');
    const bouton = await screen.findByRole('button', { name: 'Vol' });

    await user.click(bouton);
    expect(bouton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: 'Vol' })).toHaveTextContent('Ne peut être bloquée');
    expect(screen.getByText(/Exemple : Un dragon/)).toBeInTheDocument();

    await user.click(bouton);
    expect(screen.queryByRole('region', { name: 'Vol' })).toBeNull();
    // Un mot-clé sans définition reste affiché, sans bouton.
    expect(screen.getByText('Mystery')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mystery' })).toBeNull();
  });

  it('retourne une carte recto verso', async () => {
    const user = userEvent.setup();
    renderCard('2');
    expect(await screen.findByRole('img', { name: 'Villager' })).toHaveAttribute(
      'src',
      image('recto').normal,
    );
    expect(screen.getByText('EN')).toBeInTheDocument();
    // Le lecteur d'écran entend « …, en anglais », pas « …WerewolfEN ».
    expect(screen.getByRole('heading', { level: 2 })).toHaveAccessibleName(/, en anglais$/);

    await user.click(screen.getByRole('button', { name: 'Retourner la carte' }));
    expect(screen.getByRole('img', { name: 'Werewolf' })).toHaveAttribute(
      'src',
      image('verso').normal,
    );
    expect(screen.getByText('4/4')).toBeInTheDocument();
  });

  it('affiche la loyauté d’un planeswalker', async () => {
    renderCard('3');
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  it('navigue vers les cartes voisines', async () => {
    const user = userEvent.setup();
    renderCard('2');
    await screen.findByRole('img', { name: 'Villager' });
    expect(screen.getByRole('link', { name: /Ours de test/ })).toHaveAttribute(
      'href',
      '/extensions/tst/cartes/1',
    );

    await user.click(screen.getByRole('link', { name: /Walker/ }));
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  it('passe à la carte voisine par un balayage ou les flèches du clavier', async () => {
    const { router } = renderCard('2');
    const image = await screen.findByRole('img', { name: 'Villager' });
    const balayer = (de: number, a: number, vertical = 0) => {
      fireEvent.touchStart(image, { touches: [{ clientX: de, clientY: 100 }] });
      fireEvent.touchEnd(image, { changedTouches: [{ clientX: a, clientY: 100 + vertical }] });
    };

    // Geste trop court, ou surtout vertical : on reste sur la carte.
    balayer(200, 170);
    balayer(200, 100, 300);
    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/2');

    // Le doigt part vers la gauche : carte suivante, sans empiler l'historique.
    balayer(300, 100);
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
    expect(router.state.historyAction).toBe('REPLACE');

    // Flèche gauche : carte précédente ; une flèche tapée dans un champ ne compte pas.
    const champ = document.createElement('input');
    document.body.append(champ);
    fireEvent.keyDown(champ, { key: 'ArrowLeft' });
    expect(router.state.location.pathname).toBe('/extensions/tst/cartes/3');
    champ.remove();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(await screen.findByRole('img', { name: 'Villager' })).toBeInTheDocument();

    // Plus de carte à droite de la dernière : rien ne bouge.
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(await screen.findByText('Loyauté : 4')).toBeInTheDocument();
  });

  describe('parmi les versions d’une carte', () => {
    afterEach(() => {
      localStorage.clear();
      reloadAllVersions();
    });

    // La plaine n° 2, en français, a un double brillant en anglais : le n° 3, que la galerie
    // masque. Le n° 4 est une autre carte.
    const courante = {
      oracleId: 'oracle-plaine',
      illustrationId: 'pics',
      frame: '2015',
      borderColor: 'black',
      fullArt: false,
    };
    const avecDouble: Card[] = [
      ours,
      makeCard({
        ...courante,
        id: 'p2',
        collectorNumber: '2',
        lang: 'fr',
        name: 'Plains',
        printedName: 'Plaine',
      }),
      makeCard({ ...courante, id: 'p3', collectorNumber: '3', name: 'Plains' }),
      makeCard({ id: 'c4', collectorNumber: '4', name: 'Walker', oracleId: 'oracle-walker' }),
    ];
    const voisines = () =>
      within(screen.getByRole('navigation', { name: 'Cartes voisines' }))
        .getAllByRole('link')
        .map((lien) => lien.getAttribute('href'));

    it('saute les versions que la galerie masque', async () => {
      const { router } = renderCard('2', avecDouble);
      expect(await screen.findByRole('heading', { level: 2, name: 'Plaine' })).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/1', '/extensions/tst/cartes/4']);

      // Les flèches du clavier suivent les mêmes voisines.
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(
        await screen.findByRole('heading', { level: 2, name: 'Walker, en anglais' }),
      ).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/4');
      expect(voisines()).toEqual(['/extensions/tst/cartes/2']);
    });

    it('garde ses voisines à une version masquée, ouverte par son adresse', async () => {
      renderCard('3', avecDouble);
      expect(
        await screen.findByRole('heading', { level: 2, name: 'Plains, en anglais' }),
      ).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/2', '/extensions/tst/cartes/4']);
    });

    it('passe par toutes les versions quand la galerie les montre toutes', async () => {
      localStorage.setItem('compagnon-cards.toutes-versions', 'oui');
      reloadAllVersions();
      renderCard('2', avecDouble);
      expect(await screen.findByRole('heading', { level: 2, name: 'Plaine' })).toBeVisible();
      expect(voisines()).toEqual(['/extensions/tst/cartes/1', '/extensions/tst/cartes/3']);
    });
  });

  describe('pendant le renouvellement des cartes de l’appareil', () => {
    /**
     * Le cache périmé de « tst » ne connaît que l'ours ; le réseau répond quand on le lui dit.
     * Toute autre extension (« mar », complémentaire d'un lot) se charge aussitôt.
     */
    function appareilPerime() {
      let repondre: (cards: Card[]) => void = () => undefined;
      let rejeter: () => void = () => undefined;
      const load = vi.fn<LoadSetCards>((code, options) => {
        if (code !== 'tst') {
          return Promise.resolve({ cards: [invitee], fetchedAt: new Date(), source: 'network' });
        }
        options?.onDeviceCards?.({ cards: [ours], fetchedAt: new Date(2026, 11, 1) });
        return new Promise((resolve, reject) => {
          repondre = (cards) => {
            resolve({ cards, fetchedAt: new Date(), source: 'network' });
          };
          rejeter = () => {
            reject(new Error('réseau coupé'));
          };
        });
      });
      return {
        services: makeServices({ cardsStore: createCardsStore(load), keywords: [vol] }),
        /** Les extensions dont les cartes ont été demandées, dans l'ordre. */
        demandees: () => load.mock.calls.map(([code]) => code),
        arriver: (cards: Card[]) => {
          act(() => {
            repondre(cards);
          });
        },
        /** Le renouvellement échoue : les cartes de l'appareil restent. */
        echouer: () => {
          act(() => {
            rejeter();
          });
        },
      };
    }
    // Une carte bonus de « tst » (elle arrive avec ses cartes fraîches), et une carte d'une
    // extension complémentaire, qui n'en fait pas partie.
    const bonus = makeCard({ id: 'b12', set: 'bon', collectorNumber: '12', name: 'Bonus Drake' });
    const invitee = makeCard({ id: 'm12', set: 'mar', collectorNumber: '12', name: 'Guest Hero' });

    it('montre tout de suite une carte que l’appareil a déjà', async () => {
      const { services } = appareilPerime();
      renderRoute('/extensions/tst/cartes/1', services);
      expect(await screen.findByRole('heading', { level: 2, name: 'Ours de test' })).toBeVisible();
    });

    it('attend les cartes fraîches avant de dire qu’une carte est introuvable', async () => {
      const { services, arriver } = appareilPerime();
      renderRoute('/extensions/tst/cartes/3', services);

      expect(await screen.findByRole('status')).toHaveTextContent('Chargement de la carte…');
      expect(screen.queryByText('Carte introuvable')).not.toBeInTheDocument();

      arriver([ours, loup, planeswalker]);
      expect(await screen.findByText('Loyauté : 4')).toBeVisible();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('le dit une fois les cartes fraîches arrivées sans elle', async () => {
      const { services, arriver } = appareilPerime();
      renderRoute('/extensions/tst/cartes/999', services);
      await screen.findByRole('status');

      arriver([ours, loup, planeswalker]);
      expect(await screen.findByRole('heading', { name: 'Carte introuvable' })).toBeVisible();
    });

    it('patiente pour une carte bonus absente de l’appareil, sans changer d’extension', async () => {
      const { services, arriver, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/BON%2012', services);

      expect(await screen.findByRole('status')).toHaveTextContent('Chargement de la carte…');
      // Ni redirection vers l'extension bonus, ni téléchargement de celle-ci à part.
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/BON%2012');
      expect(demandees()).toEqual(['tst']);

      // Les cartes fraîches l'apportent : elle s'affiche dans son extension.
      arriver([ours, loup, planeswalker, bonus]);
      expect(await screen.findByRole('heading', { level: 2, name: /^Bonus Drake/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/BON%2012');
      expect(screen.getByRole('link', { name: '← Galerie' })).toHaveAttribute(
        'href',
        '/extensions/tst',
      );
      expect(demandees()).toEqual(['tst']);
    });

    it('ne mène à une extension complémentaire qu’une fois les cartes fraîches arrivées sans la carte', async () => {
      const { services, arriver, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/MAR%2012', services);
      await screen.findByRole('status');
      expect(router.state.location.pathname).toBe('/extensions/tst/cartes/MAR%2012');

      arriver([ours, loup, planeswalker, bonus]);
      expect(await screen.findByRole('heading', { level: 2, name: /^Guest Hero/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/mar/cartes/12');
      expect(demandees()).toEqual(['tst', 'mar']);
    });

    it('y mène aussi quand le renouvellement échoue : les cartes de l’appareil ne l’ont pas', async () => {
      const { services, echouer, demandees } = appareilPerime();
      const { router } = renderRoute('/extensions/tst/cartes/MAR%2012', services);
      await screen.findByRole('status');
      expect(demandees()).toEqual(['tst']);

      echouer();
      expect(await screen.findByRole('heading', { level: 2, name: /^Guest Hero/ })).toBeVisible();
      expect(router.state.location.pathname).toBe('/extensions/mar/cartes/12');
    });
  });

  it('signale une carte introuvable', async () => {
    renderCard('999');
    expect(await screen.findByRole('heading', { name: 'Carte introuvable' })).toBeInTheDocument();
  });

  it('affiche le chargement', () => {
    renderRoute('/extensions/tst/cartes/1', makeServices({ cardsStore: createCardsStore(never) }));
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la carte');
  });
});
