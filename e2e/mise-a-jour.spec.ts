import { expect, test, type Page } from '@playwright/test';
import { simulerScryfall } from './scryfall-simule.ts';

const SERVICE_WORKER = '**/compagnon-cards/sw.js';

/**
 * Service worker d'une « ancienne version » : il prend la main tout de suite, comme celui de
 * la 0.4.0-beta.1, et ne sait pas recharger les pages.
 */
const ANCIEN_SERVICE_WORKER = `
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
`;

/** Marque la page : la marque disparaît dès que la page est rechargée. */
const marquer = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dataset.marque = 'avant';
  });

const marquee = (page: Page) =>
  page.evaluate(() => document.documentElement.dataset.marque === 'avant');

const controlee = (page: Page) => page.evaluate(() => navigator.serviceWorker.controller !== null);

test('une mise à jour s’applique dès la visite en cours : la page ouverte est rechargée toute seule, au même endroit', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // L'appareil a l'ancienne version : son service worker contrôle la page ouverte.
  await context.route(SERVICE_WORKER, (route) =>
    route.fulfill({ body: ANCIEN_SERVICE_WORKER, contentType: 'text/javascript' }),
  );
  await page.goto('./#/reglages');
  await expect.poll(() => controlee(page)).toBe(true);
  await marquer(page);

  // La nouvelle version est déployée ; le navigateur la découvre (ici, sans attendre).
  await context.unroute(SERVICE_WORKER);
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())?.update();
  });

  // Le joueur ne touche à rien : la page se recharge, sur le même écran.
  await expect.poll(() => marquee(page).catch(() => true), { timeout: 15_000 }).toBe(false);
  await expect(page).toHaveURL(/#\/reglages$/);
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  // Une fois à jour, plus de rechargement.
  await marquer(page);
  await page.waitForTimeout(1_500);
  expect(await marquee(page)).toBe(true);
});

test('à la première installation, la page n’est pas rechargée', async ({ page, context }) => {
  await simulerScryfall(context);
  await page.goto('./');
  await marquer(page);

  await expect.poll(() => controlee(page)).toBe(true);
  await page.waitForTimeout(1_500);

  expect(await marquee(page)).toBe(true);
});
