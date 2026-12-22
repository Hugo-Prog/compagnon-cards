import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import styles from '../app/styles.css?raw';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import { reloadFavorites } from '../backdrop/backdrop-favorites';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { defaultBannerPrefs, storeBannerPrefs } from './banner-prefs';
import { CollectionIcon, MosaicBanner } from './MosaicBanner';
import { setLook, type SetLook } from './set-look';

/** Des cartes rares fictives d'une extension : une illustration et un artiste chacune. */
const rares = (set: string, count: number, artist = (i: number) => `Peintre ${set} ${String(i)}`) =>
  Array.from({ length: count }, (_, i) =>
    makeCard({
      id: `${set}-${String(i)}`,
      set,
      collectorNumber: String(i + 1),
      name: `Carte ${set} ${String(i)}`,
      rarity: 'rare',
      artist: artist(i),
      illustrationId: `art-${set}-${String(i)}`,
      images: {
        small: `https://cards.example.test/small/${set}-${String(i)}.jpg`,
        normal: `https://cards.example.test/normal/${set}-${String(i)}.jpg`,
        artCrop: `https://cards.example.test/art_crop/${set}-${String(i)}.jpg`,
      },
    }),
  );

const lookOf = (code: string, name: string, count: number): SetLook =>
  setLook(
    { code, name, cards: rares(code, count) },
    { sheet: undefined, prefs: {}, favorites: {}, keywordEdits: {} },
  );

/** Deux extensions fictives : une classique, une Universes Beyond (Marvel). */
const LOOKS = [lookOf('aaa', 'Aube des Cendres', 8), lookOf('spm', 'Marvel’s Spider-Man', 8)];

function renderMosaic(looks: readonly SetLook[] = LOOKS, actions?: React.ReactNode) {
  return render(
    <MosaicBanner
      looks={looks}
      icon={<CollectionIcon />}
      surtitle="Ma collection · 2 extensions · 3 lots"
      title="Mes cartes"
      titleId="titre-test"
      creditLabel="Illustrations de tes extensions"
      actions={actions}
    />,
  );
}

const sources = () =>
  [...document.querySelectorAll('.bandeau__piste img')].map((i) => i.getAttribute('src'));

/**
 * Le squelette d'un bandeau : ses éléments et leurs classes, dans l'ordre. Le contenu propre à
 * chaque écran est laissé de côté : les boutons du haut, le symbole dans la pastille, le titre,
 * et les variantes de couleur (ton, réunion).
 */
function skeleton(element: Element): unknown {
  const classes = [...element.classList].filter(
    (c) => !['bandeau--reunion', 'bandeau--sombre', 'bandeau--clair'].includes(c),
  );
  const own =
    element.matches('.bandeau__haut, .bandeau__symbole, .bandeau__titre') ||
    element.tagName === 'IMG';
  return [
    element.tagName,
    classes.join(' '),
    own ? [] : [...element.children].map((child) => skeleton(child)),
  ];
}

describe('bandeau des écrans qui réunissent plusieurs extensions', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadFavorites();
    setAppearance(DEFAULT_APPEARANCE);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    setAppearance(DEFAULT_APPEARANCE);
  });

  it('a exactement la structure du bandeau d’une extension dont les illustrations défilent', async () => {
    // Le bandeau d'une extension, en bande défilante : la référence.
    storeBannerPrefs({
      tst: { ...defaultBannerPrefs(0), source: 'emblematic', display: 'scroll' },
    });
    const reference = renderRoute(
      '/extensions/tst',
      makeServices({
        setsStore: createSetsStore(() =>
          Promise.resolve({ sets: [makeSet()], fetchedAt: new Date(), source: 'cache' }),
        ),
        cardsStore: createCardsStore(() =>
          Promise.resolve({ cards: rares('tst', 8), fetchedAt: new Date(), source: 'cache' }),
        ),
      }),
    );
    const titre = await screen.findByRole('heading', { name: 'Extension de test' });
    await vi.waitFor(() => {
      expect(document.querySelector('.bandeau__piste img')).not.toBeNull();
    });
    const extension = titre.closest('header');
    if (!extension) throw new Error('bandeau de l’extension absent');
    const attendu = skeleton(extension);
    reference.unmount();

    renderMosaic();
    const reunion = screen.getByRole('heading', { name: 'Mes cartes' }).closest('header');
    if (!reunion) throw new Error('bandeau réuni absent');
    expect(skeleton(reunion)).toEqual(attendu);
    // Les mêmes éléments, donc les mêmes règles de mise en page.
    for (const classe of ['piste', 'voile', 'contenu', 'haut', 'bloc', 'surtitre', 'credit'])
      expect(reunion.querySelector(`.bandeau__${classe}`)).not.toBeNull();
    expect(reunion).toHaveClass('bandeau', 'bandeau--reunion', 'bandeau--illustre');
  });

  it('fait défiler les illustrations des extensions à tour de rôle, sur le tapis commun', () => {
    renderMosaic();
    // Sans mise en page (jsdom) : quatre places et trois préchargées, comme une extension.
    const montrees = sources();
    expect(montrees).toHaveLength(7);
    expect(montrees.slice(0, 2)).toEqual([LOOKS[0]?.shown?.image, LOOKS[1]?.shown?.image]);
    expect(montrees.map((s) => (s?.includes('/aaa-') ? 'aaa' : 'spm'))).toEqual([
      ...['aaa', 'spm', 'aaa', 'spm'],
      ...['aaa', 'spm', 'aaa'],
    ]);
    // L'illustration seule (art_crop), telle quelle : ni recadrage choisi, ni filtre.
    for (const image of document.querySelectorAll<HTMLElement>('.bandeau__piste img')) {
      expect(image.getAttribute('src')).toContain('/art_crop/');
      expect(image.getAttribute('style')).toBeNull();
    }
  });

  it('crédite toute la bande : chaque ayant droit, et les artistes d’un toucher', async () => {
    const user = userEvent.setup();
    renderMosaic();
    const credit = document.querySelector<HTMLElement>('.bandeau__credit');
    if (!credit) throw new Error('crédit absent');
    expect(credit).toHaveTextContent(
      'Illustrations de tes extensions · © MARVEL, ™ & © Wizards of the Coast',
    );
    // Deux extensions : quatre illustrations chacune, huit artistes.
    const pilule = within(credit).getByRole('button', { name: '+ 8 artistes' });
    expect(pilule).toHaveAttribute('aria-expanded', 'false');
    await user.click(pilule);
    const liste = credit.querySelector('.bandeau__liste-artistes');
    const noms = liste?.textContent.replace('Illustrations : ', '').split(', ') ?? [];
    expect(noms).toHaveLength(8);
    expect(noms).toEqual([...noms].sort((x, y) => x.localeCompare(y, 'fr')));
    expect(noms.filter((n) => n.startsWith('Peintre aaa'))).toHaveLength(4);
    expect(noms.filter((n) => n.startsWith('Peintre spm'))).toHaveLength(4);
    await user.click(within(credit).getByRole('button', { name: 'Masquer les artistes' }));
    expect(credit.querySelector('.bandeau__liste-artistes')).toBeNull();
  });

  it('passe une illustration qui ne se charge pas, et ne la crédite plus', () => {
    renderMosaic([lookOf('aaa', 'Aube des Cendres', 2)]);
    expect(screen.getByRole('button', { name: '+ 2 artistes' })).toBeVisible();
    const cassee = sources()[0];
    const image = document.querySelector('.bandeau__piste img');
    if (!image) throw new Error('bande absente');
    fireEvent.error(image);
    expect(sources()).not.toContain(cassee);
    expect(screen.getByRole('button', { name: '+ 1 artiste' })).toBeVisible();
    // Plus aucune illustration : ni bande, ni crédit, la couleur de l'appli seule.
    const reste = document.querySelector('.bandeau__piste img');
    if (!reste) throw new Error('bande absente');
    fireEvent.error(reste);
    expect(document.querySelector('.bandeau__piste')).toBeNull();
    expect(document.querySelector('.bandeau__credit')).toBeNull();
    expect(document.querySelector('.bandeau')).not.toHaveClass('bandeau--illustre');
  });

  it('garde la rangée du haut et le bloc de texte, avec ou sans bouton, avec ou sans cartes', () => {
    const { unmount } = renderMosaic([], <button type="button">Recherche</button>);
    const haut = document.querySelector('.bandeau__haut');
    expect(haut).toContainElement(screen.getByRole('button', { name: 'Recherche' }));
    expect(document.querySelector('.bandeau__piste')).toBeNull();
    unmount();
    renderMosaic();
    // Sans bouton (Decks) : la rangée reste, vide, et le texte ne remonte pas.
    expect(document.querySelector('.bandeau__haut')).toBeEmptyDOMElement();
    // La pastille ronde neutre porte le pictogramme de l'écran, devant le surtitre.
    const surtitre = document.querySelector('.bandeau__surtitre');
    expect(surtitre?.querySelector('.bandeau__symbole svg')).not.toBeNull();
    expect(surtitre).toHaveTextContent('Ma collection · 2 extensions · 3 lots');
    expect(screen.getByRole('heading', { name: 'Mes cartes' })).toHaveAttribute('id', 'titre-test');
  });

  it('suit le mode de l’appli, sombre ou clair', () => {
    const { unmount } = renderMosaic();
    expect(document.querySelector('.bandeau')).toHaveClass('bandeau--sombre');
    unmount();
    setAppearance({ mode: 'clair' });
    renderMosaic();
    expect(document.querySelector('.bandeau')).toHaveClass('bandeau--clair');
  });
});

/**
 * Les règles (sélecteur et déclarations) d'une feuille, avec le bloc `@media` (ou autre bloc
 * « @ ») qui les contient. Les règles sont les blocs sans accolade à l'intérieur ; ce qui les
 * sépare dit si un bloc « @ » vient de s'ouvrir ou de se fermer.
 */
function rulesOf(css: string): { selector: string; body: string; media: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: { selector: string; body: string; media: string }[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let media = '';
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const before = text.slice(last, match.index);
    if (before.includes('}')) media = '';
    const opening = /(@[^{}]+)\{\s*$/.exec(before);
    if (opening) media = (opening[1] ?? '').trim();
    rules.push({
      selector: (match[1] ?? '').trim().replace(/\s+/g, ' '),
      body: match[2] ?? '',
      media,
    });
    last = pattern.lastIndex;
  }
  return rules;
}

describe('mise en page commune des trois bandeaux (feuille de style)', () => {
  const rules = rulesOf(styles);
  const properties = (body: string) =>
    body
      .split(';')
      .map((d) => d.split(':')[0]?.trim() ?? '')
      .filter((p) => p !== '');

  it('lit bien les règles du bandeau (sinon les tests suivants ne vérifieraient rien)', () => {
    expect(rules.some((r) => r.selector === '.bandeau' && r.media === '')).toBe(true);
    expect(rules.some((r) => r.selector === '.bandeau' && r.media.includes('48rem'))).toBe(true);
  });

  it('ne donne au bandeau réuni que des couleurs : hauteur, marges et voile sont ceux d’une extension', () => {
    const reunion = rules.filter((r) => r.selector.includes('.bandeau--reunion'));
    expect(reunion.length).toBeGreaterThan(0);
    for (const rule of reunion) {
      // La seule différence de mise en page : sur téléphone, trois illustrations en largeur.
      if (rule.selector === '.bandeau--reunion .bandeau__piste img') {
        expect(rule.media).toBe('@media (max-width: 47.99rem)');
        expect(rule.body).toContain('width: calc((100vw - 8px) / 3)');
        continue;
      }
      for (const property of properties(rule.body))
        expect(property === 'color' || property.startsWith('--')).toBe(true);
    }
    // Le voile sombre prend la couleur de l'appli, par la variable que lit le voile commun.
    const base = reunion.find((r) => r.selector === '.bandeau--reunion');
    expect(base?.body).toContain('--bandeau-couleur: var(--fond)');
    const voile = rules.find((r) => r.selector === '.bandeau__voile' && r.media === '');
    expect(voile?.body).toContain('var(--bandeau-couleur)');
    // Plus aucune règle de l'ancien bandeau en mosaïque.
    expect(styles).not.toContain('mosaique');
  });

  it('place les pilules de Mes cartes et de Decks comme les onglets d’une extension', () => {
    // Liens (extension) et boutons (Mes cartes, Decks) : une seule règle, donc la même taille.
    const onglets = rules.filter((r) => r.selector.includes('.extension-onglets'));
    const tailles = onglets.filter((r) => /min-(width|height)|flex|padding/.test(r.body));
    expect(tailles.map((r) => r.selector)).toEqual([
      '.extension-onglets',
      '.extension-onglets :is(a, button)',
      '.extension-onglets :is(a, button)',
    ]);
    // Aucun écran ne déplace ses onglets ni son bandeau : mêmes marges partout.
    expect(
      rules.filter((r) => /^\.(collection|all-decks) \.extension-onglets/.test(r.selector)),
    ).toEqual([]);
  });
});
