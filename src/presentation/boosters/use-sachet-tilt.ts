import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import {
  deviceTilt,
  FLAT_TILT,
  isStrongShake,
  motionForce,
  pointerTilt,
  recentSamples,
  type MotionSample,
  type Tilt,
} from '../../domain/boosters/tilt';
import {
  requestTilt,
  storedTiltAnswer,
  tiltNeedsPermission,
  tiltSupported,
} from './tilt-permission';

/*
 * Le sachet du milieu réagit : sur ordinateur, il penche vers la souris et un reflet glisse sur
 * ses soudures ; sur téléphone, il suit l'inclinaison de l'appareil, et une agitation forte fait
 * apparaître « Secoue-le pour l'ouvrir ! » ; secoué encore pendant que la bulle est là, il
 * s'ouvre (`onShake`). Les valeurs sont posées en variables CSS sur la
 * scène (`--incl-x`, `--incl-y`, `--reflet`), sans redessiner l'écran à chaque mouvement. Tout
 * est coupé quand on réduit les animations.
 */

/** Combien de temps la bulle « Secoue-le pour l'ouvrir ! » reste affichée (ms). */
export const SHAKE_BUBBLE_MS = 2800;

/** Où en est l'inclinaison au téléphone. */
export type TiltPermission =
  /** Rien à demander (ordinateur, Android) ou déjà accordée. */
  | 'inutile'
  /** iPhone, jamais demandée : le bouton « Activer l'inclinaison » est proposé. */
  | 'a-demander'
  /** Refusée : on n'insiste pas. */
  | 'refusee';

/** Pose l'inclinaison en variables CSS sur l'élément. */
function applyTilt(element: HTMLElement | null, tilt: Tilt): void {
  if (!element) return;
  element.style.setProperty('--incl-x', `${String(tilt.rotateX)}deg`);
  element.style.setProperty('--incl-y', `${String(tilt.rotateY)}deg`);
  element.style.setProperty('--reflet', `${String(tilt.glare)}%`);
}

/** Pose une inclinaison à la prochaine image du navigateur, une seule par image. */
function scheduleTilt(frame: { id: number | null }, element: HTMLElement | null, tilt: Tilt): void {
  if (frame.id !== null) cancelAnimationFrame(frame.id);
  frame.id = requestAnimationFrame(() => {
    frame.id = null;
    applyTilt(element, tilt);
  });
}

function initialPermission(): TiltPermission {
  if (!tiltNeedsPermission()) return 'inutile';
  const answer = storedTiltAnswer();
  if (answer === 'refusee') return 'refusee';
  return answer === 'accordee' ? 'inutile' : 'a-demander';
}

export function useSachetTilt({
  scene,
  enabled,
  canHover,
  onShake,
}: {
  /** La scène du carrousel : elle porte les variables, son sachet actif les lit. */
  scene: RefObject<HTMLElement | null>;
  /** Faux quand on réduit les animations : le sachet reste droit. */
  enabled: boolean;
  /** Vrai avec une souris : le sachet suit le pointeur plutôt que le téléphone. */
  canHover: boolean;
  /** Le téléphone est secoué encore alors que la bulle « Secoue-le » est affichée. */
  onShake?: (() => void) | undefined;
}) {
  const [permission, setPermission] = useState<TiltPermission>(initialPermission);
  const [shaking, setShaking] = useState(false);
  // L'image en attente : un simple objet gardé d'un rendu à l'autre (pas un élément affiché).
  const [frame] = useState<{ id: number | null }>(() => ({ id: null }));
  const useDevice = enabled && !canHover && tiltSupported();
  const shakeHandler = useRef(onShake);
  useEffect(() => {
    shakeHandler.current = onShake;
  });

  /** Pose une inclinaison à la prochaine image (une seule par image). */
  const schedule = (tilt: Tilt) => {
    scheduleTilt(frame, scene.current, tilt);
  };

  // Animations réduites (ou démontage) : le sachet revient droit.
  useEffect(() => {
    const element = scene.current;
    if (!enabled) applyTilt(element, FLAT_TILT);
    return () => {
      if (frame.id !== null) cancelAnimationFrame(frame.id);
    };
  }, [enabled, scene, frame]);

  // Une autorisation accordée lors d'une visite précédente : sur iPhone, il faut la redemander
  // pendant un toucher, ce qui ne montre plus de question. Le premier toucher de l'écran s'en
  // charge, à la fin du toucher : au doigt, seuls `pointerup`, `touchend` et `click` activent
  // la page (pas `pointerdown`). L'écouteur est posé en capture, pour passer avant la zone des
  // gestes du sachet, qui arrête la propagation de ses événements. Un échec de cette redemande
  // n'est pas retenu comme un refus.
  useEffect(() => {
    if (!useDevice || !tiltNeedsPermission() || storedTiltAnswer() !== 'accordee') return;
    const again = () => {
      void requestTilt({ silent: true });
    };
    const options = { once: true, capture: true };
    document.addEventListener('pointerup', again, options);
    return () => {
      document.removeEventListener('pointerup', again, options);
    };
  }, [useDevice]);

  // Le téléphone : orientation pour l'inclinaison, mouvements pour l'agitation.
  useEffect(() => {
    if (!useDevice || permission !== 'inutile') return;
    let rest: number | null = null;
    let samples: MotionSample[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    // La bulle est affichée : une nouvelle secousse ouvre le booster.
    let bubble = false;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null) return;
      rest ??= event.beta;
      scheduleTilt(
        frame,
        scene.current,
        deviceTilt({ beta: event.beta, gamma: event.gamma }, rest),
      );
    };
    const onMotion = (event: DeviceMotionEvent) => {
      const now = event.timeStamp;
      const force = motionForce(event.acceleration, event.accelerationIncludingGravity);
      samples = [...recentSamples(samples, now), { t: now, force }];
      if (!isStrongShake(samples, now)) return;
      samples = [];
      if (bubble) {
        bubble = false;
        clearTimeout(timer);
        setShaking(false);
        shakeHandler.current?.();
        return;
      }
      bubble = true;
      setShaking(true);
      clearTimeout(timer);
      timer = setTimeout(() => {
        bubble = false;
        setShaking(false);
      }, SHAKE_BUBBLE_MS);
    };
    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
      clearTimeout(timer);
      setShaking(false);
    };
  }, [useDevice, permission, scene, frame]);

  /** Le sachet actif de la scène, pour mesurer où est la souris par rapport à lui. */
  const activeRect = (): DOMRect | undefined =>
    (
      scene.current?.querySelector('[data-actif] .sachet') ?? scene.current
    )?.getBoundingClientRect();

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!enabled || !canHover || event.pointerType !== 'mouse') return;
    const rect = activeRect();
    if (rect) schedule(pointerTilt({ x: event.clientX, y: event.clientY }, rect));
  };
  const onPointerLeave = () => {
    if (enabled && canHover) schedule(FLAT_TILT);
  };

  /** Le toucher sur « Activer l'inclinaison » (iPhone). */
  const requestPermission = async () => {
    const granted = await requestTilt();
    setPermission(granted ? 'inutile' : 'refusee');
  };

  return {
    onPointerMove,
    onPointerLeave,
    /** Vrai juste après une agitation forte : la bulle s'affiche, le sachet tangue. */
    shaking: useDevice && shaking,
    /** Le bouton « Activer l'inclinaison » est à proposer (iPhone, jamais demandée). */
    askPermission: useDevice && permission === 'a-demander',
    requestPermission,
  };
}
