import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createSetsStore } from '../sets/sets-store';
import { App } from './App';
import { FAN_CONTENT_NOTICE } from './Layout';

describe('App', () => {
  const setsStore = createSetsStore(() => new Promise(() => undefined));

  it("affiche le nom de l'appli", () => {
    render(<App setsStore={setsStore} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Compagnon Cards' })).toBeInTheDocument();
  });

  it('affiche la mention « contenu de fan non officiel » et le crédit Scryfall', () => {
    render(<App setsStore={setsStore} />);
    expect(screen.getByText(FAN_CONTENT_NOTICE)).toBeInTheDocument();
    expect(FAN_CONTENT_NOTICE).toContain('contenu de fan non officiel');
    expect(screen.getByText(/ni produite ni soutenue par Scryfall/)).toBeInTheDocument();
  });
});
