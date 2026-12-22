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

  it('donne au message « Annuler » sa bande, fixée au bas de la fenêtre, jusque derrière le menu du téléphone', () => {
    const bande = regle(partout, '.annulation--bande');
    expect(bande).toContain('position: fixed;');
    // D'un bord à l'autre, jusqu'au bas de la fenêtre : la barre d'onglets du téléphone passe
    // devant elle (aucun jour entre les deux), et le message reste 12 px au-dessus de la barre.
    expect(bande).toMatch(/(?:^|\s)right: 0;/);
    expect(bande).toMatch(/(?:^|\s)bottom: 0;/);
    expect(bande).toMatch(/(?:^|\s)left: 0;/);
    expect(bande).toContain(
      'padding: 0.75rem 1rem calc(var(--hauteur-menu) + env(safe-area-inset-bottom, 0px) + 0.75rem);',
    );
    const zIndex = (declarations: string) => Number(/z-index: (\d+);/.exec(declarations)?.[1]);
    expect(zIndex(regle(partout, '.main-nav'))).toBeGreaterThan(zIndex(bande));
    // Opaque, avec un filet en haut : la page qui défile dessous est coupée net.
    expect(bande).toContain('background: var(--fond);');
    expect(bande).toContain('border-top: 1px solid var(--bordure);');
    // Plus de message collé dans son écran, qui flottait au-dessus des boutons, ni de rangée
    // qui laissait passer les clics autour de lui.
    expect(css).not.toMatch(/\.annulation[^{}]*\{[^}]*position: sticky/);
    expect(css).not.toMatch(/\.annulation[^{}]*\{[^}]*pointer-events/);
    expect(css).not.toContain('annulation--fenetre');
    // Sans message, la zone d'annonce n'a aucune règle : vide, elle ne prend aucune place.
    expect(css).not.toMatch(/\.annulation(?![\w-])/);
  });

  it('le pose au centre, à la taille de son texte, sur téléphone comme sur ordinateur', () => {
    const bande = regle(partout, '.annulation--bande');
    // Ses éléments ont la taille de leur contenu, centrés dans la bande.
    expect(bande).toContain('display: grid;');
    expect(bande).toContain('justify-items: center;');
    // Jamais étiré sur une colonne : aucune largeur, ni la borne des listes (720 px).
    expect(bande).not.toMatch(/(?:^|\s)(?:max-)?width:/);
    expect(css).not.toMatch(/\.annulation[^{}]*\{[^}]*var\(--largeur-liste\)/);
    // Un nom très long passe à la ligne : 576 px au plus, et jamais plus que la place.
    expect(regle(partout, '.annulation--bande > *')).toContain('max-width: min(100%, 36rem);');
  });

  it('sur ordinateur, la bande part du menu de gauche et le message se centre sur la fenêtre', () => {
    // Le menu de gauche fait 16rem.
    expect(regle(ordinateur, '.layout')).toContain('grid-template-columns: 16rem minmax(0, 1fr);');
    const bande = regle(ordinateur, '.annulation--bande');
    expect(bande).toMatch(/(?:^|\s)left: 16rem;/);
    // La place du message commence 8 px après le menu et finit aussi loin du bord droit de la
    // fenêtre : son milieu est celui de la fenêtre. Dessous, 18 px jusqu'au bas de la fenêtre.
    expect(bande).toContain('padding: 0.75rem calc(16rem + 0.5rem) 1.125rem 0.5rem;');
    // Le menu n'est plus en bas : la bande reste collée au bas de la fenêtre.
    expect(bande).not.toMatch(/(?:^|\s)bottom:/);
  });

  it('une seule bande par largeur : aucun écran n’a la sienne, plus rien en bas à droite', () => {
    const selecteurs = [...css.matchAll(/([^{}]*\.annulation--bande[^{}]*)\{/g)].map((m) =>
      (m[1] ?? '').trim().replace(/\s+/g, ' '),
    );
    expect(selecteurs).toEqual([
      '.annulation--bande',
      '.annulation--bande > *',
      'html:has(.annulation--bande) .layout__content',
      'html:has(.annulation--bande)',
      '.annulation--bande',
      'html:has(.annulation--bande) .layout__content',
    ]);
    const seuils = [...css.matchAll(/@media \(min-width: ([\d.]+)rem\) \{/g)]
      .filter((m) => bloc(m.index).includes('.annulation'))
      .map((m) => m[1]);
    expect(seuils).toEqual(['64']);
  });

  it('allonge la page de la hauteur de la bande, tant que le message est là', () => {
    // La fin de l'écran et le pied de page remontent au-dessus de la bande en défilant. C'est
    // le contenu qui s'allonge, pas la page entière : sur ordinateur, le menu de gauche fait
    // déjà la hauteur de la fenêtre, et une page courte se mettrait à défiler.
    const contenu = 'html:has(.annulation--bande) .layout__content';
    expect(regle(ordinateur, contenu)).toContain('padding-bottom: var(--hauteur-annulation, 0px);');
    expect(css).not.toMatch(/\.annulation--bande\) \.layout\s*\{/);
    // Sur téléphone, la hauteur mesurée par `useDeletion` va jusqu'au bas de la fenêtre : on en
    // retire la place du menu, que la page réserve déjà sans message.
    expect(regle(partout, contenu)).toMatch(
      /padding-bottom: calc\(\s*var\(--hauteur-annulation, 0px\) - var\(--hauteur-menu\) - env\(safe-area-inset-bottom, 0px\)\s*\);/,
    );
    expect(regle(partout, '.layout')).toContain(
      'padding-bottom: calc(var(--hauteur-menu) + env(safe-area-inset-bottom, 0px));',
    );
    expect(regle(ordinateur, '.layout')).toMatch(/(?:^|\s)padding-bottom: 0;/);
  });

  it('au clavier, arrête au-dessus de la bande ce qui prend le focus, à sa hauteur mesurée', () => {
    // Tant que le message est là, la page défile pour amener au-dessus de sa bande (et du menu
    // du téléphone, devant elle) le bouton, le lien ou le champ qui prend le focus.
    expect(regle(partout, 'html:has(.annulation--bande)')).toContain(
      'scroll-padding-bottom: var(--hauteur-annulation, 0px);',
    );
    // Plus de hauteur devinée (10rem, 8rem) posée sur chaque bouton : elle était trop courte
    // pour un long nom sur un téléphone étroit.
    expect(css).not.toMatch(/scroll-margin-bottom/);
  });

  it('sous 360 px, passe « Annuler » et la croix sous le texte, qui garde toute la largeur', () => {
    const etroit = [...css.matchAll(/@media \(max-width: 22\.49rem\) \{/g)]
      .map((m) => bloc(m.index))
      .join('\n');
    const message = regle(etroit, '.annulation__boite');
    expect(message).toContain('flex-wrap: wrap;');
    expect(message).toContain('justify-content: flex-end;');
    expect(regle(etroit, '.annulation__texte')).toContain('flex-basis: 100%;');
    // Ailleurs, le texte et ses boutons restent côte à côte.
    expect(regle(partout, '.annulation__boite')).not.toContain('flex-wrap');
    expect(regle(partout, '.annulation__texte')).toContain('overflow-wrap: anywhere;');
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
