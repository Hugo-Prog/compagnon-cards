import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render-app';

describe('guides', () => {
  it("s'ouvrent depuis le menu et mènent aux deux guides", async () => {
    const user = userEvent.setup();
    renderRoute('/');
    const menu = within(screen.getByRole('navigation', { name: 'Menu principal' }));
    await user.click(menu.getByRole('link', { name: 'Guides' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Guides' })).toBeVisible();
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
});
