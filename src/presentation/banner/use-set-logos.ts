import { useEffect, useRef, useState } from 'react';
import { useServices } from '../app/services';

/*
 * Les logos que la personne a importés pour une extension (depuis ses fichiers ou le presse-
 * papiers). Ils restent sur l'appareil : ni envoyés, ni mis dans le dépôt. L'appli n'en livre
 * aucun : les logos sont des marques, que la politique des contenus de fans ne couvre pas.
 *
 * La liste des logos de chaque extension vit dans `localStorage` ; les images, avec les autres
 * images de l'appareil (IndexedDB), sous la clé « logo:<extension>:<identifiant> ».
 */

const KEY = 'compagnon-cards.logos';
const SCHEMA_VERSION = 1;
/** Au plus autant de logos par extension. */
export const MAX_LOGOS = 6;

type LogoIndex = Readonly<Record<string, readonly string[]>>;

const ID = /^[a-z0-9]{4,20}$/;

export function parseLogoIndex(raw: string | null): LogoIndex {
  if (raw === null) return {};
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown };
    if (value.schemaVersion !== SCHEMA_VERSION || typeof value.sets !== 'object') return {};
    const index: Record<string, string[]> = {};
    for (const [code, ids] of Object.entries(value.sets as Record<string, unknown>)) {
      if (!Array.isArray(ids)) continue;
      const valid = ids.filter((id): id is string => typeof id === 'string' && ID.test(id));
      if (valid.length > 0) index[code] = [...new Set(valid)].slice(0, MAX_LOGOS);
    }
    return index;
  } catch {
    return {};
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const readIndex = () => parseLogoIndex(storage()?.getItem(KEY) ?? null);
function writeIndex(index: LogoIndex): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, sets: index }));
  } catch {
    // Stockage plein : la liste vaut pour cette visite.
  }
}

export const logoKey = (code: string, id: string) => `logo:${code}:${id}`;
let counter = 0;
/** Un identifiant neuf : l'heure et un compteur, pour que deux logos importés ensemble diffèrent. */
const newId = () => `${Date.now().toString(36)}${(counter += 1).toString(36)}`;
const canShowBlobs = () => typeof URL.createObjectURL === 'function';

export interface SetLogo {
  id: string;
  url: string;
}

/** Un logo qu'on vient de retirer : de quoi le remettre à sa place. */
export interface RemovedLogo {
  id: string;
  image: Blob;
  index: number;
}

/** Les logos d'une extension. L'écran qui s'en sert est remonté à chaque extension (`key`). */
export function useSetLogos(code: string) {
  const { backgroundImages } = useServices();
  const [ids, setIds] = useState<readonly string[]>(() => readIndex()[code] ?? []);
  const [urls, setUrls] = useState<Readonly<Record<string, string>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const shown = useRef<Record<string, string>>({});

  const show = (id: string, image: Blob | undefined) => {
    const previous = shown.current[id];
    if (previous) URL.revokeObjectURL(previous);
    const next = { ...shown.current };
    if (image && canShowBlobs()) next[id] = URL.createObjectURL(image);
    else Reflect.deleteProperty(next, id);
    shown.current = next;
    setUrls(next);
  };

  const wanted = ids.join(' ');
  useEffect(() => {
    let active = true;
    for (const id of wanted.split(' ').filter(Boolean)) {
      if (shown.current[id] !== undefined) continue;
      void backgroundImages.load(logoKey(code, id)).then((image) => {
        if (active && image) show(id, image);
      });
    }
    return () => {
      active = false;
    };
  }, [backgroundImages, code, wanted]);

  useEffect(
    () => () => {
      Object.values(shown.current).forEach((url) => {
        URL.revokeObjectURL(url);
      });
      shown.current = {};
    },
    [],
  );

  const persist = (next: readonly string[]) => {
    const index = { ...readIndex() };
    if (next.length > 0) index[code] = next;
    else Reflect.deleteProperty(index, code);
    writeIndex(index);
    setIds(next);
  };

  /** Garde des images comme logos ; rend l'identifiant du premier gardé, ou null. */
  const add = async (images: readonly Blob[]): Promise<string | null> => {
    setMessage(null);
    let first: string | null = null;
    let current = [...(readIndex()[code] ?? [])];
    let refused = 0;
    for (const image of images) {
      if (current.length >= MAX_LOGOS) {
        setMessage(`Au plus ${String(MAX_LOGOS)} logos par extension : retires-en un d’abord.`);
        break;
      }
      const id = newId();
      const result = await backgroundImages.save(logoKey(code, id), image);
      if (result !== 'saved') {
        refused += 1;
        continue;
      }
      current = [...current, id];
      show(id, image);
      first ??= id;
    }
    persist(current);
    if (refused > 0) {
      setMessage(
        refused === 1
          ? 'Un fichier n’a pas été gardé : ce n’est pas une image, ou elle est trop lourde.'
          : `${String(refused)} fichiers n’ont pas été gardés : ce ne sont pas des images, ou elles sont trop lourdes.`,
      );
    }
    return first;
  };

  /** Retire un logo ; rend de quoi le remettre (« Annuler »), si son image a pu être relue. */
  const remove = async (id: string): Promise<RemovedLogo | null> => {
    setMessage(null);
    const current = readIndex()[code] ?? [];
    const image = await backgroundImages.load(logoKey(code, id));
    await backgroundImages.remove(logoKey(code, id));
    show(id, undefined);
    persist(current.filter((x) => x !== id));
    return image ? { id, image, index: Math.max(0, current.indexOf(id)) } : null;
  };

  /** Remet un logo qu'on vient de retirer, à sa place ; vrai s'il est revenu. */
  const restore = async (removed: RemovedLogo): Promise<boolean> => {
    setMessage(null);
    const current = (readIndex()[code] ?? []).filter((x) => x !== removed.id);
    if (current.length >= MAX_LOGOS) {
      setMessage(`Au plus ${String(MAX_LOGOS)} logos par extension : retires-en un d’abord.`);
      return false;
    }
    if ((await backgroundImages.save(logoKey(code, removed.id), removed.image)) !== 'saved') {
      return false;
    }
    current.splice(Math.min(removed.index, current.length), 0, removed.id);
    show(removed.id, removed.image);
    persist(current);
    return true;
  };

  const logos: SetLogo[] = ids
    .map((id) => ({ id, url: urls[id] }))
    .filter((l): l is SetLogo => l.url !== undefined);

  return { logos, add, remove, restore, message, setMessage };
}
