import { useMemo, useState, type ReactNode } from 'react';
import { mergeCopyrights } from '../../domain/game/card-backdrop';
import { useAppearance, useForcedMode, useMotionAllowed } from '../app/appearance';
import { BannerConveyor } from './BannerConveyor';
import { BannerFrame, StripCredit } from './BannerFrame';
import { SECONDS_PER_CARD } from './banner-prefs';
import { gatheredStrip, type SetLook, type ShownIllustration } from './set-look';

/** Les ayants droit des illustrations montrées, chacun une fois, puis Wizards. */
export function mosaicCopyright(shown: readonly ShownIllustration[]): string {
  return mergeCopyrights(shown.map((s) => s.copyright));
}

/**
 * Le bandeau d'un écran qui réunit plusieurs extensions (Mes cartes, Decks) : le même que celui
 * d'une extension (`BannerFrame`, mêmes classes), à la couleur de l'appli. Sa bande continue
 * fait défiler les illustrations de ces extensions à tour de rôle, sur le même tapis roulant
 * (`BannerConveyor`). Le crédit reste dans la même vue : ce que montre la bande, les copyrights
 * de chaque ayant droit, et les artistes d'un toucher.
 */
export function MosaicBanner({
  looks,
  icon,
  surtitle,
  title,
  titleId,
  creditLabel,
  actions,
}: {
  /** L'allure des extensions réunies, dans l'ordre de l'écran. */
  looks: readonly SetLook[];
  /** Le pictogramme de l'écran, dans la pastille devant le surtitre. */
  icon: ReactNode;
  surtitle: string;
  title: string;
  titleId: string;
  /** Ce que montre la bande : « Illustrations de tes extensions »… */
  creditLabel: string;
  /** Boutons de l'écran, en haut à droite (rechercher…). */
  actions?: ReactNode;
}) {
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

  const modifiers = ['bandeau--reunion', `bandeau--${tone}`];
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
      credit={
        strip.length > 0 && (
          <StripCredit label={creditLabel} copyright={mosaicCopyright(strip)} artists={artists} />
        )
      }
    />
  );
}

const ICON = {
  'aria-hidden': true,
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Le pictogramme de Mes cartes : deux cartes l'une sur l'autre. */
export function CollectionIcon() {
  return (
    <svg {...ICON}>
      <rect x="7" y="3" width="11" height="16" rx="2" />
      <path d="M4 7v11a2 2 0 0 0 2 2h8" />
    </svg>
  );
}

/** Le pictogramme de Decks : un paquet de cartes vu de face. */
export function DecksIcon() {
  return (
    <svg {...ICON}>
      <rect x="4" y="9" width="16" height="11" rx="2" />
      <path d="M6 6h12M8 3h8" />
    </svg>
  );
}
