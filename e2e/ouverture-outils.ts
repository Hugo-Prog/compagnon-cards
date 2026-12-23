import { expect, type Locator, type Page } from '@playwright/test';
import { EXTENSION_SCELLEE } from './scryfall-simule.ts';

/*
 * L'ouverture d'un booster du scellé simulé, pour les tests qui regardent la pile face cachée et
 * la révélation des cartes une à une.
 */

/** La zone de la révélation : la carte retournée, la pile restante, les points. */
export const revelation = (page: Page) =>
  page.getByRole('region', { name: 'Révélation des cartes' });

/** La carte de la révélation : un bouton qui retourne la suivante, ou mène au résumé. */
export const carteRevelee = (page: Page) =>
  revelation(page).getByRole('button', { name: /Carte suivante$|Voir le résumé$/ });

/** Ouvre le booster du milieu sans attendre la fin de l'effet : ses cartes attendent en pile. */
export async function ouvrirLeBooster(page: Page) {
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('button', { name: 'Passer', exact: true }).click();
  const pile = page.getByRole('button', { name: /cartes face cachée : retourner la première/ });
  await expect(pile).toBeVisible();
  // La pile arrive en grandissant : on la touche ou on la mesure une fois posée.
  await pile.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return pile;
}

/** Commence un scellé simulé et ouvre son premier booster : ses cartes attendent en pile. */
export async function ouvrirJusquALaPile(page: Page) {
  await page.goto(`./#/extensions/${EXTENSION_SCELLEE.code}/mes-cartes`);
  await page
    .getByRole('region', { name: 'Nouveau lot' })
    .getByRole('button', { name: /Scellé simulé/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  return ouvrirLeBooster(page);
}

/** La pile est posée : « Tout dévoiler » répond (un appui trop tôt après « Passer » est ignoré). */
export async function attendreLaPile(page: Page) {
  await expect(page.getByRole('region', { name: 'Cartes face cachée' })).toHaveAttribute(
    'data-appui',
    'pret',
  );
}

/**
 * La carte révélée est posée : un appui compte de nouveau. L'appli ignore un appui trop
 * rapproché du précédent, pour qu'un double clic ou un double toucher ne passe aucune carte.
 */
export async function attendreLAppui(page: Page) {
  await expect(revelation(page)).toHaveAttribute('data-appui', 'pret');
}

/**
 * Le résumé du booster est posé : ses cartes et ses boutons (« Revoir une à une », le booster
 * suivant) répondent. L'appli ignore un appui trop rapproché de son arrivée : il est là où l'on
 * vient de toucher « Tout dévoiler » ou la dernière carte.
 */
export async function attendreLeResume(page: Page) {
  await expect(page.getByRole('region', { name: /^Les \d+ cartes du booster$/ })).toHaveAttribute(
    'data-appui',
    'pret',
  );
}

/** Retourne la carte suivante, en touchant la carte révélée une fois qu'elle est posée. */
export async function carteSuivante(page: Page) {
  await attendreLAppui(page);
  await carteRevelee(page).click();
}

/**
 * Depuis la première carte d'un booster, avance jusqu'à une carte révélée qui a ce qu'on
 * cherche (`selecteur`, dans la page) : dans ce booster, sinon dans les suivants. Le tirage est
 * au hasard : on cherche, on ne suppose pas la place de la carte.
 */
export async function allerJusquA(page: Page, selecteur: string) {
  for (let booster = 1; booster <= 6; booster += 1) {
    if (booster > 1) await (await ouvrirLeBooster(page)).click();
    for (;;) {
      await attendreLAppui(page);
      if ((await page.locator(selecteur).count()) > 0) return;
      if ((await revelation(page).locator('.revelation__reste').count()) === 0) break;
      await carteRevelee(page).click();
    }
    if (booster === 6) break;
    await page.getByRole('button', { name: 'Résumé', exact: true }).click();
    await attendreLeResume(page);
    await page.getByRole('button', { name: /^Booster \d sur 6$/ }).click();
    await expect(page.getByRole('button', { name: 'Ouvrir', exact: true })).toBeVisible();
  }
  throw new Error(`aucune carte révélée avec « ${selecteur} » dans les 6 boosters`);
}

/**
 * La carte révélée est posée et ses effets aussi : les animations qui ont une fin (arrivée,
 * retournement, apparition des effets de rareté) sont finies. Celles qui tournent sans fin
 * (halo, rayons, éclats) continuent.
 */
export async function attendreLaCartePosee(page: Page) {
  await page.locator('.revelation__scene').evaluate((scene) =>
    Promise.all(
      scene
        .getAnimations({ subtree: true })
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished),
    ),
  );
}

/** Une zone de l'écran, en pixels CSS. */
export interface Zone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Couleur = readonly [number, number, number];

/** Une capture relue : ses points `[r, v, b]`, ligne par ligne, et sa largeur en points. */
export interface Pixels {
  largeur: number;
  points: Couleur[];
}

/**
 * Les couleurs réellement peintes dans une zone de l'écran, point par point : une capture de
 * la zone, relue dans la page (un canevas). C'est ce que voit la personne, effets, ombres et
 * empilement compris, ce que les styles calculés ne disent pas.
 */
export async function lireLesPixels(page: Page, zone: Zone): Promise<Pixels> {
  const capture = await page.screenshot({ clip: zone });
  const { largeur, plat } = await page.evaluate(async (base64) => {
    const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([octets], { type: 'image/png' }));
    const canevas = new OffscreenCanvas(image.width, image.height);
    const dessin = canevas.getContext('2d');
    if (!dessin) throw new Error('canevas indisponible');
    dessin.drawImage(image, 0, 0);
    const { data } = dessin.getImageData(0, 0, image.width, image.height);
    const sortie: number[] = [];
    for (let i = 0; i < data.length; i += 4)
      sortie.push(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
    return { largeur: image.width, plat: sortie };
  }, capture.toString('base64'));
  const points: Couleur[] = [];
  for (let i = 0; i < plat.length; i += 3)
    points.push([plat[i] ?? 0, plat[i + 1] ?? 0, plat[i + 2] ?? 0]);
  return { largeur, points };
}

/** L'écart entre deux couleurs : celui de leur canal le plus éloigné. */
export const ecart = (a: Couleur, b: Couleur) =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/**
 * Un trait fin peint dans une zone de l'écran, et ce qui est derrière lui : `fond` est la
 * couleur du bout de la zone le plus loin du trait (`loin` : son premier ou son dernier point),
 * `trait` le point de la zone qui s'en écarte le plus. Lu point par point : un trait d'un pixel
 * et demi n'est pas dilué dans une moyenne avec ses voisins.
 */
export async function traitSurSonFond(
  page: Page,
  zone: Zone,
  loin: 'debut' | 'fin',
): Promise<{ trait: Couleur; fond: Couleur }> {
  const { points } = await lireLesPixels(page, zone);
  const fond = points.at(loin === 'debut' ? 0 : -1);
  if (!fond) throw new Error('capture vide');
  const trait = points.reduce((plus, p) => (ecart(p, fond) > ecart(plus, fond) ? p : plus), fond);
  return { trait, fond };
}

/** La luminance relative d'une couleur (WCAG 2). */
function luminance([r, v, b]: Couleur): number {
  const canal = (valeur: number) => {
    const c = valeur / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(v) + 0.0722 * canal(b);
}

/**
 * Le contraste d'un texte tel qu'il est peint : entre son fond (la luminance la plus courante
 * de sa zone) et ses lettres (la luminance la plus éloignée du fond, à 1 % près pour écarter un
 * point isolé). Mesuré sur une capture : un voile ou un effet posé derrière le texte compte.
 */
export async function contrasteDuTexte(page: Page, texte: Locator): Promise<number> {
  const zone = await texte.evaluate((element) => {
    const lettres = document.createRange();
    lettres.selectNodeContents(element);
    const r = lettres.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const lumieres = (await lireLesPixels(page, zone)).points.map(luminance).sort((a, b) => a - b);
  const rang = (part: number) => lumieres[Math.floor((lumieres.length - 1) * part)] ?? 0;
  const [sombre, fond, clair] = [rang(0.01), rang(0.5), rang(0.99)];
  const lettres = fond - sombre > clair - fond ? sombre : clair;
  return (Math.max(fond, lettres) + 0.05) / (Math.min(fond, lettres) + 0.05);
}
