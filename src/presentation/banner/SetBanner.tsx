import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { backgroundRefusal } from '../../application/game/background-images';
import { displayName, type Card } from '../../domain/cards/card';
import {
  backdropForCard,
  backdropKey,
  cardCopyright,
  isUniversesBeyondSet,
  mergeCopyrights,
} from '../../domain/game/card-backdrop';
import { artistsOf, bannerCards, type BannerSource } from '../../domain/sets/banner';
import type { SetInfo } from '../../domain/sets/set-info';
import { defaultStyle, styleOf } from '../../domain/sets/set-style';
import { useServices } from '../app/services';
import { useAppearance, useMotionAllowed } from '../app/appearance';
import { BannerConveyor } from './BannerConveyor';
import { useSetFavorites } from '../backdrop/backdrop-favorites';
import { shrinkImage } from '../backdrop/shrink-image';
import { FrameDialog } from './FrameDialog';
import type { PreviewTab } from './PagePreview';
import { BannerFrame } from './FramedImage';
import { ScreenBackdrop } from './ScreenBackdrop';
import { REFUSAL_MESSAGES, useSetImages } from '../backdrop/use-set-images';
import { BannerMenu, type BannerPreview, type BannerUndo } from './BannerMenu';
import { useImageShape } from './use-image-shape';
import {
  defaultBannerPrefs,
  loadBannerPrefs,
  subscribeBannerPrefs,
  updateBannerPrefs,
  type BannerPrefs,
  type ImageFrame,
  SECONDS_PER_CARD,
} from './banner-prefs';
import { FONT_FAMILIES, loadStyleFont } from './style-fonts';
import { useFicheTheme } from './use-fiche-theme';
import { useSetLogos } from './use-set-logos';

interface SetBannerProps {
  setCode: string;
  setInfo: SetInfo | undefined;
  /** Les cartes de l'extension, une fois chargées. */
  cards: readonly Card[] | undefined;
  /** Nom affiché de l'extension. */
  title: string;
  /** Identifiant du titre, pour la section qui le porte. */
  titleId: string;
  /** Boutons de l'écran, posés en haut du bandeau avant celui de son menu (rechercher…). */
  actions?: ReactNode;
  /** Ouvre le choix des cartes représentatives dans la galerie. */
  onPickRepresentatives?: (() => void) | undefined;
  /** Ouvre la galerie pour y choisir la carte du bandeau. */
  onPickCard?: (() => void) | undefined;
  /** Le retour en haut à gauche (« ← Extensions » par défaut). */
  back?: { to: string; label: string } | undefined;
  /** Bandeau plus bas, pour un écran de travail (un lot). */
  compact?: boolean | undefined;
  /** L'onglet de l'extension où l'on est : l'aperçu de « Cadrer mon image » le reprend. */
  tab?: PreviewTab | undefined;
}

/** Une illustration montrée : l'image, et le crédit qui doit l'accompagner (CLAUDE.md). */
interface Shown {
  image: string;
  card: Card;
}

/**
 * L'image qu'on cadre : celle déjà gardée, ou une image qu'on vient d'importer et qui ne sera
 * gardée qu'à « Enregistrer ».
 */
type Framing = { kind: 'saved' } | { kind: 'import'; blob: Blob; url: string; name: string | null };

/** Le plus grand côté gardé d'une image importée : de quoi rester nette sur un grand écran. */
const MAX_IMAGE_SIDE = 2400;

/** Combien de temps « … · Annuler » reste proposé après une suppression. */
const UNDO_DELAY = 6000;

/** Ce que montre une bande défilante, selon sa source. */
const STRIP_LABELS: Record<BannerSource, string> = {
  favorites: 'Tes favorites',
  chosen: 'Carte choisie',
  lands: 'Terrains de l’extension',
  emblematic: 'Cartes marquantes',
  all: 'Toutes les cartes',
  image: 'Terrains de l’extension',
};

/**
 * Le bandeau en tête d'une extension : une illustration de ses cartes (ou toutes, qui
 * défilent, ou l'image de la personne), sous un dégradé de la couleur de l'extension, avec
 * son symbole, son titre (ou un logo importé) et le crédit de l'illustration. L'icône en haut
 * à droite ouvre son menu. À remonter pour chaque extension (`key`).
 */
export function SetBanner({
  setCode,
  setInfo,
  cards,
  title,
  titleId,
  actions,
  onPickRepresentatives,
  onPickCard,
  back,
  compact = false,
  tab = 'galerie',
}: SetBannerProps) {
  const { setStyles } = useServices();
  const sheet = setStyles[setCode];
  const [prefs, setPrefs] = useState<BannerPrefs>(
    () => loadBannerPrefs()[setCode] ?? defaultBannerPrefs(Math.random()),
  );
  // Un autre écran (la galerie) peut changer le réglage : le bandeau le relit.
  useEffect(
    () =>
      subscribeBannerPrefs(() => {
        const saved = loadBannerPrefs()[setCode];
        if (saved) setPrefs(saved);
      }),
    [setCode],
  );
  const update = (patch: Partial<BannerPrefs>) => {
    // Mon image et la carte choisie ne défilent pas : les choisir repasse l'affichage en
    // « Unique » (sinon le repli d'attente défilerait et la vitesse resterait proposée).
    const fixed = patch.source === 'image' || patch.source === 'chosen';
    updateBannerPrefs(setCode, fixed ? { ...patch, display: 'one' } : patch, prefs);
  };
  // Le menu, et où le poser sur grand écran : sous son bouton.
  const [menuAnchor, setMenuAnchor] = useState<{ top: number; right: number } | null>(null);
  const menuOpen = menuAnchor !== null;
  // Sur téléphone, la feuille du menu s'arrête sous le bandeau : on le voit changer.
  const [bannerBottom, setBannerBottom] = useState<number | null>(null);
  // La dernière suppression (mon image, un logo), qu'on peut annuler quelques secondes.
  // `target` dit ce qu'elle remettrait : une nouvelle image importée efface « Image retirée ».
  const [undo, setUndo] = useState<(BannerUndo & { target: 'image' | 'logo' }) | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => {
      setUndo(null);
    }, UNDO_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [undo]);
  const [artistsShown, setArtistsShown] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  // Les étoiles de l'extension, partagées avec la Partie ; sans étoile, la fiche.
  const favorites = useSetFavorites(setCode);
  // Les représentatives choisies dans la galerie passent avant celles de la fiche.
  const representatives = sheet?.representatives;
  const images = useSetImages([{ code: setCode }]);
  const ownImage = images.imageOf({ code: setCode });
  // Une nouvelle image gardée après « Image retirée » : son « Annuler » l'écraserait sans
  // prévenir, il n'est plus proposé.
  const offeredUndo = undo?.target === 'image' && ownImage !== undefined ? null : undo;
  const logos = useSetLogos(setCode);
  const logo = logos.logos.find((l) => l.id === prefs.logo);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());

  const style = useMemo(
    () => styleOf(sheet, prefs.style) ?? defaultStyle((cards ?? []).map((c) => c.colors)),
    [sheet, prefs.style, cards],
  );
  useEffect(() => {
    if (style.font) loadStyleFont(style.font);
  }, [style.font]);
  // Les couleurs et la forme de la fiche sur tout l'écran (une extension sans fiche garde la
  // charte de l'appli).
  // Seulement avec l'ambiance « Celle de l'extension ouverte » : « classique » n'en veut pas, et
  // « une extension partout » garde le style choisi (posé par la mise en page).
  const { ambiance } = useAppearance();
  // Animations réduites (réglage de l'appli ou du système) : la bande ne défile pas.
  const moving = useMotionAllowed();
  useFicheTheme(sheet ? style : undefined, ambiance === 'extension');

  const universesBeyond = cards
    ? isUniversesBeyondSet(cards, { code: setCode, name: setInfo?.name ?? title })
    : false;
  const result = useMemo(
    () =>
      cards
        ? bannerCards(cards, setCode, prefs, {
            favorites,
            representatives,
            chosen: prefs.card,
          })
        : undefined,
    [cards, setCode, prefs, representatives, favorites],
  );

  // Ce que montre le bandeau : ton image, les illustrations qui défilent, ou une seule.
  const showImage = prefs.source === 'image' && ownImage !== undefined;
  // « Mon image » sur tout l'écran : derrière le bandeau et le contenu, cadrée.
  const screenImage = showImage && prefs.image.format === 'ecran' ? ownImage : undefined;
  const [framing, setFraming] = useState<Framing | null>(null);
  const framingOpener = useRef<HTMLElement | null>(null);
  // Pourquoi le fichier choisi avec « Changer » est refusé, dit dans la fenêtre de cadrage.
  const [replaceRefusal, setReplaceRefusal] = useState<string | null>(null);
  /** L'illustration seule d'une carte, qu'elle ait pu se charger ou non. */
  const illustrated = (card: Card): Shown | undefined => {
    const backdrop = backdropForCard(card, setInfo?.name ?? title, universesBeyond, setCode);
    return backdrop?.kind === 'illustration' ? { image: backdrop.image, card } : undefined;
  };
  const credited = (card: Card): Shown | undefined => {
    const shown = illustrated(card);
    return shown && !broken.has(shown.image) ? shown : undefined;
  };
  const scrolling = !showImage && result?.scrolling === true;
  const shownCards = result?.cards ?? [];
  // Le tapis garde un ordre stable, images cassées comprises (il les passe) : une image qui
  // casse en route ne déplace pas celles déjà à l'écran.
  const conveyor = scrolling
    ? shownCards.map(illustrated).filter((s): s is Shown => s !== undefined)
    : [];
  const strip = conveyor.filter((s) => !broken.has(s.image));
  const first = shownCards[0];
  const single = !showImage && !scrolling && first ? credited(first) : undefined;
  const singleBackdrop =
    single && backdropForCard(single.card, setInfo?.name ?? title, universesBeyond, setCode);

  // Une illustration plus haute que large (carte sans bordure, saga) se montre entière.
  const singleShape = useImageShape(single?.image);
  // L'aperçu du menu : l'illustration montrée (seule, telle quelle), ou la bande qui défile.
  let preview: BannerPreview | null = null;
  if (single) {
    preview = {
      kind: 'card',
      image: single.image,
      name: displayName(single.card),
      artist: single.card.artist,
      tall: singleShape.tall,
      source: result?.source ?? prefs.source,
    };
  } else if (strip.length > 0) {
    preview = {
      kind: 'strip',
      images: strip.slice(0, 3).map((s) => s.image),
      count: strip.length,
      source: result?.source ?? prefs.source,
    };
  }

  // Le nom de la carte choisie pour le bandeau, pour le menu.
  const chosenCard = prefs.card ? cards?.find((c) => backdropKey(c) === prefs.card) : undefined;
  const chosenName = chosenCard && displayName(chosenCard);
  let credit: ReactNode = null;
  if (single && singleBackdrop?.kind === 'illustration') {
    credit = `${displayName(single.card)} · ${singleBackdrop.credit}`;
  } else if (strip.length > 0) {
    // Une bande compte des dizaines d'artistes : le copyright reste visible, les noms se
    // déplient d'un toucher (ils restent dans la même vue, comme le veut CLAUDE.md). Le tapis
    // finit par montrer toute la source : le crédit la couvre entière, chaque ayant droit
    // d'une carte (une feuille bonus Universes Beyond comprise) une fois.
    // Les artistes par ordre alphabétique : la liste ne change pas quand on mélange l'ordre.
    const artists = artistsOf(strip.map((s) => s.card)).sort((x, y) => x.localeCompare(y, 'fr'));
    const set = { code: setCode, name: setInfo?.name ?? title };
    credit = (
      <>
        {STRIP_LABELS[result?.source ?? 'lands']} ·{' '}
        {mergeCopyrights(strip.map((s) => cardCopyright(s.card, set, universesBeyond)))}{' '}
        <button
          type="button"
          className="bandeau__artistes"
          aria-expanded={artistsShown}
          onClick={() => {
            setArtistsShown((v) => !v);
          }}
        >
          {artistsShown
            ? 'Masquer les artistes'
            : `+ ${String(artists.length)} artiste${artists.length > 1 ? 's' : ''}`}
        </button>
        {artistsShown && (
          <span className="bandeau__liste-artistes">Illustrations : {artists.join(', ')}</span>
        )}
      </>
    );
  }

  const markBroken = (url: string) => {
    setBroken((b) => new Set([...b, url]));
  };

  const year = setInfo?.releasedAt?.slice(0, 4);
  const surtitle = [setCode.toUpperCase(), universesBeyond ? 'Universes Beyond' : null, year]
    .filter(Boolean)
    .join(' · ');

  const closeMenu = () => {
    setMenuAnchor(null);
    menuButton.current?.focus();
  };

  /** Retient d'où la fenêtre de cadrage est ouverte (un bouton du menu), pour y rendre le focus. */
  const rememberOpener = () => {
    if (framing === null && document.activeElement instanceof HTMLElement)
      framingOpener.current = document.activeElement;
  };

  /**
   * Importer une image (un fichier, ou le presse-papiers) : elle est gardée entière, seulement
   * réduite si elle est très grande, et la fenêtre « Cadrer mon image » s'ouvre aussitôt. Rien
   * n'est enregistré avant « Enregistrer » : « Annuler » laisse l'ancienne image.
   */
  const importImage = (file: Blob, replacing = false) => {
    rememberOpener();
    const name = file instanceof File && file.name !== '' ? file.name : null;
    void shrinkImage(file, MAX_IMAGE_SIDE).then((image) => {
      const refusal = backgroundRefusal(image);
      // « Changer », dans la fenêtre : le refus s'y dit (le menu, dessous, est caché), et l'image
      // qu'on cadrait reste.
      if (refusal !== null && replacing) {
        setReplaceRefusal(REFUSAL_MESSAGES[refusal]);
        return;
      }
      // Un fichier refusé (pas une image, trop lourd) : le message de l'enregistrement le dit.
      // Sans de quoi montrer une image de l'appareil (très vieux navigateur), pas de fenêtre :
      // l'image est gardée avec le cadrage du moment.
      if (refusal !== null || !images.canCrop) {
        void images.save({ code: setCode }, title, image);
        return;
      }
      const url = URL.createObjectURL(image);
      setReplaceRefusal(null);
      setFraming((previous) => {
        if (previous?.kind === 'import') URL.revokeObjectURL(previous.url);
        return { kind: 'import', blob: image, url, name };
      });
    });
  };
  const closeFraming = () => {
    if (framing?.kind === 'import') URL.revokeObjectURL(framing.url);
    setFraming(null);
    setReplaceRefusal(null);
    // Le focus revient au bouton du menu d'où la fenêtre a été ouverte, s'il est encore là.
    if (framingOpener.current?.isConnected) framingOpener.current.focus();
    framingOpener.current = null;
  };
  const saveFraming = (frame: ImageFrame) => {
    if (framing?.kind === 'import') void images.save({ code: setCode }, title, framing.blob);
    update({ source: 'image', image: frame });
    closeFraming();
    // Le bandeau est appliqué tel que l'aperçu le montrait : le menu se referme, on le voit.
    closeMenu();
  };
  /**
   * La page de l'extension sur cet écran : la largeur de la zone de contenu (sans le menu de
   * gauche d'un ordinateur) et la hauteur de la fenêtre. Pas la largeur du bandeau : sur une
   * tablette, il a des marges, et l'aperçu serait plus étroit que l'écran.
   */
  const measurePage = useCallback(
    () => ({
      width: (header.current?.closest('.layout__main')?.clientWidth ?? 0) || window.innerWidth,
      height: window.innerHeight,
    }),
    [],
  );
  const framedImage = framing?.kind === 'import' ? framing.url : ownImage;

  const classes = ['bandeau', `bandeau--${style.tone}`];
  if (compact) classes.push('bandeau--compact');
  if (screenImage) classes.push('bandeau--ecran');
  if (showImage || single || strip.length > 0) classes.push('bandeau--illustre');

  return (
    <>
      {screenImage && <ScreenBackdrop image={screenImage} frame={prefs.image} style={style} />}
      <header
        ref={header}
        className={classes.join(' ')}
        style={
          {
            '--bandeau-rgb': style.gradient.join(' '),
            '--bandeau-fond': style.background,
            '--bandeau-titre': style.title,
            '--bandeau-accent': style.accent,
            '--bandeau-police': style.font ? FONT_FAMILIES[style.font] : 'var(--police-titres)',
          } as React.CSSProperties
        }
      >
        {showImage && !screenImage && <BannerFrame image={ownImage} frame={prefs.image} />}
        {single && (
          <img
            className={`bandeau__image${singleShape.tall ? ' bandeau__image--entiere' : ''}`}
            src={single.image}
            alt=""
            onLoad={singleShape.onLoad}
            onError={() => {
              markBroken(single.image);
            }}
          />
        )}
        {strip.length > 0 && (
          <BannerConveyor
            items={conveyor}
            broken={broken}
            secondsPerCard={SECONDS_PER_CARD[prefs.speed]}
            moving={moving}
            onBroken={markBroken}
          />
        )}
        <div className="bandeau__voile" aria-hidden="true" />
        <div className="bandeau__contenu">
          <div className="bandeau__haut">
            <Link to={back?.to ?? '/'}>← {back?.label ?? 'Extensions'}</Link>
            {actions}
            <button
              ref={menuButton}
              type="button"
              className="bandeau__menu"
              aria-label="Bandeau de l’extension"
              aria-haspopup="dialog"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setBannerBottom(header.current?.getBoundingClientRect().bottom ?? null);
                setMenuAnchor({ top: r.bottom + 8, right: window.innerWidth - r.right });
              }}
            >
              <svg
                aria-hidden="true"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="9" cy="10" r="2" />
                <path d="M21 16l-5-5-9 9" />
              </svg>
            </button>
          </div>
          <div className="bandeau__bloc">
            <p className="bandeau__surtitre">
              {setInfo && (
                // Symbole de l'extension fourni par Scryfall, affiché tel quel sur une pastille.
                <span className="bandeau__symbole">
                  <img src={setInfo.iconSvgUri} alt="" width={20} height={20} />
                </span>
              )}
              <span>{surtitle}</span>
            </p>
            <h2
              id={titleId}
              className={`bandeau__titre${style.uppercase ? ' bandeau__titre--capitales' : ''}`}
            >
              {logo ? <img className="bandeau__logo" src={logo.url} alt={title} /> : title}
            </h2>
            {credit && <p className="bandeau__credit">{credit}</p>}
          </div>
        </div>
      </header>

      {menuOpen && (
        <BannerMenu
          anchor={menuAnchor}
          bannerBottom={bannerBottom}
          setName={title}
          prefs={prefs}
          favoriteCount={favorites.length}
          sheetCount={representatives?.length ?? 0}
          chosenName={chosenName}
          onPickCard={() => {
            setMenuAnchor(null);
            onPickCard?.();
          }}
          styles={sheet?.styles ?? []}
          scrolling={scrolling}
          preview={preview}
          canShuffle={strip.length > 1}
          ownImage={ownImage}
          imageMessage={images.message}
          logos={logos.logos}
          logoMessage={logos.message}
          undo={offeredUndo}
          onChange={update}
          onRedraw={() => {
            update({ seed: Math.random() });
          }}
          onPickRepresentatives={() => {
            setMenuAnchor(null);
            onPickRepresentatives?.();
          }}
          onImportImage={importImage}
          onFrameImage={() => {
            rememberOpener();
            setFraming({ kind: 'saved' });
          }}
          onResetImage={() => {
            void images.reset({ code: setCode }).then((removed) => {
              if (!removed) return;
              setUndo({
                target: 'image',
                message: 'Image retirée',
                onUndo: () => {
                  setUndo(null);
                  void images.restore({ code: setCode }, removed);
                },
              });
            });
          }}
          onAddLogos={(files) => {
            void logos.add(files).then((first) => {
              if (first) update({ logo: first });
            });
          }}
          onRemoveLogo={(id) => {
            const wasShown = prefs.logo === id;
            if (wasShown) update({ logo: null });
            void logos.remove(id).then((removed) => {
              if (!removed) return;
              setUndo({
                target: 'logo',
                message: 'Logo retiré',
                onUndo: () => {
                  setUndo(null);
                  void logos.restore(removed).then((back) => {
                    if (back && wasShown) update({ logo: removed.id });
                  });
                },
              });
            });
          }}
          onLogoMessage={logos.setMessage}
          onClose={closeMenu}
        />
      )}

      {framing && framedImage && (
        <FrameDialog
          // Une autre image (« Changer ») : la fenêtre repart de ses réglages proposés.
          key={framedImage}
          image={framedImage}
          name={framing.kind === 'import' ? framing.name : prefs.image.name}
          style={style}
          initial={prefs.image}
          fresh={framing.kind === 'import'}
          setName={title}
          page={{
            tab,
            back: back?.label ?? 'Extensions',
            surtitle,
            title,
            symbol: setInfo?.iconSvgUri,
            logo: logo?.url,
            compact,
            cards,
          }}
          measurePage={measurePage}
          message={replaceRefusal}
          onReplace={(file) => {
            importImage(file, true);
          }}
          onSave={saveFraming}
          onCancel={closeFraming}
        />
      )}
    </>
  );
}
