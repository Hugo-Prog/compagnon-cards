import { deflateSync } from 'node:zlib';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { EXTENSION, GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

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
    // Tout tient dans 900 px de haut, sans défiler (ni la fenêtre, ni son corps), dans les deux
    // formats.
    for (const format of ['Tout l’écran', 'Bandeau seulement']) {
      await fenetre.getByRole('radio', { name: format }).click();
      const taille = await fenetre.evaluate((f) => {
        const corps = f.querySelector('.cadrage__corps');
        return {
          bas: f.getBoundingClientRect().bottom,
          defile: f.scrollHeight - f.clientHeight,
          corps: (corps?.scrollHeight ?? 0) - (corps?.clientHeight ?? 0),
        };
      });
      expect(taille.bas).toBeLessThanOrEqual(900);
      expect(taille.defile).toBeLessThanOrEqual(1);
      expect(taille.corps).toBeLessThanOrEqual(1);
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

test.describe('ordinateur peu haut', () => {
  test.use({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false });

  test('« Annuler » et « Enregistrer » restent à l’écran, seul le corps de la fenêtre défile', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    // En thème clair : le bouton « − » du zoom, éteint à 100 %, doit rester lisible.
    await context.addInitScript(() => {
      localStorage.setItem('compagnon-cards.apparence', JSON.stringify({ mode: 'clair' }));
    });
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();
    const menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles(fichier('affiche.png', 600, 900));
    const fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
    await expect(fenetre).toContainText('en hauteur · 600 × 900');
    const tailles = await fenetre.evaluate((f) => {
      const corps = f.querySelector('.cadrage__corps');
      return {
        bas: f.getBoundingClientRect().bottom,
        defile: f.scrollHeight - f.clientHeight,
        corps: (corps?.scrollHeight ?? 0) - (corps?.clientHeight ?? 0),
      };
    });
    expect(tailles.bas).toBeLessThanOrEqual(768);
    expect(tailles.defile).toBeLessThanOrEqual(1);
    // 768 px ne suffisent pas à tous les réglages : c'est le corps qui défile, pas la fenêtre.
    expect(tailles.corps).toBeGreaterThan(1);
    for (const nom of ['Annuler', 'Enregistrer']) {
      const bouton = await boite(fenetre.getByRole('button', { name: nom }));
      expect(bouton.y + bouton.height).toBeLessThanOrEqual(768);
      await expect(fenetre.getByRole('button', { name: nom })).toBeInViewport({ ratio: 1 });
    }
    // Le dernier réglage s'atteint en faisant défiler le corps.
    const rogner = fenetre.getByRole('switch', { name: 'Rogner les bords blancs (4 % autour)' });
    await rogner.scrollIntoViewIfNeeded();
    await expect(rogner).toBeInViewport({ ratio: 1 });
    await expect(fenetre.getByRole('button', { name: 'Enregistrer' })).toBeInViewport({ ratio: 1 });

    // Thème clair : le signe du bouton éteint a la couleur du texte, pas celle du panneau.
    const moins = fenetre.getByRole('button', { name: 'Moins de zoom' });
    await expect(moins).toBeDisabled();
    const couleurs = await moins.evaluate((b) => {
      const panneau = b.closest('.cadrage');
      return {
        signe: getComputedStyle(b).color,
        fond: getComputedStyle(b).backgroundColor,
        panneau: panneau ? getComputedStyle(panneau).backgroundColor : '',
        texte: panneau ? getComputedStyle(panneau).color : '',
      };
    });
    expect(couleurs.panneau).toBe('rgb(255, 255, 255)');
    expect(couleurs.fond).toBe('rgba(0, 0, 0, 0)');
    expect(couleurs.signe).not.toBe(couleurs.panneau);
    expect(couleurs.signe).toBe(couleurs.texte);
    if (captures) await page.screenshot({ path: `${captures}/cadrer-ordinateur-bas-clair.png` });
  });

  test('un fichier illisible ou refusé ne remplace pas la bonne image, et la fenêtre le dit', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();
    let menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles(fichier('panorama.png', 1600, 400));
    const fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fenetre).toBeHidden();
    const gardee = page.locator('header.bandeau .bandeau__cadre .image-cadree');
    await expect.poll(() => gardee.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1600);

    // Un fichier abîmé qui se dit PNG : le navigateur ne sait pas le lire.
    menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles({
      name: 'abimee.png',
      mimeType: 'image/png',
      buffer: Buffer.from('ceci n’est pas une image, malgré son nom'),
    });
    await expect(fenetre).toBeVisible();
    await expect(fenetre.getByRole('alert')).toHaveText(
      'Cette image ne peut pas être lue. Choisis-en une autre avec « Changer ».',
    );
    await expect(fenetre.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

    // « Changer » avec un fichier qui n'est pas une image : dit dans la fenêtre, pas dessous.
    await fenetre.getByLabel('Autre image à cadrer').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('des notes'),
    });
    await expect(fenetre.getByRole('status')).toHaveText('Ce fichier n’est pas une image.');
    await expect(fenetre.getByRole('status')).toBeInViewport();
    await expect(fenetre.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();

    // « Annuler » : la bonne image est toujours là, intacte, y compris après rechargement.
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetre).toBeHidden();
    await expect.poll(() => gardee.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1600);
    await page.reload();
    await expect.poll(() => gardee.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1600);
  });
});

test.describe('tablette en portrait', () => {
  test.use({ viewport: { width: 800, height: 1000 }, isMobile: false, hasTouch: true });

  test('l’aperçu est la vraie page : sa largeur, ses cartes par rangée, la place de l’image', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) }).click();
    await expect(page.getByRole('heading', { name: GRANDE_EXTENSION.nom })).toBeVisible();
    await expect(page.locator('.gallery__grid > li').first()).toBeVisible();
    // La vraie page : 800 px de large, un bandeau à marges, tant de cartes par rangée. Les
    // largeurs sont celles de la mise en page (`offsetWidth`) : l'animation d'entrée des cartes
    // ne les change pas.
    const reel = await page.evaluate(() => {
      const grille = document.querySelector('.gallery__grid');
      return {
        page: document.querySelector('.layout__main')?.clientWidth ?? 0,
        bandeau: document.querySelector<HTMLElement>('header.bandeau')?.offsetWidth ?? 0,
        colonnes: grille ? getComputedStyle(grille).gridTemplateColumns.split(' ').length : 0,
        carte: grille?.querySelector('li')?.offsetWidth ?? 0,
      };
    });
    expect(reel.page).toBe(800);
    expect(reel.bandeau).toBeLessThan(reel.page);

    const menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles(fichier('affiche.png', 600, 900));
    const fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
    // Ni un ordinateur, ni un téléphone.
    await expect(fenetre).toContainText(`Aperçu de cet écran · ${GRANDE_EXTENSION.nom}`);
    await expect(fenetre.getByRole('radio', { name: 'Tout l’écran' })).toBeChecked();
    // Sans transparence, l'aperçu pose les vraies cartes.
    await fenetre.getByRole('switch', { name: /Cartes en transparence/ }).click();
    await expect(fenetre.locator('.cadrage-page .gallery__grid img').first()).toBeVisible();
    const apercu = await fenetre.evaluate((f) => {
      const ecran = f.querySelector<HTMLElement>('.cadrage__ecran');
      const reduite = f.querySelector<HTMLElement>('.cadrage-page');
      const grille = f.querySelector('.cadrage-page .gallery__grid');
      const cartes = [...(grille?.querySelectorAll('li') ?? [])];
      const derniere = cartes[cartes.length - 1];
      // Le bas de la dernière carte dans la page montrée, en pixels de cette page (avant réduction).
      let bas = derniere?.offsetHeight ?? 0;
      for (let e: Element | null = derniere ?? null; e instanceof HTMLElement && e !== reduite;) {
        bas += e.offsetTop;
        e = e.offsetParent;
      }
      return {
        largeur: Number(ecran?.style.getPropertyValue('--page-l')),
        hauteur: Number(ecran?.style.getPropertyValue('--page-h')),
        colonnes: grille ? getComputedStyle(grille).gridTemplateColumns.split(' ').length : 0,
        carte: cartes[0]?.offsetWidth ?? 0,
        cartes: cartes.length,
        bas,
      };
    });
    // Toute la largeur de l'écran (et non celle du bandeau, plus étroit de ses marges).
    expect(apercu.largeur).toBe(reel.page);
    expect(apercu.hauteur).toBe(1000);
    expect(apercu.colonnes).toBe(reel.colonnes);
    expect(apercu.carte).toBe(reel.carte);
    // Des rangées pleines, jusqu'au bas de l'écran montré, pas plus qu'il n'en faut.
    expect(apercu.cartes % apercu.colonnes).toBe(0);
    expect(apercu.bas).toBeGreaterThanOrEqual(1000);
    expect(apercu.cartes).toBeLessThan(GRANDE_EXTENSION.cartes);
    if (captures) await page.screenshot({ path: `${captures}/cadrer-tablette.png` });

    // L'image est au même endroit dans l'aperçu et sur l'écran, à l'échelle près.
    const pageReduite = await boite(fenetre.locator('.cadrage-page'));
    const reduite = await boite(fenetre.locator('.cadrage-page__fond .image-cadree'));
    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fenetre).toBeHidden();
    const fond = await boite(page.locator('.fond-ecran .image-cadree'));
    const echelle = pageReduite.width / 800;
    expect((reduite.x - pageReduite.x) / echelle).toBeCloseTo(fond.x, 0);
    expect((reduite.y - pageReduite.y) / echelle).toBeCloseTo(fond.y, 0);
    expect(reduite.width / echelle).toBeCloseTo(fond.width, 0);
    expect(reduite.height / echelle).toBeCloseTo(fond.height, 0);
  });
});

test.describe('téléphone étroit', () => {
  test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

  test('les quatre boutons de « Mon image » tiennent à côté de la vignette', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await expect(page.getByRole('heading', { name: EXTENSION.nom })).toBeVisible();
    let menu = await ouvrirMonImage(page);
    await menu.getByLabel('Image à importer').setInputFiles(fichier('affiche.png', 600, 900));
    const fenetre = page.getByRole('dialog', { name: 'Cadrer mon image' });
    // Sur ce petit écran, le pied reste visible : seul le corps défile.
    await expect(fenetre.getByRole('button', { name: 'Enregistrer' })).toBeInViewport({ ratio: 1 });
    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fenetre).toBeHidden();
    menu = await ouvrirMonImage(page);
    const vignette = await boite(menu.locator('.bandeau-menu__vignette-cadre'));
    const boutons = menu.locator('.bandeau-menu__icones--ligne > button');
    await expect(boutons).toHaveCount(4);
    const mesures = await boutons.evaluateAll((liste) =>
      liste.map((b) => {
        const r = b.getBoundingClientRect();
        return { gauche: r.left, haut: r.top, bas: r.bottom, hauteur: r.height };
      }),
    );
    for (const m of mesures) {
      // À droite de la vignette, à sa hauteur (et non dessous) ; même ligne, 44 px de haut.
      expect(m.gauche).toBeGreaterThanOrEqual(vignette.x + vignette.width);
      expect(m.haut).toBeLessThan(vignette.y + vignette.height);
      expect(m.haut).toBe(mesures[0]?.haut);
      expect(m.hauteur).toBe(44);
    }
    if (captures) await page.screenshot({ path: `${captures}/cadrer-menu-etroit.png` });
  });
});
