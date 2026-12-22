import { expect, test, type Page } from '@playwright/test';
import { DOS_SIMULE, EXTENSION, EXTENSION_SCELLEE, simulerScryfall } from './scryfall-simule.ts';

/** Captures d'écran facultatives, pour montrer l'écran (dossier donné par la variable). */
const captures = process.env.CAPTURES_DIR;

/** Va jusqu'à « Mes cartes » de l'extension scellée et commence un scellé simulé. */
async function commencerScelle(page: Page) {
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION_SCELLEE.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page
    .getByRole('region', { name: 'Nouveau lot' })
    .getByRole('button', { name: /Scellé simulé/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
}

/** La carte de la révélation, quel que soit son état. */
const carteRevelee = (page: Page) =>
  page
    .getByRole('region', { name: 'Révélation des cartes' })
    .getByRole('button', { name: /face cachée : la retourner|Carte suivante|Voir le résumé/ });

/** Ouvre le booster du milieu sans attendre la fin de l'effet, puis va à son résumé. */
async function ouvrirJusquAuResume(page: Page) {
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('button', { name: 'Passer', exact: true }).click();
  await page.getByRole('button', { name: 'Révéler les cartes' }).click();
  await page.getByRole('button', { name: 'Résumé', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Raretés du booster' })).toBeVisible();
}

test('Scellé simulé : depuis Mes cartes, l’écran d’ouverture montre les 6 sachets', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION_SCELLEE.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();

  const nouveau = page.getByRole('region', { name: 'Nouveau lot' });
  await expect(nouveau.getByText('Simulation approximative')).toBeVisible();
  await expect(nouveau.getByRole('link', { name: /Source des taux/ })).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/scelle-entree.png`, fullPage: true });
  await nouveau.getByRole('button', { name: /Scellé simulé/ }).click();

  // L'écran d'ouverture, plein écran : 6 sachets en carrousel, sans le menu de l'appli.
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  await expect(page).toHaveURL(/#\/extensions\/hob\/scelle\/[^/]+$/);
  await expect(page.locator('.sachet')).toHaveCount(6);
  await expect(page.getByText('Simulation approximative')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Sachet 1 sur 6' })).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/scelle-carrousel.png` });

  // Au premier scellé, le guide des gestes.
  await expect(page.getByRole('region', { name: 'Comment ouvrir un booster' })).toBeVisible();

  // Tourner le carrousel et revenir, puis ouvrir le booster du milieu : l'effet joue (la
  // signature de l'extension pour le premier booster du tout premier scellé), puis les cartes
  // attendent face cachée.
  await page.getByRole('button', { name: 'Sachet suivant' }).click();
  await expect(page.getByRole('group', { name: 'Sachet 2 sur 6' })).toBeVisible();
  await page.getByRole('button', { name: 'Sachet précédent' }).click();
  await expect(page.getByRole('group', { name: 'Sachet 1 sur 6' })).toBeVisible();
  await page.getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.locator('.ouverture')).toHaveAttribute('data-effet', 'parchemin');
  await expect(page.getByRole('region', { name: 'Comment ouvrir un booster' })).toHaveCount(0);
  await expect(page.getByRole('img', { name: /cartes face cachée/ })).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/scelle-face-cachee.png` });
  // Les cartes se révèlent une à une : face cachée, un toucher la retourne, un autre passe.
  await page.getByRole('button', { name: 'Révéler les cartes' }).click();
  const revelation = page.getByRole('region', { name: 'Révélation des cartes' });
  await expect(revelation.getByText(/^Carte 1 sur \d+$/)).toBeVisible();
  await expect(carteRevelee(page)).toBeFocused();
  for (let i = 0; i < 3; i += 1) {
    await carteRevelee(page).click();
    await expect(revelation.locator('.carte3d--retournee')).toHaveCount(1);
    await carteRevelee(page).click();
  }
  await expect(revelation.getByText(/^Carte 4 sur \d+$/)).toBeVisible();

  // « Résumé » : toutes les cartes du booster en grille, avec la légende des raretés.
  await page.getByRole('button', { name: 'Résumé', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  const nombre = await page.locator('.resume__carte').count();
  expect(nombre).toBeGreaterThanOrEqual(12);
  await expect(page.getByRole('list', { name: 'Raretés du booster' })).toContainText('commune');
  await page.getByRole('button', { name: 'Booster 2 sur 6', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Sachet 2 sur 6' })).toBeVisible();

  // Un trait en travers du sachet l'arrache.
  const sachet = page.locator('[data-actif] .sachet');
  const box = await sachet.boundingBox();
  if (!box) throw new Error('sachet introuvable');
  const y = box.y + box.height * 0.75;
  await page.mouse.move(box.x + box.width * 0.05, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y + 6, { steps: 4 });
  await page.mouse.move(box.x + box.width * 0.95, y + 12, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.ouverture')).toHaveAttribute('data-effet', 'arracher');
  await page.getByRole('button', { name: 'Passer', exact: true }).click();
  await page.getByRole('button', { name: 'Révéler les cartes' }).click();
  await page.getByRole('button', { name: 'Résumé', exact: true }).click();
  await page.getByRole('button', { name: 'Booster 3 sur 6', exact: true }).click();

  // Les quatre derniers boosters, sans attendre les effets, jusqu'au bilan.
  for (let n = 3; n <= 6; n += 1) {
    await expect(page.getByRole('heading', { name: `Booster ${String(n)} sur 6` })).toBeVisible();
    await ouvrirJusquAuResume(page);
    await page
      .getByRole('button', { name: n < 6 ? `Booster ${String(n + 1)} sur 6` : 'Voir le bilan' })
      .click();
  }
  await expect(page.getByRole('heading', { name: 'Ton scellé est prêt' })).toBeVisible();
  const bilan = page.getByRole('region', { name: 'Bilan du scellé' });
  const resume = await bilan.getByText(/cartes de 6 boosters/).textContent();
  const total = Number(
    /^(\d+) cartes de 6 boosters · enregistrées dans le lot « Scellé simulé du \d\d\/\d\d »$/.exec(
      resume ?? '',
    )?.[1],
  );
  // 14 cartes par booster, moins le terrain : l'extension fictive n'en a pas.
  expect(total).toBeGreaterThanOrEqual(78);
  expect(total).toBeLessThanOrEqual(84);
  await expect(bilan.getByText('Simulation approximative')).toBeVisible();
  await expect(bilan.getByRole('link', { name: /Source des taux/ })).toBeVisible();
  await expect(bilan.getByRole('heading', { name: 'Tes rares et mythiques' })).toBeVisible();
  await expect(bilan.getByRole('link', { name: /Decks proposés/ })).toBeVisible();

  // Rejouer la même ouverture : le carrousel reprend au début, aucun nouveau lot.
  await bilan.getByRole('button', { name: 'Rejouer la même ouverture' }).click();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Sachet 1 sur 6' })).toBeVisible();
  await expect(page.locator('.sachet--ouvert')).toHaveCount(0);

  // Le lot simulé est déjà rempli, et il est seul.
  await page.getByRole('link', { name: 'Retour au lot' }).click();
  await expect(page.getByRole('heading', { name: /^Scellé simulé du \d\d\/\d\d$/ })).toBeVisible();
  await page.getByRole('link', { name: '← Mes cartes' }).click();
  // Ses cartes sont simulées : elles ne comptent pas parmi les cartes possédées.
  await expect(page.locator('.my-cards__total')).toHaveText(
    '0 carte dans 0 lot · 1 scellé simulé, à part.',
  );
  // Sa ligne, comme celle d'un lot réel : le nom, le compte de cartes simulées, la poubelle.
  const lignes = page.locator('.my-cards__list > li');
  await expect(lignes).toHaveCount(1);
  await expect(lignes.locator('.ligne__meta')).toContainText(
    `${String(total)} cartes simulées · créé le`,
  );
  await expect(
    lignes.getByRole('button', { name: /^Supprimer le lot « Scellé simulé du / }),
  ).toBeVisible();

  // Les decks proposés du lot simulé viennent de ses seules cartes.
  await page.getByRole('link', { name: /^Scellé simulé du/ }).click();
  await page
    .getByRole('link', { name: /decks proposés/i })
    .first()
    .click();
  await expect(page).toHaveURL(/decks\/propositions\?lot=/);
  await expect(
    page.getByText(new RegExp(`à partir des ${String(total)} cartes de « Scellé simulé du`)),
  ).toBeVisible();
});

test('Scellé simulé : le titre suit l’ordre d’ouverture, avec le fil d’Ariane', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await commencerScelle(page);
  const fil = page.locator('.scelle__barres');
  await expect(fil).toHaveAttribute('aria-label', 'Aucun booster ouvert sur 6, le 1er en cours');

  // Le 4e sachet du carrousel, ouvert en premier : c'est le booster 1 sur 6.
  await page
    .getByRole('group', { name: 'Choisir un sachet' })
    .getByRole('button', { name: 'Sachet 4 sur 6' })
    .click();
  await expect(page.getByRole('group', { name: 'Sachet 4 sur 6' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  await ouvrirJusquAuResume(page);
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
  const suivant = page.getByRole('button', { name: 'Booster 2 sur 6', exact: true });
  await expect(suivant).toHaveText('Booster 2 sur 6 →');
  await suivant.click();

  // Le suivant (5e sachet) : booster 2 sur 6, un segment plein et un en cours.
  await expect(page.getByRole('group', { name: 'Sachet 5 sur 6' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Booster 2 sur 6' })).toBeVisible();
  await expect(fil).toHaveAttribute('aria-label', '1 booster ouvert sur 6, le 2e en cours');
  await expect(fil.locator('.scelle__barre--ouvert')).toHaveCount(1);
  await expect(fil.locator('.scelle__barre--en-cours')).toHaveCount(1);
  await expect(fil.locator('li').nth(1)).toHaveAttribute('aria-current', 'step');
});

test('Scellé simulé : en animations réduites, des fondus, sans retournement en 3D', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await simulerScryfall(context);
  await commencerScelle(page);
  await expect(page.locator('main.scelle')).toHaveClass(/scelle--fondu/);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.locator('.ouverture')).toHaveClass(/ouverture--fondu/);
  await page.getByRole('button', { name: 'Révéler les cartes' }).click();
  await carteRevelee(page).click();
  // La carte est révélée par un fondu : aucune rotation.
  const carte = page.locator('.carte3d--retournee');
  await expect(carte).toHaveCount(1);
  expect(await carte.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  await expect(page.locator('.carte3d__recto')).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Résumé', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booster 1 sur 6' })).toBeVisible();
});

test('Scellé simulé : le dos dessiné « CC » quand le dos des cartes ne se charge pas', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Après la simulation : cette règle passe avant, le dos ne se charge plus.
  await context.route('https://backs.scryfall.io/**', (route) => route.abort());
  await commencerScelle(page);
  await ouvrirJusquAuResume(page);
  await page.getByRole('button', { name: 'Revoir une à une' }).click();
  await expect(page.locator('.revelation .dos__dessin')).toHaveText('CC');
  await expect(page.locator('.revelation .dos__image')).toHaveCount(0);
});

test('Scellé simulé : le vrai dos des cartes, face cachée', async ({ page, context }) => {
  await simulerScryfall(context);
  await commencerScelle(page);
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await page.getByRole('button', { name: 'Passer', exact: true }).click();
  await page.getByRole('button', { name: 'Révéler les cartes' }).click();
  await expect(page.locator('.revelation .dos__image')).toHaveAttribute(
    'src',
    new RegExp(`^https://backs\\.scryfall\\.io/large/d/0/${DOS_SIMULE}\\.jpg$`),
  );
  expect(
    await page
      .locator('.revelation .dos__image')
      .evaluate((img) => (img as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
});

test('Scellé simulé : désactivé quand la composition des boosters n’est pas décrite', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  const scelle = page.getByRole('button', { name: /Scellé simulé/ });
  await expect(scelle).toHaveAttribute('aria-disabled', 'true');
  await expect(
    page.getByText('La composition des boosters de cette extension n’est pas encore décrite.'),
  ).toBeVisible();
});

test('Scellé simulé : garder hors ligne télécharge aussi le dos des cartes, que la CSP autorise', async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await simulerScryfall(context);
  // Le dos est téléchargé par la page (fetch), donc soumis à connect-src : on le surveille.
  const dos = page.waitForResponse((reponse) =>
    reponse.url().startsWith('https://backs.scryfall.io/'),
  );
  const refus: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) refus.push(message.text());
  });
  // Premier passage : le service worker s'installe, puis prend la main au rechargement.
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.getByRole('link', { name: new RegExp(EXTENSION_SCELLEE.nom) }).click();
  await page.getByRole('button', { name: 'Hors ligne', exact: true }).click();
  await page.getByRole('button', { name: 'Garder hors ligne' }).click();
  await expect(page.getByText(/Gardée hors ligne le/)).toBeVisible({ timeout: 30_000 });
  expect((await dos).ok()).toBe(true);
  expect(refus).toEqual([]);
});
