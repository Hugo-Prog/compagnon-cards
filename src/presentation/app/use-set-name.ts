import { useEffect } from 'react';
import { useSetsStore } from './services';

/**
 * Le nom d'une extension d'après son code, une fois la liste des extensions chargée (elle se
 * charge au besoin). Sans code : rien.
 */
export function useSetName(setCode: string | undefined): string | undefined {
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const name = useSetsStore((s) =>
    setCode === undefined ? undefined : s.sets.find((set) => set.code === setCode)?.name,
  );
  useEffect(() => {
    if (setCode !== undefined && setsStatus === 'idle') void loadSets();
  }, [setCode, setsStatus, loadSets]);
  return name;
}
