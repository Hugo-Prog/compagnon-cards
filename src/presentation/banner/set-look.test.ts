import { describe, expect, it } from 'vitest';
import { makeCard } from '../../test/fixtures';
import type { SetStyleSheet } from '../../domain/sets/set-style';
import { mosaicCopyright } from './TabHeader';
import { bannerVariables, blockIllustration, gatheredStrip, setLook, STRIP_SIZE } from './set-look';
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

/** Des cartes rares d'une extension, chacune avec son illustration et son artiste. */
const rares = (set: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    makeCard({
      id: `${set}-${String(i)}`,
      set,
      collectorNumber: String(i + 1),
      rarity: 'rare',
      artist: `Peintre ${set} ${String(i)}`,
      illustrationId: `art-${set}-${String(i)}`,
      images: {
        small: `https://cards.example.test/small/${set}-${String(i)}.jpg`,
        normal: `https://cards.example.test/normal/${set}-${String(i)}.jpg`,
        artCrop: `https://cards.example.test/art_crop/${set}-${String(i)}.jpg`,
      },
    }),
  );
const sansFiche = { sheet: undefined, prefs: {}, favorites: {}, keywordEdits: {} };
const lookOf = (set: string, count: number) =>
  setLook({ code: set, name: `Extension ${set}`, cards: rares(set, count) }, sansFiche);

describe('illustrations d’une extension pour la bande d’un écran réuni', () => {
  it('commence par l’illustration de son bandeau, puis la suite de la même source', () => {
    const look = lookOf('aaa', 12);
    expect(look.strip[0]).toBe(look.shown);
    // Au plus huit, toutes différentes, chacune avec son artiste et son copyright.
    expect(look.strip).toHaveLength(STRIP_SIZE);
    expect(new Set(look.strip.map((s) => s.image)).size).toBe(STRIP_SIZE);
    for (const shown of look.strip) {
      expect(shown.image).toContain('/art_crop/');
      expect(shown.artist).toBe(shown.card.artist);
      expect(shown.copyright).toBe('™ & © Wizards of the Coast');
    }
  });

  it('complète une source trop courte (une carte choisie) par les cartes marquantes', () => {
    const cards = rares('aaa', 7);
    const look = setLook(
      { code: 'aaa', name: 'Extension aaa', cards },
      {
        ...sansFiche,
        prefs: { aaa: { ...defaultBannerPrefs(0), source: 'chosen', card: 'aaa/3' } },
      },
    );
    expect(look.shown?.card.collectorNumber).toBe('3');
    expect(look.strip[0]).toBe(look.shown);
    expect(look.strip).toHaveLength(7);
    expect(new Set(look.strip.map((s) => s.card.id)).size).toBe(7);
  });

  it('ne donne aucune illustration sans cartes, ni pour une carte sans artiste connu', () => {
    expect(setLook({ code: 'aaa', name: 'A', cards: undefined }, sansFiche).strip).toEqual([]);
    const sansArtiste = [makeCard({ id: 'c', set: 'aaa', artist: undefined })];
    expect(setLook({ code: 'aaa', name: 'A', cards: sansArtiste }, sansFiche).strip).toEqual([]);
  });

  it('garde le copyright de l’ayant droit de chaque illustration (Universes Beyond)', () => {
    const look = setLook(
      {
        code: 'spm',
        name: 'Marvel’s Spider-Man',
        cards: rares('spm', 6),
      },
      context,
    );
    expect(look.strip.length).toBeGreaterThan(1);
    for (const shown of look.strip)
      expect(shown.copyright).toBe('© MARVEL, ™ & © Wizards of the Coast');
  });
});

describe('bande d’un écran qui réunit plusieurs extensions', () => {
  it('fait passer les extensions à tour de rôle, celle de chaque bandeau d’abord', () => {
    const looks = [lookOf('aaa', 12), lookOf('bbb', 12), lookOf('ccc', 12)];
    const strip = gatheredStrip(looks);
    // Trois extensions : trois illustrations chacune, de quoi en réunir au moins huit.
    expect(strip).toHaveLength(9);
    expect(strip.map((s) => s.card.set)).toEqual([
      ...['aaa', 'bbb', 'ccc'],
      ...['aaa', 'bbb', 'ccc'],
      ...['aaa', 'bbb', 'ccc'],
    ]);
    expect(strip.slice(0, 3)).toEqual(looks.map((l) => l.shown));
    expect(new Set(strip.map((s) => s.image)).size).toBe(9);
  });

  it('prend jusqu’à huit illustrations d’une extension seule', () => {
    const strip = gatheredStrip([lookOf('aaa', 12)]);
    expect(strip).toHaveLength(STRIP_SIZE);
    expect(strip.every((s) => s.card.set === 'aaa')).toBe(true);
  });

  it('prend une seule illustration par extension quand elles sont nombreuses', () => {
    const codes = ['aaa', 'bbb', 'ccc', 'ddd', 'eee', 'fff', 'ggg', 'hhh', 'iii'];
    const looks = codes.map((code) => lookOf(code, 8));
    expect(gatheredStrip(looks)).toEqual(looks.map((l) => l.shown));
  });

  it('passe une extension sans illustration, et reste vide sans aucune', () => {
    const vide = setLook({ code: 'zzz', name: 'Z', cards: undefined }, sansFiche);
    expect(gatheredStrip([vide])).toEqual([]);
    expect(gatheredStrip([])).toEqual([]);
    // Deux illustrations en tout : l'extension qui en a peu donne ce qu'elle a.
    const strip = gatheredStrip([vide, lookOf('aaa', 2)]);
    expect(strip.map((s) => s.card.set)).toEqual(['aaa', 'aaa']);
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

describe('illustration du bloc d’une extension, dans l’écran Extensions', () => {
  const cards = [
    ...rares('zzz', 8),
    makeCard({ id: 'commune', set: 'zzz', collectorNumber: '90', artist: 'Peintre Commun' }),
    makeCard({
      id: 'sans-art',
      set: 'zzz',
      collectorNumber: '91',
      illustrationId: 'x',
      images: {
        small: 'https://cards.example.test/s.webp',
        normal: 'https://cards.example.test/n.webp',
      },
    }),
  ];
  const input = { code: 'zzz', name: 'Zone Z', cards };
  const rien = { sheet: undefined, prefs: {}, favorites: {}, keywordEdits: {} };
  const regle = (
    source: 'chosen' | 'emblematic' | 'lands' | 'image',
    card: string | null = null,
  ) => ({
    zzz: { ...defaultBannerPrefs(0.3), source, card },
  });

  it('prend une carte marquante tant qu’aucune n’est étoilée, toujours la même', () => {
    const premiere = blockIllustration(input, rien);
    expect(premiere?.card.rarity).toBe('rare');
    expect(premiere).toMatchObject({ copyright: '™ & © Wizards of the Coast' });
    expect(blockIllustration(input, rien)?.card.id).toBe(premiere?.card.id);
  });

  it('passe aux étoiles dès qu’il y en a une pour cette extension, la première étoilée d’abord', () => {
    const favorites = { zzz: ['zzz/90', 'zzz/2'], autre: ['autre/1'] };
    expect(blockIllustration(input, { ...rien, favorites })?.card.id).toBe('commune');
    // Même si le bandeau de l'extension est réglé sur ses cartes marquantes ou ses terrains.
    for (const prefs of [regle('emblematic'), regle('lands'), regle('image')]) {
      expect(blockIllustration(input, { ...rien, prefs, favorites })?.card.id).toBe('commune');
    }
    // Les étoiles d'une autre extension ne comptent pas.
    const ailleurs = { autre: ['autre/1'] };
    expect(blockIllustration(input, { ...rien, favorites: ailleurs })?.card.rarity).toBe('rare');
  });

  it('donne la carte choisie pour le bandeau avant les étoiles', () => {
    const favorites = { zzz: ['zzz/2'] };
    const choisie = { ...rien, prefs: regle('chosen', 'zzz/90'), favorites };
    expect(blockIllustration(input, choisie)?.card.id).toBe('commune');
    // La carte choisie a disparu : les étoiles.
    const perdue = { ...rien, prefs: regle('chosen', 'zzz/999'), favorites };
    expect(blockIllustration(input, perdue)?.card.id).toBe('zzz-1');
  });

  it('passe une carte sans illustration seule, et ne rend rien si aucune n’en a', () => {
    const favorites = { zzz: ['zzz/91', 'zzz/3'] };
    expect(blockIllustration(input, { ...rien, favorites })?.card.id).toBe('zzz-2');
    const seule = { ...rien, favorites: { zzz: ['zzz/91'] } };
    expect(blockIllustration(input, seule)?.card.rarity).toBe('rare');
    const sansArt = { ...input, cards: cards.slice(-1) };
    expect(blockIllustration(sansArt, rien)).toBeUndefined();
    expect(blockIllustration({ ...input, cards: [] }, rien)).toBeUndefined();
  });
});
