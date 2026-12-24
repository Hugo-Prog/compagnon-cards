import { expect, test, type Locator } from '@playwright/test';
import { GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/** Vrai si les deux éléments se chevauchent à l'écran. */
async function seChevauchent(a: Locator, b: Locator): Promise<boolean> {
  const [ra, rb] = [await a.boundingBox(), await b.boundingBox()];
  if (!ra || !rb) return false;
  return (
    ra.x < rb.x + rb.width &&
    rb.x < ra.x + ra.width &&
    ra.y < rb.y + rb.height &&
    rb.y < ra.y + ra.height
  );
}

/** Échappe un texte pour le mettre dans une expression régulière. */
const litteral = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

test('Partie : l’illustration d’une carte de son extension en fond, choisie dans la galerie', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./#/partie');
  // Nom exact : Playwright cherche sinon une sous-chaîne (« Fond de Moi » est aussi une région).
  const moi = page.getByRole('region', { name: 'Moi', exact: true });
  const menu = page.getByRole('region', { name: 'Menu de la partie' });

  // Les réglages du joueur, dans le menu : une illustration de ses cartes passe en fond.
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: 'Réglages de Moi' }).click();
  await menu
    .getByRole('combobox', { name: 'Extension de son deck' })
    .selectOption(GRANDE_EXTENSION.code);
  await expect(moi).toHaveAttribute('data-fond', 'illustration');
  await expect(moi.locator('.partie__illustration img')).toHaveAttribute(
    'src',
    /\/art\/.+\/bbb-\d+\.webp/,
  );
  // Le crédit : la carte, l'artiste et le copyright.
  const credit = moi.getByRole('button', {
    name: /^Voir la carte : .+Illustration : Artiste Fictif — ™ & © Wizards of the Coast$/,
  });
  await expect(credit).toBeVisible();
  // Le menu se pose sur la moitié d'en face : celle du joueur reste visible, crédit compris.
  expect(await seChevauchent(menu, moi)).toBe(false);
  if (captures) await page.screenshot({ path: `${captures}/partie-reglages.png` });

  // L'aperçu ouvre la galerie de l'extension : on y choisit une illustration précise.
  await menu.getByRole('button', { name: 'Choisir l’illustration de Moi' }).click();
  const grille = menu.getByRole('list', { name: `Illustrations de ${GRANDE_EXTENSION.nom}` });
  await expect(grille).toBeVisible();
  // Les illustrations seules, avec leur artiste dessous et le copyright dans le pied.
  await expect(grille.locator('img').first()).toHaveAttribute('src', /\/art\//);
  await expect(grille.getByText('Illustration : Artiste Fictif').first()).toBeVisible();
  await expect(
    menu.getByText('Illustrations seules, non modifiées · ™ & © Wizards of the Coast'),
  ).toBeVisible();
  // Une carte qui n'est pas déjà le fond (sinon le test ne prouverait rien), retrouvée ensuite
  // par son nom : une fois choisie, elle devient la carte en fond (« aria-current »).
  const libelle =
    (await grille
      .locator('.illustrations__bouton:not([aria-current="true"])')
      .nth(3)
      .getAttribute('aria-label')) ?? '';
  const tuile = grille.getByRole('button', { name: libelle, exact: true });
  const nom = libelle.replace('Mettre en fond : ', '').replace(/ \(illustration d.+\)$/u, '');
  expect(nom).toBeTruthy();
  await tuile.click();
  await expect(tuile).toHaveAttribute('aria-current', 'true');
  await expect(
    moi.getByRole('button', { name: new RegExp(`^Voir la carte : ${litteral(nom)}\\.`) }),
  ).toBeVisible();
  expect(await seChevauchent(menu, credit)).toBe(false);

  // L'étoile : la carte entre dans les favorites de l'extension.
  await grille.getByRole('button', { name: `Favorite : ${nom}` }).click();
  await expect(grille.getByRole('button', { name: `Favorite : ${nom}` })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  if (captures) await page.screenshot({ path: `${captures}/partie-galerie.png` });

  // Le choix est gardé sur l'appareil : il survit à un rechargement.
  await page.reload();
  await expect(
    moi.getByRole('button', { name: new RegExp(`^Voir la carte : ${litteral(nom)}\\.`) }),
  ).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/partie-fond.png` });

  // Les réglages de l'adversaire se posent sur la moitié du bas, jamais sur la sienne.
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: 'Réglages d’Adversaire' }).click();
  expect(
    await seChevauchent(menu, page.getByRole('region', { name: 'Adversaire', exact: true })),
  ).toBe(false);
});

test.describe('grand écran', () => {
  test.use({ viewport: { width: 2000, height: 987 }, isMobile: false, hasTouch: false });

  test('Partie : l’illustration reste nette au centre, le menu en colonne à côté', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./#/partie');
    const moi = page.getByRole('region', { name: 'Moi', exact: true });
    const adversaire = page.getByRole('region', { name: 'Adversaire', exact: true });
    const menu = page.getByRole('region', { name: 'Menu de la partie' });

    await page.getByRole('button', { name: 'Menu' }).click();
    await menu.getByRole('button', { name: 'Réglages de Moi' }).click();
    await menu
      .getByRole('combobox', { name: 'Extension de son deck' })
      .selectOption(GRANDE_EXTENSION.code);
    await expect(moi).toHaveAttribute('data-fond', 'illustration');
    const credit = moi.getByRole('button', { name: /^Voir la carte : / });
    await expect(credit).toBeVisible();

    // Le menu est une colonne : il pousse la partie au lieu de la recouvrir, crédit compris.
    expect(await seChevauchent(menu, moi)).toBe(false);
    expect(await seChevauchent(menu, adversaire)).toBe(false);
    expect(await seChevauchent(menu, credit)).toBe(false);
    if (captures) await page.screenshot({ path: `${captures}/partie-pc-menu.png` });

    // Menu fermé : l'illustration n'est pas étirée sur toute la largeur. Entière, elle prend
    // toute la hauteur de la moitié, au centre.
    await menu.getByRole('button', { name: 'Fermer le menu' }).click();
    const moitie = await moi.boundingBox();
    const image = await moi.locator('.partie__illustration img').boundingBox();
    if (!moitie || !image) throw new Error('moitié ou illustration introuvable');
    expect(Math.abs(image.height - moitie.height)).toBeLessThan(2);
    expect(image.width).toBeLessThan(moitie.width / 2);
    expect(Math.abs(image.x + image.width / 2 - (moitie.x + moitie.width / 2))).toBeLessThan(2);
    // Le crédit reste sur la scène, au milieu : 1,75 fois la hauteur de la moitié, 60rem au plus.
    const scene = Math.min(moitie.width, Math.max(576, Math.min(1.75 * moitie.height, 960)));
    const boite = await credit.boundingBox();
    if (!boite) throw new Error('crédit introuvable');
    expect(boite.x + boite.width).toBeLessThanOrEqual(moitie.x + (moitie.width + scene) / 2 + 1);
    if (captures) await page.screenshot({ path: `${captures}/partie-pc.png` });
  });
});
