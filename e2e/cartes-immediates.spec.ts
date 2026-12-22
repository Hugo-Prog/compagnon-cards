import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { formatDuCache, perimerLaListe, perimerLeCache } from './outils.ts';
import { EXTENSION_BONUS, GRANDE_EXTENSION, simulerScryfall } from './scryfall-simule.ts';

/**
 * Cartes montrées tout de suite, renouvelées en arrière-plan : une extension dont les cartes
 * sont déjà sur l'appareil, mais périmées (ici, gardées dans un ancien format), se montre sans
 * attendre Scryfall. Les cartes fraîches remplacent ensuite celles de l'appareil, sans que
 * l'écran saute.
 */

const TOUTES = GRANDE_EXTENSION.cartes + EXTENSION_BONUS.cartes;

/** Ouvre l'extension une première fois, puis rend son cache périmé. */
async function garderUnCachePerime(page: Page, renommer: Record<string, string>) {
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
  await expect(page.getByText(`${String(TOUTES)} cartes sur ${String(TOUTES)}`)).toBeVisible();
  expect(await formatDuCache(page, GRANDE_EXTENSION)).toBe('6');
  await perimerLeCache(page, GRANDE_EXTENSION, renommer);
}

/**
 * Un Scryfall lent : les cartes demandées ne partent que quand le test le décide (des secondes
 * sur un vrai réseau, pour une grosse extension). Rend de quoi les laisser partir, et le nombre
 * de demandes reçues.
 */
async function retenirLesCartes(context: BrowserContext) {
  let liberer = (): void => undefined;
  const retenues = new Promise<void>((resolve) => {
    liberer = resolve;
  });
  const demandes: string[] = [];
  await context.route('https://api.scryfall.com/cards/search**', async (route) => {
    demandes.push(route.request().url());
    await retenues;
    await route.fallback();
  });
  return { liberer, demandes };
}

/** Ce que la console dit du routeur : rien ne doit y réclamer d'élément d'attente. */
function ecouterLaConsole(page: Page): string[] {
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  return messages;
}

/**
 * Pose un témoin sur un élément et rend sa place dans la page : s'il est encore là ensuite, au
 * même endroit, l'élément n'a été ni refait ni déplacé. On lit la mise en page (`offsetTop`),
 * pas la position à l'écran : les cartes arrivent avec une petite animation.
 */
const marquer = (page: Page, selecteur: string) =>
  page.evaluate((s) => {
    const element = document.querySelector<HTMLElement>(s);
    if (!element) throw new Error(`élément absent : ${s}`);
    element.dataset.temoin = 'gardé';
    return element.offsetTop;
  }, selecteur);

const temoin = (page: Page) =>
  page.evaluate(
    () => document.querySelector<HTMLElement>('[data-temoin="gardé"]')?.offsetTop ?? null,
  );

test('galerie : les cartes de l’appareil tout de suite, les fraîches ensuite, sans saut', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await garderUnCachePerime(page, { '1': 'Nom Perime BBB-1' });
  const { liberer, demandes } = await retenirLesCartes(context);
  const console = ecouterLaConsole(page);

  // L'appli rouverte directement sur l'extension : ses cartes sont là sans attendre le réseau.
  const depart = Date.now();
  await page.reload();
  await expect(page.getByText(`${String(TOUTES)} cartes sur ${String(TOUTES)}`)).toBeVisible();
  const grille = page.locator('.gallery__grid');
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toBeVisible();
  test.info().annotations.push({
    type: 'cartes visibles',
    description: `${String(Date.now() - depart)} ms après le rechargement, Scryfall retenu`,
  });
  // Scryfall a bien été interrogé, et n'a toujours rien répondu : rien ne l'annonce à l'écran.
  await expect.poll(() => demandes.length).toBeGreaterThan(0);
  await expect(page.getByText('Chargement des cartes…')).toHaveCount(0);
  await expect(page.getByText(/Scryfall est injoignable/)).toHaveCount(0);
  expect(await formatDuCache(page, GRANDE_EXTENSION)).toBe('5');

  // La personne cherche, change la taille des cartes et descend dans la page.
  await page.getByRole('button', { name: 'Recherche et filtres', exact: true }).tap();
  const champ = page.getByRole('searchbox');
  await champ.fill('bbb');
  const compte = `${String(GRANDE_EXTENSION.cartes)} cartes sur ${String(TOUTES)}`;
  await expect(page.getByText(compte)).toBeVisible();
  await page.getByRole('button', { name: 'Cartes plus grandes' }).tap();
  const zoom = await grille.getAttribute('data-zoom');
  await champ.focus();
  await page.evaluate(() => {
    window.scrollTo(0, 900);
  });
  const defilement = await page.evaluate(() => window.scrollY);
  expect(defilement).toBeGreaterThan(300);
  const haut = await marquer(page, '.gallery__grid > li:nth-child(12)');

  // Scryfall répond enfin : la carte renommée retrouve son nom, le cache son format.
  liberer();
  await expect(grille.getByRole('img', { name: 'Braise Vive BBB-1' })).toBeAttached();
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toHaveCount(0);
  await expect.poll(() => formatDuCache(page, GRANDE_EXTENSION)).toBe('6');

  // Rien n'a sauté : même défilement, même tuile au même endroit, recherche, focus et taille gardés.
  expect(await page.evaluate(() => window.scrollY)).toBe(defilement);
  expect(await temoin(page)).toBe(haut);
  await expect(champ).toHaveValue('bbb');
  await expect(champ).toBeFocused();
  await expect(page.getByText(compte)).toBeVisible();
  await expect(grille).toHaveAttribute('data-zoom', zoom ?? '');
  await expect(page.getByText('Chargement des cartes…')).toHaveCount(0);
  // Les cartes n'ont été demandées qu'une fois (anglaises, puis françaises), et l'appli ouverte
  // directement sur un écran chargé à la demande n'a pas réclamé d'élément d'attente.
  expect(demandes.filter((url) => url.includes('lang%3Aen'))).toHaveLength(1);
  expect(console.filter((message) => message.includes('HydrateFallback'))).toEqual([]);
});

test('galerie : des cartes à jour se montrent sans attendre la liste des extensions', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // L'extension ouverte une première fois : ses cartes sont sur l'appareil, à jour. Seule la
  // liste des extensions a vieilli (plus de 7 jours) : l'appli la redemande à Scryfall.
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
  const compte = page.getByText(`${String(TOUTES)} cartes sur ${String(TOUTES)}`);
  await expect(compte).toBeVisible();
  await perimerLaListe(page);

  // Un Scryfall lent : la liste ne part que quand le test le décide.
  let liberer = (): void => undefined;
  const retenue = new Promise<void>((resolve) => {
    liberer = resolve;
  });
  const listes: string[] = [];
  const cartes: string[] = [];
  await context.route('https://api.scryfall.com/sets**', async (route) => {
    listes.push(route.request().url());
    await retenue;
    await route.fallback();
  });
  await context.route('https://api.scryfall.com/cards/search**', async (route) => {
    cartes.push(route.request().url());
    await route.fallback();
  });

  // L'appli rouverte sur l'extension : la liste est demandée, et pas encore arrivée (le titre
  // n'a que le code de l'extension) ; ses cartes sont pourtant déjà là.
  await page.reload();
  await expect(compte).toBeVisible();
  await expect.poll(() => listes.length).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: GRANDE_EXTENSION.nom })).toHaveCount(0);
  await expect(page.getByText('Chargement des cartes…')).toHaveCount(0);
  const haut = await marquer(page, '.gallery__grid > li:nth-child(12)');

  // La liste arrive : rien ne manquait aux cartes, elles restent telles quelles, sans
  // téléchargement.
  liberer();
  await expect(page.getByRole('heading', { name: GRANDE_EXTENSION.nom })).toBeVisible();
  await expect(compte).toBeVisible();
  expect(await temoin(page)).toBe(haut);
  expect(cartes).toEqual([]);
  await expect(page.getByText(/Scryfall est injoignable/)).toHaveCount(0);
});

test('réglages › cartes représentatives : les cartes de l’appareil tout de suite, mises à jour sans replier l’extension', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  // Dans le cache périmé, une carte de plus porte un des mots de l'extension (« Brumes »).
  await garderUnCachePerime(page, { '2': 'Golem des Brumes BBB-2' });
  const { liberer, demandes } = await retenirLesCartes(context);
  const console = ecouterLaConsole(page);

  // L'appli ouverte directement sur l'onglet, l'extension dépliée.
  const depart = Date.now();
  await page.goto('about:blank');
  await page.goto(`./#/reglages?onglet=cartes&extension=${GRANDE_EXTENSION.code}`);
  const detail = page.getByRole('region', { name: `Mots de ${GRANDE_EXTENSION.nom}` });
  // Huit cartes portent « Brumes » : les sept de Scryfall (une carte bonus comprise) et la renommée.
  await expect(detail.getByText('Cartes trouvées · 8')).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Golem des Brumes BBB-2' })).toBeVisible();
  test.info().annotations.push({
    type: 'cartes visibles',
    description: `${String(Date.now() - depart)} ms après l’ouverture, Scryfall retenu`,
  });
  await expect.poll(() => demandes.length).toBeGreaterThan(0);
  await expect(detail.getByText('Chargement des cartes…')).toHaveCount(0);

  // La personne déplie toutes les cartes trouvées, et commence à écrire un mot.
  await detail.getByRole('button', { name: 'Voir les 3 autres cartes trouvées' }).tap();
  const champ = detail.getByRole('textbox', {
    name: `Ajouter un mot pour ${GRANDE_EXTENSION.nom}`,
  });
  await champ.fill('Gol');
  await champ.focus();
  const tete = page.getByRole('button', { name: new RegExp(`^${GRANDE_EXTENSION.nom}`) });
  await expect(tete).toHaveAttribute('aria-expanded', 'true');
  const defilement = await page.evaluate(() => window.scrollY);
  const haut = await marquer(page, '.mots__detail');

  // Les cartes fraîches arrivent : la rangée se met à jour, l'extension reste dépliée.
  liberer();
  await expect(detail.getByText('Cartes trouvées · 7')).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Golem des Brumes BBB-2' })).toHaveCount(0);
  // La liste dépliée le reste, avec ses sept cartes.
  await expect(detail.getByRole('button', { name: 'Montrer moins de cartes' })).toBeVisible();
  await expect(
    detail.getByRole('list', { name: /^Cartes trouvées/ }).getByRole('link'),
  ).toHaveCount(7);
  await expect(tete).toHaveAttribute('aria-expanded', 'true');
  await expect(tete).toContainText('2 mots');
  expect(await temoin(page)).toBe(haut);
  expect(await page.evaluate(() => window.scrollY)).toBe(defilement);
  await expect(champ).toHaveValue('Gol');
  await expect(champ).toBeFocused();
  await expect(page).toHaveURL(
    new RegExp(`#/reglages\\?onglet=cartes&extension=${GRANDE_EXTENSION.code}$`),
  );
  expect(console.filter((message) => message.includes('HydrateFallback'))).toEqual([]);
});
