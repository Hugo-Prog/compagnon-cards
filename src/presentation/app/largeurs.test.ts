import { describe, expect, it } from 'vitest';
import reglages from './reglages.css?raw';
import styles from './styles.css?raw';
import themes from './themes.css?raw';

/*
 * La règle commune des largeurs sur ordinateur (maquette « Largeurs »). jsdom ne met rien en
 * page : on lit les feuilles de style.
 */
const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const css = sansCommentaires(styles);

/** Le contenu d'un bloc `@media (…) { … }` qui commence à cet endroit. */
function bloc(debut: number): string {
  const ouverture = css.indexOf('{', debut);
  let niveau = 0;
  for (let i = ouverture; i < css.length; i += 1) {
    if (css[i] === '{') niveau += 1;
    if (css[i] === '}') niveau -= 1;
    if (niveau === 0) return css.slice(ouverture + 1, i);
  }
  throw new Error('bloc non fermé');
}

/** Tous les blocs « à partir de 1024 px », bout à bout. */
const ordinateur = [...css.matchAll(/@media \(min-width: 64rem\) \{/g)]
  .map((m) => bloc(m.index))
  .join('\n');
/** Ce qui vaut partout, téléphone compris : la feuille sans aucun bloc `@media`. */
const partout = (() => {
  let reste = css;
  for (;;) {
    const debut = reste.search(/@media[^{]*\{/);
    if (debut < 0) return reste;
    const ouverture = reste.indexOf('{', debut);
    let niveau = 0;
    let fin = ouverture;
    for (let i = ouverture; i < reste.length; i += 1) {
      if (reste[i] === '{') niveau += 1;
      if (reste[i] === '}') niveau -= 1;
      if (niveau === 0) {
        fin = i;
        break;
      }
    }
    reste = reste.slice(0, debut) + reste.slice(fin + 1);
  }
})();

/** Les déclarations de la règle dont la liste de sélecteurs contient celui-ci. */
function regle(source: string, selecteur: string): string {
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trouve = new RegExp(`(?:^|[},])\\s*${echappe}\\s*(?:,[^{}]*)?\\{([^}]*)\\}`, 'm').exec(
    source,
  );
  if (!trouve) throw new Error(`règle absente : ${selecteur}`);
  return trouve[1] ?? '';
}

describe('largeurs sur ordinateur', () => {
  it('a ses largeurs communes en variables : 640, 720, 480, 360 et 352 px', () => {
    const variable = (nom: string) => new RegExp(`${nom}: ([\\d.]+)rem;`).exec(themes)?.[1];
    expect(Number(variable('--largeur-texte')) * 16).toBe(640);
    expect(Number(variable('--largeur-liste')) * 16).toBe(720);
    expect(Number(variable('--largeur-recherche')) * 16).toBe(480);
    expect(Number(variable('--largeur-champ')) * 16).toBe(360);
    expect(Number(variable('--largeur-tuile')) * 16).toBe(352);
  });

  it('ne borne rien sur téléphone : les largeurs ne valent qu’à partir de 1024 px', () => {
    // Seul le bandeau « Annuler » lit une largeur commune hors de tout bloc : il ne dépasse
    // jamais la liste qu'il accompagne, et un téléphone est plus étroit qu'elle.
    const lectures = [...partout.matchAll(/([^{}]*)\{[^{}]*var\(--largeur-[a-z]+\)[^{}]*\}/g)].map(
      (m) => m[1]?.trim(),
    );
    expect(lectures).toEqual(['.annulation']);
    expect(ordinateur).toContain('var(--largeur-texte)');
  });

  it('borne les paragraphes à 640 px, hors des bandeaux, des fenêtres et des cadres', () => {
    const texte =
      /:where\(\.layout__main\)\s*:where\(p, \.notice\):not\(([^{]*)\)\s*\{([^}]*)\}/.exec(
        ordinateur,
      );
    expect(texte?.[2]).toContain('max-width: var(--largeur-texte);');
    for (const exclu of [
      '.panel',
      '.reglages__bloc',
      'li',
      '.bandeau',
      '.ext-bandeau',
      "[aria-modal='true']",
    ]) {
      expect(texte?.[1]).toContain(exclu);
    }
  });

  it('borne les listes de lignes à 720 px, alignées à gauche', () => {
    for (const liste of ['.my-cards__list', '.nouveau-lot', '.decks__proposals', '.gather__list']) {
      const declarations = regle(ordinateur, liste);
      expect(declarations).toContain('max-width: var(--largeur-liste);');
      // Alignée à gauche : pas de marge automatique qui la centrerait.
      expect(declarations).not.toMatch(/margin[^;]*auto/);
    }
  });

  it('vaut aussi pour les Réglages à onglets : alignés à gauche, des blocs de 720 px', () => {
    const feuille = sansCommentaires(reglages);
    // Les règles « à partir de 1024 px » de la feuille des Réglages, bout à bout.
    const grand = [...feuille.matchAll(/@media \(min-width: 64rem\) \{((?:[^{}]|\{[^{}]*\})*)\}/g)]
      .map((m) => m[1] ?? '')
      .join('\n');
    // L'écran n'est plus centré : il part du bord gauche, comme les autres.
    expect(regle(grand, '.reglages')).toContain('margin-inline: 0;');
    // Les blocs de lignes (mode, animations, extensions gardées, stockage) : 720 px.
    const blocs = regle(grand, '.reglages__bloc');
    expect(blocs).toContain('max-width: var(--largeur-liste);');
    expect(blocs).not.toMatch(/margin[^;]*auto/);
    // Les trois cartes de l'Ambiance, en colonnes, gardent la largeur de l'écran.
    expect(regle(grand, '.reglages__bloc--large')).toContain('max-width: none;');
    // Le champ d'ajout d'un mot et son bouton collé : la largeur d'une recherche.
    expect(regle(grand, '.mots__champ')).toContain('max-width: var(--largeur-recherche);');
    // Sur téléphone, rien n'est borné : aucune largeur commune hors de ces règles.
    const partoutReglages = feuille.replace(/@media[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
    expect(partoutReglages).not.toMatch(/var\(--largeur-[a-z]+\)/);
    // L'ancien écran des Réglages n'existe plus : la règle commune ne vise plus ses listes.
    expect(ordinateur).not.toContain('.settings');
  });

  it('borne les champs de recherche à 480 px et les champs de saisie à 360 px', () => {
    for (const recherche of [
      ".sets__filters input[type='search']",
      ".lexicon input[type='search']",
      '.collection__search',
      '.gallery-filters__recherche',
    ]) {
      expect(regle(ordinateur, recherche)).toContain('max-width: var(--largeur-recherche);');
    }
    expect(regle(ordinateur, '.pool__title--edition input')).toContain(
      'max-width: var(--largeur-champ);',
    );
    // « Nouveau lot » : ses deux tuiles (vraies cartes, scellé simulé) côte à côte. Deux fois la
    // largeur commune et 16 px entre elles : exactement la largeur des lots (2 × 352 + 16 = 720).
    const tuiles = regle(ordinateur, '.nouveau-lot__tuiles');
    expect(tuiles).toContain('grid-template-columns: repeat(2, minmax(0, var(--largeur-tuile)));');
    expect(tuiles).toContain('gap: 1rem;');
    // Dans une tuile de 352 px, le champ et son bouton ne tiennent pas côte à côte : sur
    // ordinateur comme sur téléphone, ils restent l'un sous l'autre, en pleine largeur.
    expect(regle(partout, '.my-cards__saisie')).toContain('flex-direction: column;');
    expect(() => regle(ordinateur, '.my-cards__saisie')).toThrow('règle absente');
    expect(() => regle(ordinateur, '.my-cards__saisie > input')).toThrow('règle absente');
    // La tuile du scellé a la hauteur de sa voisine : son badge se pose en bas.
    expect(regle(ordinateur, '.nouveau-lot__simulation')).toContain('margin-top: auto;');
  });

  it('sur téléphone, les tuiles de « Nouveau lot » restent l’une sous l’autre', () => {
    // Deux colonnes d'au moins 224 px et leur écart ne tiennent pas dans un téléphone.
    expect(regle(partout, '.nouveau-lot__tuiles')).toContain(
      'grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));',
    );
  });

  it('sur téléphone seulement, donne aux blocs « decks proposés » la largeur des tuiles', () => {
    const telephone = [...css.matchAll(/@media \(max-width: 63\.99rem\) \{/g)]
      .map((m) => bloc(m.index))
      .join('\n');
    // Un bloc (`flex`), plus un bouton à la taille de son texte (`inline-flex`).
    expect(partout).toMatch(/\n\.button-like \{\s*display: inline-flex;/);
    expect(regle(telephone, '.my-cards__decks .button-like')).toContain('display: flex;');
    expect(regle(telephone, '.decks__vers-proposes .button-like')).toContain('display: flex;');
    // Sur ordinateur, ces boutons gardent la taille de leur texte.
    expect(() => regle(ordinateur, '.decks__vers-proposes .button-like')).toThrow('règle absente');
    expect(() => regle(ordinateur, '.my-cards__decks .button-like')).toThrow('règle absente');
  });

  it('donne aux tuiles d’extension une largeur fixe : elles ne s’étirent plus', () => {
    const tuiles = regle(ordinateur, '.collection__sets');
    expect(tuiles).toContain(
      'grid-template-columns: repeat(auto-fill, minmax(0, var(--largeur-tuile)));',
    );
    expect(tuiles).not.toContain('1fr');
    // Trois tuiles et deux écarts tiennent dans la place d'un écran de 1440 px (1104 px),
    // même avec une barre de défilement (15 px).
    const ecart = Number(/gap: ([\d.]+)rem;/.exec(tuiles)?.[1]) * 16;
    expect(3 * 352 + 2 * ecart).toBeLessThanOrEqual(1440 - 256 - 80 - 15);
    // Sur téléphone, une tuile par rangée, en pleine largeur.
    expect(regle(partout, '.collection__sets')).not.toContain('grid-template-columns');
  });

  it('fait partager aux deux boutons d’une extension la largeur exacte de ses lots', () => {
    // Pas de retour à la ligne, et chaque bouton grandit : à eux deux, toute la largeur.
    expect(regle(ordinateur, '.ext-carte .collection__actions')).toContain('flex-wrap: nowrap;');
    const bouton = regle(ordinateur, '.ext-carte .collection__actions > .button-like');
    expect(bouton).toMatch(/flex: 1 1 (auto|0)/);
    // La liste des lots et la rangée de boutons ont les mêmes bords : ni marge ni retrait.
    expect(regle(partout, '.collection__lots')).not.toMatch(
      /margin-(left|right|inline)|padding: [^0]/,
    );
  });

  it('ne laisse aucun bouton en pleine largeur sur ordinateur', () => {
    const pleines = [...ordinateur.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
      .filter(([, selecteur = '', declarations = '']) => {
        const bouton = /button|\.button-like|\[type='submit'\]/.test(selecteur);
        return bouton && /(^|\s)width: 100%/.test(declarations);
      })
      .map(([, selecteur = '']) => selecteur.trim());
    expect(pleines).toEqual([]);
  });
});
