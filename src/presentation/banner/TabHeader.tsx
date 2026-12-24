import { useMemo, useState, type ReactNode } from 'react';
import { mergeCopyrights } from '../../domain/game/card-backdrop';
import { useAppearance, useForcedMode, useMotionAllowed } from '../app/appearance';
import type { TabId } from '../app/paths';
import { BannerConveyor } from './BannerConveyor';
import { BannerFrame, StripCredit } from './BannerFrame';
import { SECONDS_PER_CARD } from './banner-prefs';
import { gatheredStrip, type SetLook, type ShownIllustration } from './set-look';

/** Les ayants droit des illustrations montrées, chacun une fois, puis Wizards. */
export function mosaicCopyright(shown: readonly ShownIllustration[]): string {
  return mergeCopyrights(shown.map((s) => s.copyright));
}

const ICON = {
  'aria-hidden': true,
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/**
 * Ce que l'en-tête sait de chaque onglet : son titre (le nom de l'onglet), l'identifiant de ce
 * titre, son pictogramme, et sa hauteur. Mes cartes et Decks gardent la place entière du bandeau
 * (ils en ont un dès le premier lot, le premier deck gardé : rien ne saute alors) ; Extensions,
 * Guides et Réglages n'en auront jamais et prennent l'en-tête court (maquette v20, planche
 * « A · La hauteur de l'en-tête sans fond »).
 */
const TABS: Record<TabId, { title: string; titleId: string; short: boolean; icon: ReactNode }> = {
  extensions: {
    title: 'Extensions',
    titleId: 'titre-extensions',
    short: true,
    // Des cartes en piles : les extensions.
    icon: (
      <svg {...ICON}>
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </svg>
    ),
  },
  cartes: {
    title: 'Mes cartes',
    titleId: 'titre-collection',
    short: false,
    // Deux cartes l'une sur l'autre.
    icon: (
      <svg {...ICON}>
        <rect x="7" y="3" width="11" height="16" rx="2" />
        <path d="M4 7v11a2 2 0 0 0 2 2h8" />
      </svg>
    ),
  },
  decks: {
    title: 'Decks',
    titleId: 'titre-decks',
    short: false,
    // Un paquet de cartes vu de face.
    icon: (
      <svg {...ICON}>
        <rect x="4" y="9" width="16" height="11" rx="2" />
        <path d="M6 6h12M8 3h8" />
      </svg>
    ),
  },
  guides: {
    title: 'Guides',
    titleId: 'titre-guides',
    short: true,
    // Un livre.
    icon: (
      <svg {...ICON}>
        <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
        <path d="M5 17a3 3 0 0 1 3-3h11" />
      </svg>
    ),
  },
  reglages: {
    title: 'Réglages',
    titleId: 'titre-reglages',
    short: true,
    // Deux curseurs.
    icon: (
      <svg {...ICON}>
        <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
        <circle cx="16" cy="7" r="2.6" />
        <circle cx="8" cy="17" r="2.6" />
      </svg>
    ),
  },
};

/** L'identifiant du titre d'un onglet, pour la section qu'il nomme (`aria-labelledby`). */
export const tabTitleId = (tab: TabId): string => TABS[tab].titleId;

const NO_LOOKS: readonly SetLook[] = [];

/**
 * L'en-tête commun des cinq onglets (Extensions, Mes cartes, Decks, Guides, Réglages) : partout
 * la même pile de textes, à la même place. La pastille (le pictogramme de l'onglet sur un disque
 * clair), la ligne en petites capitales (ce que contient l'écran, en chiffres quand il y en a),
 * le grand titre doré (le nom de l'onglet, titre de la page : un `h1`), puis le crédit quand il
 * y a des illustrations. Seul le fond change : aucun, ou la bande d'illustrations des extensions
 * réunies par l'écran (`looks`), sur le même tapis roulant que le bandeau d'une extension.
 *
 * C'est le même gabarit que ce bandeau (`BannerFrame`, mêmes classes), à la couleur de l'appli.
 * Le crédit reste dans la même vue que les illustrations : ce que montre la bande, les
 * copyrights de chaque ayant droit, et les artistes d'un toucher.
 */
export function TabHeader({
  tab,
  surtitle,
  looks = NO_LOOKS,
  creditLabel = 'Illustrations',
  actions,
}: {
  tab: TabId;
  /** La ligne en petites capitales : « 34 extensions · à jour le 22/12/2026 », « Mes decks »… */
  surtitle: string;
  /** L'allure des extensions réunies par l'écran, dans son ordre : leurs illustrations. */
  looks?: readonly SetLook[];
  /** Ce que montre la bande : « Illustrations de tes extensions »… */
  creditLabel?: string;
  /** Boutons de l'écran, en haut à droite (rechercher…). */
  actions?: ReactNode;
}) {
  const { title, titleId, short, icon } = TABS[tab];
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  // Le ton de l'appli (sombre ou clair), ou celui de la fiche posée sur toute l'appli.
  const { mode } = useAppearance();
  const tone = useForcedMode() ?? mode;
  // Animations réduites (réglage de l'appli ou du système) : la bande ne défile pas.
  const moving = useMotionAllowed();
  // Le tapis garde un ordre stable, images cassées comprises (il les passe).
  const conveyor = useMemo(() => gatheredStrip(looks), [looks]);
  const strip = conveyor.filter((s) => !broken.has(s.image));
  // Les artistes par ordre alphabétique, chacun une fois : toutes les illustrations de la bande.
  const artists = [...new Set(strip.map((s) => s.artist))].sort((x, y) => x.localeCompare(y, 'fr'));

  const modifiers = ['bandeau--reunion', 'bandeau--onglet', `bandeau--${tone}`];
  if (short) modifiers.push('bandeau--court');
  if (strip.length > 0) modifiers.push('bandeau--illustre');
  return (
    <BannerFrame
      modifiers={modifiers}
      media={
        strip.length > 0 && (
          <BannerConveyor
            items={conveyor}
            broken={broken}
            secondsPerCard={SECONDS_PER_CARD.normale}
            moving={moving}
            onBroken={(image) => {
              setBroken((b) => new Set([...b, image]));
            }}
          />
        )
      }
      top={actions}
      badge={icon}
      surtitle={surtitle}
      title={title}
      titleId={titleId}
      level={1}
      credit={
        strip.length > 0 && (
          <StripCredit label={creditLabel} copyright={mosaicCopyright(strip)} artists={artists} />
        )
      }
    />
  );
}
