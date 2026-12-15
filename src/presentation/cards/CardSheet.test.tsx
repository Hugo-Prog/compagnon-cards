import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { makeCard } from '../../test/fixtures';
import { makeServices } from '../../test/render-app';
import { ServicesProvider } from '../app/services';
import { CardSheet } from './CardSheet';

function renderSheet(onClose = vi.fn()) {
  render(
    <ServicesProvider services={makeServices()}>
      <MemoryRouter>
        <button type="button">Tuile</button>
        <CardSheet card={makeCard({ name: 'Ours de test' })} onClose={onClose}>
          <button type="button">Ajouter</button>
        </CardSheet>
      </MemoryRouter>
    </ServicesProvider>,
  );
  return onClose;
}

describe('CardSheet', () => {
  it('prend le focus, le garde à l’intérieur et bloque le défilement de la page', async () => {
    const user = userEvent.setup();
    renderSheet();

    const dialog = screen.getByRole('dialog', { name: 'Ours de test' });
    expect(dialog).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');

    // Tab depuis le panneau : premier élément ; Maj+Tab depuis le premier : le dernier.
    await user.tab();
    const boutons = [...dialog.querySelectorAll('a[href], button')];
    expect(boutons[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(boutons[boutons.length - 1]).toHaveFocus();
    await user.tab();
    expect(boutons[0]).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Tuile' })).not.toHaveFocus();
  });

  it('se referme avec Échap', async () => {
    const user = userEvent.setup();
    const onClose = renderSheet();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
