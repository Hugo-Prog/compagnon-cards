import { useEffect } from 'react';
import type { SetInfo } from '../../domain/sets/set-info';
import { nightStyle, type SetStyleSheet } from '../../domain/sets/set-style';
import { loadBannerPrefs } from '../banner/banner-prefs';
import { loadStyleFont } from '../banner/style-fonts';

/** Charge les polices des fiches de style des extensions affichées (servies par l'appli). */
export function useStyleFonts(
  sets: readonly SetInfo[],
  sheets: Readonly<Record<string, SetStyleSheet>>,
): void {
  useEffect(() => {
    const prefs = loadBannerPrefs();
    for (const { code } of sets) {
      const font = nightStyle(sheets[code], prefs[code]?.style)?.font;
      if (font) loadStyleFont(font);
    }
  }, [sets, sheets]);
}
