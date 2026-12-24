import { describe, expect, it } from 'vitest';
import feuille from './extensions.css?raw';

/*
 * La feuille de l'écran Extensions. jsdom ne met rien en page : on lit ses règles ; les tailles
 * à l'écran sont mesurées par `e2e/extensions.spec.ts`.
 */
const extensions = feuille.replace(/\/\*[\s\S]*?\*\//g, '');
/** Un bloc `@media` entier, règles comprises. */
const MEDIA = /@media[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g;

function regle(source: string, selecteur: string): string {
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trouve = new RegExp(`(?:^|[{},])\\s*${echappe}\\s*(?:,[^{}]*)?\\{([^}]*)\\}`, 'm').exec(
    source,
  );
  if (!trouve) throw new Error(`règle absente : ${selecteur}`);
  return trouve[1] ?? '';
}

describe('écran Extensions, feuille de style', () => {
  it('range l’écran Extensions en blocs de 352 px, sa recherche de 320 px au bout de la rangée', () => {
    const grand = [...extensions.matchAll(MEDIA)]
      .filter((m) => m[0].startsWith('@media (min-width: 6'))
      .map((m) => m[0])
      .join('\n');
    expect(regle(grand, '.sets__liste')).toContain('gap: 1rem;');
    expect(grand).toContain(
      'grid-template-columns: repeat(auto-fill, minmax(0, var(--largeur-tuile)));',
    );
    expect(regle(grand, '.sets__recherche')).toContain('flex: 0 1 20rem;');
    // En tuiles comme en bandeaux : la grille ne dépend pas de la forme des blocs.
    expect(extensions).not.toMatch(/\.sets__liste--(tuiles|bandeaux)/);
    // Sur téléphone, un bloc par rangée, sans largeur commune.
    expect(extensions.replace(MEDIA, '')).not.toMatch(/var\(--largeur-|grid-template-columns/);
  });

  it('ne retouche ni ne rend transparente une illustration : le dégradé est posé dessus', () => {
    const image = regle(extensions, '.ext-bloc__image');
    expect(image).toContain('object-fit: cover;');
    expect(image).not.toMatch(/filter|opacity|mask|blend/);
    // Une illustration plus haute que large se montre entière.
    expect(regle(extensions, '.ext-bloc__image--entiere')).toContain('object-fit: contain;');
  });

  it('garde 44 px sous le doigt pour l’étoile et la loupe', () => {
    for (const bouton of [
      '.layout__main .ext-bloc .ext-bloc__etoile',
      '.layout__main .sets__loupe',
    ]) {
      expect(regle(extensions, bouton)).toContain('width: 2.75rem;');
    }
  });
});
