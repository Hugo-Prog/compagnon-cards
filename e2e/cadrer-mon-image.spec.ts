import { deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/** La somme de contrôle (CRC-32) d'un bloc PNG. */
function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function bloc(type: string, data: Buffer): Buffer {
  const corps = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(data.length);
  const somme = Buffer.alloc(4);
  somme.writeUInt32BE(crc32(corps));
  return Buffer.concat([taille, corps, somme]);
}

/**
 * Une image PNG fabriquée ici (aucune image dans le dépôt) : un aplat bleu nuit, bordé de clair
 * comme une affiche scannée.
 */
function imagePng(largeur: number, hauteur: number): Buffer {
  const bord = Math.round(Math.min(largeur, hauteur) * 0.03);
  const ligne = (y: number) => {
    const pixels = Buffer.alloc(1 + largeur * 3);
    for (let x = 0; x < largeur; x += 1) {
      const clair = x < bord || y < bord || x >= largeur - bord || y >= hauteur - bord;
      pixels.set(clair ? [240, 236, 224] : [24, 38, 96], 1 + x * 3);
    }
    return pixels;
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  // 8 bits par couche, couleurs RVB.
  entete.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloc('IHDR', entete),
    bloc('IDAT', deflateSync(Buffer.concat(Array.from({ length: hauteur }, (_, y) => ligne(y))))),
    bloc('IEND', Buffer.alloc(0)),
  ]);
}

const fichier = (name: string, largeur: number, hauteur: number) => ({
  name,
  mimeType: 'image/png',
  buffer: imagePng(largeur, hauteur),
});

/** La boîte d'un élément à l'écran, une fois qu'il y est. */
async function boite(element: Locator) {
  await expect.poll(async () => (await element.boundingBox())?.width ?? 0).toBeGreaterThan(0);
  const box = await element.boundingBox();
  if (!box) throw new Error('élément hors de l’écran');
  return box;
}

async function ouvrirMonImage(page: Page) {
  await page.getByRole('button', { name: 'Bandeau de l’extension' }).click();
  const menu = page.getByRole('dialog', { name: /^Bandeau de/ });
  await menu.getByRole('button', { name: 'Mon image', exact: true }).click();
  return menu;
}

test('téléphone : mon image entière, cadrée dès l’import, puis dans le bandeau seulement', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();
  const ecran = page.viewportSize();
  if (!ecran) throw new Error('pas de taille d’écran');

  // Import : la fenêtre s'ouvre aussitôt, réglée pour une image en hauteur sur téléphone.
  let menu = await ouvrirMonImage(page);
  await menu.getByLabel('Image à importer').setInputFiles(fichier('affiche.png', 600, 900));
  let fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
  await expect(fenetre).toBeVisible();
  await expect(fenetre).toContainText('affiche.png');
  await expect(fenetre).toContainText('en hauteur · 600 × 900');
  await expect(fenetre.getByRole('radio', { name: 'Tout l’écran' })).toBeChecked();
  await expect(fenetre.getByRole('radio', { name: 'Entière' })).toBeChecked();
  await expect(fenetre.getByRole('radio', { name: 'Centre' })).toBeChecked();
  // L'aperçu : la page de ce téléphone, réduite, l'image entière derrière (jamais déformée).
  const apercu = await boite(fenetre.locator('.cadrage__ecran'));
  expect(apercu.width / apercu.height).toBeCloseTo(ecran.width / ecran.height, 1);
  const reduite = await boite(fenetre.locator('.cadrage-page__fond .image-cadree'));
  expect(reduite.width / reduite.height).toBeCloseTo(2 / 3, 2);
  expect(reduite.width).toBeCloseTo(apercu.width, -1);
  await expect(fenetre.locator('.cadrage-page')).toContainText('Ici, les cartes cachent l’image');
  if (captures) await page.screenshot({ path: `${captures}/cadrer-telephone.png` });

  // « Annuler » : rien n'est gardé, le menu est toujours là.
  await fenetre.getByRole('button', { name: 'Annuler' }).click();
  await expect(fenetre).toBeHidden();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Retirer mon image' })).toHaveCount(0);

  // De nouveau, puis « Enregistrer » : le menu se referme sur l'image, derrière toute la page.
  await menu.getByLabel('Image à importer').setInputFiles(fichier('affiche.png', 600, 900));
  await expect(fenetre).toBeVisible();
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre).toBeHidden();
  await expect(menu).toBeHidden();
  const fond = await boite(page.locator('.fond-ecran .image-cadree'));
  expect(fond.x).toBeCloseTo(0, 0);
  expect(fond.y).toBeCloseTo(0, 0);
  expect(fond.width).toBeCloseTo(ecran.width, 0);
  expect(fond.height).toBeCloseTo(ecran.width * 1.5, 0);
  // L'aperçu ne mentait pas : même place, à l'échelle près.
  expect(reduite.width / apercu.width).toBeCloseTo(fond.width / ecran.width, 2);
  expect((reduite.y - apercu.y) / apercu.height).toBeCloseTo(fond.y / ecran.height, 2);

  // Le menu : dossier, coller, « Cadrer » et corbeille sur une rangée, de la même hauteur, sur la
  // même ligne, avec la même forme ; « Cadrer » est seulement plus large, pour son libellé.
  menu = await ouvrirMonImage(page);
  await expect(menu.locator('.bandeau-menu__resume')).toHaveText('Tout l’écran · Entière · Centre');
  const boutons = menu.locator('.bandeau-menu__icones--ligne > button');
  await expect(boutons).toHaveCount(4);
  const mesures = await boutons.evaluateAll((liste) =>
    liste.map((b) => {
      const r = b.getBoundingClientRect();
      return {
        nom: b.getAttribute('aria-label'),
        haut: r.top,
        hauteur: r.height,
        largeur: r.width,
        rayon: getComputedStyle(b).borderRadius,
        bordure: getComputedStyle(b).borderTopWidth,
      };
    }),
  );
  expect(mesures.map((m) => m.nom)).toEqual([
    'Choisir une image sur l’appareil',
    'Coller une image',
    'Cadrer mon image',
    'Supprimer mon image',
  ]);
  const [dossier, , cadrer] = mesures;
  if (!dossier || !cadrer) throw new Error('boutons introuvables');
  for (const m of mesures) {
    expect(m.haut).toBe(dossier.haut);
    expect(m.hauteur).toBe(dossier.hauteur);
    expect(m.rayon).toBe(dossier.rayon);
    expect(m.bordure).toBe(dossier.bordure);
  }
  expect(dossier.hauteur).toBe(44);
  expect(cadrer.largeur).toBeGreaterThan(dossier.largeur);
  if (captures) await page.screenshot({ path: `${captures}/cadrer-menu.png` });

  // « Cadrer » retrouve les réglages ; dans le bandeau seulement, rempli, l'image couvre le
  // bandeau et rien d'autre.
  await menu.getByRole('button', { name: 'Cadrer mon image' }).click();
  fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
  await expect(fenetre.getByRole('radio', { name: 'Tout l’écran' })).toBeChecked();
  await fenetre.getByRole('radio', { name: 'Bandeau seulement' }).click();
  await fenetre.getByRole('radio', { name: 'Remplir' }).click();
  await expect(fenetre).toContainText(
    'Bandeau seulement : les cartes restent sur le fond uni, rien n’est caché.',
  );
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre).toBeHidden();
  await expect(page.locator('.fond-ecran')).toHaveCount(0);
  const bandeau = await boite(page.locator('header.bandeau'));
  const cadree = await boite(page.locator('header.bandeau .bandeau__cadre .image-cadree'));
  expect(cadree.width / cadree.height).toBeCloseTo(2 / 3, 2);
  expect(cadree.width).toBeCloseTo(bandeau.width, 0);
  expect(cadree.y).toBeLessThanOrEqual(bandeau.y + 0.5);
  expect(cadree.y + cadree.height).toBeGreaterThanOrEqual(bandeau.y + bandeau.height - 0.5);

  // Les réglages sont gardés sur l'appareil : la page rechargée les retrouve.
  await page.reload();
  await expect(page.locator('header.bandeau .bandeau__cadre .image-cadree--remplir')).toBeVisible();
});

test.describe('ordinateur', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test('une image très large remplit le bandeau, la fenêtre tient sans défiler', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();

    const menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles(fichier('panorama.png', 1600, 400));
    const fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
    await expect(fenetre).toContainText('très large · paysage');
    await expect(fenetre).toContainText('aperçu de cet écran d’ordinateur');
    await expect(fenetre.getByRole('radio', { name: 'Bandeau seulement' })).toBeChecked();
    await expect(fenetre.getByRole('radio', { name: 'Remplir' })).toBeChecked();
    await expect(fenetre.getByRole('radio', { name: 'Centre' })).toBeChecked();
    // Tout tient dans 900 px de haut, sans défiler, dans les deux formats.
    for (const format of ['Tout l’écran', 'Bandeau seulement']) {
      await fenetre.getByRole('radio', { name: format }).click();
      const taille = await fenetre.evaluate((f) => ({
        bas: f.getBoundingClientRect().bottom,
        defile: f.scrollHeight - f.clientHeight,
      }));
      expect(taille.bas).toBeLessThanOrEqual(900);
      expect(taille.defile).toBeLessThanOrEqual(1);
    }
    if (captures) await page.screenshot({ path: `${captures}/cadrer-ordinateur.png` });

    // On déplace l'image à la souris dans l'aperçu : vers la droite, on en voit la gauche.
    const apercu = await boite(fenetre.locator('.cadrage__ecran'));
    const image = fenetre.locator('.cadrage-page .bandeau__cadre .image-cadree');
    const avant = await boite(image);
    await page.mouse.move(apercu.x + apercu.width / 2, apercu.y + 40);
    await page.mouse.down();
    await page.mouse.move(apercu.x + apercu.width / 2 + 300, apercu.y + 40, { steps: 4 });
    await page.mouse.up();
    const apres = await boite(image);
    expect(apres.x).toBeGreaterThan(avant.x);
    // Elle s'arrête à son bord : jamais de vide à gauche de l'image dans le bandeau.
    const pageReduite = await boite(fenetre.locator('.cadrage-page'));
    expect(apres.x).toBeCloseTo(pageReduite.x, 0);

    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fenetre).toBeHidden();
    const bandeau = await boite(page.locator('header.bandeau'));
    const cadree = await boite(page.locator('header.bandeau .bandeau__cadre .image-cadree'));
    expect(cadree.width / cadree.height).toBeCloseTo(4, 1);
    // Calée à gauche (on l'y a glissée), elle couvre tout le bandeau.
    expect(cadree.x).toBeCloseTo(bandeau.x, 0);
    expect(cadree.height).toBeCloseTo(bandeau.height, 0);
    expect(cadree.x + cadree.width).toBeGreaterThanOrEqual(bandeau.x + bandeau.width - 0.5);
    const menuRouvert = await ouvrirMonImage(page);
    await expect(menuRouvert.locator('.bandeau-menu__resume')).toHaveText(
      'Bandeau seulement · Remplir · Gauche',
    );
  });
});
