import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BannerConveyor, MAX_WAIT_MS, PRELOADED } from './BannerConveyor';

/** La hauteur de la bande simulée : le format courant (626 × 457) y fait 626 px de large. */
const HAUTEUR = 457;
const COURANTE = 626;

/**
 * Une mise en page d'ordinateur (jsdom n'en fait pas) : chaque illustration a la largeur de sa
 * forme une fois chargée, celle du format courant avant. Pas d'écart entre elles.
 */
function simulerOrdinateur(largeurs: Readonly<Record<string, number>>, bandeau: number) {
  const chargees = new Set<string>();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!(this instanceof HTMLImageElement)) {
      return { left: 0, right: bandeau, width: bandeau, height: HAUTEUR } as DOMRect;
    }
    const largeur = (image: Element) => {
      const src = image.getAttribute('src') ?? '';
      const naturelle = chargees.has(src) && !image.hasAttribute('data-tardive');
      return naturelle ? (largeurs[src] ?? COURANTE) : COURANTE;
    };
    const toutes = images();
    const left = toutes.slice(0, toutes.indexOf(this)).reduce((x, i) => x + largeur(i), 0);
    const width = largeur(this);
    return { left, right: left + width, width, height: HAUTEUR } as DOMRect;
  });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(bandeau);
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    aspectRatio: 'auto 626 / 457',
    columnGap: '0px',
  } as CSSStyleDeclaration);
  const rappels: FrameRequestCallback[] = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((rappel) => rappels.push(rappel));
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  let maintenant = 1000;
  return {
    charger(src: string) {
      chargees.add(src);
      for (const image of images()) if (image.getAttribute('src') === src) fireEvent.load(image);
    },
    /** Une image peinte, 100 ms après la précédente. */
    peindre() {
      maintenant += 100;
      act(() => {
        for (const rappel of rappels.splice(0)) rappel(maintenant);
      });
    },
  };
}

const images = () => [...document.querySelectorAll<HTMLImageElement>('.bandeau__piste img')];
const sources = () => images().map((i) => i.getAttribute('src'));
const enAttente = () => images().map((i) => 'attente' in i.dataset);
const tardives = () => images().map((i) => 'tardive' in i.dataset);
const decalage = () =>
  Number(
    /translate3d\(-([\d.]+)px/.exec(
      document.querySelector<HTMLElement>('.bandeau__piste')?.style.transform ?? '',
    )?.[1] ?? 0,
  );

const ORDRE = Array.from({ length: 30 }, (_, i) => `i${String(i)}`);
const tapis = (secondsPerCard = 6.26) => (
  <BannerConveyor
    items={ORDRE.map((image) => ({ image }))}
    broken={new Set()}
    secondsPerCard={secondsPerCard}
    moving
    onBroken={() => undefined}
  />
);

describe('tapis roulant sur ordinateur : des illustrations de toutes les formes', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ajoute des illustrations quand celles de la page sont étroites', () => {
    const etroites = Object.fromEntries(ORDRE.map((src) => [src, 384]));
    const page = simulerOrdinateur(etroites, 2280);
    render(tapis());
    // Au format courant : une qui sort, et quatre pour couvrir 2 280 px.
    expect(images()).toHaveLength(1 + 4 + PRELOADED);
    // Toutes hautes (0,84), il en faut six.
    for (const src of ORDRE) page.charger(src);
    expect(images()).toHaveLength(1 + 6 + PRELOADED);
  });

  it('avance à la même vitesse quelle que soit la forme, et ne recule que de celle qui sort', () => {
    const page = simulerOrdinateur({ i0: 384, i1: 740, i2: 500 }, 1000);
    render(tapis());
    for (const src of ['i0', 'i1', 'i2']) page.charger(src);
    page.peindre();
    // 626 px en 6,26 s : 100 px par seconde, soit 10 px par image peinte.
    let parcouru = 0;
    for (const sortie of [384, 740, 500]) {
      const premiere = sources()[0];
      let avant = decalage();
      while (sources()[0] === premiere) {
        page.peindre();
        parcouru += 10;
        if (sources()[0] !== premiere) break;
        expect(decalage() - avant).toBeCloseTo(10, 5);
        avant = decalage();
      }
      // Retirée de la page, elle rend exactement sa largeur : les autres ne bougent pas.
      expect(decalage()).toBeCloseTo(avant + 10 - sortie, 5);
    }
    expect(parcouru).toBe(1630);
    expect(sources()[0]).toBe('i3');
  });

  it('ne montre une illustration qu’après celles qui la précèdent : aucune n’est poussée', () => {
    const page = simulerOrdinateur({ i0: 384 }, 1000);
    render(tapis());
    page.charger('i1');
    expect(enAttente().slice(0, 3)).toEqual([false, true, true]);
    page.charger('i0');
    // La première a sa largeur : la deuxième, déjà chargée, se montre à sa place définitive.
    expect(enAttente().slice(0, 4)).toEqual([false, false, false, true]);
  });

  it('n’attend pas sans fin une illustration bloquée, qui garde ensuite sa place', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = simulerOrdinateur({ i0: 384, i1: 740 }, 1000);
    render(tapis());
    page.charger('i1');
    act(() => {
      vi.advanceTimersByTime(MAX_WAIT_MS - 1);
    });
    expect(enAttente().slice(0, 2)).toEqual([false, true]);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    // Les suivantes se montrent ; seule celle qui tarde garde la place du format courant.
    expect(enAttente()).not.toContain(true);
    expect(tardives().slice(0, 2)).toEqual([true, false]);
    // Elle arrive : elle garde cette place, sans quoi la deuxième sauterait à l'écran.
    const avant = images()[1]?.getBoundingClientRect().left;
    page.charger('i0');
    expect(tardives()[0]).toBe(true);
    expect(images()[1]?.getBoundingClientRect().left).toBe(avant);
  });

  it('rend ses proportions à une retardataire qui arrive avant d’être en vue', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = simulerOrdinateur({ i1: 384, i2: 384 }, 1000);
    render(tapis());
    page.charger('i0');
    act(() => {
      vi.advanceTimersByTime(MAX_WAIT_MS);
    });
    expect(tardives().slice(0, 3)).toEqual([false, true, true]);
    // La troisième commence après le bord droit (1 252 px sur 1 000) ; la deuxième se voit.
    page.charger('i2');
    page.charger('i1');
    expect(tardives().slice(0, 3)).toEqual([false, true, false]);
  });
});
