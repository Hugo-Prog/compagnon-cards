import { expect, test, type Page } from '@playwright/test';
import { EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/** Ce qui a le focus dans la page : son rôle de champ ou de bouton, et son nom accessible. */
const focusDe = (page: Page) =>
  page.evaluate(() => {
    const actif = document.activeElement;
    if (!(actif instanceof HTMLElement)) return null;
    return {
      balise: actif.tagName.toLowerCase(),
      type: actif.getAttribute('type'),
      nom: actif.getAttribute('aria-label') ?? actif.getAttribute('placeholder'),
    };
  });

type Geste = 'toucher' | 'cliquer';

/**
 * Une loupe de bandeau et la recherche qu'elle déplie : le focus va dans le champ (clavier prêt),
 * puis revient à la loupe quand on la replie, par la loupe comme par Échap.
 */
async function verifierLaLoupe(
  page: Page,
  loupe: { nom: string; champ: string; saisie: string; trouve: RegExp },
  geste: Geste,
) {
  const bouton = page.getByRole('button', { name: loupe.nom, exact: true });
  // Le doigt sur téléphone, la souris sur ordinateur.
  const actionner = () => (geste === 'toucher' ? bouton.tap() : bouton.click());
  const champ = page.getByRole('searchbox');
  await expect(bouton).toHaveAttribute('aria-expanded', 'false');
  await expect(champ).toHaveCount(0);

  // Un toucher (ou un clic) sur la loupe : le champ s'ouvre, le focus dedans, sans attendre.
  await actionner();
  expect(await focusDe(page)).toEqual({ balise: 'input', type: 'search', nom: loupe.champ });
  await expect(champ).toBeFocused();
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');

  // On tape sans toucher le champ : la saisie y arrive.
  await page.keyboard.type(loupe.saisie);
  await expect(champ).toHaveValue(loupe.saisie);
  await expect(page.getByText(loupe.trouve).first()).toBeVisible();

  // Une recherche en cours garde le champ : la loupe y ramène le focus.
  await champ.blur();
  expect((await focusDe(page))?.balise).not.toBe('input');
  await actionner();
  await expect(champ).toBeFocused();
  await expect(champ).toHaveValue(loupe.saisie);

  // Échap vide la recherche, puis la replie : le focus revient à la loupe.
  await page.keyboard.press('Escape');
  await expect(champ).toHaveValue('');
  await expect(champ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(champ).toHaveCount(0);
  expect(await focusDe(page)).toEqual({ balise: 'button', type: 'button', nom: loupe.nom });
  await expect(bouton).toHaveAttribute('aria-expanded', 'false');

  // La loupe la rouvre et la replie de même.
  await actionner();
  await expect(champ).toBeFocused();
  await actionner();
  await expect(champ).toHaveCount(0);
  await expect(bouton).toBeFocused();
  expect(await focusDe(page)).toEqual({ balise: 'button', type: 'button', nom: loupe.nom });
}

/** Les deux loupes de l'appli : la galerie d'une extension, puis « Mes cartes ». */
async function parcourirLesLoupes(page: Page, geste: Geste) {
  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  const toutes = String(EXTENSION.cartes);
  await expect(page.getByText(`${toutes} cartes sur ${toutes}`)).toBeVisible();
  await verifierLaLoupe(
    page,
    {
      nom: 'Recherche et filtres',
      champ: 'Rechercher une carte',
      saisie: 'loup',
      trouve: new RegExp(`^1 carte sur ${toutes}$`),
    },
    geste,
  );

  // « Mes cartes », toute la collection : un lot pour avoir quelque chose à chercher.
  await page.getByRole('main').getByRole('link', { name: 'Mes cartes' }).click();
  await page.getByLabel('Nom du lot').fill('Avant-première');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Avant-première' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Menu principal' })
    .getByRole('link', { name: 'Mes cartes' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mes cartes' })).toBeVisible();
  await verifierLaLoupe(
    page,
    {
      nom: 'Recherche',
      champ: "Nom d'une carte, d'un lot ou d'une extension",
      saisie: 'avant',
      trouve: /Avant-première/,
    },
    geste,
  );
}

test('recherche sur téléphone : la loupe met le focus dans le champ, puis le reprend', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') erreurs.push(message.text());
  });
  await simulerScryfall(context);
  await parcourirLesLoupes(page, 'toucher');
  expect(erreurs).toEqual([]);
});

test('recherche pendant le chargement des cartes : la loupe attend, puis met le focus dans le champ', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Première visite sur un réseau lent : les cartes n'arrivent que quand le test le décide.
  let liberer = (): void => undefined;
  const cartesRetenues = new Promise<void>((resolve) => {
    liberer = resolve;
  });
  await context.route('https://api.scryfall.com/cards/search**', async (route) => {
    await cartesRetenues;
    await route.fallback();
  });

  await page.goto('./');
  await page.getByRole('link', { name: new RegExp(EXTENSION.nom) }).click();
  await expect(page.getByText('Chargement des cartes…')).toBeVisible();
  const bouton = page.getByRole('button', { name: 'Recherche et filtres', exact: true });
  const champ = page.getByRole('searchbox');

  // Le champ n'existe pas encore : la loupe est inactive, la toucher ne déplie rien.
  await expect(bouton).toBeDisabled();
  await bouton.tap({ force: true });
  await expect(bouton).toHaveAttribute('aria-expanded', 'false');
  await expect(champ).toHaveCount(0);

  liberer();
  const toutes = String(EXTENSION.cartes);
  await expect(page.getByText(`${toutes} cartes sur ${toutes}`)).toBeVisible();
  await expect(bouton).toBeEnabled();
  await expect(champ).toHaveCount(0);

  // Les cartes là, le premier toucher ouvre le champ, le focus dedans ; le second le replie.
  await bouton.tap();
  expect(await focusDe(page)).toEqual({
    balise: 'input',
    type: 'search',
    nom: 'Rechercher une carte',
  });
  await expect(bouton).toHaveAttribute('aria-expanded', 'true');
  await bouton.tap();
  await expect(champ).toHaveCount(0);
  await expect(bouton).toBeFocused();
});

test.describe('sur ordinateur', () => {
  // Grand écran (au-delà de 64rem), souris, sans écran tactile.
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test('recherche : la loupe met le focus dans le champ, puis le reprend', async ({
    page,
    context,
  }) => {
    const erreurs: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') erreurs.push(message.text());
    });
    await simulerScryfall(context);
    await parcourirLesLoupes(page, 'cliquer');
    expect(erreurs).toEqual([]);
  });
});
