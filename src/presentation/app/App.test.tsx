import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeServices, renderRoute } from '../../test/render-app';
import { App } from './App';
import { FAN_CONTENT_NOTICE } from './Layout';

describe('App', () => {
  it("affiche le nom de l'appli et la liste des extensions à l'adresse d'accueil", async () => {
    render(<App services={makeServices()} />);
    expect(screen.getByRole('link', { name: 'Compagnon Cards' })).toHaveAttribute('href', '#/');
    expect(await screen.findByRole('heading', { name: 'Extensions' })).toBeInTheDocument();
  });

  it('affiche la mention « contenu de fan non officiel » et le crédit Scryfall', () => {
    render(<App services={makeServices()} />);
    expect(screen.getByText(FAN_CONTENT_NOTICE)).toBeInTheDocument();
    expect(FAN_CONTENT_NOTICE).toContain('contenu de fan non officiel');
    expect(screen.getByText(/ni produite ni soutenue par Scryfall/)).toBeInTheDocument();
  });

  it('charge les icônes de mana une fois', () => {
    const services = makeServices();
    renderRoute('/', services);
    expect(services.symbolsStore.getState().status).not.toBe('idle');
  });

  it('affiche une page introuvable pour une adresse inconnue', () => {
    renderRoute('/nimporte/quoi');
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
  });
});
