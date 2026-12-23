import { expect, test, type Page } from '@playwright/test';
import {
  allerJusquA,
  attendreLAppui,
  attendreLaPile,
  attendreLeResume,
  carteRevelee,
  carteSuivante,
  ouvrirJusquALaPile,
  ouvrirLeBooster,
  revelation,
} from './ouverture-outils.ts';
import { simulerScryfall } from './scryfall-simule.ts';

/*
 * « Tout dévoiler » : sous la pile face cachée, puis sous la carte révélée, un bouton texte mène
 * droit au résumé du booster, sans retourner ses cartes une à une. Le booster compte alors
 * comme après sa dernière carte ; le bouton ne recouvre rien, du plus petit téléphone au grand
 * écran, debout comme couché.
 */

const toutDevoiler = (page: Page) => page.getByRole('button', { name: /^Tout dévoiler/ });
const resume = (page: Page) => page.getByRole('region', { name: /^Les \d+ cartes du booster$/ });
const titreDuResume = (page: Page) =>
  page.getByRole('heading', { name: /^Les \d+ cartes du booster$/ });

/** Le nombre de cartes du booster, lu sur le nom de la pile face cachée. */
async function cartesDeLaPile(page: Page) {
  const nom = await page
    .getByRole('button', { name: /cartes face cachée : retourner la première/ })
    .getAttribute('aria-label');
  return Number(/^(\d+) cartes/.exec(nom ?? '')?.[1]);
}

/** Ce qui fait l'allure d'un bouton : « Tout dévoiler » a celle de « Résumé › », sans rien de plus. */
const allure = (page: Page, nom: RegExp) =>
  page.getByRole('button', { name: nom }).evaluate((bouton) => {
    const s = getComputedStyle(bouton);
    return {
      fond: s.backgroundColor,
      bordure: s.borderTopWidth,
      ombre: s.boxShadow,
      couleur: s.color,
      taille: s.fontSize,
      graisse: s.fontWeight,
    };
  });

test('Tout dévoiler : de la pile au résumé, le booster compté comme après sa dernière carte', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  const pile = await ouvrirJusquALaPile(page);
  const total = await cartesDeLaPile(page);
  expect(total).toBeGreaterThanOrEqual(12);

  // Un vrai bouton, sous la pile, au nom clair ; la pile garde le focus, Tab mène à lui.
  const bouton = toutDevoiler(page);
  await expect(bouton).toBeVisible();
  await expect(bouton).toHaveText('Tout dévoiler');
  await expect(bouton).toHaveAccessibleName(
    `Tout dévoiler : voir les ${String(total)} cartes du booster d’un coup`,
  );
  expect(await bouton.evaluate((b) => b.tagName)).toBe('BUTTON');
  const boitePile = await pile.boundingBox();
  const boiteBouton = await bouton.boundingBox();
  if (!boitePile || !boiteBouton) throw new Error('pile ou bouton absent');
  expect(boiteBouton.y).toBeGreaterThanOrEqual(boitePile.y + boitePile.height);
  // Un bouton texte, discret : ni fond, ni bordure, ni ombre ; une cible de 44 px de haut.
  const discret = await allure(page, /^Tout dévoiler/);
  expect(discret.fond).toBe('rgba(0, 0, 0, 0)');
  expect(discret.bordure).toBe('0px');
  expect(discret.ombre).toBe('none');
  expect(boiteBouton.height).toBeGreaterThanOrEqual(44);

  // Deux touchers rapprochés : le second tombe sur le résumé, là où sont ses boutons (le
  // booster suivant, « Revoir une à une »). Il ne compte pas : le résumé reste en vue.
  await attendreLaPile(page);
  const [x, y] = [boiteBouton.x + boiteBouton.width / 2, boiteBouton.y + boiteBouton.height / 2];
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(x, y);
  await expect(titreDuResume(page)).toHaveText(`Les ${String(total)} cartes du booster`);
  await attendreLeResume(page);
  await page.waitForTimeout(300);
  await expect(resume(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();

  // Le résumé existant, avec toutes les cartes du booster ; aucune n'a été retournée à part.
  await expect(resume(page).locator('.resume__carte')).toHaveCount(total);
  await expect(page.getByRole('list', { name: 'Raretés du booster' })).toContainText('commune');
  await expect(revelation(page)).toHaveCount(0);
  await expect(
    page.getByText(`Les ${String(total)} cartes du booster sont dévoilées : résumé du booster.`),
  ).toBeAttached();
  await expect(page.getByText('Simulation approximative')).toBeVisible();
  await expect(page.getByText('Contenu de fan non officiel')).toBeVisible();
  // Les images des cartes sont entières et telles quelles.
  const image = resume(page).locator('.carte-image').first();
  await expect(image).toHaveCSS('object-fit', 'contain');
  await expect(image).toHaveCSS('filter', 'none');
  await expect(image).toHaveCSS('opacity', '1');

  // Le booster est ouvert : le suivant est le 2 sur 6, le premier sachet est marqué.
  await page.getByRole('button', { name: 'Booster 2 sur 6', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
  const fil = page.locator('.scelle__barres');
  await expect(fil).toHaveAttribute('aria-label', '1 booster ouvert sur 6, le 2e en cours');
  await expect(
    page
      .getByRole('group', { name: 'Choisir un sachet' })
      .getByRole('button', { name: 'Sachet 1 sur 6, déjà ouvert' }),
  ).toBeVisible();

  // Le deuxième booster, au clavier : la pile a le focus, Tab mène à « Tout dévoiler ».
  await ouvrirLeBooster(page);
  await expect(
    page.getByRole('button', { name: /cartes face cachée : retourner la première/ }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(toutDevoiler(page)).toBeFocused();
  await attendreLaPile(page);
  await page.keyboard.press('Enter');
  await expect(titreDuResume(page)).toBeFocused();
  await attendreLeResume(page);
  await page.getByRole('button', { name: 'Booster 3 sur 6', exact: true }).click();
  await expect(fil).toHaveAttribute('aria-label', '2 boosters ouverts sur 6, le 3e en cours');

  // Le troisième, carte par carte : « Résumé › » garde sa place dans l'en-tête, « Tout
  // dévoiler » reste proposé sous la carte, avec la même allure.
  const troisieme = await ouvrirLeBooster(page);
  const cartes = await cartesDeLaPile(page);
  await troisieme.click();
  await expect(
    page.locator('.scelle__entete').getByRole('button', { name: 'Résumé' }),
  ).toBeVisible();
  await expect(toutDevoiler(page)).toBeVisible();
  expect(await allure(page, /^Tout dévoiler/)).toEqual(await allure(page, /^Résumé/));
  await carteSuivante(page);
  await carteSuivante(page);
  await expect(revelation(page).getByText(/^Carte 3 sur \d+$/)).toBeVisible();
  await attendreLAppui(page);
  await toutDevoiler(page).click();
  await expect(titreDuResume(page)).toBeFocused();
  await expect(resume(page).locator('.resume__carte')).toHaveCount(cartes);
  await attendreLeResume(page);
  await page.getByRole('button', { name: 'Booster 4 sur 6', exact: true }).click();

  // Le quatrième, jusqu'à sa dernière carte : le fil avance du même pas que pour les autres.
  await (await ouvrirLeBooster(page)).click();
  for (;;) {
    await attendreLAppui(page);
    const derniere = (await revelation(page).locator('.revelation__reste').count()) === 0;
    // Devant la dernière carte, il n'y a plus rien à dévoiler : le bouton n'est plus là.
    if (derniere) await expect(toutDevoiler(page)).toHaveCount(0);
    await carteRevelee(page).click();
    if (derniere) break;
  }
  await attendreLeResume(page);
  await page.getByRole('button', { name: 'Booster 5 sur 6', exact: true }).click();
  await expect(fil).toHaveAttribute('aria-label', '4 boosters ouverts sur 6, le 5e en cours');
  await expect(fil.locator('.scelle__barre--ouvert')).toHaveCount(4);
});

interface Boite {
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/**
 * La place à l'écran de « Tout dévoiler » et de ce qui l'entoure (ce qui existe), et ce qu'on
 * trouve au centre du bouton. `tout` : la boîte qui englobe aussi les descendants (les cartes
 * d'une pile, tournées, dépassent de la boîte de leur parent).
 */
async function mesurer(page: Page, selecteurs: Record<string, string>, tout: readonly string[]) {
  return page.evaluate(
    ({ selecteurs, tout }) => {
      const boites: Record<string, Boite> = {};
      for (const [nom, selecteur] of Object.entries(selecteurs)) {
        const element = document.querySelector(selecteur);
        if (!element) continue;
        let r = element.getBoundingClientRect();
        if (tout.includes(nom)) {
          for (const enfant of element.querySelectorAll('*')) {
            const e = enfant.getBoundingClientRect();
            if (e.width === 0 || e.height === 0) continue;
            const x = Math.min(r.x, e.x);
            const y = Math.min(r.y, e.y);
            r = new DOMRect(x, y, Math.max(r.right, e.right) - x, Math.max(r.bottom, e.bottom) - y);
          }
        }
        boites[nom] = { x: r.x, y: r.y, largeur: r.width, hauteur: r.height };
      }
      const bouton = document.querySelector('.scelle__tout');
      const b = bouton?.getBoundingClientRect();
      return {
        boites,
        // Rien n'est posé sur le bouton : c'est lui qu'on touche en son centre.
        touche: b
          ? document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === bouton
          : false,
        fenetre: { largeur: window.innerWidth, hauteur: window.innerHeight },
        page: {
          largeur: document.documentElement.scrollWidth,
          hauteur: document.documentElement.scrollHeight,
        },
      };
    },
    { selecteurs, tout },
  );
}

const chevauche = (a: Boite, b: Boite) =>
  a.x < b.x + b.largeur - 0.5 &&
  b.x < a.x + a.largeur - 0.5 &&
  a.y < b.y + b.hauteur - 0.5 &&
  b.y < a.y + a.hauteur - 0.5;

/** Les tailles d'écran regardées : du plus petit téléphone au grand écran, debout et couché. */
const TAILLES = [
  [320, 568],
  [568, 320],
  [360, 640],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1440, 900],
  [1440, 2560],
  [2560, 1300],
] as const;

/**
 * À chaque taille : le bouton est en vue, se touche, et ne recouvre rien de ce qui l'entoure.
 * Rend les boîtes mesurées, taille par taille.
 */
async function verifierPartout(
  page: Page,
  etape: string,
  selecteurs: Record<string, string>,
  tout: readonly string[],
) {
  const parTaille: Record<string, Record<string, Boite>> = {};
  for (const [width, height] of TAILLES) {
    await page.setViewportSize({ width, height });
    const ou = `${etape}, ${String(width)} × ${String(height)}`;
    const mesure = await mesurer(page, { bouton: '.scelle__tout', ...selecteurs }, tout);
    const bouton = mesure.boites.bouton;
    if (!bouton) throw new Error(`${ou} : « Tout dévoiler » absent`);
    expect(mesure.page.largeur, `${ou} : la page ne défile pas en largeur`).toBeLessThanOrEqual(
      width,
    );
    expect(mesure.page.hauteur, `${ou} : la page ne défile pas en hauteur`).toBeLessThanOrEqual(
      height,
    );
    expect(bouton.x, `${ou} : bord gauche dans la fenêtre`).toBeGreaterThanOrEqual(-0.5);
    expect(bouton.y, `${ou} : bord haut dans la fenêtre`).toBeGreaterThanOrEqual(-0.5);
    expect(bouton.x + bouton.largeur, `${ou} : bord droit dans la fenêtre`).toBeLessThanOrEqual(
      width + 0.5,
    );
    expect(bouton.y + bouton.hauteur, `${ou} : bord bas dans la fenêtre`).toBeLessThanOrEqual(
      height + 0.5,
    );
    // Une cible de 44 px de haut, à toutes les tailles.
    expect(bouton.hauteur, `${ou} : hauteur du bouton`).toBeGreaterThanOrEqual(43.5);
    expect(mesure.touche, `${ou} : rien n’est posé sur le bouton`).toBe(true);
    for (const [nom, boite] of Object.entries(mesure.boites)) {
      if (nom === 'bouton') continue;
      expect(chevauche(bouton, boite), `${ou} : le bouton ne recouvre pas ${nom}`).toBe(false);
    }
    parTaille[`${String(width)} × ${String(height)}`] = mesure.boites;
  }
  return parTaille;
}

test('Tout dévoiler : ne recouvre ni la pile, ni la carte, ni les mentions, de 320 à 2560 px', async ({
  page,
  context,
}) => {
  // Dix tailles d'écran, sur la pile puis sur deux cartes.
  test.slow();
  await simulerScryfall(context);
  const pile = await ouvrirJusquALaPile(page);
  await verifierPartout(
    page,
    'pile',
    {
      entete: '.scelle__entete',
      simulation: '.badge-simulation',
      pile: '.pile__bouton',
      aide: '.pile__aide',
      compte: '.pile__compte',
      mention: '.scelle__mention',
    },
    ['pile'],
  );

  const autour = {
    entete: '.scelle__entete',
    simulation: '.badge-simulation',
    rarete: '.revelation__rarete',
    position: '.revelation__position',
    carte: '.revelation__carte',
    reste: '.revelation__reste',
    compte: '.revelation__reste-compte',
    faces: '.revelation__faces',
    points: '.revelation__points',
    aide: '.revelation__aide',
    mention: '.scelle__mention',
  };
  await pile.click();
  await attendreLAppui(page);
  const simple = await verifierPartout(page, 'première carte', autour, ['reste']);

  // Une carte recto verso : « Voir l'autre face » est là aussi, sous la carte ou à côté.
  await page.setViewportSize({ width: 390, height: 844 });
  await allerJusquA(page, '.revelation--deux-faces:has(.revelation__reste)');
  await expect(page.getByRole('button', { name: /Voir l’autre face/ })).toBeVisible();
  const rectoVerso = await verifierPartout(page, 'carte recto verso', autour, ['reste']);

  // D'une carte à la suivante, « Tout dévoiler » n'arrive jamais là où l'on vient de toucher
  // la carte ou la pile restante, même quand l'écran se range autrement pour une carte recto
  // verso : il peut répondre pendant que la carte se retourne, sans risque de double appui.
  for (const [taille, avant] of Object.entries(simple)) {
    const apres = rectoVerso[taille];
    if (!apres) throw new Error(`${taille} : carte recto verso non mesurée`);
    for (const [d, vers, a] of [
      [avant, 'vers une carte recto verso', apres],
      [apres, 'après une carte recto verso', avant],
    ] as const) {
      for (const touche of ['carte', 'reste'] as const) {
        const [zone, bouton] = [d[touche], a.bouton];
        if (!zone || !bouton) throw new Error(`${taille} : ${touche} ou bouton absent`);
        expect(
          chevauche(bouton, zone),
          `${taille}, ${vers} : le bouton n’arrive pas à la place de ${touche}`,
        ).toBe(false);
      }
    }
  }

  // Et il agit encore, à la dernière taille regardée.
  await attendreLAppui(page);
  await toutDevoiler(page).click();
  await expect(titreDuResume(page)).toBeFocused();
});
