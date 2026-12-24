import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { KeywordDefinition } from '../../domain/keywords/keyword';
import { makeServices, renderRoute } from '../../test/render-app';

describe('guides', () => {
  it("s'ouvrent depuis le menu et mènent aux deux guides", async () => {
    const user = userEvent.setup();
    renderRoute('/');
    const menu = within(screen.getByRole('navigation', { name: 'Menu principal' }));
    await user.click(menu.getByRole('link', { name: 'Guides' }));
    // L'en-tête commun des onglets : le titre de la page, et le nombre de guides.
    const titre = await screen.findByRole('heading', { level: 1, name: 'Guides' });
    expect(titre).toBeVisible();
    expect(titre.closest('header')).toHaveClass('bandeau--onglet', 'bandeau--court');
    expect(document.querySelector('.bandeau__surtitre')).toHaveTextContent('Apprendre · 5 guides');
    expect(menu.getByRole('link', { name: 'Guides' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('link', { name: /Construire son deck de 40 cartes/ }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Construire son deck de 40 cartes' }),
    ).toBeVisible();
    expect(screen.getByText('17 terrains et 23 sorts')).toBeVisible();
    // Chaque rôle donné par l'appli est expliqué.
    expect(screen.getByText('Retrait')).toBeVisible();
    expect(screen.getByText('Faible en limité')).toBeVisible();

    await user.click(screen.getByRole('link', { name: '← Guides' }));
    await user.click(await screen.findByRole('link', { name: /Rappel du tour de jeu/ }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Rappel du tour de jeu' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'La pile : répondre à un sort' })).toBeVisible();
  });

  it('présente les cinq guides en cartes, chacune avec son pictogramme, son titre et sa phrase', async () => {
    renderRoute('/guides');
    await screen.findByRole('heading', { level: 1, name: 'Guides' });
    expect(screen.getByText(/Écrits pour reprendre le jeu en douceur/)).toBeVisible();
    const cartes = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(cartes.map((c) => c.querySelector('strong')?.textContent)).toEqual([
      'Construire son deck de 40 cartes',
      'Comment jouer ce deck',
      'Lexique des capacités',
      'Compteur de points de vie',
      'Rappel du tour de jeu',
    ]);
    // Quatre guides s'ouvrent ; « Comment jouer ce deck » se lit sur chaque deck proposé.
    expect(cartes.map((c) => c.querySelector('a')?.getAttribute('href') ?? null)).toEqual([
      '/guides/construire',
      null,
      '/guides/capacites',
      '/partie',
      '/guides/tour-de-jeu',
    ]);
    for (const carte of cartes) {
      // Un pictogramme dessiné ici (aucune image), décoratif, puis le titre et la phrase.
      const picto = carte.querySelector('.guide-card__icone svg');
      expect(picto).toHaveAttribute('aria-hidden', 'true');
      expect(carte.querySelector('img')).toBeNull();
      expect(carte.querySelector('.guide-card__texte > span')?.textContent.length).toBeGreaterThan(
        20,
      );
    }
    expect(screen.getByText(/Ouvre un deck depuis l'onglet « Decks »/).closest('li')).toBe(
      cartes[1],
    );
    // Un pictogramme différent par guide.
    expect(new Set(cartes.map((c) => c.querySelector('svg')?.innerHTML)).size).toBe(5);
  });

  it('ouvre le lexique des capacités, rangé par famille et cherchable', async () => {
    const user = userEvent.setup();
    const terme = (
      en: string,
      fr: string,
      famille: KeywordDefinition['famille'],
    ): KeywordDefinition => ({
      en,
      fr,
      famille,
      definition: `Définition de ${fr}.`,
      example: `Exemple de ${fr}.`,
    });
    renderRoute(
      '/guides',
      makeServices({
        keywords: [
          terme('Trample', 'Piétinement', 'capacite'),
          terme('Haste', 'Célérité', 'capacite'),
          terme('Scry', 'Regard', 'action'),
          terme('Treasure', 'Trésor', 'jeton'),
        ],
      }),
    );
    await user.click(await screen.findByRole('link', { name: /Lexique des capacités/ }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Lexique des capacités' }),
    ).toBeVisible();
    expect(screen.getByText('4 termes')).toBeInTheDocument();
    const capacites = screen.getByRole('region', { name: 'Capacités' });
    // Ordre alphabétique français : Célérité avant Piétinement.
    expect(
      within(capacites)
        .getAllByRole('term')
        .map((t) => t.textContent),
    ).toEqual(['Célérité (Haste)', 'Piétinement (Trample)']);
    expect(screen.getByRole('region', { name: 'Jetons courants' })).toHaveTextContent('Trésor');

    // Recherche, en français ou en anglais.
    await user.type(screen.getByLabelText('Chercher une capacité'), 'trample');
    expect(screen.getByText('1 terme')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Actions de jeu' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Chercher une capacité'));
    await user.type(screen.getByLabelText('Chercher une capacité'), 'zzz');
    expect(screen.getByText('Aucun terme ne correspond.')).toBeInTheDocument();
  });

  it('arrive avec le terme cherché depuis une fiche', async () => {
    renderRoute(
      '/guides/capacites?q=Regard',
      makeServices({
        keywords: [
          { en: 'Scry', fr: 'Regard', definition: 'Une définition.', example: 'Un exemple.' },
          { en: 'Haste', fr: 'Célérité', definition: 'Une définition.', example: 'Un exemple.' },
        ],
      }),
    );
    expect(await screen.findByLabelText('Chercher une capacité')).toHaveValue('Regard');
    expect(screen.getByText('1 terme')).toBeInTheDocument();
    expect(screen.queryByText(/Célérité/)).not.toBeInTheDocument();
  });
});
