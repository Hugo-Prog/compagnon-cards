import { describe, expect, it, vi } from 'vitest';
import script from '../../../public/recharger-apres-mise-a-jour.js?raw';

interface FakePage {
  url: string;
  navigate: (url: string) => Promise<unknown>;
}

/**
 * Faux service worker : exécute le script servi à côté de `sw.js` et rejoue ses événements.
 * `dejaActif` : un service worker d'une version précédente contrôle déjà l'appli.
 */
function serviceWorker({ dejaActif, pages }: { dejaActif: boolean; pages: FakePage[] }) {
  const ecouteurs = new Map<
    string,
    (event: { waitUntil: (p: Promise<unknown>) => void }) => void
  >();
  const journal: string[] = [];
  const self = {
    registration: { active: dejaActif ? { state: 'activated' } : null },
    clients: {
      claim: () => {
        journal.push('pages prises en charge');
        return Promise.resolve();
      },
      matchAll: (options: { type: string }) => {
        journal.push(`pages listées (${options.type})`);
        return Promise.resolve(pages);
      },
    },
    addEventListener: (type: string, ecouteur: () => void) => {
      ecouteurs.set(type, ecouteur);
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- le script n'est pas un module : il s'exécute tel que le service worker le charge.
  (new Function('self', script) as (self: unknown) => void)(self);

  const attendues: Promise<unknown>[] = [];
  const emettre = (type: string) => {
    ecouteurs.get(type)?.({
      waitUntil: (promise) => {
        // Comme dans un service worker : rien de ce qui recharge les pages ne doit s'y trouver.
        journal.push('activation prolongée');
        attendues.push(promise);
      },
    });
  };
  return { emettre, journal, attendues };
}

const page = (url: string, navigate = vi.fn(() => Promise.resolve(null))) => ({ url, navigate });

/** Laisse aboutir les promesses lancées sans être attendues. */
const laisserFinir = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('recharger-apres-mise-a-jour.js (script du service worker)', () => {
  it('à l’activation d’une mise à jour, recharge chaque page ouverte à la même adresse', async () => {
    const galerie = page('http://localhost/compagnon-cards/#/extensions/aaa');
    const decks = page('http://localhost/compagnon-cards/#/decks');
    const sw = serviceWorker({ dejaActif: true, pages: [galerie, decks] });

    sw.emettre('install');
    sw.emettre('activate');
    await laisserFinir();

    expect(galerie.navigate).toHaveBeenCalledExactlyOnceWith(galerie.url);
    expect(decks.navigate).toHaveBeenCalledExactlyOnceWith(decks.url);
    expect(sw.journal).toEqual([
      'pages prises en charge',
      'activation prolongée',
      'pages listées (window)',
    ]);
  });

  it('ne recharge les pages qu’après l’activation : seule la prise en charge la prolonge', async () => {
    const ouverte = page('http://localhost/compagnon-cards/');
    const sw = serviceWorker({ dejaActif: true, pages: [ouverte] });

    sw.emettre('install');
    sw.emettre('activate');

    // Tant que l'activation n'est pas finie, aucune page n'est rechargée.
    expect(ouverte.navigate).not.toHaveBeenCalled();
    expect(sw.attendues).toHaveLength(1);
    await Promise.all(sw.attendues);
    await laisserFinir();
    expect(ouverte.navigate).toHaveBeenCalledOnce();
  });

  it('à la première installation, ne recharge rien', async () => {
    const ouverte = page('http://localhost/compagnon-cards/');
    const sw = serviceWorker({ dejaActif: false, pages: [ouverte] });

    sw.emettre('install');
    sw.emettre('activate');
    await laisserFinir();

    expect(ouverte.navigate).not.toHaveBeenCalled();
    expect(sw.journal).toEqual([]);
  });

  it('une page qui refuse d’être rechargée n’empêche pas les autres de l’être', async () => {
    const refuse = page(
      'http://localhost/compagnon-cards/#/reglages',
      vi.fn(() => Promise.reject(new TypeError('navigation refusée'))),
    );
    const autre = page('http://localhost/compagnon-cards/#/decks');
    const sw = serviceWorker({ dejaActif: true, pages: [refuse, autre] });

    sw.emettre('install');
    sw.emettre('activate');
    await laisserFinir();

    expect(refuse.navigate).toHaveBeenCalledOnce();
    expect(autre.navigate).toHaveBeenCalledOnce();
  });

  it('réveillé sans événement d’installation (service worker relancé), ne recharge rien', async () => {
    const ouverte = page('http://localhost/compagnon-cards/');
    const sw = serviceWorker({ dejaActif: true, pages: [ouverte] });

    sw.emettre('activate');
    await laisserFinir();

    expect(ouverte.navigate).not.toHaveBeenCalled();
  });
});
