import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { deckSummary, type Deck } from '../../domain/deck/deck';
import { useCardsStore, useDecksStore, useServices, useSetsStore } from '../app/services';
import { formatShortDate } from '../format';
import { COLLECTION_PATH, decksPath, savedDeckPath } from '../app/paths';
import { MosaicBanner } from '../banner/MosaicBanner';
import { SetStrip } from '../banner/SetStrip';
import { useSetLooks, type SetLook } from '../banner/set-look';
import { ficheVariables } from '../banner/use-fiche-theme';
import { ManaCurve } from './ManaCurve';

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

const COLOR_NAMES = { W: 'blanc', U: 'bleu', B: 'noir', R: 'rouge', G: 'vert' } as const;
const plural = (n: number, word: string) => `${String(n)} ${word}${n > 1 ? 's' : ''}`;

/**
 * Menu « Decks » : tous les decks gardés, rangés par extension, chacune sous son petit bandeau
 * (ses couleurs, sa police, son illustration), comme Mes cartes. Les decks proposés, eux, se
 * calculent dans l'onglet « Mes cartes » de chaque extension.
 */
export function AllDecksPage() {
  const { cardsStore } = useServices();
  const status = useDecksStore((s) => s.status);
  const decks = useDecksStore((s) => s.decks);
  const sets = useSetsStore((s) => s.sets);
  const setsStatus = useSetsStore((s) => s.status);
  const loadSets = useSetsStore((s) => s.load);
  const bySet = useCardsStore((s) => s.bySet);
  const groups = useMemo(() => groupDecksBySet(decks), [decks]);

  // Noms et symboles des extensions, et leurs cartes (couleurs des decks, illustrations).
  useEffect(() => {
    if (setsStatus === 'idle') void loadSets();
  }, [setsStatus, loadSets]);
  const codesKey = groups.map((g) => g.set).join(',');
  useEffect(() => {
    for (const code of codesKey.split(',')) {
      if (code !== '') void cardsStore.getState().load(code);
    }
  }, [cardsStore, codesKey]);

  const nameOf = (code: string) => sets.find((s) => s.code === code)?.name ?? code.toUpperCase();
  const iconOf = (code: string) => sets.find((s) => s.code === code)?.iconSvgUri;
  const cardsOf = (code: string) => {
    const entry = bySet[code];
    return entry?.status === 'ready' ? entry.cards : undefined;
  };
  const lookInputs = useMemo(
    () =>
      groups.map((g) => {
        const entry = bySet[g.set];
        return {
          code: g.set,
          name: sets.find((s) => s.code === g.set)?.name ?? g.set.toUpperCase(),
          cards: entry?.status === 'ready' ? entry.cards : undefined,
        };
      }),
    [groups, bySet, sets],
  );
  const looks = useSetLooks(lookInputs);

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
      <MosaicBanner
        looks={groups.map((g) => looks[g.set]).filter((l): l is SetLook => l !== undefined)}
        surtitle={
          groups.length === 0
            ? 'Mes decks'
            : `${decks.length > 1 ? `${String(decks.length)} decks gardés` : '1 deck gardé'} · ${plural(groups.length, 'extension')}`
        }
        title="Decks"
        titleId="titre-decks"
      />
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
        <div className="collection__sets">
          {groups.map((group) => {
            const look = looks[group.set];
            const name = nameOf(group.set);
            const cards = cardsOf(group.set) ?? [];
            return (
              <section
                key={group.set}
                className="collection__set ext-carte"
                aria-label={name}
                style={look?.themed ? ficheVariables(look.style) : undefined}
                data-forme={look?.themed ? look.style.shape : undefined}
              >
                <Link to={decksPath(group.set)} className="collection__toggle ext-carte__lien">
                  {look ? (
                    <SetStrip
                      look={look}
                      name={name}
                      icon={iconOf(group.set)}
                      meta={plural(group.decks.length, 'deck')}
                    />
                  ) : (
                    <span className="collection__name">{name}</span>
                  )}
                </Link>
                <ul className="collection__body collection__lots">
                  {group.decks.map((d) => {
                    const summary = deckSummary(d.cards, cards);
                    return (
                      <li key={d.id}>
                        <Link to={savedDeckPath(group.set, d.id)} className="collection__lot">
                          <span className="collection__lot-text">
                            <span className="collection__lot-name">{d.name}</span>
                            {summary.colors.length > 0 && (
                              <span className="all-decks__couleurs">
                                {summary.colors.map((c) => (
                                  <span
                                    key={c}
                                    className="all-decks__pastille"
                                    style={{ background: `var(--mana-${c})` }}
                                    aria-hidden="true"
                                  />
                                ))}
                                <span className="visually-hidden">
                                  {summary.colors.map((c) => COLOR_NAMES[c]).join(', ')}
                                </span>
                              </span>
                            )}
                            <span className="collection__meta">
                              {plural(summary.total, 'carte')} hors terrains de base · gardé le{' '}
                              {formatShortDate(d.createdAt)}
                            </span>
                          </span>
                          {cards.length > 0 && (
                            <span className="all-decks__courbe">
                              <ManaCurve curve={summary.curve} />
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
