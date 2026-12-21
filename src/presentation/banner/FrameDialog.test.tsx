import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { defaultStyle } from '../../domain/sets/set-style';
import { DEFAULT_IMAGE_FRAME } from './banner-prefs';
import { FrameDialog } from './FrameDialog';

describe('fenêtre « Cadrer mon image »', () => {
  it('règle l’ajustement, la position et le zoom, puis enregistre le cadrage', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(
      <FrameDialog
        image="blob:image"
        style={defaultStyle([])}
        initial={DEFAULT_IMAGE_FRAME}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Entière' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Remplir l’écran' }));
    await user.click(screen.getByRole('button', { name: 'Gauche' }));
    await user.click(screen.getByRole('button', { name: 'Plus de zoom' }));
    expect(screen.getByRole('slider', { name: 'Zoom de l’image' })).toHaveValue('1.25');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave).toHaveBeenCalledWith({
      format: 'ecran',
      fit: 'remplir',
      x: 0,
      y: 50,
      zoom: 1.25,
    });
  });

  it('se ferme avec Échap sans rien changer', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <FrameDialog
        image="blob:image"
        style={defaultStyle([])}
        initial={DEFAULT_IMAGE_FRAME}
        onSave={vi.fn()}
        onCancel={onCancel}
      />,
    );
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalled();
  });
});
