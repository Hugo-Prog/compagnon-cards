import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import { mosaicCopyright } from './MosaicBanner';
import { bannerVariables, setLook } from './set-look';
import { defaultBannerPrefs } from './banner-prefs';

const fiche: SetStyleSheet = {
  set: 'spm',
  version: 1,
  representatives: ['spm/2'],
  styles: [
    {
      id: 'comics',
      label: 'Comics',
      tone: 'sombre',
      gradient: [10, 19, 64],
      background: '#070b24',
      title: '#ffffff',
      accent: '#ff5a5a',
      font: 'bangers',
      uppercase: true,
      shape: 'comics',
    },
  ],
};
const cartes = [
  makeCard({ id: 'a', set: 'spm', collectorNumber: '1', artist: 'Peintre Un' }),
  makeCard({ id: 'b', set: 'spm', collectorNumber: '2', artist: 'Peintre Deux' }),
];
const context = { sheet: fiche, prefs: {}, favorites: {}, keywordEdits: {} };
/** Le bandeau réglé sur « Favorites » : les étoiles, sinon la fiche. */
const favoritesContext = {
  ...context,
  prefs: { spm: { ...defaultBannerPrefs(0), source: 'favorites' as const } },
};

describe('allure d’une extension hors de son écran', () => {
  it('prend le style de la fiche et l’illustration de son bandeau, crédit compris', () => {
    const look = setLook(
      { code: 'spm', name: 'Marvel’s Spider-Man', cards: cartes },
      favoritesContext,
    );
    expect(look.style.id).toBe('comics');
    expect(look.shown).toMatchObject({
      artist: 'Peintre Deux',
      copyright: '© MARVEL, ™ & © Wizards of the Coast',
    });
    expect(look.shown?.card.id).toBe('b');
  });

  it('préfère les favorites étoilées (partagées avec la Partie) à la fiche', () => {
    const look = setLook(
      { code: 'spm', name: 'Marvel’s Spider-Man', cards: cartes },
      { ...favoritesContext, favorites: { spm: ['spm/1'] } },
    );
    expect(look.shown?.card.id).toBe('a');
  });

  it('montre par défaut une carte marquante de l’extension, pas la fiche', () => {
    // Six cartes rares (le minimum pour parler de « marquantes ») et une commune : sans réglage,
    // la commune n'est jamais tirée, ni la carte de la fiche si elle n'est pas marquante.
    const rares = Array.from({ length: 6 }, (_, i) =>
      makeCard({
        id: `r${String(i)}`,
        set: 'spm',
        collectorNumber: String(10 + i),
        rarity: 'rare',
        artist: `Peintre ${String(i)}`,
        illustrationId: `art-r${String(i)}`,
      }),
    );
    const commune = makeCard({ id: 'b', set: 'spm', collectorNumber: '2', artist: 'Peintre Deux' });
    const look = setLook(
      { code: 'spm', name: 'Marvel’s Spider-Man', cards: [commune, ...rares] },
      context,
    );
    expect(look.shown?.card.rarity).toBe('rare');
    expect(look.shown?.card.id).not.toBe('b');
  });

  it('compte les mots-clés ajoutés ou retirés dans les Réglages, comme le bandeau', () => {
    // Six rares : la graine 0,7 donne la cinquième ; un mot-clé sur la sixième la fait sortir.
    const rares = Array.from({ length: 6 }, (_, i) =>
      makeCard({
        id: `r${String(i)}`,
        set: 'zzz',
        collectorNumber: String(10 + i),
        name: i === 5 ? 'Zorro du désert' : `Rare ${String(i)}`,
        rarity: 'rare',
        illustrationId: `art-r${String(i)}`,
      }),
    );
    const input = { code: 'zzz', name: 'Zone du désert', cards: rares };
    const reglage = { zzz: { ...defaultBannerPrefs(0.7) } };
    const sans = { sheet: undefined, prefs: reglage, favorites: {} };
    // « désert », mot du nom de l'extension, favorise déjà la sixième…
    expect(setLook(input, { ...sans, keywordEdits: {} }).shown?.card.id).toBe('r5');
    // … plus du tout une fois retiré…
    const retire = { zzz: { added: [], removed: ['Désert'] } };
    expect(setLook(input, { ...sans, keywordEdits: retire }).shown?.card.id).toBe('r4');
    // … et de nouveau avec un mot ajouté à la main.
    const ajoute = { zzz: { added: ['Zorro'], removed: ['Désert'] } };
    expect(setLook(input, { ...sans, keywordEdits: ajoute }).shown?.card.id).toBe('r5');
  });

  it('garde sa couleur seule sans cartes, ou sans artiste connu', () => {
    expect(setLook({ code: 'spm', name: 'X', cards: undefined }, context).shown).toBeUndefined();
    const sansArtiste = [
      makeCard({ id: 'c', set: 'spm', collectorNumber: '2', artist: undefined }),
    ];
    expect(setLook({ code: 'spm', name: 'X', cards: sansArtiste }, context).shown).toBeUndefined();
    // Sans fiche : la couleur dominante des cartes.
    const sansFiche = setLook(
      { code: 'zzz', name: 'Z', cards: [] },
      { ...context, sheet: undefined },
    );
    expect(sansFiche.style.title).toBe('#f4f1ea');
  });

  it('donne les variables du bandeau, police de la fiche comprise', () => {
    expect(bannerVariables(fiche.styles[0] ?? defaultStyleMissing())).toMatchObject({
      '--bandeau-rgb': '10 19 64',
      '--bandeau-police': "'Bangers', Impact, sans-serif",
    });
  });
});

describe('crédit du bandeau des écrans réunis', () => {
  it('cite chaque ayant droit une fois, puis Wizards', () => {
    const shown = (copyright: string) => ({
      card: cartes[0] ?? makeCard(),
      image: 'x',
      artist: 'A',
      copyright,
    });
    expect(
      mosaicCopyright([
        shown('© MARVEL, ™ & © Wizards of the Coast'),
        shown('™ & © Wizards of the Coast'),
        shown('© MARVEL, ™ & © Wizards of the Coast'),
        shown('™ & © Wizards of the Coast, © leurs ayants droit respectifs'),
      ]),
    ).toBe('© MARVEL, © leurs ayants droit respectifs, ™ & © Wizards of the Coast');
  });
});

function defaultStyleMissing(): never {
  throw new Error('fiche sans style');
}
