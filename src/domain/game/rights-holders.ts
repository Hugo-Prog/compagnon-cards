/*
 * Ayants droit des licences Universes Beyond, nommés dans le crédit d'une illustration seule
 * (CLAUDE.md, « Images des cartes »). Chaque mention reprend la ligne légale des cartes ou des
 * pages officielles, sans l'année ; les sources et le degré de certitude sont dans
 * `docs/ayants-droit.md`. Une licence absente d'ici a un crédit générique : « © leurs ayants
 * droit respectifs ».
 *
 * On reconnaît d'abord l'extension par son code (celui de la carte, puis celui de l'extension
 * ouverte), puis par son nom, pour les extensions à venir dont on ne connaît pas encore le code.
 */

export interface RightsHolder {
  /** La mention imprimée, sans l'année (« © SQUARE ENIX »). */
  copyright: string;
  /** Codes Scryfall des extensions de cette licence (extension, Commander, jetons…). */
  codes: readonly string[];
  /** Nom des extensions de la licence, pour celles dont le code n'est pas listé. */
  matches: RegExp;
}

export const RIGHTS_HOLDERS: readonly RightsHolder[] = [
  {
    copyright: '© MARVEL',
    codes: ['spm', 'spe', 'tspm', 'mar', 'msh', 'msc', 'tmsh', 'fmsc'],
    matches: /marvel|spider-man/i,
  },
  {
    copyright: '™ & © CBS Studios Inc.',
    codes: ['trk', 'trc', 'ttrk', 'sds'],
    matches: /star trek/i,
  },
  {
    copyright: '© SQUARE ENIX',
    codes: ['fin', 'fic', 'fca', 'tfin', 'tfic'],
    matches: /final fantasy/i,
  },
  {
    copyright: '© Middle-earth Enterprises',
    codes: ['ltr', 'ltc', 'altr', 'tltr', 'tltc', 'hob', 'hoc', 'thob'],
    matches: /lord of the rings|middle-earth|hobbit/i,
  },
  { copyright: '© BBC', codes: ['who', 'twho'], matches: /doctor who/i },
  {
    copyright: '© Copyright Games Workshop Limited',
    codes: ['40k', 't40k'],
    matches: /warhammer/i,
  },
  { copyright: '© ZeniMax Media Inc.', codes: ['pip', 'tpip'], matches: /fallout/i },
  { copyright: '© Ubisoft Entertainment', codes: ['acr', 'tacr'], matches: /assassin/i },
  {
    copyright: '© Viacom International Inc.',
    codes: ['tla', 'tle', 'jtla', 'ttla', 'tmt', 'tmc', 'pza', 'ttmt', 'ttmc'],
    matches: /avatar|ninja turtles/i,
  },
  {
    copyright: '© Universal City Studios and Amblin Entertainment, Inc.',
    codes: ['rex', 'trex'],
    matches: /jurassic/i,
  },
  { copyright: '© Hasbro', codes: ['bot'], matches: /transformers/i },
  // Licences vues en Secret Lair : reconnues à leur nom, si une extension les porte un jour.
  { copyright: '™ & © AMC Film Holdings LLC', codes: [], matches: /walking dead/i },
  { copyright: '™ & © Netflix', codes: [], matches: /stranger things/i },
  { copyright: '© CAPCOM', codes: [], matches: /street fighter/i },
  { copyright: '© SEGA', codes: [], matches: /sonic the hedgehog/i },
  { copyright: '© Epic Games, Inc.', codes: [], matches: /fortnite/i },
  { copyright: '© Crystal Dynamics', codes: [], matches: /tomb raider/i },
  { copyright: '© Python (Monty) Pictures Ltd', codes: [], matches: /monty python/i },
  { copyright: '© Crypton Future Media, Inc.', codes: [], matches: /hatsune miku/i },
  { copyright: '© Mattel', codes: [], matches: /masters of the universe/i },
];

/** L'ayant droit d'une licence : par le code d'une des extensions, sinon par le nom. */
export function rightsHolderOf(
  codes: readonly (string | undefined)[],
  setName: string,
): RightsHolder | undefined {
  const known = codes.filter((c): c is string => c !== undefined).map((c) => c.toLowerCase());
  return (
    RIGHTS_HOLDERS.find((h) => known.some((c) => h.codes.includes(c))) ??
    RIGHTS_HOLDERS.find((h) => h.matches.test(setName))
  );
}
