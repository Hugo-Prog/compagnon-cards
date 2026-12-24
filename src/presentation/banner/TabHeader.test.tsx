import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCard, makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import onglets from '../app/onglets.css?raw';
import { TAB_IDS, type TabId } from '../app/paths';
import styles from '../app/styles.css?raw';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import { reloadFavorites } from '../backdrop/backdrop-favorites';
import { createCardsStore } from '../cards/cards-store';
import { createSetsStore } from '../sets/sets-store';
import { defaultBannerPrefs, storeBannerPrefs } from './banner-prefs';
import { TabHeader } from './TabHeader';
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
    <TabHeader
      tab="cartes"
      looks={looks}
      surtitle="Ma collection · 2 extensions · 3 lots"
      creditLabel="Illustrations de tes extensions"
      actions={actions}
    />,
  );
}

const sources = () =>
  [...document.querySelectorAll('.bandeau__piste img')].map((i) => i.getAttribute('src'));

/**
 * Le squelette d'un bandeau : ses éléments et leurs classes, dans l'ordre. Le contenu propre à
 * chaque écran est laissé de côté : les boutons du haut, le symbole dans la pastille, le titre
 * (son niveau aussi : titre de la page sur un onglet, de second niveau dans une extension), et
 * les variantes de couleur et de taille (ton, réunion, onglet).
 */
function skeleton(element: Element): unknown {
  const classes = [...element.classList].filter(
    (c) =>
      !['bandeau--reunion', 'bandeau--onglet', 'bandeau--sombre', 'bandeau--clair'].includes(c),
  );
  const title = element.matches('.bandeau__titre');
  const own =
    title || element.matches('.bandeau__haut, .bandeau__symbole') || element.tagName === 'IMG';
  return [
    title ? 'TITRE' : element.tagName,
    classes.join(' '),
    own ? [] : [...element.children].map((child) => skeleton(child)),
  ];
}

describe('en-tête d’un onglet qui réunit plusieurs extensions (Mes cartes, Decks)', () => {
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
    // Dans une extension, le nom de l'appli est le titre de la page : le sien est de niveau 2.
    const titre = await screen.findByRole('heading', { level: 2, name: 'Extension de test' });
    await vi.waitFor(() => {
      expect(document.querySelector('.bandeau__piste img')).not.toBeNull();
    });
    const extension = titre.closest('header');
    if (!extension) throw new Error('bandeau de l’extension absent');
    const attendu = skeleton(extension);
    reference.unmount();

    renderMosaic();
    // Sur un onglet, l'en-tête porte le titre de la page.
    const reunion = screen.getByRole('heading', { level: 1, name: 'Mes cartes' }).closest('header');
    if (!reunion) throw new Error('bandeau réuni absent');
    expect(skeleton(reunion)).toEqual(attendu);
    // Les mêmes éléments, donc les mêmes règles de mise en page.
    for (const classe of ['piste', 'voile', 'contenu', 'haut', 'bloc', 'surtitre', 'credit'])
      expect(reunion.querySelector(`.bandeau__${classe}`)).not.toBeNull();
    expect(reunion).toHaveClass(
      'bandeau',
      'bandeau--reunion',
      'bandeau--onglet',
      'bandeau--illustre',
    );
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
    expect(screen.getByRole('heading', { name: 'Mes cartes' })).toHaveAttribute(
      'id',
      'titre-collection',
    );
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

describe('en-tête commun des cinq onglets', () => {
  beforeEach(() => {
    localStorage.clear();
    setAppearance(DEFAULT_APPEARANCE);
  });
  afterEach(() => {
    setAppearance(DEFAULT_APPEARANCE);
  });

  const ATTENDUS: Record<TabId, { titre: string; id: string; court: boolean }> = {
    extensions: { titre: 'Extensions', id: 'titre-extensions', court: true },
    cartes: { titre: 'Mes cartes', id: 'titre-collection', court: false },
    decks: { titre: 'Decks', id: 'titre-decks', court: false },
    guides: { titre: 'Guides', id: 'titre-guides', court: true },
    reglages: { titre: 'Réglages', id: 'titre-reglages', court: true },
  };

  it.each(TAB_IDS)('donne à l’onglet « %s » la même pile : pastille, ligne, titre', (tab) => {
    const { titre, id, court } = ATTENDUS[tab];
    render(<TabHeader tab={tab} surtitle="La ligne de l’écran" />);
    // Le nom de l'onglet est le titre de la page.
    const h1 = screen.getByRole('heading', { level: 1, name: titre });
    expect(h1).toHaveAttribute('id', id);
    expect(h1).toHaveClass('bandeau__titre');
    const entete = h1.closest('header');
    expect(entete).toHaveClass('bandeau', 'bandeau--reunion', 'bandeau--onglet', 'bandeau--sombre');
    // Sans illustration : ni bande, ni crédit, ni classe « illustré » (aucun fond).
    expect(entete).not.toHaveClass('bandeau--illustre');
    expect(entete?.querySelector('.bandeau__piste')).toBeNull();
    expect(entete?.querySelector('.bandeau__credit')).toBeNull();
    // La place entière du bandeau pour Mes cartes et Decks, l'en-tête court pour les autres.
    expect(entete?.classList.contains('bandeau--court')).toBe(court);
    // La pastille porte un pictogramme dessiné ici (aucune image), devant la ligne de l'écran.
    const ligne = entete?.querySelector('.bandeau__surtitre');
    expect(ligne).toHaveTextContent('La ligne de l’écran');
    expect(ligne?.querySelector('.bandeau__symbole svg')).toHaveAttribute('aria-hidden', 'true');
    expect(entete?.querySelector('img')).toBeNull();
    // Le bloc de texte est le même partout : pastille et ligne, puis le titre.
    expect(
      [...(entete?.querySelector('.bandeau__bloc')?.children ?? [])].map((e) => e.className),
    ).toEqual(['bandeau__surtitre', 'bandeau__titre']);
  });

  it('a un pictogramme différent par onglet', () => {
    const traces = TAB_IDS.map((tab) => {
      const { unmount } = render(<TabHeader tab={tab} surtitle="x" />);
      const trace = document.querySelector('.bandeau__symbole svg')?.innerHTML;
      unmount();
      return trace;
    });
    expect(new Set(traces).size).toBe(TAB_IDS.length);
  });

  it('prend le ton clair avec le mode clair', () => {
    setAppearance({ mode: 'clair' });
    render(<TabHeader tab="guides" surtitle="Apprendre · 5 guides" />);
    expect(document.querySelector('.bandeau')).toHaveClass('bandeau--clair');
  });
});

describe('en-tête des onglets (feuille de style)', () => {
  const rules = rulesOf(onglets);
  const rule = (selector: string, media = '') => {
    const found = rules.find((r) => r.selector === selector && r.media === media);
    if (!found) throw new Error(`règle absente : ${selector} ${media}`);
    return found.body;
  };
  const rem = (body: string, name: string) =>
    Number(new RegExp(`${name}: ([\\d.]+)rem`).exec(body)?.[1]) * 16;

  it('a deux hauteurs, mention du téléphone comprise : 280 et 132 px, puis 352 et 184 px', () => {
    expect(rem(rule('.bandeau--onglet'), '--onglet-hauteur')).toBe(280);
    expect(rem(rule('.bandeau--onglet.bandeau--court'), '--onglet-hauteur')).toBe(132);
    const large = '@media (min-width: 48rem)';
    expect(rem(rule('.bandeau--onglet', large), '--onglet-hauteur')).toBe(352);
    expect(rem(rule('.bandeau--onglet.bandeau--court', large), '--onglet-hauteur')).toBe(184);
    // La petite ligne du téléphone (30 px) est déduite de l'en-tête : le tout fait la hauteur dite.
    expect(rule('.bandeau--onglet')).toContain(
      'min-height: calc(var(--onglet-hauteur) - var(--hauteur-mention, 0rem))',
    );
    expect(rem(rule('.layout--onglet', '@media (max-width: 63.99rem)'), '--hauteur-mention')).toBe(
      30,
    );
  });

  it('ne pose aucun fond sous un en-tête sans illustration, et garde le voile des autres', () => {
    expect(rule('.bandeau--onglet:not(.bandeau--illustre)')).toContain('background: none');
    expect(rule('.bandeau--onglet:not(.bandeau--illustre) .bandeau__voile')).toContain(
      'display: none',
    );
    // Aucune règle ne touche aux illustrations ni à leur voile : ni filtre, ni transparence.
    for (const r of rules) {
      // Seul le dégradé de la petite ligne du téléphone s'arrête en fondu, avant la loupe.
      const ligne = r.selector.endsWith('.layout__side::before');
      expect(r.body).not.toMatch(
        ligne ? /filter|opacity|object-fit/ : /filter|opacity|object-fit|mask/,
      );
      expect(r.selector).not.toMatch(/bandeau__(piste|image)/);
    }
  });

  it('colle la petite ligne en haut de l’écran du téléphone, sur le fond de la page', () => {
    const ligne = rule('.layout--onglet .layout__side', '@media (max-width: 63.99rem)');
    expect(ligne).toContain('position: sticky');
    expect(ligne).toContain('top: 0');
    expect(ligne).toContain('min-height: 1.875rem');
    // Un fond plein, celui de la page : rien ne se lit à travers quand l'écran défile dessous.
    expect(ligne).toContain('background: var(--fond-decor), var(--fond)');
    // Sur ordinateur, la mention est sous le menu de gauche ; celle du nom de l'appli est cachée.
    const large = '@media (min-width: 64rem)';
    expect(rule('.layout__fan', large)).toContain('display: block');
    expect(rule('.layout__mention', large)).toContain('display: none');
    expect(rule('.layout__fan')).toContain('display: none');
  });

  it('pose la petite ligne sur les illustrations tout en haut, et rend son fond dès que ça défile', () => {
    const media = '@media (max-width: 47.99rem)';
    const illustre = '.layout--onglet:has(.bandeau--onglet.bandeau--illustre)';
    // Le bandeau illustré garde ses 280 px : la ligne est dessus, ses boutons commencent dessous.
    expect(rule(`${illustre} .layout__side`, media)).toContain(
      'margin-bottom: calc(-1 * var(--hauteur-mention))',
    );
    expect(rule('.bandeau--onglet.bandeau--illustre', media)).toContain(
      'min-height: var(--onglet-hauteur)',
    );
    expect(rule('.bandeau--onglet.bandeau--illustre .bandeau__contenu', media)).toContain(
      'padding-top: calc(0.75rem + var(--hauteur-mention, 0rem))',
    );
    // Un dégradé posé par-dessus, de la couleur de la page ; seulement sans défilement.
    const voile = rule(`${illustre}:not([data-defile]) .layout__side::before`, media);
    expect(voile).toContain('linear-gradient(');
    expect(voile).toContain('pointer-events: none');
  });

  it('écrit le titre en grand, de 40 px sur téléphone à 54 px sur ordinateur, sans dépasser l’écran', () => {
    const titre = rule(
      '.bandeau--onglet .bandeau__titre, .layout__main .bandeau--onglet .bandeau__titre',
    );
    expect(titre).toContain('font-size: min(clamp(2.5rem, 7vw, 3.4rem), 12.5vw)');
    expect(titre).toContain('color: var(--or-titre)');
  });
});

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
