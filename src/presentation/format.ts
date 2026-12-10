/** Formats de dates et de nombres en français. */

const dateLongue = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });
const dateCourte = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short' });
const nombre = new Intl.NumberFormat('fr-FR');

/** « 2025-01-10 » devient « 10 janvier 2025 ». */
export function formatReleaseDate(isoDate: string | null): string {
  return isoDate === null ? 'date inconnue' : dateLongue.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Date courte JJ/MM/AAAA, dans le fuseau du joueur. */
export function formatShortDate(date: Date): string {
  return dateCourte.format(date);
}

/** « 1 carte », « 250 cartes », « 1 234 cartes ». */
export function formatCardCount(count: number): string {
  return `${nombre.format(count)} carte${count > 1 ? 's' : ''}`;
}
