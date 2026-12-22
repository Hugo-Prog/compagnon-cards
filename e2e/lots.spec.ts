import { expect, test } from '@playwright/test';
import { boite, captures, ORDINATEUR, saisirUnLot } from './outils.ts';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Chaque lot a sa poubelle au bout de sa ligne : un clic supprime tout de suite, et un bandeau
 * propose « Annuler » pendant 8 secondes (maquette « Supprimer », choix A).
 */

test.describe('sur ordinateur', () => {
  test.use(ORDINATEUR);

  test('poubelle : supprime tout de suite, « Annuler » remet le lot tel quel', async ({
    page,
    context,
  }) => {
    await simulerScryfall(context);
    await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2', '2']);
    await saisirUnLot(page, EXTENSION, 'Boosters entre amis', ['5']);
    await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);

    const lot = page.locator('.my-cards__list > li').filter({ hasText: 'Avant-première' });
    const detail = await lot.locator('.ligne__meta').innerText();
    expect(detail).toMatch(/^3 cartes · créé le /);
    const adresse = await lot.getByRole('link').getAttribute('href');
    const poubelle = lot.getByRole('button', { name: 'Supprimer le lot « Avant-première »' });
    // Elle rougit au survol.
    const avantSurvol = await poubelle.evaluate((b) => getComputedStyle(b).borderColor);
    await poubelle.hover();
    await expect
      .poll(() => poubelle.evaluate((b) => getComputedStyle(b).borderColor))
      .not.toBe(avantSurvol);

    // Un clic : le lot part, sans s'ouvrir ; le bandeau l'annonce, le focus est sur « Annuler ».
    await poubelle.click();
    await expect(page).toHaveURL(new RegExp(`#/extensions/${EXTENSION.code}/mes-cartes$`));
    await expect(lot).toHaveCount(0);
    await expect(page.getByText('1 carte', { exact: true })).toBeVisible();
    const bandeau = page.getByRole('status').filter({ hasText: 'supprimé' });
    await expect(bandeau).toHaveText(/Lot « Avant-première » supprimé \(3 cartes\)/);
    const annuler = page.getByRole('button', { name: 'Annuler' });
    await expect(annuler).toBeFocused();
    // Le bandeau reste dans la largeur de la liste, au bas de l'écran.
    const boiteBandeau = await boite(page.locator('.annulation__boite'));
    expect(boiteBandeau.width).toBeLessThanOrEqual(720.5);
    expect(boiteBandeau.y + boiteBandeau.height).toBeLessThanOrEqual(900);
    if (captures) await page.screenshot({ path: `${captures}/lot-supprime.png` });

    // Entrée remet le lot exactement : même adresse (son identifiant), mêmes cartes, même date.
    await page.keyboard.press('Enter');
    await expect(lot).toHaveCount(1);
    await expect(lot.locator('.ligne__meta')).toHaveText(detail);
    await expect(lot.getByRole('link')).toHaveAttribute('href', adresse ?? '');
    await expect(lot.getByRole('link')).toBeFocused();
    await expect(annuler).toHaveCount(0);
    // Il est bien revenu dans la mémoire de l'appareil : un rechargement le retrouve entier.
    await page.reload();
    await expect(lot.locator('.ligne__meta')).toHaveText(detail);
    await lot.getByRole('link').click();
    await expect(page.locator('.pool__resume')).toHaveText(/^3 cartes/);
    await page.goBack();

    // Sans « Annuler », le bandeau part au bout de 8 secondes : la suppression est définitive.
    await page.clock.install();
    await poubelle.click();
    await expect(annuler).toBeVisible();
    await page.clock.fastForward(7000);
    await expect(annuler).toBeVisible();
    await page.clock.fastForward(1500);
    await expect(annuler).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.my-cards__list > li')).toHaveCount(1);
    await expect(lot).toHaveCount(0);
  });
});

test('sur téléphone : les poubelles sont là aussi, « Annuler » au-dessus du menu', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await saisirUnLot(page, EXTENSION, 'Avant-première', ['1', '2']);

  // Onglet « Mes cartes » : champ et bouton en pleine largeur, l'un sous l'autre.
  await page.goto(`./#/extensions/${EXTENSION.code}/mes-cartes`);
  const champ = await boite(page.getByLabel('Nouveau lot'));
  const creer = await boite(page.getByRole('button', { name: 'Créer le lot' }));
  expect(champ.width).toBeGreaterThan(370);
  expect(creer.width).toBeCloseTo(champ.width, 0);
  expect(creer.y).toBeGreaterThan(champ.y + champ.height - 1);
  // La poubelle, au bout de la ligne : une cible de 44 px.
  const poubelle = page.getByRole('button', { name: 'Supprimer le lot « Avant-première »' });
  const cible = await boite(poubelle);
  expect(cible.width).toBeGreaterThanOrEqual(44);
  expect(cible.height).toBeGreaterThanOrEqual(44);

  // Mes cartes, toutes extensions : la poubelle supprime, « Annuler » remet, au-dessus du menu.
  await page.goto('./#/mes-cartes');
  await page.getByRole('button', { name: 'Supprimer le lot « Avant-première »' }).click();
  await expect(page.getByText(/Tu n'as encore saisi aucune carte/)).toBeVisible();
  const annuler = page.getByRole('button', { name: 'Annuler' });
  await expect(annuler).toBeFocused();
  const bandeau = await boite(page.locator('.annulation__boite'));
  const menu = await boite(page.getByRole('navigation', { name: 'Menu principal' }));
  expect(bandeau.y + bandeau.height).toBeLessThanOrEqual(menu.y);
  if (captures) await page.screenshot({ path: `${captures}/lot-supprime-telephone.png` });
  await annuler.click();
  await expect(page.getByRole('link', { name: /Avant-première/ })).toBeVisible();
  await expect(page.getByText('2 cartes · 1 lot · 1 extension')).toBeVisible();
});
