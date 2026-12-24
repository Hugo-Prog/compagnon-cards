/** Formats de dates et de nombres en français. */

const dateLongue = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });
const dateCourte = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' });
const nombre = new Intl.NumberFormat('fr-FR');

/** « 2025-01-10 » devient « 10 janvier 2025 ». */
export function formatReleaseDate(isoDate: string | null): string {
  return isoDate === null ? 'date inconnue' : dateLongue.format(new Date(`${isoDate}T00:00:00Z`));
}

const dateMoyenne = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' });

/** « 2026-09-26 » devient « 26 sept. 2026 », là où la place manque. */
export function formatReleaseDateShort(isoDate: string | null): string {
  return isoDate === null ? 'date inconnue' : dateMoyenne.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Date courte JJ/MM/AAAA, dans le fuseau du joueur. */
export function formatShortDate(date: Date): string {
  return dateCourte.format(date);
}

const jourLong = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

/** Date en toutes lettres (« 11 décembre 2026 »), dans le fuseau du joueur. */
export function formatLongDate(date: Date): string {
  return jourLong.format(date);
}

/** « 1 carte », « 250 cartes », « 1 234 cartes ». */
export function formatCardCount(count: number): string {
  return `${nombre.format(count)} carte${count > 1 ? 's' : ''}`;
}

const taille = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** Taille lisible, en unités décimales comme les estimations : « 850 Ko », « 28,4 Mo », « 1,2 Go ». */
export function formatBytes(bytes: number): string {
  if (bytes < 1_000) return `${taille.format(bytes)} o`;
  if (bytes < 1_000_000) return `${taille.format(bytes / 1_000)} Ko`;
  if (bytes < 1_000_000_000) return `${taille.format(bytes / 1_000_000)} Mo`;
  return `${taille.format(bytes / 1_000_000_000)} Go`;
}
