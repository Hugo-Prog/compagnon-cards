import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test';
import {
  cartesGardees,
  formatDuCache,
  perimerLaListe,
  perimerLeCache,
  revenirAuFormat7,
  semerUnDeck,
} from './outils.ts';
import {
  BONUS_AU_MEME_NUMERO,
  CARTE_AU_SIGNE,
  EXTENSION_BONUS,
  EXTENSION_SIGNES,
  GRANDE_EXTENSION,
  VOISINE_DU_SIGNE,
  simulerScryfall,
} from './scryfall-simule.ts';

/**
 * Cartes montrées tout de suite, renouvelées en arrière-plan : une extension dont les cartes
 * sont déjà sur l'appareil, mais périmées (ici, gardées dans un ancien format, avec des adresses
 * d'images JPEG), se montre sans attendre Scryfall. Les cartes fraîches remplacent ensuite celles
 * de l'appareil, sans que l'écran saute. Un arrêt des appels à Scryfall (réponse 429) pendant le
 * renouvellement laisse les cartes de l'appareil à l'écran.
 */

const TOUTES = GRANDE_EXTENSION.cartes + EXTENSION_BONUS.cartes;
/** Le format des cartes en cache (`CARDS_FORMAT`), et celui du cache périmé des tests. */
const FORMAT_COURANT = '8';
const FORMAT_PERIME = '6';

/** Ouvre l'extension une première fois, puis rend son cache périmé. */
async function garderUnCachePerime(page: Page, renommer: Record<string, string>) {
  await page.goto(`./#/extensions/${GRANDE_EXTENSION.code}`);
  await expect(page.getByText(`${String(TOUTES)} cartes sur ${String(TOUTES)}`)).toBeVisible();
  expect(await formatDuCache(page, GRANDE_EXTENSION)).toBe(FORMAT_COURANT);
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

/**
 * Attend les images des premières tuiles de la galerie. Une tuile réserve sa place d'après la
 * taille de la vignette (146 × 204) et prend, l'image arrivée, ses proportions exactes : avec
 * les fausses images des tests (488 × 680), une rangée change alors d'une fraction de pixel. Le
 * témoin se pose donc une fois les rangées du dessus chargées, pour ne mesurer que ce que fait
 * l'arrivée des cartes.
 */
const attendreLesImages = (page: Page, tuiles: number) =>
  expect
    .poll(() =>
      page.evaluate(
        (n) =>
          [
            ...document.querySelectorAll<HTMLImageElement>(
              `.gallery__grid > li:nth-child(-n+${String(n)}) img`,
            ),
          ].every((image) => image.complete && image.naturalWidth > 0),
        tuiles,
      ),
    )
    .toBe(true);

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
  const perimee = grille.getByRole('img', { name: 'Nom Perime BBB-1' });
  await expect(perimee).toBeVisible();
  // Telle que l'appareil la garde : avec son adresse d'image JPEG d'avant.
  await expect(perimee).toHaveAttribute('src', /\.jpg\?/);
  test.info().annotations.push({
    type: 'cartes visibles',
    description: `${String(Date.now() - depart)} ms après le rechargement, Scryfall retenu`,
  });
  // Scryfall a bien été interrogé, et n'a toujours rien répondu : rien ne l'annonce à l'écran.
  await expect.poll(() => demandes.length).toBeGreaterThan(0);
  await expect(page.getByText('Chargement des cartes…')).toHaveCount(0);
  await expect(page.getByText(/Scryfall est injoignable/)).toHaveCount(0);
  expect(await formatDuCache(page, GRANDE_EXTENSION)).toBe(FORMAT_PERIME);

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
  await attendreLesImages(page, 12);
  const haut = await marquer(page, '.gallery__grid > li:nth-child(12)');

  // Scryfall répond enfin : la carte renommée retrouve son nom et prend son image WebP, le
  // cache son format.
  liberer();
  const fraiche = grille.getByRole('img', { name: 'Braise Vive BBB-1' });
  await expect(fraiche).toBeAttached();
  await expect(fraiche).toHaveAttribute('src', /\.webp\?/);
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toHaveCount(0);
  await expect.poll(() => formatDuCache(page, GRANDE_EXTENSION)).toBe(FORMAT_COURANT);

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

test('galerie : un 429 pendant le renouvellement laisse les cartes de l’appareil, et plus rien ne part avant la fin de l’arrêt', async ({
  page,
  context,
}) => {
  await simulerScryfall(context);
  await garderUnCachePerime(page, { '1': 'Nom Perime BBB-1' });
  // Scryfall répond « trop de requêtes » à la recherche de cartes.
  const recherches: string[] = [];
  const tropDeRequetes = async (route: Route) => {
    recherches.push(route.request().url());
    await route.fulfill({
      status: 429,
      json: { object: 'error', status: 429, code: 'rate_limited', details: 'Fictif' },
      headers: { 'retry-after': '40', 'access-control-allow-origin': '*' },
    });
  };
  await context.route('https://api.scryfall.com/cards/search**', tropDeRequetes);
  const grille = page.locator('.gallery__grid');
  const compte = page.getByText(`${String(TOUTES)} cartes sur ${String(TOUTES)}`);
  const finDeLArret = () =>
    page.evaluate(() => Number(localStorage.getItem('compagnon-cards.scryfall.pause-jusqu-a')));

  // L'appli rouverte sur l'extension : ses cartes sont là, et le renouvellement reçoit le 429.
  await page.reload();
  await expect(compte).toBeVisible();
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toBeVisible();
  await expect.poll(() => recherches.length).toBe(1);
  // Les cartes de l'appareil restent, avec le message des cartes servies faute de mieux : ni
  // écran vide, ni message d'erreur à leur place.
  await expect(page.getByText(/Scryfall est injoignable : cartes en cache du/)).toBeVisible();
  await expect(compte).toBeVisible();
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toBeVisible();
  await expect(page.getByText('ne répond pas ou demande de ralentir')).toHaveCount(0);
  await expect(page.getByText('Chargement des cartes…')).toHaveCount(0);
  expect(await formatDuCache(page, GRANDE_EXTENSION)).toBe(FORMAT_PERIME);
  // L'arrêt est gardé sur l'appareil, pour au moins 30 secondes.
  expect((await finDeLArret()) - Date.now()).toBeGreaterThan(25_000);

  // La page rechargée pendant l'arrêt : toujours les cartes de l'appareil, et aucune requête.
  await page.reload();
  await expect(compte).toBeVisible();
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toBeVisible();
  await expect(page.getByText(/Scryfall est injoignable : cartes en cache du/)).toBeVisible();
  expect(recherches).toHaveLength(1);

  // L'arrêt fini (sa fin est ramenée dans le passé) et Scryfall rétabli : à l'ouverture
  // suivante, les cartes fraîches remplacent celles de l'appareil.
  await context.unroute('https://api.scryfall.com/cards/search**', tropDeRequetes);
  await page.evaluate(() => {
    localStorage.setItem('compagnon-cards.scryfall.pause-jusqu-a', String(Date.now() - 1_000));
  });
  await page.reload();
  await expect(grille.getByRole('img', { name: 'Braise Vive BBB-1' })).toBeAttached();
  await expect(grille.getByRole('img', { name: 'Nom Perime BBB-1' })).toHaveCount(0);
  await expect(page.getByText(/Scryfall est injoignable/)).toHaveCount(0);
  await expect.poll(() => formatDuCache(page, GRANDE_EXTENSION)).toBe(FORMAT_COURANT);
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
  await attendreLesImages(page, 12);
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

test('lot et deck d’avant le format 8 : la carte « 177 » reste, sous sa française « 177† »', async ({
  page,
  context,
}) => {
  const erreurs: string[] = [];
  page.on('pageerror', (erreur) => erreurs.push(erreur.message));
  await simulerScryfall(context);
  const galerie = `./#/extensions/${EXTENSION_SIGNES.code}`;
  await page.goto(galerie);
  // Au format courant : trois cartes en français et la carte bonus, la n° 177 une seule fois.
  await expect(page.getByText('4 cartes sur 4')).toBeVisible();

  // L'appareil tel qu'il était au format 7 : l'anglaise « 177 » et la française « 177† » y sont
  // deux cartes, et un deck gardé tient l'anglaise. Scryfall est retenu : l'appli ne montre que
  // les cartes de l'appareil.
  await revenirAuFormat7(page, EXTENSION_SIGNES, {
    francaise: CARTE_AU_SIGNE.francaise,
    anglaise: CARTE_AU_SIGNE.anglaise,
    numero: '177',
    nom: CARTE_AU_SIGNE.nomAnglais,
  });
  await semerUnDeck(page, {
    id: 'deck-du-format-7',
    nom: 'Deck du format 7',
    extension: EXTENSION_SIGNES.code,
    cartes: [CARTE_AU_SIGNE.anglaise, VOISINE_DU_SIGNE.id],
  });
  const { liberer, demandes } = await retenirLesCartes(context);
  await page.reload();
  await expect(page.getByText('5 cartes sur 5')).toBeVisible();
  expect(await formatDuCache(page, EXTENSION_SIGNES)).toBe('7');

  // Un lot saisi comme avant : « 177 » y donnait l'anglaise. Deux exemplaires, et sa voisine.
  await page.goto(`${galerie}/mes-cartes`);
  await page.getByLabel('Nom du lot').fill('Avant le format 8');
  await page.getByRole('button', { name: 'Créer le lot' }).click();
  await expect(page.getByRole('heading', { name: 'Avant le format 8' })).toBeVisible();
  const numero = page.getByLabel(/son numéro ou son nom/);
  const apercu = page.locator('.entry__preview');
  for (const n of ['177', '177', '176']) {
    await numero.fill(n);
    await expect(apercu.locator('strong')).toBeVisible();
    if (n === '177') await expect(apercu).toContainText(CARTE_AU_SIGNE.nomAnglais);
    await numero.press('Enter');
    await expect(numero).toHaveValue('');
  }
  const resume = page.locator('.pool__resume');
  const toutes = page.getByRole('button', { name: /^Toutes \d+$/ });
  await expect(resume).toHaveText(/^3 cartes/);
  await expect(toutes).toHaveText('Toutes 3');
  expect(await cartesGardees(page, 'pools')).toEqual([
    [
      { cardId: CARTE_AU_SIGNE.anglaise, qty: 2 },
      { cardId: VOISINE_DU_SIGNE.id, qty: 1 },
    ],
  ]);
  const lot = page.url();
  // Scryfall a bien été interrogé, et n'a toujours rien répondu.
  expect(demandes.length).toBeGreaterThan(0);
  expect(await formatDuCache(page, EXTENSION_SIGNES)).toBe('7');

  // Scryfall répond : la française « 177† » remplace l'anglaise « 177 ». Le lot garde ses trois
  // cartes, à l'en-tête comme dans son contenu, et l'appareil les range sous la française.
  liberer();
  await expect.poll(() => formatDuCache(page, EXTENSION_SIGNES)).toBe('8');
  const contenu = page.getByRole('main');
  await expect(
    contenu.getByRole('button', { name: `${CARTE_AU_SIGNE.nom}, 2 exemplaires : voir la fiche` }),
  ).toBeVisible();
  await expect(
    contenu.getByRole('button', { name: new RegExp(`^${CARTE_AU_SIGNE.nomAnglais},`) }),
  ).toHaveCount(0);
  await expect(resume).toHaveText(/^3 cartes/);
  await expect(toutes).toHaveText('Toutes 3');
  await expect
    .poll(() => cartesGardees(page, 'pools'))
    .toEqual([
      [
        { cardId: CARTE_AU_SIGNE.francaise, qty: 2 },
        { cardId: VOISINE_DU_SIGNE.id, qty: 1 },
      ],
    ]);

  // La saisie par le numéro imprimé trouve toujours la carte, pas celle de l'extension bonus.
  await numero.fill('177');
  await expect(apercu).toContainText(`N° ${CARTE_AU_SIGNE.numero}`);
  await expect(apercu).toContainText(CARTE_AU_SIGNE.nom);
  await expect(apercu).not.toContainText(BONUS_AU_MEME_NUMERO.nom);
  await numero.press('Enter');
  await expect(resume).toHaveText(/^4 cartes/);
  await expect(toutes).toHaveText('Toutes 4');
  await expect
    .poll(async () => (await cartesGardees(page, 'pools'))[0]?.[0])
    .toEqual({ cardId: CARTE_AU_SIGNE.francaise, qty: 3 });

  // Le deck gardé a toujours ses deux cartes.
  await page.goto(`${galerie}/decks/deck-du-format-7`);
  await expect(page.getByRole('heading', { name: 'Les 2 cartes' })).toBeVisible();
  expect(await cartesGardees(page, 'decks')).toEqual([
    [
      { cardId: CARTE_AU_SIGNE.francaise, qty: 1 },
      { cardId: VOISINE_DU_SIGNE.id, qty: 1 },
    ],
  ]);

  // La fiche ouverte par son ancienne adresse montre la même carte, en français.
  await page.goto(`${galerie}/cartes/177`);
  await expect(
    page.getByRole('heading', { level: 2, name: new RegExp(`^${CARTE_AU_SIGNE.nom}`) }),
  ).toBeVisible();

  // Rouverte ensuite, l'appli garde tout : le lot de quatre cartes.
  await page.goto(lot);
  await page.reload();
  await expect(resume).toHaveText(/^4 cartes/);
  await expect(toutes).toHaveText('Toutes 4');
  expect(erreurs).toEqual([]);
});
