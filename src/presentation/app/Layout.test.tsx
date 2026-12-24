import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { createSetsStore } from '../sets/sets-store';
import { FAN_CONTENT_SHORT, sectionOf, setCodeOf } from './Layout';
import { tabRootOf } from './paths';
import { MENTION_HEIGHT, SCROLLED } from './use-mention-line';
import { WIDE_SCREEN } from './use-wide-screen';

const menu = () => within(screen.getByRole('navigation', { name: 'Menu principal' }));

describe('menu principal', () => {
  it("reconnaît la rubrique et l'extension de l'adresse", () => {
    expect(sectionOf('/')).toBe('extensions');
    expect(sectionOf('/extensions/fdn')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/cartes/12')).toBe('extensions');
    // Les onglets Mes cartes et Decks restent dans l'extension, sous son bandeau.
    expect(sectionOf('/extensions/fdn/mes-cartes')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/decks')).toBe('extensions');
    expect(sectionOf('/extensions/fdn/decks/propositions')).toBe('extensions');
    expect(sectionOf('/decks')).toBe('decks');
    expect(sectionOf('/extensions/fdn/decks/abc')).toBe('decks');
    expect(sectionOf('/extensions/fdn/mes-cartes/lot-1')).toBe('cartes');
    expect(sectionOf('/extensions/fdn/decks/proposition/RG')).toBe('decks');
    expect(sectionOf('/reglages')).toBe('reglages');
    expect(sectionOf('/mes-cartes')).toBe('cartes');
    expect(setCodeOf('/extensions/FDN/decks')).toBe('fdn');
    expect(setCodeOf('/reglages')).toBeUndefined();
  });

  it('explique de choisir une extension, et ses liens mènent à la rubrique voulue', async () => {
    renderRoute(
      '/?pour=decks',
      makeServices({
        setsStore: createSetsStore(() =>
          Promise.resolve({
            sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
            fetchedAt: new Date(),
            source: 'cache',
          }),
        ),
      }),
    );
    expect(await screen.findByText(/Choisis d’abord une extension/)).toBeVisible();
    // L'écran est celui des extensions, son en-tête le dit : le menu aussi (maquette v20, planche
    // « B · Depuis Decks »). Avant, il gardait « Decks » allumé.
    expect(screen.getByRole('heading', { level: 1, name: 'Extensions' })).toBeVisible();
    expect(menu().getByRole('link', { name: 'Extensions' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu().getByRole('link', { name: 'Decks' })).not.toHaveAttribute('aria-current');
    const lien = await screen.findByRole('link', { name: /Terres de Test/ });
    expect(lien).toHaveAttribute('href', '/extensions/tst/decks');
  });

  it('mène vers toute la collection et vers tous les decks gardés', () => {
    renderRoute('/reglages');
    expect(menu().getByRole('link', { name: 'Mes cartes' })).toHaveAttribute('href', '/mes-cartes');
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('href', '/decks');
    expect(menu().getByRole('link', { name: 'Réglages' })).toHaveAttribute('aria-current', 'page');
  });

  it('range les onglets d’une extension sous « Extensions », et le reste à sa rubrique', async () => {
    const { router } = renderRoute('/extensions/tst/decks');
    expect(menu().getByRole('link', { name: 'Extensions' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await act(() => router.navigate('/decks'));
    expect(menu().getByRole('link', { name: 'Decks' })).toHaveAttribute('aria-current', 'page');
  });

  it('reconnaît les cinq onglets à leur adresse même, pas à leurs sous-écrans', () => {
    expect(tabRootOf('/')).toBe('extensions');
    expect(tabRootOf('/mes-cartes')).toBe('cartes');
    expect(tabRootOf('/mes-cartes/')).toBe('cartes');
    expect(tabRootOf('/decks')).toBe('decks');
    expect(tabRootOf('/guides')).toBe('guides');
    expect(tabRootOf('/reglages')).toBe('reglages');
    expect(tabRootOf('/guides/construire')).toBeUndefined();
    expect(tabRootOf('/extensions/tst')).toBeUndefined();
    expect(tabRootOf('/extensions/tst/decks')).toBeUndefined();
  });
});

describe('nom de l’appli et mention « contenu de fan non officiel »', () => {
  const nom = () => screen.getByText('Compagnon Cards');

  /** La taille de l'écran : grand (ordinateur, « 64rem ») ou non (téléphone). */
  const ecran = (grand: boolean) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: grand && query === WIDE_SCREEN,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  };
  beforeEach(() => {
    ecran(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['/', '/mes-cartes', '/decks', '/guides', '/reglages'])(
    'sur l’onglet %s : la petite ligne du haut, et le titre de la page à l’en-tête de l’écran',
    async (adresse) => {
      renderRoute(adresse);
      // Le nom de l'appli n'est plus un titre : l'écran a le sien, seul titre de niveau 1.
      expect(nom().closest('h1')).toBeNull();
      const ligne = nom().closest('.layout__nom');
      expect(ligne?.tagName).toBe('P');
      // « Compagnon Cards · contenu de fan non officiel », d'un seul tenant.
      expect(ligne).toHaveTextContent('Compagnon Cards · contenu de fan non officiel');
      // Trop basse pour le doigt, elle n'est pas un lien : le menu du bas mène aux extensions.
      expect(screen.queryByRole('link', { name: 'Compagnon Cards' })).toBeNull();
      const titres = await screen.findAllByRole('heading', { level: 1 });
      expect(titres).toHaveLength(1);
      expect(titres[0]).toHaveClass('bandeau__titre');
      // L'écran prend la mise en page des onglets (en-tête sans barre sur téléphone).
      expect(document.querySelector('.layout')).toHaveClass('layout--bandeau', 'layout--onglet');
      // Sur ordinateur, la mention est sous le menu de gauche.
      expect(document.querySelector('.layout__side .layout__fan')).toHaveTextContent(
        FAN_CONTENT_SHORT,
      );
    },
  );

  it.each(['/guides/construire', '/extensions/tst', '/introuvable'])(
    'ailleurs (%s) : le nom de l’appli reste le titre de la page, sans la petite ligne',
    (adresse) => {
      renderRoute(adresse);
      expect(nom().closest('h1')).toHaveClass('layout__nom');
      expect(document.querySelector('.layout__mention')).toBeNull();
      expect(document.querySelector('.layout')).not.toHaveClass('layout--onglet');
      // La mention sous le menu de gauche est là sur tous les écrans.
      expect(document.querySelector('.layout__fan')).toHaveTextContent(FAN_CONTENT_SHORT);
    },
  );

  it('sur ordinateur, le nom de l’appli reste un lien vers les extensions', () => {
    ecran(true);
    renderRoute('/reglages');
    expect(screen.getByRole('link', { name: 'Compagnon Cards' })).toHaveAttribute('href', '/');
  });

  it('dit à la feuille de style si l’écran défile sous la petite ligne', async () => {
    const { router, unmount } = renderRoute('/mes-cartes');
    const cadre = document.querySelector('.layout');
    const defiler = (y: number) => {
      vi.stubGlobal('scrollY', y);
      fireEvent.scroll(window);
    };
    expect(cadre).not.toHaveAttribute(SCROLLED);
    defiler(120);
    expect(cadre).toHaveAttribute(SCROLLED);
    defiler(0);
    expect(cadre).not.toHaveAttribute(SCROLLED);
    // Hors des cinq onglets, il n'y a pas de petite ligne : plus rien à suivre.
    defiler(120);
    await act(() => router.navigate('/guides/construire'));
    expect(cadre).not.toHaveAttribute(SCROLLED);
    defiler(130);
    expect(cadre).not.toHaveAttribute(SCROLLED);
    unmount();
  });

  it('donne à la feuille de style la hauteur mesurée de la petite ligne', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const mesure = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 320, 46));
    renderRoute('/guides');
    const cadre = document.querySelector<HTMLElement>('.layout');
    expect(cadre?.style.getPropertyValue(MENTION_HEIGHT)).toBe('46px');
    mesure.mockRestore();
  });

  it('ne met ni « Magic » ni logo dans le nom et la mention', () => {
    renderRoute('/');
    const entete = document.querySelector('.layout__side');
    expect(entete?.textContent).not.toMatch(/Magic|Gathering/);
    expect(FAN_CONTENT_SHORT).toBe(
      'Contenu de fan non officiel. Ni approuvé ni promu par Wizards.',
    );
  });
});
