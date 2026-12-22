import { useMemo, useSyncExternalStore } from 'react';
import type { Card } from '../../domain/cards/card';
import {
  effectiveKeywords,
  NO_KEYWORD_EDITS,
  setKeywords,
  type KeywordEdits,
} from '../../domain/sets/set-keywords';
import type { SetStyleSheet } from '../../domain/sets/set-style';

/*
 * Les mots-clés que la personne a ajoutés ou retirés pour chaque extension, dans les Réglages
 * (« Cartes représentatives »), gardés sur l'appareil. Une simple préférence d'affichage : elle
 * vit dans `localStorage`, comme les réglages des bandeaux. Tous les écrans qui tirent une
 * illustration des mots-clés (bandeau, bandeaux de Mes cartes et Decks, sachets d'un scellé)
 * passent par `useSetKeywords` ou `keywordsOfSet` : un mot ajouté ou retiré compte partout.
 */

export type AllKeywordEdits = Readonly<Record<string, KeywordEdits>>;

const KEY = 'compagnon-cards.mots-cles';
const SCHEMA_VERSION = 1;
const SET_CODE = /^[a-z0-9]{2,8}$/;
/** Longueur d'un mot-clé, et nombre de mots gardés par liste : de quoi borner une valeur abîmée. */
export const MAX_KEYWORD_LENGTH = 60;
const MAX_WORDS = 100;

/** Les mots d'une liste relue : du texte, sans espaces autour, ni vide ni démesuré. */
function words(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((w): w is string => typeof w === 'string')
    .map((w) => w.trim())
    .filter((w) => w !== '' && w.length <= MAX_KEYWORD_LENGTH)
    .slice(0, MAX_WORDS);
}

/** Relit les changements gardés ; une valeur abîmée est ignorée, extension par extension. */
export function parseKeywordEdits(raw: string | null): AllKeywordEdits {
  if (raw === null) return {};
  try {
    const value = JSON.parse(raw) as { schemaVersion?: unknown; sets?: unknown } | null;
    if (
      value?.schemaVersion !== SCHEMA_VERSION ||
      typeof value.sets !== 'object' ||
      value.sets === null
    ) {
      return {};
    }
    const all: Record<string, KeywordEdits> = {};
    for (const [code, v] of Object.entries(value.sets as Record<string, unknown>)) {
      if (!SET_CODE.test(code) || typeof v !== 'object' || v === null) continue;
      const edits = v as Record<string, unknown>;
      const added = words(edits.added);
      const removed = words(edits.removed);
      if (added.length + removed.length > 0) all[code] = { added, removed };
    }
    return all;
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

/*
 * La dernière valeur lue, gardée tant que le texte enregistré ne change pas : les écrans qui la
 * suivent (`useSyncExternalStore`) reçoivent ainsi le même objet d'un affichage à l'autre.
 */
let cache: { raw: string | null; value: AllKeywordEdits } = { raw: null, value: {} };
/** Les changements qui n'ont pas pu être écrits (stockage plein ou refusé) : pour cette visite. */
let unsaved: AllKeywordEdits | null = null;

/** Les changements de toutes les extensions, tels qu'ils sont gardés sur l'appareil. */
export function loadKeywordEdits(): AllKeywordEdits {
  if (unsaved) return unsaved;
  const raw = storage()?.getItem(KEY) ?? null;
  if (raw !== cache.raw) cache = { raw, value: parseKeywordEdits(raw) };
  return cache.value;
}

const listeners = new Set<() => void>();

/** Suit les changements des mots-clés ; rend la fonction qui arrête de les suivre. */
export function subscribeKeywordEdits(listener: () => void): () => void {
  listeners.add(listener);
  // Un autre onglet de l'appli a changé les mots : cet onglet suit.
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Garde les changements d'une extension (rien, si elle n'en a plus aucun) et prévient les écrans
 * qui montrent une illustration tirée de ses mots-clés.
 */
export function storeKeywordEdits(code: string, edits: KeywordEdits): void {
  const all: Record<string, KeywordEdits> = { ...loadKeywordEdits() };
  if (edits.added.length + edits.removed.length === 0) Reflect.deleteProperty(all, code);
  else all[code] = { added: [...edits.added], removed: [...edits.removed] };
  const raw = JSON.stringify({ schemaVersion: SCHEMA_VERSION, sets: all });
  let saved = false;
  try {
    const target = storage();
    target?.setItem(KEY, raw);
    saved = target !== null;
  } catch {
    // Stockage plein ou refusé : le changement vaut pour cette visite.
  }
  // Les autres extensions gardent le même objet : leurs écrans ne recalculent rien.
  if (saved) cache = { raw, value: all };
  unsaved = saved ? null : all;
  for (const listener of listeners) listener();
}

/** Les changements de toutes les extensions, suivis en direct. */
export function useKeywordEdits(): AllKeywordEdits {
  return useSyncExternalStore(subscribeKeywordEdits, loadKeywordEdits, loadKeywordEdits);
}

/** Les mots-clés effectifs d'une extension, avec les changements donnés (fonction pure). */
export function keywordsOfSet(
  all: AllKeywordEdits,
  sheet: Pick<SetStyleSheet, 'motsCles'> | undefined,
  setName: string,
  cards: readonly Card[] | undefined,
  setCode: string,
): string[] {
  return effectiveKeywords(
    setKeywords(sheet, setName, cards, setCode),
    all[setCode] ?? NO_KEYWORD_EDITS,
  );
}

/**
 * Les mots-clés d'une extension tels que la personne les a réglés : ceux de sa fiche (sinon de
 * son nom) et les noms qui reviennent dans ses cartes, moins les mots retirés, plus les mots
 * ajoutés. Le composant suit les changements faits dans les Réglages.
 */
export function useSetKeywords(
  sheet: Pick<SetStyleSheet, 'motsCles'> | undefined,
  setName: string,
  cards: readonly Card[] | undefined,
  setCode: string,
): string[] {
  const edits = useKeywordEdits()[setCode];
  return useMemo(
    () => effectiveKeywords(setKeywords(sheet, setName, cards, setCode), edits ?? NO_KEYWORD_EDITS),
    [sheet, setName, cards, setCode, edits],
  );
}
