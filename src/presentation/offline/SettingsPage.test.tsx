import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfflineOverview } from '../../application/offline/get-offline-overview';
import { OFFLINE_IMAGE_FORMAT, type OfflineSet } from '../../domain/offline/offline-set';
import { makeSet } from '../../test/fixtures';
import { makeServices, renderRoute } from '../../test/render-app';
import { DEFAULT_APPEARANCE, setAppearance } from '../app/appearance';
import { FAN_CONTENT_NOTICE } from '../app/Layout';
import reglages from '../app/reglages.css?raw';
import styles from '../app/styles.css?raw';
import { createSetsStore } from '../sets/sets-store';
import { createOfflineStore } from './offline-store';
import type { SetStyle, SetStyleSheet } from '../../domain/sets/set-style';

const style = (
  id: string,
  label: string,
  tone: SetStyle['tone'],
  background: string,
): SetStyle => ({
  id,
  label,
  tone,
  gradient: [20, 30, 90],
  background,
  title: tone === 'clair' ? '#000000' : '#ffffff',
  accent: '#3f86d8',
});
const FICHES: Record<string, SetStyleSheet> = {
  tst: {
    set: 'tst',
    version: 1,
    representatives: [],
    styles: [
      style('menu', 'Menu de jeu', 'sombre', '#050a24'),
      style('clair', 'Logo blanc', 'clair', '#ffffff'),
    ],
  },
};

const gardee = (set: string, bytes: number): OfflineSet => ({
  set,
  downloadedAt: new Date(2026, 11, 11),
  imageCount: 600,
  bytes,
  imageFormat: OFFLINE_IMAGE_FORMAT,
});

function renderSettings(
  initial: OfflineSet[],
  extra: Partial<OfflineOverview> = {},
  path = '/reglages',
  /** Ce qu'un retrait attend avant d'aboutir (rien par défaut : il aboutit aussitôt). */
  retrait: Promise<void> = Promise.resolve(),
) {
  let sets = initial;
  const offlineStore = createOfflineStore({
    keepSetOffline: () => Promise.reject(new Error('inutile')),
    removeOfflineSet: async (code) => {
      await retrait;
      sets = sets.filter((s) => s.set !== code);
    },
    getOfflineOverview: () =>
      Promise.resolve({
        sets,
        totalBytes: sets.reduce((n, s) => n + s.bytes, 0),
        storage: null,
        persisted: false,
        ...extra,
      }),
  });
  const setsStore = createSetsStore(() =>
    Promise.resolve({
      sets: [makeSet({ code: 'tst', name: 'Terres de Test' })],
      fetchedAt: new Date(),
      source: 'cache',
    }),
  );
  return renderRoute(path, makeServices({ offlineStore, setsStore, setStyles: FICHES }));
}

const HORS_LIGNE = '/reglages?onglet=hors-ligne';
const AMBIANCE = '/reglages?onglet=ambiance';

/** L'onglet ouvert : celui que la rangée d'onglets dit sélectionné. */
const ongletOuvert = () => screen.getByRole('tab', { selected: true });

afterEach(() => {
  setAppearance(DEFAULT_APPEARANCE);
  vi.unstubAllGlobals();
  // jsdom n'a pas de défilement : un test qui en pose un le retire.
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('SettingsPage', () => {
  it("change le mode, l'ambiance et les animations de l'appli", async () => {
    const user = userEvent.setup();
    renderSettings([]);

    expect(await screen.findByRole('radio', { name: /^Sombre/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^Clair/ }));
    await user.click(screen.getByRole('radio', { name: /Réduites/ }));

    const root = document.documentElement;
    expect(screen.getByRole('radio', { name: /^Clair/ })).toBeChecked();
    expect(root.dataset.mode).toBe('clair');
    expect(root.dataset.motion).toBe('reduites');

    // L'ambiance a son onglet.
    await user.click(screen.getByRole('tab', { name: 'Ambiance' }));
    expect(screen.getByRole('radio', { name: /Celle de l’extension ouverte/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Classique partout/ }));
    expect(root.dataset.ambiance).toBe('classique');
    expect(screen.getByRole('radio', { name: /Classique partout/ })).toBeChecked();
    // Et retour à celle de l'extension ouverte.
    await user.click(screen.getByRole('radio', { name: /Celle de l’extension ouverte/ }));
    expect(screen.getByRole('radio', { name: /Celle de l’extension ouverte/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Classique partout/ })).not.toBeChecked();
  });

  it('choisit le style d’une extension pour toute l’appli, dans la fenêtre des aperçus', async () => {
    const user = userEvent.setup();
    renderSettings([], {}, AMBIANCE);
    const root = document.documentElement;

    // Aucun style encore choisi : cocher l'option ouvre la fenêtre.
    await user.click(await screen.findByRole('radio', { name: /Celle d’une extension, partout/ }));
    const fenetre = screen.getByRole('dialog', { name: 'L’ambiance d’une extension' });
    expect(within(fenetre).getAllByRole('button', { pressed: false })).toHaveLength(1);
    await user.click(
      within(fenetre).getByRole('button', { name: 'Terres de Test : Logo blanc, clair' }),
    );
    await user.click(
      within(fenetre).getByRole('button', { name: 'Appliquer Terres de Test partout' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Celle d’une extension, partout/ })).toBeChecked();
    expect(screen.getByText(/choisie : Terres de Test · Logo blanc \(clair\)/)).toBeVisible();
    expect(root.style.getPropertyValue('--fond')).toBe('#ffffff');
    // Le style est clair : le mode suit, grisé, et la phrase dit comment revenir au sombre.
    await user.click(screen.getByRole('tab', { name: 'Apparence' }));
    expect(screen.getByRole('radio', { name: /^Sombre/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /^Clair/ })).toBeChecked();
    expect(screen.getByRole('note')).toHaveTextContent(/revenir au sombre/);
    // La phrase mène à l'onglet où l'on change d'ambiance.
    await user.click(
      within(screen.getByRole('note')).getByRole('link', { name: 'une autre ambiance' }),
    );
    expect(ongletOuvert()).toHaveAccessibleName('Ambiance');

    // Changer pour le style sombre de la même extension ; Échap ferme sans changer.
    await user.click(screen.getByRole('button', { name: 'Changer' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Changer' }));
    await user.click(screen.getByRole('button', { name: 'Terres de Test : Menu de jeu, sombre' }));
    await user.click(screen.getByRole('button', { name: 'Appliquer Terres de Test partout' }));
    expect(root.style.getPropertyValue('--fond')).toBe('#050a24');
    expect(root.dataset.mode).toBe('sombre');

    // Classique partout : le style s'en va, le mode répond de nouveau.
    await user.click(screen.getByRole('radio', { name: /Classique partout/ }));
    expect(root.style.getPropertyValue('--fond')).toBe('');
    await user.click(screen.getByRole('tab', { name: 'Apparence' }));
    expect(screen.getByRole('radio', { name: /^Sombre/ })).toBeEnabled();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('liste les extensions gardées, leur place et le total', async () => {
    renderSettings([gardee('tst', 30_000_000), gardee('abc', 12_500_000)], {}, HORS_LIGNE);

    const liste = await screen.findByRole('list');
    const lien = within(liste).getByRole('link', { name: 'Terres de Test' });
    expect(lien).toHaveAttribute('href', '/extensions/tst');
    expect(within(liste).getByText('ABC')).toBeInTheDocument();
    expect(lien.closest('li')).toHaveTextContent(/600 images · 30 Mo · gardée le 11 décembre 2026/);
    expect(screen.getByText('Place occupée : 42,5 Mo')).toBeInTheDocument();
    // La liste n'est pas vide : pas d'état vide, et la phrase qui explique « Retirer ».
    expect(screen.queryByText(/Aucune extension gardée hors ligne/)).not.toBeInTheDocument();
    expect(screen.getByText(/Leurs cartes et leurs images restent consultables/)).toBeVisible();
    expect(
      screen.getByText(/Retirer libère la place ; tes cartes et tes decks restent/),
    ).toBeVisible();
  });

  it('signale une extension gardée avant les images WebP, qui reste retirable', async () => {
    const user = userEvent.setup();
    renderSettings([{ ...gardee('tst', 30_000_000), imageFormat: undefined }], {}, HORS_LIGNE);

    const lien = await screen.findByRole('link', { name: 'Terres de Test' });
    const ligne = lien.closest('li');
    expect(ligne).toHaveTextContent(
      'Images à retélécharger (ouvre l’extension) · gardée le 11 décembre 2026',
    );
    expect(ligne).not.toHaveTextContent(/600 images/);

    await user.click(screen.getByRole('button', { name: 'Retirer Terres de Test du hors ligne' }));
    expect(await screen.findByText(/Aucune extension gardée hors ligne/)).toBeInTheDocument();
  });

  it('retire une extension du hors ligne', async () => {
    const user = userEvent.setup();
    renderSettings([gardee('tst', 30_000_000)], {}, HORS_LIGNE);

    await user.click(
      await screen.findByRole('button', { name: 'Retirer Terres de Test du hors ligne' }),
    );

    // La liste est vide : l'état vide dit comment en garder une.
    expect(await screen.findByText(/Aucune extension gardée hors ligne/)).toBeInTheDocument();
    expect(screen.getByText(/Ouvre une extension et touche « Garder hors ligne »/)).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByText(/Place occupée/)).not.toBeInTheDocument();
    // Le bouton a disparu avec sa ligne : le focus revient au titre de la liste.
    expect(screen.getByRole('heading', { name: 'Extensions gardées hors ligne' })).toHaveFocus();
  });

  it('laisse le focus où il est quand on est passé à autre chose pendant le retrait', async () => {
    let finir: () => void = () => undefined;
    const retrait = new Promise<void>((resolve) => {
      finir = resolve;
    });
    const user = userEvent.setup();
    renderSettings([gardee('tst', 30_000_000)], {}, HORS_LIGNE, retrait);
    await user.click(
      await screen.findByRole('button', { name: 'Retirer Terres de Test du hors ligne' }),
    );

    // Le retrait dure : on revient à la rangée d'onglets avant qu'il n'aboutisse.
    const onglet = screen.getByRole('tab', { name: 'Hors ligne' });
    act(() => {
      onglet.focus();
    });
    finir();
    expect(await screen.findByText(/Aucune extension gardée hors ligne/)).toBeInTheDocument();
    expect(onglet).toHaveFocus();
  });

  it('montre le plafond du navigateur et la note pour iPhone', async () => {
    renderSettings(
      [],
      { storage: { usage: 45_000_000, quota: 2_000_000_000 }, persisted: true },
      HORS_LIGNE,
    );

    expect(await screen.findByText('Données utilisées : 45 Mo')).toBeInTheDocument();
    expect(screen.getByText('plafond 2 Go')).toBeInTheDocument();
    expect(screen.getByText(/Plafond accordé à l’appli par le navigateur/)).toBeInTheDocument();
    // La barre dit la même chose aux lecteurs d'écran.
    const barre = screen.getByRole('meter', { name: 'Part du plafond utilisée' });
    expect(barre).toHaveAttribute('aria-valuenow', '2');
    expect(barre).toHaveAttribute('aria-valuetext', '45 Mo sur 2 Go');
    expect(screen.getByText(/s’est engagé à ne pas effacer/)).toBeInTheDocument();
    expect(screen.getByText(/Sur iPhone et iPad/)).toBeInTheDocument();
  });

  it('prévient quand le navigateur ne donne pas la place disponible', async () => {
    renderSettings([], {}, HORS_LIGNE);

    expect(await screen.findByText(/n’indique pas la place disponible/)).toBeInTheDocument();
    expect(screen.getByText(/peut effacer ces données/)).toBeInTheDocument();
    expect(screen.queryByRole('meter')).not.toBeInTheDocument();
  });

  it('est accessible depuis le menu', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    await user.click(screen.getByRole('link', { name: 'Réglages' }));

    expect(await screen.findByRole('heading', { name: 'Réglages' })).toBeInTheDocument();
  });
});

describe('Réglages : les onglets', () => {
  it('range les réglages en quatre onglets, « Apparence » ouvert par défaut', async () => {
    renderSettings([]);

    const rangee = await screen.findByRole('tablist', { name: 'Rubriques des réglages' });
    const onglets = within(rangee).getAllByRole('tab');
    expect(onglets.map((o) => o.textContent)).toEqual([
      'Apparence',
      'Ambiance',
      'Cartes représentatives',
      'Hors ligne',
    ]);
    expect(onglets.map((o) => o.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    // Un seul arrêt de tabulation dans la rangée : l'onglet ouvert.
    expect(onglets.map((o) => o.tabIndex)).toEqual([0, -1, -1, -1]);

    // Le panneau porte le nom de son onglet, et l'onglet le désigne.
    const panneau = screen.getByRole('tabpanel', { name: 'Apparence' });
    expect(onglets[0]).toHaveAttribute('aria-controls', panneau.id);
    // Les autres panneaux ne sont pas dans la page : leurs onglets n'en désignent aucun.
    for (const onglet of onglets.slice(1)) expect(onglet).not.toHaveAttribute('aria-controls');
    // Au clavier, Tab mène de l'onglet à son panneau.
    expect(panneau).toHaveAttribute('tabindex', '0');
    expect(within(panneau).getByRole('group', { name: 'Mode' })).toBeInTheDocument();
    expect(within(panneau).getByRole('group', { name: 'Animations' })).toBeInTheDocument();
    // Le reste est dans les autres onglets.
    expect(screen.queryByRole('group', { name: 'Ambiance' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Extensions gardées hors ligne/)).not.toBeInTheDocument();

    // L'en-tête commun des onglets : le titre de la page, seul titre de niveau 1.
    const titre = screen.getByRole('heading', { level: 1, name: 'Réglages' });
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([titre]);
    expect(titre.closest('header')).toHaveClass('bandeau--onglet', 'bandeau--court');
    expect(document.querySelector('.bandeau__surtitre')).toHaveTextContent('Sur cet appareil');
    // La mention de contenu de fan reste : au pied de la page, et sur la petite ligne du haut.
    expect(screen.getByText(FAN_CONTENT_NOTICE)).toBeInTheDocument();
    expect(document.querySelector('.layout__nom')).toHaveTextContent(
      'Compagnon Cards · contenu de fan non officiel',
    );
  });

  it('choisit d’afficher les extensions en tuiles ou en bandeaux, gardé sur l’appareil', async () => {
    renderSettings([]);
    const groupe = await screen.findByRole('group', { name: 'Afficher les extensions' });
    const tuiles = within(groupe).getByRole('radio', { name: /Tuiles/ });
    const bandeaux = within(groupe).getByRole('radio', { name: /Bandeaux/ });
    expect(tuiles).toBeChecked();
    await userEvent.setup().click(bandeaux);
    expect(bandeaux).toBeChecked();
    expect(JSON.parse(localStorage.getItem('compagnon-cards.apparence') ?? '{}')).toMatchObject({
      setsDisplay: 'bandeaux',
    });
    act(() => {
      setAppearance({ setsDisplay: 'tuiles' });
    });
  });

  it('n’a plus de lien « ← Extensions » : le menu y mène déjà', async () => {
    renderSettings([]);
    await screen.findByRole('tablist');
    expect(screen.queryByRole('link', { name: /← Extensions/ })).toBeNull();
    expect(document.querySelector('.reglages__retour')).toBeNull();
    const menu = within(screen.getByRole('navigation', { name: 'Menu principal' }));
    expect(menu.getByRole('link', { name: 'Extensions' })).toHaveAttribute('href', '/');
  });

  it('ouvre l’onglet que dit l’adresse', async () => {
    renderSettings([], {}, AMBIANCE);
    expect(await screen.findByRole('tabpanel', { name: 'Ambiance' })).toBeInTheDocument();
    expect(ongletOuvert()).toHaveAccessibleName('Ambiance');
    expect(screen.getByRole('group', { name: 'Ambiance' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Mode' })).not.toBeInTheDocument();
  });

  it.each([
    ['cartes', 'Cartes représentatives'],
    ['hors-ligne', 'Hors ligne'],
  ])('ouvre l’onglet « %s » depuis l’adresse', async (valeur, nom) => {
    renderSettings([], {}, `/reglages?onglet=${valeur}`);
    expect(await screen.findByRole('tabpanel', { name: nom })).toBeInTheDocument();
    expect(ongletOuvert()).toHaveAccessibleName(nom);
  });

  it('ouvre « Apparence » quand l’adresse dit un onglet inconnu', async () => {
    renderSettings([], {}, '/reglages?onglet=inconnu');
    expect(await screen.findByRole('tabpanel', { name: 'Apparence' })).toBeInTheDocument();
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
  });

  it('garde l’onglet ouvert dans l’adresse : le retour arrière revient au précédent', async () => {
    const user = userEvent.setup();
    const { router } = renderSettings([]);
    await screen.findByRole('tablist');

    await user.click(screen.getByRole('tab', { name: 'Hors ligne' }));
    expect(router.state.location.pathname).toBe('/reglages');
    expect(router.state.location.search).toBe('?onglet=hors-ligne');
    expect(screen.getByRole('tabpanel', { name: 'Hors ligne' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Ambiance' }));
    expect(router.state.location.search).toBe('?onglet=ambiance');

    // Retour arrière : l'onglet d'avant, puis le premier (sans paramètre dans l'adresse).
    await act(() => router.navigate(-1));
    expect(ongletOuvert()).toHaveAccessibleName('Hors ligne');
    await act(() => router.navigate(-1));
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
    expect(router.state.location.search).toBe('');
  });

  it('ne remplit pas l’historique en touchant l’onglet déjà ouvert', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/');
    await user.click(screen.getByRole('link', { name: 'Réglages' }));
    await user.click(await screen.findByRole('tab', { name: 'Apparence' }));

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/');
  });

  it('passe d’un onglet à l’autre au clavier : flèches, Début et Fin', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/');
    await user.click(screen.getByRole('link', { name: 'Réglages' }));
    const apparence = await screen.findByRole('tab', { name: 'Apparence' });
    act(() => {
      apparence.focus();
    });

    // Flèche droite : l'onglet suivant s'ouvre et prend le focus.
    await user.keyboard('{ArrowRight}');
    expect(ongletOuvert()).toHaveAccessibleName('Ambiance');
    expect(ongletOuvert()).toHaveFocus();
    expect(router.state.location.search).toBe('?onglet=ambiance');
    expect(screen.getByRole('tabpanel', { name: 'Ambiance' })).toBeInTheDocument();

    await user.keyboard('{End}');
    expect(ongletOuvert()).toHaveAccessibleName('Hors ligne');
    expect(ongletOuvert()).toHaveFocus();
    // Après le dernier, la flèche droite revient au premier ; la gauche fait l'inverse.
    await user.keyboard('{ArrowRight}');
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
    expect(ongletOuvert()).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(ongletOuvert()).toHaveAccessibleName('Hors ligne');
    await user.keyboard('{ArrowLeft}');
    expect(ongletOuvert()).toHaveAccessibleName('Cartes représentatives');
    expect(ongletOuvert()).toHaveFocus();
    await user.keyboard('{Home}');
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
    expect(ongletOuvert()).toHaveFocus();

    // Au clavier, un onglet remplace l'autre dans l'historique : un seul retour quitte l'écran.
    await user.keyboard('{ArrowRight}');
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/');
  });

  it('laisse les autres touches tranquilles', async () => {
    const user = userEvent.setup();
    const { router } = renderSettings([]);
    const apparence = await screen.findByRole('tab', { name: 'Apparence' });
    act(() => {
      apparence.focus();
    });
    await user.keyboard('{ArrowDown}a');
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');

    // Début sur le premier onglet, Fin sur le dernier : aucune navigation.
    const avant = router.state.location.key;
    await user.keyboard('{Home}');
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
    expect(router.state.location.key).toBe(avant);
    await user.keyboard('{End}');
    const dernier = router.state.location.key;
    await user.keyboard('{End}');
    expect(ongletOuvert()).toHaveAccessibleName('Hors ligne');
    expect(router.state.location.key).toBe(dernier);
  });

  it('mène d’un onglet à l’autre par les liens du texte', async () => {
    const user = userEvent.setup();
    renderSettings([]);

    const versAmbiance = await screen.findByRole('link', { name: 'Ambiance' });
    expect(versAmbiance).toHaveAttribute('href', '/reglages?onglet=ambiance');
    await user.click(versAmbiance);
    expect(ongletOuvert()).toHaveAccessibleName('Ambiance');
    // Le lien a disparu avec son onglet : le focus passe à l'onglet ouvert.
    expect(ongletOuvert()).toHaveFocus();

    const versApparence = screen.getByRole('link', { name: 'Apparence' });
    expect(versApparence).toHaveAttribute('href', '/reglages');
    await user.click(versApparence);
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
    expect(ongletOuvert()).toHaveFocus();
  });

  it('laisse le navigateur ouvrir un lien du texte ailleurs (Ctrl, Cmd, Maj, Alt)', async () => {
    const user = userEvent.setup();
    const { router } = renderSettings([]);
    const versAmbiance = await screen.findByRole('link', { name: 'Ambiance' });
    const avant = router.state.location.key;

    // Ctrl + clic : un nouvel onglet du navigateur ; ici, rien ne bouge.
    for (const touche of ['Control', 'Meta', 'Shift', 'Alt']) {
      await user.keyboard(`{${touche}>}`);
      await user.click(versAmbiance);
      await user.keyboard(`{/${touche}}`);
      expect(ongletOuvert()).toHaveAccessibleName('Apparence');
      expect(router.state.location.key).toBe(avant);
    }
  });

  it('montre les quatre rubriques d’un coup, dans les onglets des autres écrans', async () => {
    const amenes: (string | null)[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      amenes.push(this.textContent);
    };
    const user = userEvent.setup();
    renderSettings([], {}, HORS_LIGNE);
    await screen.findByRole('tabpanel', { name: 'Hors ligne' });
    const rangee = screen.getByRole('tablist');
    // La même rangée que « Par extension / Toutes mes cartes » : mêmes règles, même forme.
    expect(rangee).toHaveClass('extension-onglets', 'reglages__onglets');
    for (const onglet of within(rangee).getAllByRole('tab')) {
      expect(onglet.tagName).toBe('BUTTON');
      expect(onglet.parentElement).toBe(rangee);
    }
    // Plus de rangée qui défile de côté : ni fondu sur ses bords, ni onglet à amener dans la vue.
    expect(rangee.className).not.toMatch(/--debut|--fin/);
    expect(rangee.parentElement).toHaveClass('reglages');
    await user.click(screen.getByRole('tab', { name: 'Ambiance' }));
    expect(amenes).toEqual([]);
  });
});

describe('Réglages : la feuille de style des onglets', () => {
  /** Les déclarations de la première règle qui porte exactement ce sélecteur. */
  const regle = (selecteur: string): string => {
    const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const trouvee = new RegExp(`(^|\\n)${echappe}\\s*\\{([^}]*)\\}`).exec(reglages);
    if (!trouvee?.[2]) throw new Error(`pas de règle pour ${selecteur}`);
    return trouvee[2];
  };

  /** Les règles « à partir de 768 px » de la feuille, bout à bout. */
  const moyen = [...reglages.matchAll(/@media \(min-width: 48rem\) \{((?:[^{}]|\{[^{}]*\})*)\}/g)]
    .map((m) => m[1] ?? '')
    .join('\n');

  it('range les rubriques sur deux rangées de deux sur téléphone, sans rien cacher', () => {
    const rangee = regle('.reglages__onglets');
    expect(rangee).toMatch(/display:\s*grid/);
    expect(rangee).toMatch(/grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    // Plus rien ne défile de côté ni ne s'efface sous un fondu.
    expect(reglages).not.toMatch(/overflow-x:\s*auto/);
    expect(reglages).not.toContain('reglages__liste-onglets');
    expect(reglages).not.toMatch(/reglages__onglets--(debut|fin)/);
    // Un libellé trop long pour sa moitié d'écran passe à la ligne, sans déborder.
    const onglet = regle('.extension-onglets .reglages__onglet');
    expect(onglet).toMatch(/min-width:\s*0/);
    expect(onglet).toMatch(/overflow-wrap:\s*anywhere/);
    expect(onglet).not.toMatch(/white-space/);
  });

  it('les met sur une seule rangée à partir de 768 px', () => {
    expect(moyen).toMatch(/\.reglages__onglets\s*\{[^}]*display:\s*flex/);
    expect(moyen).toMatch(/\.extension-onglets \.reglages__onglet\s*\{[^}]*white-space:\s*nowrap/);
  });

  it('laisse leur forme aux onglets communs : 44 px de haut, l’ouvert à la couleur d’accent', () => {
    // Ni hauteur, ni fond, ni bordure, ni arrondi propres aux Réglages.
    for (const corps of [
      regle('.reglages__onglets'),
      regle('.extension-onglets .reglages__onglet'),
    ]) {
      expect(corps).not.toMatch(/(^|\s)(min-)?height:|background|border|color/);
    }
    // La règle commune (styles.css) : 44 px, et l'onglet ouvert d'une rangée d'onglets ARIA.
    expect(styles).toMatch(/\.extension-onglets :is\(a, button\) \{[^}]*min-height: 2\.75rem/);
    expect(styles).toMatch(
      /\.extension-onglets button\[aria-selected='true'\] \{\s*color: var\(--sur-accent\);\s*background: var\(--accent\)/,
    );
    // Les formes d'une fiche d'extension (pilule, cadre…) valent aussi pour la rubrique ouverte.
    expect(styles.match(/\[aria-pressed='true'\], \[aria-selected='true'\]/g)).toHaveLength(3);
  });

  it('ne recadre jamais les petites cartes trouvées', () => {
    const image = regle('.mots__carte img');
    expect(image).toMatch(/height:\s*auto/);
    // Ses proportions à elle (« auto ») : 146 / 204 ne fait que réserver sa place.
    expect(image).toMatch(/aspect-ratio:\s*auto 146 \/ 204/);
    expect(reglages).not.toMatch(/object-fit:\s*cover/);
    // Ni filtre ni déformation sur une image de carte.
    expect(reglages).not.toMatch(/filter:/);
  });
});

describe('Réglages : onglet « Ambiance »', () => {
  /** Les petits écrans d'aperçu d'un choix (la liste des extensions, puis une extension). */
  const apercusDe = (nom: RegExp) => {
    const carte = screen.getByRole('radio', { name: nom }).closest('.ambiance__carte');
    return [...(carte?.querySelectorAll<HTMLElement>('.ambiance__apercu .mini') ?? [])];
  };

  it('propose trois choix en cartes, chacun avec son aperçu dessiné', async () => {
    const { container } = renderSettings([], {}, AMBIANCE);
    const groupe = await screen.findByRole('group', { name: 'Ambiance' });

    expect(
      within(groupe).getByText(
        'Les couleurs, la police des titres et la forme des boutons. Les illustrations des cartes ne changent jamais.',
      ),
    ).toBeVisible();
    const choix = within(groupe).getAllByRole('radio');
    expect(
      choix.map((c) => c.closest('.ambiance__carte')?.querySelector('strong')?.textContent),
    ).toEqual([
      'Celle de l’extension ouverte',
      'Classique partout',
      'Celle d’une extension, partout',
    ]);
    expect(
      within(groupe).getByText(
        'Dans une extension, ses couleurs, sa police et ses formes ; ailleurs, la classique.',
      ),
    ).toBeVisible();
    expect(
      within(groupe).getByText('Nuit arcane en sombre, Parchemin en clair, sur tous les écrans.'),
    ).toBeVisible();
    expect(
      within(groupe).getByText('Le style d’une extension que tu choisis, sur tous les écrans.'),
    ).toBeVisible();

    // Un aperçu par choix : deux petits écrans, décoratifs (les lecteurs d'écran les ignorent).
    const apercus = groupe.querySelectorAll('.ambiance__apercu');
    expect(apercus).toHaveLength(3);
    for (const apercu of apercus) {
      expect(apercu).toHaveAttribute('aria-hidden', 'true');
      expect(apercu.querySelectorAll('.mini')).toHaveLength(2);
    }
    // Dessinés en CSS : aucune illustration de carte, donc aucun crédit à afficher.
    expect(container.querySelectorAll('.reglages__panneau img')).toHaveLength(0);
  });

  it('dessine chaque aperçu dans les couleurs qu’aurait l’écran', async () => {
    renderSettings([], {}, AMBIANCE);
    await screen.findByRole('group', { name: 'Ambiance' });

    // Celle de l'extension ouverte : la liste reste classique, l'extension prend son style.
    const [liste, extension] = apercusDe(/Celle de l’extension ouverte/);
    expect(liste).toHaveClass('mini--classique');
    expect(extension).toHaveClass('mini--fiche', 'mini--sombre');
    expect(extension?.style.getPropertyValue('--mini-fond')).toBe('#050a24');
    expect(extension?.style.getPropertyValue('--mini-accent')).toBe('#3f86d8');
    expect(extension).toHaveTextContent('Terres de Test');
    // Classique partout : les deux écrans restent classiques.
    for (const ecran of apercusDe(/Classique partout/)) {
      expect(ecran).toHaveClass('mini--classique');
      expect(ecran.style.getPropertyValue('--mini-fond')).toBe('');
    }
    // Celle d'une extension, partout : les deux écrans prennent le même style.
    for (const ecran of apercusDe(/Celle d’une extension, partout/)) {
      expect(ecran).toHaveClass('mini--fiche');
    }
  });

  it('montre dans l’aperçu « partout » le style qu’on a choisi', async () => {
    setAppearance({ ambiance: 'fiche', fiche: 'tst/clair' });
    renderSettings([], {}, AMBIANCE);
    await screen.findByText(/choisie : Terres de Test · Logo blanc \(clair\)/);

    for (const ecran of apercusDe(/Celle d’une extension, partout/)) {
      expect(ecran).toHaveClass('mini--fiche', 'mini--clair');
      expect(ecran.style.getPropertyValue('--mini-fond')).toBe('#ffffff');
    }
  });

  it('rappelle le dernier style choisi quand une autre ambiance est en service', async () => {
    const user = userEvent.setup();
    setAppearance({ ambiance: 'classique', fiche: 'tst/clair' });
    renderSettings([], {}, AMBIANCE);

    expect(await screen.findByText('la dernière fois : Terres de Test · Logo blanc')).toBeVisible();
    for (const ecran of apercusDe(/Celle d’une extension, partout/)) {
      expect(ecran.style.getPropertyValue('--mini-fond')).toBe('#ffffff');
    }
    // Cocher le choix remet ce style, sans rouvrir la fenêtre.
    await user.click(screen.getByRole('radio', { name: /Celle d’une extension, partout/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/choisie : Terres de Test · Logo blanc \(clair\)/)).toBeVisible();
    expect(document.documentElement.style.getPropertyValue('--fond')).toBe('#ffffff');
  });

  it('donne une extension en exemple tant qu’aucun style n’est choisi', async () => {
    renderSettings([], {}, AMBIANCE);
    expect(await screen.findByText('par exemple : Terres de Test')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Choisir' })).toBeEnabled();
  });

  it('ouvre la fenêtre des styles avec « Choisir »', async () => {
    const user = userEvent.setup();
    renderSettings([], {}, AMBIANCE);

    await user.click(await screen.findByRole('button', { name: 'Choisir' }));
    expect(screen.getByRole('dialog', { name: 'L’ambiance d’une extension' })).toBeVisible();
    // Fermée sans rien appliquer : l'ambiance ne change pas.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('radio', { name: /Celle de l’extension ouverte/ })).toBeChecked();
  });

  it('grise le choix « partout » quand aucune extension n’a de style', async () => {
    renderRoute(AMBIANCE, makeServices());
    const partout = await screen.findByRole('radio', { name: /Celle d’une extension, partout/ });

    expect(partout).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Choisir' })).toBeDisabled();
    expect(screen.getByText('aucun style d’extension pour le moment')).toBeVisible();
    // Sans fiche, une extension ouverte garde la charte classique : ses aperçus le montrent.
    for (const nom of [/Celle de l’extension ouverte/, /Celle d’une extension, partout/]) {
      for (const ecran of apercusDe(nom)) expect(ecran).toHaveClass('mini--classique');
    }
    expect(screen.getAllByText('Dans une extension')).toHaveLength(3);
  });

  it('renvoie vers l’onglet Apparence pour le fond sombre ou clair', async () => {
    const user = userEvent.setup();
    renderSettings([], {}, AMBIANCE);

    expect(
      await screen.findByText(/Le fond \(sombre ou clair\) se règle dans l’onglet/),
    ).toHaveTextContent(
      'Le fond (sombre ou clair) se règle dans l’onglet Apparence ; chaque ambiance a sa version claire.',
    );
    await user.click(screen.getByRole('link', { name: 'Apparence' }));
    expect(ongletOuvert()).toHaveAccessibleName('Apparence');
  });
});
