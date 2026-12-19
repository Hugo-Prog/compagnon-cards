import { useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  KEYWORD_FAMILY_LABELS,
  type KeywordDefinition,
  type KeywordFamily,
} from '../../domain/keywords/keyword';
import { normalizeText } from '../../domain/sets/select-sets';
import { useServices } from '../app/services';
import { GUIDES_PATH, LEXICON_PATH } from './GuidesPage';

const FAMILIES: KeywordFamily[] = ['capacite', 'action', 'mot-capacite', 'jeton'];

/** Adresse du lexique, avec un terme déjà cherché. */
export const lexiconSearchPath = (term: string) => `${LEXICON_PATH}?q=${encodeURIComponent(term)}`;

/** Ancre d'un terme du lexique (« #capacite-first-strike »), pour y renvoyer. */
export const lexiconAnchor = (entry: Pick<KeywordDefinition, 'en'>) =>
  `capacite-${entry.en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

function matches(entry: KeywordDefinition, query: string): boolean {
  const wanted = normalizeText(query);
  if (wanted === '') return true;
  return [entry.fr, entry.en, entry.definition].some((text) =>
    normalizeText(text).includes(wanted),
  );
}

/**
 * Lexique des capacités : chaque terme des cartes (Vol, Célérité, Regard, Trésor…) avec sa
 * définition et un exemple, rangé par famille et cherchable. Définitions rédigées par nous.
 */
export function LexiconPage() {
  const { keywords } = useServices();
  // « Voir dans le lexique » (depuis une fiche) arrive avec le terme déjà cherché : ?q=Vol.
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const searchId = useId();
  const shown = keywords.filter((k) => matches(k, query));

  return (
    <section className="lexicon" aria-labelledby="titre-lexique">
      <p>
        <Link to={GUIDES_PATH}>← Guides</Link>
      </p>
      <h2 id="titre-lexique">Lexique des capacités</h2>
      <p>
        Les mots en gras sur les cartes, expliqués simplement : capacités, actions de jeu, mots qui
        annoncent un effet et jetons courants.
      </p>
      <label htmlFor={searchId}>Chercher une capacité</label>
      <input
        id={searchId}
        type="search"
        value={query}
        placeholder="Piétinement, flash, trample…"
        onChange={(e) => {
          setQuery(e.target.value);
        }}
      />
      <p className="lexicon__count" aria-live="polite">
        {shown.length === 0
          ? 'Aucun terme ne correspond.'
          : `${String(shown.length)} terme${shown.length > 1 ? 's' : ''}`}
      </p>
      {FAMILIES.map((family) => {
        const entries = shown
          .filter((k) => (k.famille ?? 'capacite') === family)
          .sort((a, b) => a.fr.localeCompare(b.fr, 'fr'));
        if (entries.length === 0) return null;
        return (
          <section
            key={family}
            className="lexicon__family"
            aria-label={KEYWORD_FAMILY_LABELS[family]}
          >
            <h3>{KEYWORD_FAMILY_LABELS[family]}</h3>
            <dl className="lexicon__list">
              {entries.map((entry) => (
                <div key={entry.en} id={lexiconAnchor(entry)} className="lexicon__entry">
                  <dt>
                    {entry.fr} <span lang="en">({entry.en})</span>
                  </dt>
                  <dd>
                    <p>{entry.definition}</p>
                    <p className="lexicon__example">Exemple : {entry.example}</p>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </section>
  );
}
