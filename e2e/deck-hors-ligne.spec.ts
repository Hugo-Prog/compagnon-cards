import { expect, test } from '@playwright/test';
import {
  EXTENSION_BONUS,
  EXTENSION_INVITES,
  GRANDE_EXTENSION,
  simulerScryfall,
} from './scryfall-simule.ts';

/**
 * Parcours complet de la v0.3 : garder l'extension hors ligne, saisir un lot (cartes
 * bonus comprises), voir les trois propositions, lire le guide, garder un deck, puis
 * le retrouver en mode avion le jour de la partie.
 */
test('parcours complet : lot, trois decks, guide, deck gardé puis consulté en mode avion', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);

  // Premier passage : le service worker s'installe, puis prend la main au rechargement.
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();

  // L'extension et son extension bonus : 60 + 2 cartes, gardées hors ligne.
  await page.getByRole('link', { name: new RegExp(GRANDE_EXTENSION.nom) }).click();
  const total = GRANDE_EXTENSION.cartes + EXTENSION_BONUS.cartes;
  await expect(page.getByText(`${String(total)} cartes sur ${String(total)}`)).toBeVisible();
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  await page.getByRole('button', { name: 'Garder hors ligne' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press('Escape');

  // Saisie du lot : 46 numéros, quelques doublons, et une carte bonus par son code.
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nom du lot').fill('Scellé du vendredi');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  const numero = page.getByLabel(/son numéro ou son nom/);
  const numeros = [...Array.from({ length: 46 }, (_, i) => String(i + 1)), '2', '3', '5', '7'];
  for (const n of numeros) {
    await numero.fill(n);
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
  // Une carte bonus par le code de son extension : « BBX 1 », puis Entrée.
  await numero.fill('BBX 1');
  await expect(page.locator('.entry__preview strong')).toBeVisible();
  await numero.press('Enter');
  await expect(page.locator('.pool__resume')).toHaveText(/^51 cartes/);

  // Extension complémentaire, rattachée à aucune autre : on l'ajoute au lot, puis sa carte.
  // Les extensions du lot sont dans son menu « ⋯ ».
  await page.getByRole('button', { name: 'Plus d’actions sur le lot' }).click();
  await page.getByLabel('Ajouter une extension au lot').fill('invités');
  await page.getByRole('button', { name: new RegExp(EXTENSION_INVITES.nom) }).click();
  await expect(
    page.getByRole('button', { name: `Retirer ${EXTENSION_INVITES.nom} du lot` }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await numero.fill('INV 2');
  await expect(page.locator('.entry__preview strong')).toBeVisible();
  await numero.press('Enter');
  await expect(page.locator('.pool__resume')).toHaveText(/^52 cartes/);

  // Trois propositions, puis la première et son guide de jeu.
  await page.getByRole('link', { name: /^Decks proposés/ }).click();
  const voir = page.getByRole('link', { name: 'Voir le deck' });
  await expect(voir).toHaveCount(3, { timeout: 30_000 });
  await voir.first().click();
  await expect(page).toHaveURL(/\/decks\/proposition\//);
  const titre = page.locator('#titre-deck');
  await expect(titre).toBeVisible({ timeout: 30_000 });
  const nomDuDeck = (await titre.textContent()) ?? '';
  await page.getByRole('button', { name: 'Comment jouer ce deck' }).click();
  const guide = page.getByRole('region', { name: 'Comment jouer ce deck' });
  await expect(guide).toBeInViewport();
  await expect(guide.getByText(/terrains sur 40 cartes/)).toBeVisible();

  await page.getByRole('button', { name: 'Garder ce deck' }).click();
  await expect(page.getByRole('heading', { name: 'Ce deck', exact: true })).toBeVisible();

  // Mode avion : plus de Scryfall simulé, plus de réseau du tout.
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await context.setOffline(true);
  await page.goto('./#/');
  await page.reload();

  // Le menu « Decks » montre tous les decks gardés, même hors ligne après rechargement.
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Decks' })
    .click();
  // Le lien porte aussi les couleurs et la taille du deck : on le reconnaît à son début.
  const debut = new RegExp(`^${nomDuDeck.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  await page.getByRole('link', { name: debut }).click();
  await expect(page.getByRole('heading', { name: 'Ce deck', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Les \d+ cartes$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Terrains à ajouter' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Comment jouer ce deck' })).toBeVisible();

  // Écrans jamais ouverts jusqu'ici : leur code, chargé à la demande, est déjà sur l'appareil.
  await page.goto('./#/guides/capacites');
  await expect(page.getByRole('heading', { name: 'Lexique des capacités' })).toBeVisible();
  await page.goto('./#/reglages');
  await expect(page.getByRole('heading', { name: 'Réglages', level: 2 })).toBeVisible();
  // L'onglet « Hors ligne » liste l'extension gardée, avec le bouton pour la retirer.
  await page.getByRole('tab', { name: 'Hors ligne' }).click();
  await expect(page.getByRole('link', { name: GRANDE_EXTENSION.nom })).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Retirer ${GRANDE_EXTENSION.nom} du hors ligne` }),
  ).toBeVisible();
  expect(erreurs).toEqual([]);
});
