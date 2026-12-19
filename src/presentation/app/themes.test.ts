import { describe, expect, it } from 'vitest';
import arcane from './arcane.css?raw';
import styles from './styles.css?raw';
import themes from './themes.css?raw';

/**
 * Règle de la charte : un thème n'est qu'un bloc de variables, dans themes.css. Les autres
 * feuilles lisent ces variables ; elles ne testent jamais le thème actif et ne contiennent
 * aucune couleur en dur. Ainsi, un nouveau thème (par extension, plus tard) n'a qu'à
 * redéfinir des variables.
 */
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('thèmes', () => {
  for (const [fichier, contenu] of [
    ['styles.css', styles],
    ['arcane.css', arcane],
  ] as const) {
    it(`${fichier} ne dépend que des variables de thème`, () => {
      const css = sansCommentaires(contenu);
      expect(css).not.toMatch(/data-theme/);
      expect(css.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
    });
  }

  it('le thème clair redéfinit des variables qui existent dans le thème par défaut', () => {
    const css = sansCommentaires(themes);
    const bloc = (debut: string) => {
      const i = css.indexOf(debut);
      return css.slice(i, css.indexOf('\n}', i));
    };
    const noms = (texte: string) => new Set(texte.match(/--[a-z0-9-]+(?=:)/gi));
    const defaut = noms(bloc(':root {'));
    const clair = [...noms(bloc(":root[data-theme='parchemin'] {"))];
    expect(clair.filter((nom) => !defaut.has(nom))).toEqual([]);
  });
});
