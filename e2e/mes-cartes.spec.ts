import { expect, test } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

test('Mes cartes : créer un lot, saisir par numéro, par nom et dans la galerie', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();

  await page.getByLabel('Nouveau lot').fill('Avant-première');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Avant-première' })).toBeVisible();

  // Saisie par numéro : on tape, on vérifie la miniature, Entrée ajoute et vide le champ.
  const numero = page.getByLabel(/son numéro ou son nom/);
  for (const n of ['1', '2', '2', '5']) {
    await numero.fill(n);
    await expect(page.locator('.entry__preview strong')).toBeVisible();
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
  await expect(numero).toBeFocused();

  // Saisie par nom.
  await page.getByLabel(/son numéro ou son nom/).fill('loup');
  await page.getByRole('button', { name: 'Ajouter Loup Gris (n° 5)' }).click();
  await expect(page.locator('.pool__resume')).toHaveText(/^5 cartes/);
  if (captures) await page.screenshot({ path: `${captures}/lot.png`, fullPage: true });

  // Saisie dans la galerie.
  await page.getByRole('button', { name: 'Plus d’actions sur le lot' }).click();
  await page.getByRole('link', { name: /en touchant les cartes dans la galerie/ }).click();
  await page.getByRole('button', { name: /Ajouter Sphinx de Test au lot/ }).click();
  await expect(
    page.getByRole('button', { name: /Sphinx de Test au lot.*: déjà ×1$/ }),
  ).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/galerie-ajout.png` });
  await page.getByRole('link', { name: 'Terminer' }).click();
  await expect(page.locator('.pool__resume')).toHaveText(/^6 cartes/);

  // Tout est enregistré sur l'appareil : un rechargement ne perd rien.
  await page.reload();
  await expect(page.locator('.pool__resume')).toHaveText(/^6 cartes/);
  await page.getByRole('link', { name: '← Mes cartes' }).click();
  await expect(page.getByText('6 cartes', { exact: true })).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/mes-cartes.png`, fullPage: true });
});
