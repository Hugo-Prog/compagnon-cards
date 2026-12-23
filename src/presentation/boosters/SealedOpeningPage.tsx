import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useParams } from 'react-router';
import type { SealedOpening } from '../../application/boosters/open-sealed';
import type { Card } from '../../domain/cards/card';
import { openingBacks } from '../../domain/boosters/card-back';
import { boosterNumber, nextUnopened, wrapIndex } from '../../domain/boosters/carousel';
import {
  gestureOutcome,
  sealedPlan,
  SEAL_TOUCHES,
  type BoosterPlan,
  type Gesture,
  type OpeningEffect,
} from '../../domain/boosters/opening-effects';
import { revealOrder } from '../../domain/boosters/reveal-order';
import { revealRarity } from '../../domain/boosters/reveal-rarity';
import { sealedReport } from '../../domain/boosters/sealed-report';
import { sachetIllustrations, type SachetArt } from '../../domain/boosters/sachet-art';
import { resolvePool, type Pool } from '../../domain/collection/pool';
import { isUniversesBeyondSet } from '../../domain/game/card-backdrop';
import { seededRandom } from '../../domain/recommendation/random';
import { signatureOf } from '../../domain/sets/set-keywords';
import { defaultStyle, styleOf } from '../../domain/sets/set-style';
import { useAppearance } from '../app/appearance';
import { myCardsPath, poolPath } from '../app/paths';
import { useCollectionStore, useServices } from '../app/services';
import { useSetFavorites } from '../backdrop/backdrop-favorites';
import { useSetImages } from '../backdrop/use-set-images';
import { loadBannerPrefs } from '../banner/banner-prefs';
import { useSetKeywords } from '../banner/keyword-edits';
import { bannerVariables } from '../banner/set-look';
import { useChosenFiche, useFicheTheme } from '../banner/use-fiche-theme';
import { useCardsOfSets } from '../cards/use-set-cards';
import { BoosterCarousel } from './BoosterCarousel';
import { OPENING_EFFECTS } from './effects/effects';
import { OpeningStage } from './effects/OpeningStage';
import { FaceDownPile } from './FaceDownPile';
import { GestureGuide } from './GestureGuide';
import { hasSeenGestureGuide, markGestureGuideSeen } from './gesture-guide';
import { hasOpenedBooster, markBoosterOpened } from './opened-sets';
import { PileScreen } from './PileScreen';
import { Sachet, sachetWindow } from './Sachet';
import { BoosterSummary } from './reveal/BoosterSummary';
import { usePreloadedImage } from './reveal/preload-image';
import { cardSides, revealAnnouncement, type RevealCard } from './reveal/reveal-card';
import { RevealView } from './reveal/RevealView';
import { SealedBilan } from './reveal/SealedBilan';
import { SachetGestureZone } from './SachetGestureZone';
import { forgetOpened, markOpened, openedBoosters } from './sealed-session';
import { progressLabel, progressStep } from './sealed-progress';
import { useCanHover, useMotionAllowed } from './use-media';
import { useSachetTilt } from './use-sachet-tilt';
import { useSealedOpening } from './use-sealed-opening';
import { useStartSealed } from './use-start-sealed';

/*
 * L'écran d'ouverture d'un scellé simulé, en plein écran (sans menu ni cadre de l'extension) :
 * les 6 boosters du lot tournent en carrousel, celui du milieu est celui qu'on ouvre, du
 * doigt (un geste choisit l'effet) ou avec « Ouvrir » (l'effet prévu par le plan du scellé).
 * Après l'effet, ses cartes attendent face cachée, en une grande pile : la toucher retourne la
 * première, puis chaque toucher retourne la suivante, en grand ; le résumé du booster les montre
 * toutes, et mène au booster suivant. « Tout dévoiler », sous la pile puis sous la carte, mène
 * droit à ce résumé. Après le dernier booster : le bilan du scellé. Le bouton en haut à gauche
 * ramène au lot, dont les cartes sont déjà rangées.
 */

/**
 * Où en est l'écran : on choisit un booster, il s'ouvre, ses cartes attendent face cachée (la
 * pile, en grand), se révèlent une à une (`run` relance la révélation avec « Revoir une à
 * une »), le résumé du booster, puis le bilan du scellé.
 */
type Phase =
  | { kind: 'choix' }
  | { kind: 'ouverture'; index: number; effect: OpeningEffect; charged: boolean }
  | { kind: 'pret'; index: number }
  | { kind: 'revelation'; index: number; run: number }
  | { kind: 'resume'; index: number }
  | { kind: 'bilan' };

/** Un plan de secours, si le plan du scellé n'a pas d'entrée pour ce booster. */
const NO_PLAN: BoosterPlan = { effect: 'tirer', seal: false };

/**
 * « Passer » n'agit qu'après ce délai (ms) : le second clic d'un double-clic sur « Ouvrir »
 * (ou d'un double toucher) tomberait sinon sur « Passer », et l'effet ne se verrait pas.
 */
export const SKIP_DELAY_MS = 400;

/** Ce que dit chaque segment du fil d'Ariane aux lecteurs d'écran. */
const STEP_LABELS = { ouvert: 'ouvert', 'en-cours': 'en cours', 'a-ouvrir': 'à ouvrir' } as const;

/** La mention courte de contenu de fan, comme sur l'écran de partie. */
const FAN_NOTICE = 'Contenu de fan non officiel';

/** L'écran d'ouverture (route `extensions/:code/scelle/:poolId`). */
export function SealedOpeningPage() {
  const params = useParams();
  const setCode = (params.code ?? '').toLowerCase();
  const poolId = params.poolId ?? '';
  const state = useSealedOpening(poolId);
  const back = poolPath(setCode, poolId);

  if (state.status === 'ready') {
    // Une nouvelle ouverture change de lot : l'écran repart de zéro.
    return (
      <OpeningScreen
        key={poolId}
        setCode={setCode}
        poolId={poolId}
        pool={state.pool}
        opening={state.opening}
      />
    );
  }

  let message: string;
  switch (state.status) {
    case 'loading':
      message = 'Préparation des boosters…';
      break;
    case 'missing':
      message = 'Ce lot n’existe plus : ses boosters ne peuvent pas être rouverts.';
      break;
    case 'no-seed':
      message = 'Ce lot n’a pas été ouvert par l’appli : il n’y a pas de boosters à rouvrir.';
      break;
    case 'no-profile':
      message = 'La composition des boosters de cette extension n’est plus décrite.';
      break;
    case 'empty':
      message =
        'Ce lot simulé est vide : il n’y a pas de boosters à rouvrir. Tu peux le supprimer, puis lancer un nouveau scellé simulé depuis « Mes cartes ».';
      break;
    case 'changed':
      message =
        'Ces boosters ne peuvent plus être rouverts à l’identique : la liste des cartes de l’extension a changé depuis l’ouverture, ou le lot a été modifié. Les cartes restent dans le lot.';
      break;
    case 'error':
      message =
        'Les cartes de l’extension n’ont pas pu être chargées. Vérifie ta connexion, puis réessaie.';
      break;
  }
  return (
    <main className="scelle scelle--attente">
      <header className="scelle__entete">
        <Link
          to={state.status === 'missing' ? myCardsPath(setCode) : back}
          className="scelle__retour"
          aria-label={state.status === 'missing' ? 'Retour à Mes cartes' : 'Retour au lot'}
        >
          <span aria-hidden="true">‹</span>
        </Link>
        <h1 className="scelle__titre">Scellé simulé</h1>
      </header>
      <p className="scelle__message" role={state.status === 'loading' ? 'status' : 'alert'}>
        {message}
      </p>
      <small className="scelle__mention">{FAN_NOTICE}</small>
    </main>
  );
}

function OpeningScreen({
  setCode,
  poolId,
  pool,
  opening,
}: {
  setCode: string;
  poolId: string;
  /** Le lot, quand il a été relu (écran rechargé) ; sinon, celui du store de « Mes cartes ». */
  pool: Pool | undefined;
  opening: SealedOpening;
}) {
  const { setStyles } = useServices();
  const sheet = setStyles[setCode];
  const { cards, setInfo } = useCardsOfSets(setCode, opening.extraSets);
  const setName = setInfo?.name ?? setCode.toUpperCase();
  const count = opening.boosters.length;
  const storedPool = useCollectionStore((s) => s.pools.find((p) => p.id === poolId));
  const poolName = storedPool?.name ?? pool?.name;

  // Le style de l'extension (celui choisi dans son bandeau), sur le sachet et sur l'écran.
  const bannerSetting = useMemo(() => loadBannerPrefs()[setCode], [setCode]);
  const style = useMemo(
    () => styleOf(sheet, bannerSetting?.style) ?? defaultStyle((cards ?? []).map((c) => c.colors)),
    [sheet, bannerSetting?.style, cards],
  );
  const { ambiance } = useAppearance();
  const chosen = useChosenFiche();
  useFicheTheme(ambiance === 'extension' && sheet ? style : chosen, true);

  const favorites = useSetFavorites(setCode);
  const images = useSetImages([{ code: setCode }]);
  const ownImage = images.imageOf({ code: setCode });
  // Les mots-clés de la fiche (sinon ceux du nom), et les noms qui reviennent dans les cartes de
  // l'extension seule : les feuilles bonus n'y comptent pas, pour que les sachets trouvent les
  // mêmes mots-clés que le bandeau, avant comme après leur chargement. Les mots ajoutés ou
  // retirés dans les Réglages comptent, comme pour le bandeau.
  const keywords = useSetKeywords(sheet, setName, cards, setCode);
  const arts = useMemo<SachetArt[]>(
    () =>
      cards
        ? sachetIllustrations({
            cards,
            setCode,
            seed: opening.seed,
            count,
            banner: bannerSetting && { ...bannerSetting, chosen: bannerSetting.card },
            favorites,
            representatives: sheet?.representatives,
            hasOwnImage: ownImage !== undefined,
            keywords,
          })
        : [],
    [cards, setCode, opening.seed, count, bannerSetting, favorites, sheet, ownImage, keywords],
  );
  const universesBeyond = useMemo(
    () => isUniversesBeyondSet(cards ?? ([] as Card[]), { code: setCode, name: setName }),
    [cards, setCode, setName],
  );

  // Le plan du scellé : l'effet d'« Ouvrir » pour chaque booster, et ceux qui ont un sceau. Le
  // « tout premier booster de l'extension » se lit à l'arrivée sur l'écran : la première
  // ouverture pose le drapeau aussitôt. Rejouer la même ouverture garde donc le même plan.
  const [firstEver] = useState(() => !hasOpenedBooster(setCode));
  const plan = useMemo(
    () => sealedPlan(opening.seed, signatureOf(sheet), { firstEver, count }),
    [opening.seed, sheet, firstEver, count],
  );
  const byId = useMemo(() => new Map((cards ?? []).map((c) => [c.id, c])), [cards]);
  // Les cartes de chaque booster, dans l'ordre où elles seront révélées, avec leur dos.
  const boosterCards = useMemo<RevealCard[][]>(() => {
    const backOf = openingBacks(
      opening.boosters.flatMap((b) => b.flatMap((o) => byId.get(o.cardId) ?? [])),
    );
    return opening.boosters.map((booster) =>
      revealOrder(booster, (id) => byId.get(id)).map((o, i) => {
        const card = byId.get(o.cardId);
        return {
          key: `${String(i)}-${o.cardId}`,
          cardId: o.cardId,
          card,
          foil: o.foil,
          back: backOf(o.cardId),
          rarity: revealRarity(card?.rarity, o.foil),
        };
      }),
    );
  }, [byId, opening.boosters]);

  const motion = useMotionAllowed();
  const canHover = useCanHover();
  const scene = useRef<HTMLDivElement>(null);
  const startNew = useStartSealed(setCode);

  // Le premier booster encore fermé vient au milieu ; tous ouverts (retour sur l'écran) : le
  // bilan.
  const [opened, setOpened] = useState(() => openedBoosters(poolId));
  const [position, setPosition] = useState(() => {
    const first = opened.has(0) ? nextUnopened(0, opened, count) : 0;
    return first ?? 0;
  });
  const [phase, setPhase] = useState<Phase>(() =>
    opened.size >= count ? { kind: 'bilan' } : { kind: 'choix' },
  );
  const [sealTouches, setSealTouches] = useState<Readonly<Record<number, number>>>({});
  // Le guide des gestes : au premier scellé, jusqu'à la première ouverture.
  const [guide, setGuide] = useState(() => !hasSeenGestureGuide());
  const current = wrapIndex(position, count);
  const done = opened.size >= count;
  const [announce, setAnnounce] = useState('');
  // « Passer » devient actif peu après le début de l'effet (voir `SKIP_DELAY_MS`).
  const [skipReady, setSkipReady] = useState(false);
  useEffect(() => {
    if (phase.kind !== 'ouverture') return;
    const timer = setTimeout(() => {
      setSkipReady(true);
    }, SKIP_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [phase]);
  // Le bouton principal reprend le focus du clavier quand on revient au carrousel depuis le
  // résumé (« Booster n sur 6 ») ou le bilan (« Rejouer ») : le bouton qui l'avait disparaît.
  const mainButton = useRef<HTMLButtonElement>(null);
  const focusMain = useRef(false);
  useEffect(() => {
    if (phase.kind !== 'choix' || !focusMain.current) return;
    focusMain.current = false;
    mainButton.current?.focus();
  }, [phase]);
  const choosing = phase.kind === 'choix';
  // L'image de la première carte du booster est demandée dès qu'il s'ouvre : elle se retourne
  // toute seule quand on touche la pile, et doit être là (les suivantes se chargent une à une
  // pendant la révélation).
  const aboutToReveal = phase.kind === 'ouverture' || phase.kind === 'pret';
  usePreloadedImage(aboutToReveal ? cardSides(boosterCards[phase.index]?.[0]?.card)[0] : undefined);
  // Le rang du booster en cours dans l'ordre d'ouverture (pas sa place dans le carrousel) : le
  // 1er ouvert est « Booster 1 sur 6 », même s'il est le 4e sachet. Le booster en cours compte
  // parmi les ouverts dès la fin de son effet : on le retire pour garder son rang.
  const inProgressOpened = 'index' in phase && opened.has(phase.index);
  const openedBefore = opened.size - (inProgressOpened ? 1 : 0);
  const number = boosterNumber(openedBefore, count);
  const currentPlan = plan[current] ?? NO_PLAN;
  const sealed = currentPlan.seal && !opened.has(current);

  /** Lance l'effet d'ouverture du booster du milieu. */
  const startOpening = (effect: OpeningEffect, charged: boolean) => {
    markBoosterOpened(setCode);
    if (guide) {
      markGestureGuideSeen();
      setGuide(false);
    }
    setSkipReady(false);
    setPhase({ kind: 'ouverture', index: current, effect, charged });
    setAnnounce(`Ouverture du booster ${String(number)} : ${OPENING_EFFECTS[effect].label}.`);
  };

  /** Un geste sur le sachet du milieu, ou le bouton « Ouvrir ». */
  const onGesture = (gesture: Gesture | 'ouvrir') => {
    if (!choosing || done || opened.has(current)) return;
    // Le hasard d'un geste (tirer ou couper le haut) vient de la graine : rejouable.
    const random = seededRandom(`${opening.seed}/geste/${String(current)}`);
    const outcome = gestureOutcome(gesture, currentPlan, sealTouches[current] ?? 0, random);
    if (outcome.kind === 'rien') return;
    if (outcome.kind === 'sceau') {
      setSealTouches({ ...sealTouches, [current]: outcome.touches });
      setAnnounce(
        `Le sceau se fissure : ${String(outcome.touches)} toucher sur ${String(SEAL_TOUCHES)}.`,
      );
      return;
    }
    startOpening(outcome.effect, gesture === 'appui-long');
  };

  const tilt = useSachetTilt({
    scene,
    enabled: motion && choosing,
    canHover,
    onShake: () => {
      onGesture('secousse');
    },
  });

  /** L'effet est fini (ou passé) : le booster est ouvert, ses cartes attendent face cachée. */
  const finishOpening = () => {
    if (phase.kind !== 'ouverture') return;
    const index = phase.index;
    setOpened(markOpened(poolId, index));
    setPhase({ kind: 'pret', index });
    const total = boosterCards[index]?.length ?? 0;
    setAnnounce(
      `Booster ${String(number)} ouvert : ${String(total)} cartes face cachée, prêtes à être révélées.`,
    );
  };

  /** La révélation commence (ou recommence) : la première carte du booster se retourne. */
  const revealFirst = (index: number, run: number) => {
    const revealed = boosterCards[index] ?? [];
    const first = revealed[0];
    if (!first) {
      // Un booster sans carte (profil sans emplacement possible) : rien à retourner.
      setPhase({ kind: 'resume', index });
      setAnnounce('Résumé du booster.');
      return;
    }
    setPhase({ kind: 'revelation', index, run });
    setAnnounce(revealAnnouncement(first, 1, revealed.length));
  };

  /** La pile est touchée : sa première carte se retourne, en grand. */
  const startReveal = () => {
    if (phase.kind !== 'pret') return;
    revealFirst(phase.index, 0);
  };

  /** La révélation est finie (ou passée avec « Résumé ») : le résumé du booster. */
  const showSummary = () => {
    if (phase.kind !== 'revelation') return;
    setPhase({ kind: 'resume', index: phase.index });
    setAnnounce('Résumé du booster.');
  };

  /**
   * « Tout dévoiler », devant la pile ou pendant la révélation : le résumé du booster, avec
   * toutes ses cartes, sans les retourner une à une. Rien n'est tiré au sort ni enregistré ici :
   * les cartes viennent de la graine du lot, et le booster compte parmi les ouverts depuis la fin
   * de son effet (`finishOpening`), exactement comme après la dernière carte.
   */
  const revealAll = () => {
    if (phase.kind !== 'pret' && phase.kind !== 'revelation') return;
    const total = boosterCards[phase.index]?.length ?? 0;
    setPhase({ kind: 'resume', index: phase.index });
    setAnnounce(`Les ${String(total)} cartes du booster sont dévoilées : résumé du booster.`);
  };

  /** « Revoir une à une » : la révélation reprend à la première carte. */
  const reviewOneByOne = () => {
    if (phase.kind !== 'resume') return;
    revealFirst(phase.index, Date.now());
  };

  /** Le prochain booster fermé, après celui qu'on vient d'ouvrir. */
  const following = 'index' in phase ? nextUnopened(phase.index, opened, count) : undefined;

  /** « Booster n+1 sur 6 » : le carrousel tourne jusqu'à lui ; après le dernier, le bilan. */
  const nextBooster = () => {
    if (phase.kind !== 'resume') return;
    if (following === undefined) {
      setPhase({ kind: 'bilan' });
      setAnnounce(`Les ${String(count)} boosters sont ouverts : leurs cartes sont dans le lot.`);
      return;
    }
    focusMain.current = true;
    setPhase({ kind: 'choix' });
    // On tourne vers l'avant jusqu'au prochain booster fermé.
    setPosition(position + wrapIndex(following - phase.index, count));
    setAnnounce(`Booster ${String(number + 1)} sur ${String(count)}, prêt à être ouvert.`);
  };

  /**
   * « Rejouer la même ouverture » : la même graine, donc les mêmes boosters, les mêmes sachets
   * et le même plan d'effets ; aucun nouveau lot. Le carrousel reprend à l'écran de départ.
   */
  const replay = () => {
    forgetOpened(poolId);
    setOpened(new Set());
    setSealTouches({});
    setPosition(0);
    focusMain.current = true;
    setPhase({ kind: 'choix' });
    setAnnounce(`Même ouverture : les ${String(count)} boosters sont de nouveau fermés.`);
  };

  const styleVariables = bannerVariables(style);
  const sachetOf = (index: number, intact = false) => (
    <Sachet
      art={arts[index]}
      ownImage={ownImage}
      setCode={setCode}
      setName={setName}
      iconSvgUri={setInfo?.iconSvgUri}
      style={style}
      universesBeyond={universesBeyond}
      cardCount={opening.boosters[index]?.length ?? 0}
      opened={!intact && opened.has(index)}
      animated={motion}
      seal={
        plan[index]?.seal === true && (intact || !opened.has(index))
          ? (sealTouches[index] ?? 0)
          : undefined
      }
    />
  );
  const renderSachet = (index: number) => {
    if (phase.kind === 'ouverture' && phase.index === index) {
      return (
        <OpeningStage
          effect={phase.effect}
          motion={motion}
          charged={phase.charged}
          styleVariables={styleVariables}
          sachet={sachetOf(index, true)}
          pile={<FaceDownPile cards={boosterCards[index] ?? []} />}
          onDone={finishOpening}
        />
      );
    }
    if (index === current && choosing && !opened.has(index)) {
      return (
        <SachetGestureZone enabled={!done} onGesture={onGesture} motion={motion} guide={guide}>
          {sachetOf(index)}
        </SachetGestureZone>
      );
    }
    return sachetOf(index);
  };

  const back = poolPath(setCode, poolId);
  const showBilan = phase.kind === 'bilan' || (choosing && done);
  // Le titre donne le rang du booster en cours dans l'ordre d'ouverture (voir `number`), au
  // carrousel, pendant l'ouverture, la révélation et le résumé.
  const title = showBilan
    ? 'Ton scellé est prêt'
    : `Booster ${String(number)} sur ${String(count)}`;

  let body: ReactNode;
  if (showBilan) {
    body = (
      <SealedBilan
        setCode={setCode}
        setName={setName}
        iconSvgUri={setInfo?.iconSvgUri}
        styleVariables={styleVariables}
        banner={sachetWindow({ art: arts[0], ownImage, setName, setCode, universesBeyond })}
        poolId={poolId}
        poolName={poolName}
        report={sealedReport(opening.boosters, (id) => byId.get(id))}
        cardOf={(id) => byId.get(id)}
        contents={resolvePool(opening.entries, cards ?? [])}
        source={opening.source}
        onReplay={replay}
        onNew={() => {
          void startNew.start();
        }}
        newBusy={startNew.busy}
        newError={startNew.error}
      />
    );
  } else if (phase.kind === 'pret') {
    body = (
      <PileScreen
        cards={boosterCards[phase.index] ?? []}
        onReveal={startReveal}
        onRevealAll={revealAll}
      />
    );
  } else if (phase.kind === 'revelation') {
    body = (
      <RevealView
        key={`${String(phase.index)}-${String(phase.run)}`}
        cards={boosterCards[phase.index] ?? []}
        onFinish={showSummary}
        onRevealAll={revealAll}
        onAnnounce={setAnnounce}
      />
    );
  } else if (phase.kind === 'resume') {
    body = (
      <BoosterSummary
        cards={boosterCards[phase.index] ?? []}
        nextLabel={
          following === undefined
            ? 'Voir le bilan'
            : `Booster ${String(number + 1)} sur ${String(count)}`
        }
        onReview={reviewOneByOne}
        onNext={nextBooster}
      />
    );
  } else {
    // Pendant une ouverture, le booster en cours n'a pas encore sa pastille « Ouvert ».
    const shownOpened =
      phase.kind === 'choix' ? opened : new Set([...opened].filter((i) => i !== phase.index));
    body = (
      <>
        {tilt.shaking && (
          <p className="scelle__bulle" role="status">
            Secoue-le pour l’ouvrir !
          </p>
        )}

        <BoosterCarousel
          count={count}
          position={position}
          onPositionChange={setPosition}
          opened={shownOpened}
          motion={motion}
          scene={scene}
          onScenePointerMove={tilt.onPointerMove}
          onScenePointerLeave={tilt.onPointerLeave}
          shaking={tilt.shaking}
          locked={!choosing}
          renderSachet={renderSachet}
        />

        {choosing && guide && <GestureGuide />}
        {choosing && sealed && (
          <p className="scelle__aide">
            Un sceau de cire ferme ce booster : touche-le trois fois pour le briser.
          </p>
        )}

        <div className="scelle__actions">
          {tilt.askPermission && (
            <button
              type="button"
              className="button-secondary scelle__inclinaison"
              onClick={() => {
                void tilt.requestPermission();
              }}
            >
              Activer l’inclinaison
            </button>
          )}
          <MainButton
            buttonRef={mainButton}
            skipReady={skipReady}
            opening={phase.kind === 'ouverture'}
            alreadyOpened={opened.has(current)}
            onOpen={() => {
              onGesture('ouvrir');
            }}
            onSkip={finishOpening}
          />
        </div>
      </>
    );
  }

  const badgeBelow = phase.kind === 'pret' || phase.kind === 'revelation';
  return (
    <main className={`scelle scelle--${phase.kind}${motion ? '' : ' scelle--fondu'}`}>
      <header className="scelle__entete">
        <Link to={back} className="scelle__retour" aria-label="Retour au lot">
          <span aria-hidden="true">‹</span>
        </Link>
        <div className="scelle__progression">
          <h1 className="scelle__titre">{title}</h1>
          {!showBilan && (
            <ol className="scelle__barres" aria-label={progressLabel(openedBefore, count)}>
              {Array.from({ length: count }, (_, i) => {
                const step = progressStep(i, openedBefore, count);
                return (
                  <li
                    key={i}
                    className={`scelle__barre scelle__barre--${step}`}
                    aria-current={step === 'en-cours' ? 'step' : undefined}
                  >
                    <span className="visually-hidden">
                      {`Booster ${String(i + 1)} ${STEP_LABELS[step]}`}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        {phase.kind === 'revelation' ? (
          <button type="button" className="scelle__passer" onClick={showSummary}>
            Résumé <span aria-hidden="true">›</span>
          </button>
        ) : (
          !showBilan &&
          !badgeBelow && <span className="badge-simulation">Simulation approximative</span>
        )}
      </header>
      {/* Pendant la révélation, « Résumé › » prend la place du badge dans l'en-tête : le badge
          passe juste dessous, pour que « Simulation approximative » reste toujours en vue (le
          bilan a son propre badge). Il y est déjà devant la pile face cachée : il ne saute pas
          quand la première carte se retourne, et le titre garde sa place sur un écran étroit. */}
      {badgeBelow && (
        <p className="scelle__simulation">
          <span className="badge-simulation">Simulation approximative</span>
        </p>
      )}

      {body}

      <p className="visually-hidden" role="status">
        {announce}
      </p>
      <small className="scelle__mention">{FAN_NOTICE}</small>
    </main>
  );
}

/**
 * Le bouton principal, toujours le même élément (le focus du clavier y reste) : « Ouvrir »,
 * puis « Passer » pendant l'effet (qui le termine aussitôt, passé `SKIP_DELAY_MS`). Ensuite,
 * c'est la pile de cartes qui sert de bouton.
 */
function MainButton({
  buttonRef,
  skipReady,
  opening,
  alreadyOpened,
  onOpen,
  onSkip,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  /** Faux juste après « Ouvrir » : un second clic trop rapproché ne passe pas l'effet. */
  skipReady: boolean;
  /** Vrai pendant l'effet d'ouverture. */
  opening: boolean;
  alreadyOpened: boolean;
  onOpen: () => void;
  onSkip: () => void;
}) {
  if (!opening) {
    return (
      <button
        ref={buttonRef}
        type="button"
        className="scelle__ouvrir"
        disabled={alreadyOpened}
        onClick={onOpen}
      >
        {alreadyOpened ? 'Déjà ouvert' : 'Ouvrir'}
      </button>
    );
  }
  // `aria-disabled` plutôt que `disabled` : le bouton garde le focus du clavier.
  const waiting = !skipReady;
  return (
    <button
      ref={buttonRef}
      type="button"
      className="scelle__ouvrir scelle__ouvrir--passer"
      aria-disabled={waiting || undefined}
      onClick={() => {
        if (!waiting) onSkip();
      }}
    >
      Passer
    </button>
  );
}
