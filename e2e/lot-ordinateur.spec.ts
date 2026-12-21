import { expect, test } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

// Ordinateur : grand écran (au-delà de 64rem), souris, sans écran tactile.
test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

test('lot sur ordinateur : tout en vue, sans menu « ⋯ »', async ({ page, context }) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nouveau lot').fill('Avant-première');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Avant-première' })).toBeVisible();

  const numero = page.getByLabel(/son numéro ou son nom/);
  for (const n of ['1', '2']) {
    await numero.fill(n);
    await expect(page.locator('.entry__preview strong')).toBeVisible();
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
  await expect(page.locator('.pool__resume')).toHaveText(/^2 cartes/);

  // Pas de bouton « ⋯ » ; la colonne de droite, dans l'ordre décidé.
  await expect(page.getByRole('button', { name: 'Plus d’actions sur le lot' })).toHaveCount(0);
  const colonne = page.getByRole('complementary', { name: 'Résumé du lot' });
  await expect(colonne.getByRole('heading', { level: 3 })).toHaveText([
    'Extensions du lot',
    'Prêt à construire',
    'Couleurs du lot',
    'Exporter',
    'Supprimer',
  ]);
  await expect(colonne.getByLabel('Ajouter une extension au lot')).toBeVisible();

  // « Exporter » : deux boutons sur une même ligne ; « Supprimer ce lot » seul sur la sienne,
  // en dessous, sous son intertitre.
  const [copier, fichier, supprimer] = await Promise.all(
    [
      colonne.getByRole('button', { name: 'Copier la liste' }),
      colonne.getByRole('button', { name: 'Exporter en fichier' }),
      colonne.getByRole('button', { name: 'Supprimer ce lot' }),
    ].map((b) => b.boundingBox()),
  );
  if (!copier || !fichier || !supprimer) throw new Error('boutons de la colonne absents');
  expect(Math.abs(copier.y - fichier.y)).toBeLessThan(2);
  expect(fichier.x).toBeGreaterThan(copier.x);
  const intertitre = await colonne.getByRole('heading', { name: 'Supprimer' }).boundingBox();
  if (!intertitre) throw new Error('intertitre « Supprimer » absent');
  expect(intertitre.y).toBeGreaterThanOrEqual(fichier.y + fichier.height);
  expect(supprimer.y).toBeGreaterThanOrEqual(intertitre.y + intertitre.height);
  for (const boite of [copier, fichier, supprimer]) {
    expect(boite.height).toBeGreaterThanOrEqual(44);
  }
  // Les libellés tiennent dans leurs boutons (rien ne déborde de la colonne étroite).
  const debordent = await colonne
    .locator('.pool__actions button')
    .evaluateAll((boutons) =>
      boutons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent),
    );
  expect(debordent).toEqual([]);

  // Sur ordinateur, ni bouton « Decks proposés » à côté du contenu ni galerie en pleine largeur.
  await expect(page.locator('.pool__contenu-tete').getByRole('link')).toHaveCount(0);
  await expect(page.locator('.pool__galerie--bloc')).toHaveCount(0);

  // La ligne de saisie : recherche (la plus large), appareil photo, puis la galerie.
  const galerie = page.getByRole('link', { name: 'Choisir dans la galerie' });
  await expect(galerie).toHaveCount(1);
  await expect(galerie).toBeVisible();
  const recherche = await page.locator('.pool__saisie .entry__champ').boundingBox();
  const photo = await page.getByLabel('Scanner des cartes (photo)').boundingBox();
  const boiteGalerie = await galerie.boundingBox();
  if (!recherche || !photo || !boiteGalerie) throw new Error('ligne de saisie incomplète');
  expect(photo.x).toBeGreaterThan(recherche.x);
  expect(boiteGalerie.x).toBeGreaterThan(photo.x);
  expect(Math.abs(boiteGalerie.y - recherche.y)).toBeLessThan(8);
  expect(recherche.width).toBeGreaterThan(boiteGalerie.width);

  // Aucun identifiant en double dans la page.
  const doublons = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(doublons).toEqual([]);
  if (captures) await page.screenshot({ path: `${captures}/lot-ordinateur.png`, fullPage: true });

  // Le crayon : ✓ enregistre, × annule.
  await page.getByRole('button', { name: 'Renommer le lot' }).click();
  await expect(page.getByLabel('Nom du lot')).toBeFocused();
  await page.keyboard.type('Scellé du vendredi');
  await page.getByRole('button', { name: 'Enregistrer le nom' }).click();
  await expect(page.getByRole('heading', { name: 'Scellé du vendredi' })).toBeVisible();
  await page.getByRole('button', { name: 'Renommer le lot' }).click();
  await page.keyboard.type('Brouillon');
  await page.locator('.pool__title').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('heading', { name: 'Scellé du vendredi' })).toBeVisible();

  // La galerie, en mode ajout au lot.
  await galerie.click();
  await page.getByRole('button', { name: /Ajouter Sphinx de Test au lot/ }).click();
  await page.getByRole('link', { name: 'Terminer' }).click();
  await expect(page.locator('.pool__resume')).toHaveText(/^3 cartes/);
});

// Petit ordinateur (de 64 à 80rem : portable zoomé, tablette en paysage) : la colonne de droite
// est déjà à côté des cartes, puisqu'il n'y a plus de « ⋯ » pour atteindre ses actions.
test.describe('petit ordinateur', () => {
  test.use({ viewport: { width: 1100, height: 800 } });

  test('lot : la colonne de droite à côté des cartes, en haut de page', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await page.goto('./');
    await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
    await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
    await page.getByLabel('Nouveau lot').fill('Portable');
    await page.getByRole('button', { name: 'Créer le lot' }).click();
    const numero = page.getByLabel(/son numéro ou son nom/);
    await numero.fill('1');
    await expect(page.locator('.entry__preview strong')).toBeVisible();
    await numero.press('Enter');
    await expect(page.locator('.pool__resume')).toHaveText(/^1 carte/);

    await expect(page.getByRole('button', { name: 'Plus d’actions sur le lot' })).toHaveCount(0);
    const colonne = page.getByRole('complementary', { name: 'Résumé du lot' });
    await expect(colonne.getByRole('heading', { name: 'Couleurs du lot' })).toBeVisible();
    const boiteColonne = await colonne.boundingBox();
    const boiteSaisie = await page.locator('.pool__saisie').boundingBox();
    if (!boiteColonne || !boiteSaisie) throw new Error('mise en page incomplète');
    // À droite de la saisie, et commencée à sa hauteur (pas sous la liste des cartes).
    expect(boiteColonne.x).toBeGreaterThanOrEqual(boiteSaisie.x + boiteSaisie.width);
    expect(boiteColonne.y).toBeLessThan(boiteSaisie.y + boiteSaisie.height);
    await expect(colonne.getByRole('button', { name: 'Supprimer ce lot' })).toBeVisible();
  });
});
