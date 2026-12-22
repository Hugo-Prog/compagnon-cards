import { describe, expect, it } from 'vitest';
import styles from '../app/styles.css?raw';

/** Le corps de la première règle qui porte exactement ce sélecteur. */
function regle(selecteur: string): string {
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const corps = new RegExp(`(^|\\n)${echappe}\\s*\\{([^}]*)\\}`).exec(styles)?.[2];
  if (corps === undefined) throw new Error(`pas de règle ${selecteur}`);
  return corps;
}

describe('mise en page de « Mon image » et de sa fenêtre', () => {
  it('donne à « Cadrer » la hauteur, la bordure et la forme de ses voisins du menu', () => {
    // Dossier, coller, « Cadrer » et corbeille portent tous `.bandeau-menu__icone` : 44 px de haut.
    const icone = regle('.bandeau-menu .bandeau-menu__icone');
    expect(icone).toMatch(/height:\s*2\.75rem/);
    expect(icone).toMatch(/border:\s*1px solid var\(--accent\)/);
    // « Cadrer » ne change que sa largeur (son libellé) et sa couleur : ni hauteur, ni bordure,
    // ni rayon à lui.
    const cadrer = regle('.bandeau-menu .bandeau-menu__icone--texte');
    expect(cadrer).toMatch(/width:\s*auto/);
    expect(cadrer).toMatch(/white-space:\s*nowrap/);
    expect(cadrer).not.toMatch(/(^|[\s;])(min-|max-)?height\s*:/);
    expect(cadrer).not.toMatch(/border(-radius|-width)?\s*:/);
    expect(cadrer).not.toMatch(/margin|align-self|vertical-align|transform/);
    // Une seule rangée, tous centrés sur la même ligne.
    const rangee = regle('.bandeau-menu__icones--ligne');
    expect(rangee).toMatch(/flex-wrap:\s*nowrap/);
    expect(rangee).toMatch(/align-items:\s*center/);
  });

  it('ne laisse aucune forme d’extension donner un autre rayon au seul bouton « Cadrer »', () => {
    // Les formes de boutons (pilule, cadre, net) visent tous les boutons de la page : aucune
    // règle ne cible `.bandeau-menu__icone--texte` avec un rayon.
    const regles = styles.match(/[^{}]*bandeau-menu__icone--texte[^{}]*\{[^}]*\}/g) ?? [];
    expect(regles.length).toBeGreaterThan(0);
    for (const r of regles) expect(r).not.toMatch(/border-radius/);
  });

  it('pose la fenêtre en feuille plein écran sur téléphone, bornée et sans défilement sur ordinateur', () => {
    expect(regle('.cadrage-fenetre')).toMatch(/padding:\s*0/);
    const feuille = regle('.cadrage');
    expect(feuille).toMatch(/height:\s*100%/);
    expect(feuille).toMatch(/overflow-y:\s*auto/);
    const ordinateur = styles.slice(styles.lastIndexOf('@media (min-width: 64rem)'));
    // La largeur de la maquette, au moins ; plus sur un très grand écran.
    expect(ordinateur).toMatch(/\.cadrage \{[^}]*width:\s*min\(100%, max\(78\.5rem, 62vw\)\)/);
    expect(ordinateur).toMatch(/\.cadrage \{[^}]*max-height:\s*calc\(100dvh - 2rem\)/);
    // L'aperçu garde les proportions de l'écran et se réduit pour que tout tienne en hauteur.
    expect(regle('.cadrage__ecran')).toMatch(/aspect-ratio:\s*var\(--page-l\) \/ var\(--page-h\)/);
    expect(ordinateur).toMatch(
      /\.cadrage__ecran \{[^}]*width:\s*min\(\s*100%,\s*calc\(\(100dvh - /,
    );
  });

  it('montre la zone des cartes en pointillés et les cartes en transparence, sans filtrer l’image', () => {
    expect(regle('.cadrage-page__cartes--zone')).toMatch(/dashed var\(--accent\)/);
    expect(regle('.cadrage-page__cartes--transparentes .gallery__grid')).toMatch(
      /opacity:\s*0\.42/,
    );
    // « Mon image » : ni filtre ni opacité, sur la page comme dans l'aperçu.
    for (const selecteur of ['.image-cadree', '.image-cadree--remplir', '.image-cadree--rognee']) {
      expect(regle(selecteur)).not.toMatch(/filter|opacity/);
    }
    // Sur ordinateur, la zone de « Tout l'écran » commence après le menu de gauche.
    expect(styles).toMatch(
      /@media \(min-width: 64rem\) \{\s*\.fond-ecran \{\s*left:\s*16rem;\s*\}\s*\}/,
    );
  });
});
