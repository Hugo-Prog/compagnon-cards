import { describe, expect, it } from 'vitest';
import styles from './styles.css?raw';

/*
 * Les lignes de lots et de decks : le lien, le chevron, la poubelle au bout, et le bandeau
 * « Annuler ». jsdom ne met rien en page : on lit la feuille de style.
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

describe('lignes de lots et de decks', () => {
  it('donne à la poubelle une cible d’au moins 40 px, 44 px sur téléphone', () => {
    const taille = (source: string, propriete: string) =>
      Number(
        new RegExp(`(?:^|\\s)${propriete}: ([\\d.]+)rem;`).exec(regle(source, '.poubelle'))?.[1],
      ) * 16;
    expect(taille(partout, 'width')).toBe(44);
    expect(taille(partout, 'min-height')).toBe(44);
    expect(taille(ordinateur, 'width')).toBeGreaterThanOrEqual(40);
    expect(taille(ordinateur, 'min-height')).toBeGreaterThanOrEqual(40);
    expect(regle(partout, '.poubelle')).toContain('flex: none;');
  });

  it('fait rougir la poubelle au survol et au focus', () => {
    const rouge = /\.poubelle:hover,\s*\.poubelle:focus-visible\s*\{([^}]*)\}/.exec(partout)?.[1];
    expect(rouge).toContain('--bouton-texte: var(--texte-erreur);');
    expect(rouge).toContain('border-color: var(--texte-erreur);');
    // Au repos, elle reste discrète.
    expect(regle(partout, '.poubelle')).toContain('--bouton-texte: var(--texte-doux);');
  });

  it('pose le bandeau « Annuler » au bas de l’écran, au-dessus du menu du téléphone', () => {
    const bandeau = regle(partout, '.annulation');
    expect(bandeau).toContain('position: sticky;');
    expect(bandeau).toContain('var(--hauteur-menu)');
    // Il ne dépasse pas la liste qu'il accompagne (720 px).
    expect(bandeau).toMatch(/max-width: (45rem|var\(--largeur-liste\));/);
    expect(regle(ordinateur, '.annulation')).toMatch(/bottom: [\d.]+rem;/);
  });

  it('sur ordinateur, pose le bandeau « Annuler » en bas au centre, à la taille de son texte', () => {
    const bandeau = regle(ordinateur, '.annulation');
    expect(bandeau).toContain('width: fit-content;');
    expect(bandeau).toContain('margin-inline: auto;');
    // Sur téléphone, il garde toute la largeur : rien de tel hors des blocs « ordinateur ».
    expect(regle(partout, '.annulation')).not.toMatch(/fit-content|margin/);
  });

  it('le pose en bas à droite de la fenêtre quand la place à droite de la colonne suffit', () => {
    // À partir de 1392 px : 256 (menu) + 40 + 720 (colonne) + 18 + 320 (bandeau) + 18, et une
    // barre de défilement de 17 px.
    const large = [...css.matchAll(/@media \(min-width: 87rem\) \{/g)]
      .map((m) => bloc(m.index))
      .join('\n');
    // Seulement sur les écrans à une colonne de 720 px : Mes cartes et Decks d'une extension.
    expect(large).toMatch(/\.my-cards > \.annulation,\s*\.decks > \.annulation\s*\{/);
    const bandeau = regle(large, '.my-cards > .annulation');
    // Il ne prend plus de hauteur dans la page : son contenu remonte au-dessus de sa ligne.
    expect(bandeau).toContain('height: 0;');
    expect(bandeau).toContain('justify-content: flex-end;');
    // Sa largeur est ce qui reste à droite de la colonne, 448 px au plus.
    expect(bandeau).toContain('width: min(28rem, calc(100% - var(--largeur-liste) + 0.25rem));');
    // Toujours collé au bas de l'écran, dans son écran : il ne passe pas sur le pied de page.
    expect(bandeau).not.toContain('position:');
    expect(regle(partout, '.annulation')).toContain('position: sticky;');
  });

  it('étend le lien du nom à toute la ligne, poubelle exceptée', () => {
    expect(regle(partout, '.ligne__corps')).toContain('position: relative;');
    const zone = regle(partout, '.ligne__lien::after');
    expect(zone).toContain('position: absolute;');
    expect(zone).toContain('inset: 0;');
    // La poubelle est hors du corps de la ligne : le lien étendu ne la recouvre pas.
    expect(regle(partout, '.ligne')).toContain('display: flex;');
  });

  it('coupe un nom trop long au lieu d’élargir la ligne ou de pousser la poubelle dehors', () => {
    // Une colonne `minmax(0, …)` : la liste garde sa borne (720 px, ou la largeur de la tuile),
    // quel que soit le nom le plus long.
    for (const liste of ['my-cards__list', 'collection__lots', 'all-decks__liste']) {
      // La règle de cette liste seule (elle partage parfois d'autres règles avec ses voisines).
      const seule = new RegExp(`(?:^|\\})\\s*\\.${liste} \\{([^}]*)\\}`, 'm').exec(partout)?.[1];
      expect(seule).toContain('display: grid;');
      expect(seule).toContain('grid-template-columns: minmax(0, 1fr);');
    }
    expect(regle(ordinateur, '.all-decks__liste')).toMatch(
      /grid-template-columns: repeat\(auto-fill, minmax\(0, var\(--largeur-tuile\)\)\);/,
    );
    // La ligne et son corps peuvent rétrécir ; la poubelle, jamais.
    expect(regle(partout, '.ligne')).toMatch(/(?:^|\s)min-width: 0;/);
    expect(regle(partout, '.ligne__corps')).toMatch(/(?:^|\s)min-width: 0;/);
    expect(regle(partout, '.ligne__texte')).toMatch(/(?:^|\s)min-width: 0;/);
    expect(regle(partout, '.collection__lot-text')).toMatch(/(?:^|\s)min-width: 0;/);
    expect(regle(partout, '.poubelle')).toContain('flex: none;');
    // Dans une tuile, le nom passe à la ligne, même d'un seul tenant ; dans un onglet
    // d'extension, sur ordinateur, il tient sur une ligne et finit par « … ».
    expect(regle(partout, '.collection__lot-name')).toContain('overflow-wrap: anywhere;');
    expect(regle(partout, '.ligne__nom')).toContain('overflow-wrap: anywhere;');
    const nom = regle(ordinateur, '.my-cards__list .ligne__nom');
    expect(nom).toContain('overflow: hidden;');
    expect(nom).toContain('text-overflow: ellipsis;');
    expect(nom).toContain('white-space: nowrap;');
  });
});
