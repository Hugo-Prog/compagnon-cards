import { useEffect, useRef, useState } from 'react';
import type { SaveBackgroundResult } from '../../application/game/background-images';
import { useServices } from '../app/services';

/*
 * Les images que la personne a importées, une par extension, prêtes à afficher. Elles viennent
 * de l'appareil et y restent : rien n'est envoyé. Partagées par tous les écrans d'une extension
 * (fond de partie, bandeau de l'extension) : une image importée d'un côté vaut aussi de l'autre.
 *
 * Elles sont rangées sous le code de l'extension (« spm »). Les images d'avant, rangées sous
 * une ambiance (« toile », « cosmos »), ont été déplacées par la migration de la base
 * (version 8 de `database.ts`).
 */

/** Une extension dont on veut l'image : son code. */
export interface ImageTarget {
  code: string;
}

export type SetImageUrls = Readonly<Record<string, string>>;

/** Pourquoi un fichier n'est pas gardé, dit à la personne. */
export const REFUSAL_MESSAGES: Record<Exclude<SaveBackgroundResult, 'saved'>, string> = {
  'too-big': 'Cette image est trop lourde : choisis-en une plus petite.',
  'not-an-image': 'Ce fichier n’est pas une image.',
};

const canShowBlobs = () => typeof URL.createObjectURL === 'function';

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

  // Les codes lus, en une chaîne stable : relire seulement quand l'ensemble change.
  const wanted = [...new Set(targets.map((t) => t.code).filter((code) => code !== ''))]
    .sort()
    .join(' ');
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

  /** L'image importée d'une extension, s'il y en a une. */
  const imageOf = (target: ImageTarget | null | undefined): string | undefined =>
    target ? urls[target.code] : undefined;

  const save = async (target: ImageTarget, setName: string, image: Blob) => {
    setMessage(null);
    const result = await backgroundImages.save(target.code, image);
    if (result === 'saved') {
      show(target.code, image);
      setMessage(`Image gardée pour ${setName}, sur cet appareil.`);
    } else {
      setMessage(REFUSAL_MESSAGES[result]);
    }
  };

  /**
   * Retire l'image d'une extension ; rend l'image retirée, pour pouvoir la remettre
   * (« Annuler »).
   */
  const reset = async (target: ImageTarget): Promise<Blob | undefined> => {
    setMessage(null);
    const removed = await backgroundImages.load(target.code);
    await backgroundImages.remove(target.code);
    show(target.code, undefined);
    return removed;
  };

  /** Remet une image qu'on vient de retirer, sans message. */
  const restore = async (target: ImageTarget, image: Blob) => {
    setMessage(null);
    if ((await backgroundImages.save(target.code, image)) === 'saved') show(target.code, image);
  };

  return { imageOf, message, save, reset, restore, canCrop: canShowBlobs() };
}
