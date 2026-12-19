import { useEffect } from 'react';
import { ambianceOfSet } from '../../domain/sets/ambiance';
import { setOpenExtensionAmbiance } from './appearance';
import { useSetsStore } from './services';

/**
 * Pose l'ambiance de l'extension ouverte (ou aucune, hors d'une extension). La liste des
 * extensions donne son nom, qui dit si elle a une ambiance. Le réglage « Ambiance » décide
 * ensuite si elle s'affiche. Rend le nom de l'extension, une fois la liste chargée.
 */
export function useExtensionAmbiance(setCode: string | undefined): string | undefined {
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const name = useSetsStore((s) =>
    setCode === undefined ? undefined : s.sets.find((set) => set.code === setCode)?.name,
  );
  useEffect(() => {
    if (setCode !== undefined && setsStatus === 'idle') void loadSets();
  }, [setCode, setsStatus, loadSets]);
  useEffect(() => {
    setOpenExtensionAmbiance(name === undefined ? undefined : ambianceOfSet(name));
    return () => {
      setOpenExtensionAmbiance(undefined);
    };
  }, [name]);
  return name;
}
