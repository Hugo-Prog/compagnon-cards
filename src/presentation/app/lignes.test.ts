import { describe, expect, it } from 'vitest';
import styles from './styles.css?raw';

/*
 * Les lignes de lots et de decks : le lien, le chevron, la poubelle au bout, et le message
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

  it('colle le message « Annuler » au bas de la fenêtre, au-dessus du menu du téléphone', () => {
    const message = regle(partout, '.annulation');
    // Collé au bas de la fenêtre, mais dans son écran : il s'arrête au-dessus du pied de page.
    expect(message).toContain('position: sticky;');
    expect(message).toContain('var(--hauteur-menu)');
    expect(regle(ordinateur, '.annulation')).toMatch(/bottom: [\d.]+rem;/);
  });

  it('le pose au centre, à la taille de son texte, sur téléphone comme sur ordinateur', () => {
    const message = regle(partout, '.annulation');
    // Ses éléments ont la taille de leur contenu, centrés dans la rangée.
    expect(message).toContain('display: grid;');
    expect(message).toContain('justify-items: center;');
    // Jamais étiré sur une colonne : aucune largeur, ni la borne des listes (720 px).
    expect(message).not.toMatch(/(?:^|\s)(?:max-)?width:/);
    expect(css).not.toMatch(/\.annulation[^{}]*\{[^}]*var\(--largeur-liste\)/);
    // Un nom très long passe à la ligne : 576 px au plus, et jamais plus que la place.
    expect(regle(partout, '.annulation > *')).toContain('max-width: min(100%, 36rem);');
    // Autour du message, sa rangée laisse passer les clics ; le message, lui, les prend.
    expect(message).toContain('pointer-events: none;');
    expect(regle(partout, '.annulation__boite')).toContain('pointer-events: auto;');
  });

  it('sur ordinateur, le centre sur la fenêtre et non sur l’écran, sans passer sur le menu', () => {
    // Le menu de gauche fait 16rem et la marge de l'écran 2.5rem.
    expect(regle(ordinateur, '.layout')).toContain('grid-template-columns: 16rem minmax(0, 1fr);');
    expect(regle(ordinateur, '.layout--bandeau .layout__main')).toContain(
      'padding: 0 2.5rem 1.5rem;',
    );
    // Sa place commence 8 px après le menu et finit aussi loin du bord droit de la fenêtre :
    // son milieu est celui de la fenêtre.
    expect(regle(ordinateur, '.annulation')).toContain(
      'margin-inline: calc(0.5rem - 2.5rem) calc(16rem + 0.5rem - 2.5rem);',
    );
  });

  it('le fixe au bas de la fenêtre quand la page est plus courte qu’elle', () => {
    // La classe est posée par `useDeletion`, qui mesure la page.
    const fixe = regle(partout, '.annulation--fenetre');
    expect(fixe).toContain('position: fixed;');
    // Les mêmes bords que l'écran : 16 px de chaque côté sur téléphone…
    expect(fixe).toContain('right: 1rem;');
    expect(fixe).toContain('left: 1rem;');
    // … et, sur ordinateur, 8 px après le menu, autant de l'autre côté.
    const large = regle(ordinateur, '.annulation--fenetre');
    expect(large).toContain('right: calc(16rem + 0.5rem);');
    expect(large).toContain('left: calc(16rem + 0.5rem);');
    expect(large).toContain('margin-inline: 0;');
    // Sa distance au bas de la fenêtre reste celle du message collé.
    expect(fixe).not.toContain('bottom');
    expect(large).not.toContain('bottom');
  });

  it('ne le pose plus en bas à droite, à aucune largeur', () => {
    // Une seule règle par largeur : aucun écran n'a la sienne, aucun autre seuil que 1024 px.
    const selecteurs = [...css.matchAll(/([^{}]*\.annulation(?![\w-])[^{}]*)\{/g)].map((m) =>
      (m[1] ?? '').trim(),
    );
    expect(selecteurs).toEqual(['.annulation', '.annulation > *', '.annulation']);
    const seuils = [...css.matchAll(/@media \(min-width: ([\d.]+)rem\) \{/g)]
      .filter((m) => bloc(m.index).includes('.annulation'))
      .map((m) => m[1]);
    expect(seuils).toEqual(['64']);
  });

  it('au clavier, sort de sous le message le bouton ou le lien qui prend le focus', () => {
    // Tant que le message est là, la page défile pour amener au-dessus de lui ce qui prend le
    // focus : sa distance au bas de la fenêtre et sa hauteur, le menu du téléphone en plus.
    const cibles =
      'html:has(.annulation__boite) :where(a, button, input, select, textarea, summary, [tabindex])';
    expect(regle(partout, cibles)).toMatch(
      /scroll-margin-bottom: calc\(var\(--hauteur-menu\) \+ [^;]* \+ 10rem\);/,
    );
    expect(regle(ordinateur, cibles)).toContain('scroll-margin-bottom: 8rem;');
    // Ses propres boutons ne font rien défiler : « Annuler » prend le focus sans que la page bouge.
    expect(regle(partout, 'html .annulation__boite button')).toContain('scroll-margin-bottom: 0;');
    // Rien sur la page entière : c'est le message lui-même qui serait poussé hors de la fenêtre.
    expect(css).not.toMatch(/scroll-padding-bottom/);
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
