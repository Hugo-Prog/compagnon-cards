import { useEffect, useRef, useState } from 'react';
import { useServices } from '../app/services';

/*
 * Les images que la personne a importées, une par extension, prêtes à afficher. Elles viennent
 * de l'appareil et y restent : rien n'est envoyé. Partagées par tous les écrans d'une extension
 * (fond de partie, bandeau de l'extension) : une image importée d'un côté vaut aussi de l'autre.
 *
 * Elles sont rangées sous le code de l'extension (« spm »). Avant, une image l'était sous une
 * ambiance (« toile » pour Spider-Man et Marvel, « cosmos » pour Star Trek) : cette ancienne
 * clé sert encore de repli, jusqu'à ce que la personne change ou retire l'image.
 */

/** Une extension dont on veut l'image : son code, et l'ancienne clé de son ambiance. */
export interface ImageTarget {
  code: string;
  legacy?: string | null | undefined;
}

export type SetImageUrls = Readonly<Record<string, string>>;

const canShowBlobs = () => typeof URL.createObjectURL === 'function';

/** Les clés à lire pour ces extensions : leur code, puis leur ancienne clé. */
function keysOf(targets: readonly ImageTarget[]): string[] {
  const keys = targets.flatMap((t) => [t.code, t.legacy ?? undefined]);
  return [...new Set(keys.filter((k): k is string => k !== undefined && k !== ''))].sort();
}

export function useSetImages(targets: readonly ImageTarget[]) {
  const { backgroundImages } = useServices();
  const [urls, setUrls] = useState<SetImageUrls>({});
  const [message, setMessage] = useState<string | null>(null);
  // Copie des adresses affichées, pour les libérer même une fois l'écran quitté.
  const shown = useRef<Record<string, string>>({});
  const show = (key: string, image: Blob | undefined) => {
    const previous = shown.current[key];
    if (previous) URL.revokeObjectURL(previous);
    const next = { ...shown.current };
    if (image && canShowBlobs()) next[key] = URL.createObjectURL(image);
    else Reflect.deleteProperty(next, key);
    shown.current = next;
    setUrls(next);
  };

  // Les clés lues, en une chaîne stable : relire seulement quand l'ensemble change.
  const wanted = keysOf(targets).join(' ');
  useEffect(() => {
    let active = true;
    for (const key of wanted.split(' ').filter(Boolean)) {
      if (shown.current[key] !== undefined) continue;
      void backgroundImages.load(key).then((image) => {
        if (active && image) show(key, image);
      });
    }
    return () => {
      active = false;
    };
  }, [backgroundImages, wanted]);
  // L'écran quitté : toutes les adresses sont libérées.
  useEffect(
    () => () => {
      Object.values(shown.current).forEach((url) => {
        URL.revokeObjectURL(url);
      });
      shown.current = {};
    },
    [],
  );

  /** L'image d'une extension : la sienne, sinon celle de son ancienne ambiance. */
  const imageOf = (target: ImageTarget | null | undefined): string | undefined => {
    if (!target) return undefined;
    return urls[target.code] ?? (target.legacy ? urls[target.legacy] : undefined);
  };

  const save = async (target: ImageTarget, setName: string, image: Blob) => {
    setMessage(null);
    const result = await backgroundImages.save(target.code, image);
    if (result === 'saved') {
      show(target.code, image);
      setMessage(`Image gardée pour ${setName}, sur cet appareil.`);
    } else {
      setMessage(
        result === 'too-big'
          ? 'Cette image est trop lourde : choisis-en une plus petite.'
          : 'Ce fichier n’est pas une image.',
      );
    }
  };

  /** Retire l'image d'une extension, et son ancienne image d'ambiance avec. */
  const reset = async (target: ImageTarget) => {
    setMessage(null);
    await backgroundImages.remove(target.code);
    show(target.code, undefined);
    if (target.legacy) {
      await backgroundImages.remove(target.legacy);
      show(target.legacy, undefined);
    }
  };

  return { imageOf, message, save, reset, canCrop: canShowBlobs() };
}
