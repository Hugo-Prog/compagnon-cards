import { expect, test } from '@playwright/test';
import { GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Scan de cartes avec le vrai lecteur de texte (Tesseract), servi par l'appli : vérifie le
 * worker, le moteur et les données dans ocr/, sous la CSP du build. La « photo » est fabriquée
 * pendant le test : six fausses cartes de l'extension simulée, nom en haut, ligne du bas.
 */
const CARTES: [string, string, string][] = [
  ['Loup des Brumes BBB-1', '0001', 'C'],
  ['Dragonnet BBB-7', '0007', 'R'],
  ['Golem de Pierre BBB-12', '0012', 'U'],
  ['Druide Sauvage BBB-13', '0013', 'C'],
  ['Braise Vive BBB-20', '0020', 'C'],
  ['Sphinx Reveur BBB-25', '0025', 'M'],
];

const photo = `<body style="margin:0;background:#4a4540">
<div style="display:grid;grid-template-columns:repeat(3,300px);gap:30px;padding:30px">
${CARTES.map(
  ([
    nom,
    numero,
    rarete,
  ]) => `<div style="width:300px;height:418px;background:#111;border-radius:14px;padding:12px;box-sizing:border-box;font-family:serif;position:relative">
<div style="background:#e8e1c8;border-radius:6px;padding:4px 8px;font-weight:bold;font-size:18px;color:#111">${nom}</div>
<div style="height:200px;margin:8px 0;background:linear-gradient(135deg,#557,#a85)"></div>
<div style="background:#efe9d8;height:110px;padding:6px 8px;font-size:13px">Flying. When this enters, draw a card.</div>
<div style="position:absolute;left:14px;bottom:8px;color:#ddd;font-family:sans-serif;font-size:10px;line-height:1.2">${numero} ${rarete}<br>BBB • EN</div></div>`,
).join('')}
</div></body>`;

test('scanne une photo de six cartes et les ajoute au lot après le rapport', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);

  // La « photo », rendue à part.
  const atelier = await context.newPage();
  await atelier.setViewportSize({ width: 1020, height: 960 });
  await atelier.setContent(photo);
  const image = await atelier.screenshot();
  await atelier.close();

  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nouveau lot').fill('Scan du samedi');
  await page.getByRole('button', { name: 'Créer le lot' }).click();

  await page
    .getByLabel('Scanner des cartes (photo)')
    .setInputFiles({ name: 'cartes.png', mimeType: 'image/png', buffer: image });
  await expect(page.getByRole('heading', { name: 'Rapport du scan' })).toBeVisible({
    timeout: 90_000,
  });
  await expect(page.getByText(/6 cartes reconnues/)).toBeVisible();
  for (const [nom] of CARTES) {
    await expect(page.getByRole('checkbox', { name: `Ajouter ${nom}` })).toBeChecked();
  }

  await page.getByRole('button', { name: 'Ajouter 6 cartes au lot' }).click();
  await expect(page.getByText('Ajoutées au lot : 6 cartes.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Contenu du lot : 6 cartes/ })).toBeVisible();
  expect(erreurs).toEqual([]);
});
