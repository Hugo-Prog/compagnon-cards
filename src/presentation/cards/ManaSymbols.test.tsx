import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeServices } from '../../test/render-app';
import { ServicesProvider } from '../app/services';
import { CardText, ManaCost } from './ManaSymbols';
import { createSymbolsStore } from './symbols-store';

async function renderWithIcons(ui: React.ReactNode) {
  const symbolsStore = createSymbolsStore(() =>
    Promise.resolve([{ code: 'R', svgUri: 'https://svgs.example.test/R.svg' }]),
  );
  await symbolsStore.getState().load();
  render(<ServicesProvider services={makeServices({ symbolsStore })}>{ui}</ServicesProvider>);
}

describe('ManaCost et CardText', () => {
  it('affiche l’icône Scryfall avec une description française', async () => {
    await renderWithIcons(<ManaCost cost="{2}{R}" />);
    const rouge = screen.getByRole('img', { name: 'un mana rouge' });
    expect(rouge).toHaveAttribute('src', 'https://svgs.example.test/R.svg');
    // Pas d'icône connue pour « 2 » : le code reste lisible en texte.
    expect(screen.getByRole('img', { name: '2 manas génériques' })).toHaveTextContent('{2}');
  });

  it('n’affiche rien sans coût', async () => {
    await renderWithIcons(<ManaCost cost={undefined} />);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('découpe le texte en paragraphes et remplace les symboles', async () => {
    await renderWithIcons(<CardText text={'{T} : ajoutez {R}.\nVol'} />);
    expect(screen.getAllByRole('paragraph')).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'engager' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'un mana rouge' })).toBeInTheDocument();
  });
});
