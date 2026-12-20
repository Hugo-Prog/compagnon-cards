import { expect, test } from '@playwright/test';
import { GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

test('Partie : l’illustration d’une carte de son extension en fond, choisie dans la galerie', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./#/partie');
  const moi = page.getByRole('region', { name: 'Moi' });

  // L'extension du joueur, dans le menu : une illustration de ses cartes passe en fond.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('combobox', { name: 'Extension de son deck' })
    .first()
    .selectOption(GRANDE_EXTENSION.code);
  await expect(moi).toHaveAttribute('data-fond', 'illustration');
  await expect(moi.locator('.partie__illustration img')).toHaveAttribute('src', /art_crop\/bbb-/);
  // Le crédit : la carte, l'artiste et le copyright.
  await expect(
    moi.getByRole('button', {
      name: /^Voir la carte : .+Illustration : Artiste Fictif — ™ & © Wizards of the Coast$/,
    }),
  ).toBeVisible();

  // La galerie de l'extension : on y choisit une illustration précise.
  await page.getByRole('button', { name: "Choisir l'illustration de Moi" }).click();
  const galerie = page.getByRole('region', { name: `Illustrations : ${GRANDE_EXTENSION.nom}` });
  await expect(galerie).toBeVisible();
  const tuile = galerie.getByRole('button', { name: /^Choisir l'illustration : / }).nth(3);
  const nom = (await tuile.getAttribute('aria-label'))?.replace("Choisir l'illustration : ", '');
  expect(nom).toBeTruthy();
  await tuile.click();
  await expect(tuile).toHaveAttribute('aria-pressed', 'true');
  if (captures) await page.screenshot({ path: `${captures}/partie-galerie.png` });

  // Le choix est gardé sur l'appareil : il survit à un rechargement.
  await page.reload();
  await expect(
    moi.getByRole('button', { name: `Voir la carte : ${nom ?? ''}`, exact: false }),
  ).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/partie-fond.png` });
});
