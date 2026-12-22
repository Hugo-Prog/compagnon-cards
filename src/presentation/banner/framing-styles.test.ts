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

  it('pose la fenêtre en feuille plein écran sur téléphone, bornée sur ordinateur, le pied toujours visible', () => {
    expect(regle('.cadrage-fenetre')).toMatch(/padding:\s*0/);
    const feuille = regle('.cadrage');
    expect(feuille).toMatch(/height:\s*100%/);
    // La fenêtre ne défile pas : son titre et son pied (« Annuler », « Enregistrer ») restent en
    // place, et seul le corps défile quand l'écran manque de hauteur.
    expect(feuille).toMatch(/overflow:\s*hidden/);
    expect(feuille).not.toMatch(/overflow-y/);
    expect(regle('.cadrage__tete,\n.cadrage__pied')).toMatch(/flex:\s*none/);
    const corps = regle('.cadrage__corps');
    expect(corps).toMatch(/overflow-y:\s*auto/);
    expect(corps).toMatch(/min-height:\s*0/);
    expect(corps).toMatch(/flex:\s*0 1 auto/);
    // La grille des réglages est dans le corps : elle garde sa hauteur, c'est lui qui défile.
    expect(corps).not.toMatch(/display:\s*grid/);
    expect(regle('.cadrage__grille')).toMatch(/display:\s*grid/);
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

  it('montre la zone des cartes en pointillés et des gabarits en transparence, sans filtrer aucune image', () => {
    expect(regle('.cadrage-page__cartes--zone')).toMatch(/dashed var\(--accent\)/);
    // « Cartes en transparence » : des gabarits au contour seul laissent voir « Mon image ».
    const gabarit = regle('.cadrage-page__cartes--transparentes .cadrage-page__gabarit');
    expect(gabarit).toMatch(/background:\s*rgb\(0 0 0 \/ 22%\)/);
    expect(gabarit).toMatch(/border:[^;]*solid/);
    // Les images des cartes ne sont jamais rendues translucides ni filtrées (CLAUDE.md) : aucune
    // règle de l'aperçu ne pose d'opacité ni de filtre sur la grille, ses cartes ou leurs images.
    const apercu = styles.match(/[^{}]*cadrage-page[^{}]*\{[^}]*\}/g) ?? [];
    expect(apercu.length).toBeGreaterThan(5);
    for (const r of apercu) {
      const [selecteur = '', corps = ''] = r.split('{');
      if (/gallery|img|cartes/.test(selecteur)) expect(corps).not.toMatch(/opacity|filter/);
    }
    // « Mon image » : ni filtre ni opacité, sur la page comme dans l'aperçu.
    for (const selecteur of ['.image-cadree', '.image-cadree--remplir', '.image-cadree--rognee']) {
      expect(regle(selecteur)).not.toMatch(/filter|opacity/);
    }
    // Sur ordinateur, la zone de « Tout l'écran » commence après le menu de gauche.
    expect(styles).toMatch(
      /@media \(min-width: 64rem\) \{\s*\.fond-ecran \{\s*left:\s*16rem;\s*\}\s*\}/,
    );
  });

  it('garde lisible le bouton du zoom éteint, en thème clair comme en sombre', () => {
    // Son fond est transparent : la couleur des boutons éteints (`--sur-desactive`, blanche en
    // thème clair, faite pour le fond `--desactive`) le rendrait invisible sur le panneau.
    expect(regle('.cadrage .cadrage__zoom-bouton')).toMatch(/--bouton-fond:\s*transparent/);
    const eteint = regle('.cadrage .cadrage__zoom-bouton:disabled');
    expect(eteint).toMatch(/--bouton-texte:\s*var\(--texte\)/);
    expect(eteint).not.toMatch(/--sur-desactive/);
    expect(eteint).toMatch(/opacity:\s*0\.45/);
  });

  it('réduit la vignette du menu sur un téléphone étroit, pour garder les boutons à côté d’elle', () => {
    // 5,75 rem au plus, 3,5 rem au moins, et entre les deux ce que l'écran laisse une fois la
    // rangée des quatre boutons posée (360 px : 56 px de vignette ; 412 px et plus : 92 px).
    expect(regle('.bandeau-menu__apercu-ligne--outils .bandeau-menu__vignette')).toMatch(
      /width:\s*clamp\(3\.5rem, 100vw - 19rem, 5\.75rem\)/,
    );
    // Plus étroit encore, la rangée passe sous la vignette, toujours d'un seul tenant.
    expect(regle('.bandeau-menu__apercu-ligne--outils')).toMatch(/flex-wrap:\s*wrap/);
    expect(regle('.bandeau-menu__icones--ligne')).toMatch(/flex-wrap:\s*nowrap/);
  });

  it('dit sous le nom du fichier pourquoi une image ne peut pas être cadrée', () => {
    expect(regle('.cadrage__fichier')).toMatch(/flex-wrap:\s*wrap/);
    expect(regle('.cadrage__message')).toMatch(/flex:\s*0 0 100%/);
    expect(regle('.cadrage__message--erreur')).toMatch(/background:\s*var\(--erreur\)/);
  });
});
