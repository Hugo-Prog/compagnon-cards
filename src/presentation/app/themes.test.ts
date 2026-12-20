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

describe('lecture des feuilles', () => {
  it('lit bien le texte des feuilles (sinon les tests suivants ne vérifieraient rien)', () => {
    for (const css of [themes, styles, arcane]) expect(css.length).toBeGreaterThan(1000);
  });
});

describe('thèmes', () => {
  for (const [fichier, contenu] of [
    ['styles.css', styles],
    ['arcane.css', arcane],
  ] as const) {
    it(`${fichier} ne dépend que des variables de thème`, () => {
      const css = sansCommentaires(contenu);
      expect(css).not.toMatch(/data-(theme|mode|ambiance)/);
      expect(css.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
    });
  }

  it('chaque bloc de thème redéfinit des variables qui existent dans le thème par défaut', () => {
    const css = sansCommentaires(themes);
    const blocs = [...css.matchAll(/^(:root[^{]*)\{([^}]*)\}/gm)];
    const noms = (texte: string) => new Set(texte.match(/--[a-z0-9-]+(?=:)/gi));
    const [defaut, ...autres] = blocs;
    expect(defaut?.[1]?.trim()).toBe(':root');
    const connus = noms(defaut?.[2] ?? '');
    expect(autres.map((b) => b[1]?.trim())).toEqual([
      ":root[data-mode='clair']",
      ":root[data-ambiance='toile']:not([data-mode='clair'])",
      ":root[data-ambiance='toile'][data-mode='clair']",
      ":root[data-ambiance='cosmos']:not([data-mode='clair'])",
      ":root[data-ambiance='cosmos'][data-mode='clair']",
    ]);
    for (const bloc of autres) {
      expect([...noms(bloc[2] ?? '')].filter((nom) => !connus.has(nom))).toEqual([]);
    }
  });

  it('chaque ambiance garde ses polices et ses formes en sombre comme en clair', () => {
    const css = sansCommentaires(themes);
    for (const ambiance of ['toile', 'cosmos']) {
      const blocs = [
        ...css.matchAll(new RegExp(`data-ambiance='${ambiance}'[^{]*\\{([^}]*)\\}`, 'g')),
      ];
      expect(blocs).toHaveLength(2);
      for (const variable of ['--police-titres', '--titres-casse', '--rayon', '--fond-decor']) {
        for (const bloc of blocs) expect(bloc[1]).toContain(`${variable}:`);
      }
    }
  });
});

describe('formes des fiches d’extension', () => {
  it('n’arrondissent ni les voiles plein écran ni les cartes de la galerie', () => {
    // Un voile arrondi devient un disque d'ombre au milieu de l'écran (retour de Hugo).
    const selecteurs = sansCommentaires(styles)
      .split(/[{}]/)
      // Virgules entre sélecteurs, pas celles d'un :not(…).
      .flatMap((bloc) => bloc.split(/,(?![^(]*\))/))
      .map((s) => s.trim())
      .filter((s) => s.includes('data-forme') && /\bbutton\b/.test(s));
    expect(selecteurs.length).toBeGreaterThan(0);
    for (const selecteur of selecteurs)
      expect(selecteur).toMatch(/:not\(\.voile-plein, \.gallery__add\)/);
  });
});
