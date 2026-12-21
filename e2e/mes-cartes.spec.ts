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

  // Sans message de saisie, l'écart sous la recherche (jusqu'à « Choisir dans la galerie ») est
  // le même que celui entre la recherche et le bouton appareil photo.
  const champVide = await page.locator('.pool__saisie .entry__champ').boundingBox();
  const photo = await page.locator('.pool__saisie .scan__photo').boundingBox();
  const galerieVide = await page
    .getByRole('link', { name: 'Choisir dans la galerie' })
    .boundingBox();
  if (!champVide || !photo || !galerieVide) throw new Error('saisie, photo ou galerie absente');
  const ecartCote = photo.x - (champVide.x + champVide.width);
  const ecartDessous = galerieVide.y - (champVide.y + champVide.height);
  expect(Math.abs(ecartDessous - ecartCote)).toBeLessThan(2);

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

  // Sur téléphone, « Choisir dans la galerie » est sous la recherche, en pleine largeur.
  const galerie = page.getByRole('link', { name: 'Choisir dans la galerie' });
  await expect(galerie).toHaveCount(1);
  await expect(galerie).toHaveText('Choisir dans la galerie');
  const saisie = await page.locator('.pool__saisie').boundingBox();
  const recherche = await page.locator('.pool__saisie .entry__champ').boundingBox();
  const boiteGalerie = await galerie.boundingBox();
  if (!saisie || !recherche || !boiteGalerie) throw new Error('saisie ou galerie absente');
  expect(boiteGalerie.y).toBeGreaterThanOrEqual(recherche.y + recherche.height);
  expect(Math.abs(boiteGalerie.x - saisie.x)).toBeLessThan(2);
  expect(Math.abs(boiteGalerie.width - saisie.width)).toBeLessThan(2);
  expect(boiteGalerie.height).toBeGreaterThanOrEqual(44);

  // « Decks proposés » à droite du titre « Contenu du lot », sur la même ligne.
  const decks = page.getByRole('link', { name: 'Decks proposés' });
  await expect(decks).toHaveCount(1);
  await expect(decks).toBeVisible();
  const titre = await page.getByRole('heading', { name: 'Contenu du lot' }).boundingBox();
  const bouton = await decks.boundingBox();
  if (!titre || !bouton) throw new Error('titre du contenu ou bouton Decks proposés absent');
  expect(bouton.y).toBeGreaterThan(boiteGalerie.y + boiteGalerie.height);
  expect(bouton.x).toBeGreaterThan(titre.x + titre.width);
  expect(bouton.y).toBeLessThan(titre.y + titre.height);
  expect(bouton.y + bouton.height).toBeGreaterThan(titre.y);
  expect(bouton.height).toBeGreaterThanOrEqual(44);
  // Aucun identifiant en double dans la page.
  const doublons = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(doublons).toEqual([]);

  // Saisie dans la galerie.
  await galerie.click();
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

test('lot sur téléphone : crayon à côté du titre, menu « ⋯ » réduit', async ({ page, context }) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nouveau lot').fill('Lot du mardi');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Lot du mardi' })).toBeVisible();

  // Le crayon : le titre devient un champ, nom sélectionné ; Échap annule, Entrée enregistre.
  const crayon = page.getByRole('button', { name: 'Renommer le lot' });
  await expect(crayon).toBeVisible();
  await crayon.click();
  const champ = page.getByLabel('Nom du lot');
  await expect(champ).toBeFocused();
  await page.keyboard.type('Brouillon');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Lot du mardi' })).toBeVisible();
  await crayon.click();
  await page.keyboard.type('Lot du mercredi');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Lot du mercredi' })).toBeVisible();

  // Lot vide : pas encore de « Decks proposés », mais la galerie sous la recherche.
  await expect(page.getByRole('link', { name: 'Decks proposés' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Choisir dans la galerie' })).toBeVisible();

  // Le menu « ⋯ » : extensions du lot, export et suppression ; ni renommage ni galerie.
  await page.getByRole('button', { name: 'Plus d’actions sur le lot' }).click();
  const menu = page.getByRole('dialog', { name: 'Lot du mercredi' });
  await expect(menu.getByRole('heading', { level: 3 })).toHaveText([
    'Extensions du lot',
    'Exporter',
    'Supprimer',
  ]);
  await expect(menu.getByRole('button', { name: 'Exporter en fichier' })).toBeVisible();
  // « Copier la liste » et « Exporter en fichier » sur une ligne ; « Supprimer ce lot » sur
  // une autre, en dessous. Lot vide : la copie est désactivée, mais à sa place.
  const copier = await menu.getByRole('button', { name: 'Copier la liste' }).boundingBox();
  const fichier = await menu.getByRole('button', { name: 'Exporter en fichier' }).boundingBox();
  const supprimer = await menu.getByRole('button', { name: 'Supprimer ce lot' }).boundingBox();
  if (!copier || !fichier || !supprimer) throw new Error('boutons du menu absents');
  expect(Math.abs(copier.y - fichier.y)).toBeLessThan(2);
  expect(fichier.x).toBeGreaterThan(copier.x);
  expect(supprimer.y).toBeGreaterThanOrEqual(fichier.y + fichier.height);
  for (const boite of [copier, fichier, supprimer]) {
    expect(boite.height).toBeGreaterThanOrEqual(44);
  }
  await expect(menu.getByRole('button', { name: /Renommer/ })).toHaveCount(0);
  await expect(menu.getByRole('link', { name: /galerie/i })).toHaveCount(0);
  if (captures) await page.screenshot({ path: `${captures}/lot-menu-telephone.png` });
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});
