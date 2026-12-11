/** Port : fabrique des identifiants uniques, prévisibles dans les tests. */
export interface IdGenerator {
  next(): string;
}

/** Identifiants aléatoires du navigateur (UUID v4) : sans dépendance, ils vivent ici. */
export const randomIds: IdGenerator = { next: () => crypto.randomUUID() };
