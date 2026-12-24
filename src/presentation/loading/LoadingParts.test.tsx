import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetCardsProgress } from '../../application/cards/load-set-cards';
import { fakeProgress, fakeStage } from '../../test/manual-catalog';
import { DidYouKnow } from './DidYouKnow';
import { DID_YOU_KNOW, tipAt, tipOrder, withNoBreakSpaces } from './did-you-know';
import { ANNOUNCE_DELAY_MS } from './LiveStatus';
import { FineBar } from './LoadingBar';
import { TIP_PERIOD_MS } from './loading-display';
import { finishedView, progressView } from './loading-progress';
import { LoadingWindow } from './LoadingWindow';
import { useElapsed } from './use-loading-display';

/*
 * Les morceaux de la barre de chargement, pris un par un : « Le savais-tu ? », la barre fine et
 * la fenêtre. Les avancements sont fictifs, l'horloge est simulée.
 */

const ETAPE_1: SetCardsProgress = { state: 'running', ...fakeProgress(fakeStage(175, 409, 1, 3)) };
const vue = progressView(ETAPE_1);
const NOM = 'Chargement des cartes de Terres de Test';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const attendre = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('DidYouKnow', () => {
  const ordre = tipOrder('graine');
  const phrase = () => screen.getByRole('complementary').querySelector('.savais-tu__phrase');

  it('montre une phrase de la liste, et en change toutes les 7 secondes', () => {
    render(<DidYouKnow seed="graine" />);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 0));
    expect(DID_YOU_KNOW).toContain(tipAt(ordre, 0));
    attendre(TIP_PERIOD_MS - 1);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 0));
    attendre(1);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 1));
    attendre(TIP_PERIOD_MS);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 2));
  });

  it('« Suivante » passe tout de suite à une autre, qui a ses 7 secondes à elle', () => {
    render(<DidYouKnow seed="graine" />);
    attendre(5000);
    fireEvent.click(screen.getByRole('button', { name: 'Phrase suivante' }));
    expect(phrase()).toHaveTextContent(tipAt(ordre, 1));
    attendre(TIP_PERIOD_MS - 1);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 1));
    attendre(1);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 2));
  });

  it('s’arrête tant qu’on la survole ou qu’on y a le focus', () => {
    render(<DidYouKnow seed="graine" />);
    const bloc = screen.getByRole('complementary', { name: 'Le savais-tu ?' });
    fireEvent.pointerEnter(bloc);
    attendre(TIP_PERIOD_MS * 3);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 0));
    fireEvent.pointerLeave(bloc);
    attendre(TIP_PERIOD_MS);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 1));

    fireEvent.focus(screen.getByRole('button', { name: 'Phrase suivante' }));
    attendre(TIP_PERIOD_MS * 3);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 1));
    fireEvent.blur(screen.getByRole('button', { name: 'Phrase suivante' }));
    attendre(TIP_PERIOD_MS);
    expect(phrase()).toHaveTextContent(tipAt(ordre, 2));
  });

  it('n’annonce pas chaque phrase aux lecteurs d’écran', () => {
    render(<DidYouKnow seed="graine" />);
    const bloc = screen.getByRole('complementary');
    expect(bloc.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull();
  });

  it('sans graine, tire un ordre et montre une phrase de la liste', () => {
    render(<DidYouKnow />);
    expect(DID_YOU_KNOW.map(withNoBreakSpaces)).toContain(phrase()?.textContent);
  });

  it('montre les phrases avec leurs espaces insécables', () => {
    render(<DidYouKnow seed="graine" />);
    for (let rang = 0; rang < DID_YOU_KNOW.length; rang += 1) {
      expect(phrase()?.textContent).toBe(withNoBreakSpaces(tipAt(ordre, rang)));
      fireEvent.click(screen.getByRole('button', { name: 'Phrase suivante' }));
    }
  });
});

describe('FineBar', () => {
  it('avant 0,4 s : le texte seul, la place de la barre déjà là', () => {
    const { container } = render(
      <FineBar
        bar="text"
        view={progressView(undefined)}
        label={NOM}
        masked={false}
        hasCards={false}
      />,
    );
    expect(screen.getByText('Chargement des cartes…')).toBeVisible();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(container.querySelector('.chargement-fin__barre')).not.toBeNull();
  });

  it('en cours : une barre de progression nommée, avec ses valeurs et son texte', () => {
    render(<FineBar bar="running" view={vue} label={NOM} masked={false} hasCards />);
    const barre = screen.getByRole('progressbar', { name: NOM });
    expect(barre).toHaveAttribute('aria-valuemin', '0');
    expect(barre).toHaveAttribute('aria-valuemax', '100');
    expect(barre).toHaveAttribute('aria-valuenow', '21');
    expect(barre).toHaveAttribute(
      'aria-valuetext',
      'Étape 1 sur 2, cartes en anglais : 175 reçues sur 409',
    );
    expect(screen.getByText('Étape 1/2')).toBeVisible();
    expect(screen.getByText('175')).toBeVisible();
  });

  it('sans nombre connu : une barre sans valeur (indéterminée)', () => {
    render(
      <FineBar
        bar="running"
        view={progressView(undefined)}
        label={NOM}
        masked={false}
        hasCards={false}
      />,
    );
    const barre = screen.getByRole('progressbar');
    expect(barre).not.toHaveAttribute('aria-valuenow');
    expect(barre).toHaveAttribute('aria-valuetext', 'Chargement des cartes');
  });

  it('une seule annonce par moment de l’attente, jamais les nombres', () => {
    const annonce = () => screen.getByRole('status');
    const { rerender } = render(
      <FineBar bar="running" view={vue} label={NOM} masked={false} hasCards={false} />,
    );
    // La zone d'annonce est posée vide, puis remplie : créée avec son texte, elle ne serait
    // pas toujours lue.
    expect(annonce()).toBeEmptyDOMElement();
    attendre(ANNOUNCE_DELAY_MS);
    expect(annonce()).toHaveTextContent('Chargement des cartes en cours.');
    rerender(<FineBar bar="running" view={vue} label={NOM} masked={false} hasCards />);
    expect(annonce()).toHaveTextContent('Premières cartes affichées. Le chargement continue.');
    // Une page de plus : l'annonce ne change pas.
    const suite = progressView({ state: 'running', ...fakeProgress(fakeStage(350, 409, 2, 3)) });
    rerender(<FineBar bar="running" view={suite} label={NOM} masked={false} hasCards />);
    expect(annonce()).toHaveTextContent('Premières cartes affichées. Le chargement continue.');
    expect(annonce()).not.toHaveTextContent('350');
    rerender(
      <FineBar bar="done" view={finishedView(ETAPE_1)} label={NOM} masked={false} hasCards />,
    );
    expect(annonce()).toHaveTextContent('Chargement terminé.');
    expect(screen.getByText('✓ Toutes les cartes sont là')).toBeVisible();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('effacée, ou cachée par la fenêtre : la place reste, vide', () => {
    const { container, rerender } = render(
      <FineBar bar="gone" view={finishedView(ETAPE_1)} label={NOM} masked={false} hasCards />,
    );
    const vide = () => {
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(container.querySelector('.chargement-fin__ligne')).toHaveAttribute(
        'aria-hidden',
        'true',
      );
      expect(container.querySelector('.chargement-fin__barre')).not.toBeNull();
      expect(screen.queryByText(/cartes reçues|Toutes les cartes/)).toBeNull();
    };
    vide();
    rerender(<FineBar bar="running" view={vue} label={NOM} masked hasCards={false} />);
    vide();
  });

  it('la place de la ligne la plus longue est gardée du début à la fin, sans rien dire ni montrer', () => {
    const gabarits = (container: HTMLElement) => [
      ...container.querySelectorAll<HTMLElement>('.chargement-fin__gabarit'),
    ];
    const mots = (gabarit: HTMLElement) =>
      [...gabarit.querySelectorAll<HTMLElement>('[data-mots]')].map((m) => m.dataset.mots).join('');
    const { container, rerender } = render(
      <FineBar
        bar="text"
        view={progressView(undefined)}
        label={NOM}
        masked={false}
        hasCards={false}
      />,
    );
    // Aucun nombre connu : trois chiffres.
    expect(gabarits(container).map(mots)).toEqual([
      'Étape 2/2En français : 888 cartes reçues sur 888',
      'Chargement arrêté : 888 cartes reçues sur 888',
    ]);
    for (const etat of [
      <FineBar key="1" bar="running" view={vue} label={NOM} masked={false} hasCards most={1203} />,
      <FineBar key="2" bar="running" view={vue} label={NOM} masked hasCards most={1203} />,
      <FineBar
        key="3"
        bar="gone"
        view={finishedView(ETAPE_1)}
        label={NOM}
        masked={false}
        hasCards
        most={1203}
      />,
    ]) {
      rerender(etat);
      expect(gabarits(container).map(mots)).toEqual([
        'Étape 2/2En français : 8888 cartes reçues sur 8888',
        'Chargement arrêté : 8888 cartes reçues sur 8888',
      ]);
      for (const gabarit of gabarits(container)) {
        // Hors de portée : caché aux lecteurs d'écran, et sans texte dans la page.
        expect(gabarit).toHaveAttribute('aria-hidden', 'true');
        expect(gabarit).toHaveTextContent('');
        // Dans le même bloc que la vraie ligne : c'est lui qui en fixe la hauteur.
        expect(gabarit.parentElement).toBe(
          container.querySelector('.chargement-fin__ligne')?.parentElement,
        );
      }
    }
    expect(screen.queryByText(/Étape 2\/2/)).toBeNull();
  });

  it('arrêtée : la barre figée, sans annonce (le message d’arrêt s’annonce lui-même)', () => {
    const arrete = progressView({ ...ETAPE_1, state: 'stopped' });
    const { container } = render(
      <FineBar bar="stopped" view={arrete} label={NOM} masked={false} hasCards />,
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(container.querySelector('.chargement__piste--stopped')).not.toBeNull();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Chargement arrêté : 175 cartes reçues sur 409',
    );
  });
});

describe('LoadingWindow', () => {
  const fenetre = (closable: boolean, onClose = vi.fn()) => {
    const rendu = render(
      <>
        <nav className="extension-onglets">
          <a href="#galerie" aria-current="page">
            Galerie
          </a>
          <a href="#decks">Decks</a>
        </nav>
        <button type="button">Dehors</button>
        <LoadingWindow
          title="Chargement de Terres de Test"
          label={NOM}
          view={vue}
          closable={closable}
          onClose={onClose}
          seed="graine"
        />
      </>,
    );
    return { ...rendu, onClose };
  };

  it('une fenêtre nommée, non modale, avec la barre, les petites cartes et « Le savais-tu ? »', () => {
    const { container } = fenetre(false);
    const boite = screen.getByRole('dialog', { name: 'Chargement de Terres de Test' });
    expect(boite).toHaveAttribute('aria-modal', 'false');
    expect(within(boite).getByRole('progressbar', { name: NOM })).toBeVisible();
    expect(within(boite).getByRole('complementary', { name: 'Le savais-tu ?' })).toBeVisible();
    expect(within(boite).getByText('Étape 1/2')).toBeVisible();
    // Une petite carte par page : une reçue, deux attendues. Des dessins, pas des images.
    expect(container.querySelectorAll('.petite-carte')).toHaveLength(3);
    expect(container.querySelectorAll('.petite-carte--recue')).toHaveLength(1);
    expect(container.querySelector('.chargement__cartes')).toHaveAttribute('aria-hidden', 'true');
    expect(boite.querySelector('img')).toBeNull();
  });

  it('écran vide : ni croix, ni Échap, ni clic en dehors ne la ferment ; elle dit qu’on peut partir', () => {
    const { onClose } = fenetre(false);
    expect(screen.queryByRole('button', { name: 'Fermer' })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Dehors' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Tu peux aller ailleurs : le chargement continue.')).toBeVisible();
  });

  it('des cartes sont là : la croix, Échap et un clic en dehors la ferment', () => {
    const { onClose } = fenetre(true);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Dehors' }));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Tu peux fermer : la suite arrive toute seule.')).toBeVisible();
  });

  it('un clic dans la fenêtre ne la ferme pas, et Échap déjà traité ailleurs non plus', () => {
    const { onClose } = fenetre(true);
    fireEvent.click(screen.getByRole('button', { name: 'Phrase suivante' }));
    fireEvent.click(screen.getByRole('dialog'));
    const dejaTraite = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    dejaTraite.preventDefault();
    document.dispatchEvent(dejaTraite);
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('prend le focus s’il n’est nulle part, sans l’enfermer', () => {
    fenetre(true);
    expect(screen.getByRole('dialog')).toHaveFocus();
    // Rien n'empêche d'aller ailleurs : le focus sort de la fenêtre.
    screen.getByRole('button', { name: 'Dehors' }).focus();
    expect(screen.getByRole('button', { name: 'Dehors' })).toHaveFocus();
  });

  describe('le focus n’est jamais caché derrière elle', () => {
    /** La fenêtre au milieu de l'écran ; « Dehors » dessous, ou à côté. */
    const placer = (dehors: { top: number; bottom: number }) => {
      const cadre = (top: number, bottom: number) =>
        ({ left: 100, right: 300, top, bottom }) as DOMRect;
      vi.spyOn(screen.getByRole('dialog'), 'getBoundingClientRect').mockReturnValue(
        cadre(200, 500),
      );
      vi.spyOn(
        screen.getByRole('button', { name: 'Dehors' }),
        'getBoundingClientRect',
      ).mockReturnValue(cadre(dehors.top, dehors.bottom));
    };

    it('le focus arrive sur un élément qu’elle couvre : elle se ferme', () => {
      const { onClose } = fenetre(true);
      placer({ top: 450, bottom: 520 });
      screen.getByRole('button', { name: 'Dehors' }).focus();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('le focus arrive à côté d’elle : elle reste', () => {
      const { onClose } = fenetre(true);
      placer({ top: 520, bottom: 560 });
      screen.getByRole('button', { name: 'Dehors' }).focus();
      expect(screen.getByRole('button', { name: 'Dehors' })).toHaveFocus();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('le focus se promène dans la fenêtre : elle reste', () => {
      const { onClose } = fenetre(true);
      placer({ top: 450, bottom: 520 });
      screen.getByRole('button', { name: 'Phrase suivante' }).focus();
      screen.getByRole('button', { name: 'Fermer' }).focus();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('écran vide : rien dessous, elle ne se ferme pas', () => {
      const { onClose } = fenetre(false);
      placer({ top: 450, bottom: 520 });
      screen.getByRole('button', { name: 'Dehors' }).focus();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it('ne vole pas le focus de quelqu’un qui est ailleurs', () => {
    const Scene = () => {
      const [ouverte, setOuverte] = useState(false);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setOuverte(true);
            }}
          >
            Ailleurs
          </button>
          {ouverte && (
            <LoadingWindow title="Chargement" label={NOM} view={vue} closable onClose={vi.fn()} />
          )}
        </>
      );
    };
    render(<Scene />);
    const ailleurs = screen.getByRole('button', { name: 'Ailleurs' });
    ailleurs.focus();
    fireEvent.click(ailleurs);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(ailleurs).toHaveFocus();
  });

  /** Une fenêtre qu'on ferme pour de bon, comme dans la galerie. */
  const Fermable = () => {
    const [ouverte, setOuverte] = useState(true);
    return (
      <>
        <nav className="extension-onglets">
          <a href="#galerie" aria-current="page">
            Galerie
          </a>
        </nav>
        <button type="button">Dehors</button>
        {ouverte && (
          <LoadingWindow
            title="Chargement"
            label={NOM}
            view={vue}
            closable
            onClose={() => {
              setOuverte(false);
            }}
          />
        )}
      </>
    );
  };

  it('fermée, elle rend le focus à l’onglet de la galerie s’il venait de nulle part', () => {
    render(<Fermable />);
    expect(screen.getByRole('dialog')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('link', { name: 'Galerie' })).toHaveFocus();
  });

  it('fermée, elle rend le focus à l’élément d’où il venait', () => {
    render(<Fermable />);
    const dehors = screen.getByRole('button', { name: 'Dehors' });
    const croix = screen.getByRole('button', { name: 'Fermer' });
    dehors.focus();
    // Le focus entre dans la fenêtre en venant de « Dehors ».
    fireEvent.focusIn(croix, { relatedTarget: dehors });
    croix.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(dehors).toHaveFocus();
  });

  it('se montre entière à l’ouverture, puis quand les premières cartes arrivent, sans défiler ensuite', () => {
    // jsdom ne fait pas défiler : on note seulement les demandes.
    const amener = vi.fn();
    const propre = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = amener;
    try {
      const fermer = vi.fn();
      const rendre = (closable: boolean, view = vue) => (
        <LoadingWindow
          title="Chargement de Terres de Test"
          label={NOM}
          view={view}
          closable={closable}
          onClose={fermer}
          seed="graine"
        />
      );
      const { rerender } = render(rendre(false));
      expect(amener).toHaveBeenCalledTimes(1);
      // « Au plus près » : rien ne bouge si la fenêtre tient déjà dans l'écran.
      expect(amener).toHaveBeenLastCalledWith({ block: 'nearest' });
      expect(amener.mock.contexts[0]).toBe(screen.getByRole('dialog'));
      rerender(rendre(true));
      expect(amener).toHaveBeenCalledTimes(2);
      // Les pages suivantes ne ramènent pas la page vers la fenêtre.
      rerender(rendre(true, { ...vue }));
      rerender(rendre(true, { ...vue }));
      expect(amener).toHaveBeenCalledTimes(2);
    } finally {
      if (propre) Object.defineProperty(Element.prototype, 'scrollIntoView', propre);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('fermée alors que le focus est ailleurs, elle n’y touche pas', () => {
    render(<Fermable />);
    const dehors = screen.getByRole('button', { name: 'Dehors' });
    dehors.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(dehors).toHaveFocus();
  });
});

describe('useElapsed', () => {
  const Temoin = ({ actif }: { actif: boolean }) => (
    <p>{useElapsed(actif, 400) ? 'passé' : 'pas encore'}</p>
  );

  it('vrai après le délai, faux dès que l’attente cesse, et le délai repart de zéro', () => {
    const { rerender } = render(<Temoin actif />);
    expect(screen.getByText('pas encore')).toBeVisible();
    attendre(399);
    expect(screen.getByText('pas encore')).toBeVisible();
    attendre(1);
    expect(screen.getByText('passé')).toBeVisible();
    rerender(<Temoin actif={false} />);
    expect(screen.getByText('pas encore')).toBeVisible();
    rerender(<Temoin actif />);
    expect(screen.getByText('pas encore')).toBeVisible();
    attendre(400);
    expect(screen.getByText('passé')).toBeVisible();
  });

  it('ne compte rien tant que l’attente n’a pas commencé', () => {
    render(<Temoin actif={false} />);
    attendre(5000);
    expect(screen.getByText('pas encore')).toBeVisible();
    expect(vi.getTimerCount()).toBe(0);
  });
});
