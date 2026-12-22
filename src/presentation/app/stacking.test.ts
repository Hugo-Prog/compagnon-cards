import { describe, expect, it } from 'vitest';
import styles from './styles.css?raw';

/** Le niveau d'empilement (z-index) de la première règle qui porte exactement ce sélecteur. */
function zIndexOf(selector: string): number {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rule = new RegExp(`(^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(styles);
  const value = rule?.[2] ? /z-index:\s*(-?\d+)/.exec(rule[2])?.[1] : undefined;
  if (value === undefined) throw new Error(`pas de z-index pour ${selector}`);
  return Number(value);
}

describe('empilement des fenêtres', () => {
  it('ouvre le recadrage de « Mon image » au-dessus du menu du bandeau', () => {
    // On importe ou on colle l'image depuis le menu : le recadrage doit passer devant.
    expect(zIndexOf('.recadrage')).toBeGreaterThan(zIndexOf('.bandeau-menu'));
    expect(zIndexOf('.recadrage')).toBeGreaterThan(zIndexOf('.fenetre'));
  });

  it('ouvre « Cadrer mon image » au-dessus du menu du bandeau', () => {
    // La fenêtre s'ouvre depuis le menu, dès l'import : elle doit passer devant lui.
    expect(zIndexOf('.cadrage-fenetre')).toBeGreaterThan(zIndexOf('.bandeau-menu'));
    expect(zIndexOf('.cadrage-fenetre')).toBeGreaterThan(zIndexOf('.fenetre'));
  });
});
