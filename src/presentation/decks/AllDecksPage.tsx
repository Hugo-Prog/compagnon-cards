import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import type { Deck } from '../../domain/deck/deck';
import { useDecksStore, useSetsStore } from '../app/services';
import { formatCardCount, formatShortDate } from '../format';
import { COLLECTION_PATH, decksPath, savedDeckPath } from '../app/paths';
import { poolSize } from '../../domain/collection/pool';

/** Decks gardés rangés par extension, dans l'ordre du deck le plus récent de chacune. */
export function groupDecksBySet(decks: readonly Deck[]): { set: string; decks: Deck[] }[] {
  const groups = new Map<string, Deck[]>();
  const sorted = [...decks].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  for (const deck of sorted) {
    const list = groups.get(deck.set);
    if (list) list.push(deck);
    else groups.set(deck.set, [deck]);
  }
  return [...groups].map(([set, list]) => ({ set, decks: list }));
}

/**
 * Menu « Decks » : tous les decks gardés, toutes extensions confondues, rangés par extension.
 * Les decks proposés, eux, se calculent dans l'onglet « Mes cartes » de chaque extension.
 */
export function AllDecksPage() {
  const status = useDecksStore((s) => s.status);
  const decks = useDecksStore((s) => s.decks);
  const sets = useSetsStore((s) => s.sets);
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const groups = useMemo(() => groupDecksBySet(decks), [decks]);

  // Noms et symboles des extensions.
  useEffect(() => {
    if (setsStatus === 'idle') void loadSets();
  }, [setsStatus, loadSets]);

  const nameOf = (code: string) => sets.find((s) => s.code === code)?.name ?? code.toUpperCase();
  const iconOf = (code: string) => sets.find((s) => s.code === code)?.iconSvgUri;

  if (status === 'error') {
    return (
      <p role="alert" className="notice notice--error">
        Impossible de lire tes decks enregistrés.
      </p>
    );
  }
  if (status !== 'ready') return <p role="status">Chargement de tes decks…</p>;

  return (
    <section className="all-decks" aria-labelledby="titre-decks">
      <h2 id="titre-decks">Decks</h2>
      {groups.length === 0 ? (
        <>
          <p>
            Aucun deck gardé pour l'instant. Saisis tes cartes dans une extension : l'appli te
            propose trois decks, et tu gardes ceux qui te plaisent.
          </p>
          <p>
            <Link to={COLLECTION_PATH} className="button-like">
              Voir mes cartes
            </Link>
          </p>
        </>
      ) : (
        <>
          <p>
            {decks.length > 1 ? `Tes ${String(decks.length)} decks gardés` : 'Ton deck gardé'},
            rangés par extension.
          </p>
          {groups.map((group) => {
            const icon = iconOf(group.set);
            return (
              <section
                key={group.set}
                className="all-decks__set"
                aria-labelledby={`decks-${group.set}`}
              >
                <h3 id={`decks-${group.set}`} className="all-decks__titre">
                  {icon && (
                    <img
                      className="all-decks__icone"
                      src={icon}
                      alt=""
                      width={24}
                      height={24}
                      loading="lazy"
                    />
                  )}
                  <Link to={decksPath(group.set)}>{nameOf(group.set)}</Link>
                </h3>
                <ul className="my-cards__list">
                  {group.decks.map((d) => (
                    <li key={d.id} className="my-cards__item">
                      <Link to={savedDeckPath(group.set, d.id)}>{d.name}</Link>
                      <span className="my-cards__meta">
                        {formatCardCount(poolSize(d.cards))} hors terrains de base · gardé le{' '}
                        {formatShortDate(d.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </section>
  );
}
