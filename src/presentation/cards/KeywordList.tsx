import { useId, useState } from 'react';
import { findKeyword } from '../../domain/keywords/keyword';
import { Link } from 'react-router';
import { useServices } from '../app/services';
import { lexiconSearchPath } from '../guides/LexiconPage';

/**
 * Mots-clés de la carte. Toucher un mot-clé connu affiche sa définition juste en
 * dessous ; un mot-clé sans définition est simplement affiché.
 */
export function KeywordList({ keywords }: { keywords: readonly string[] }) {
  const { keywords: glossary } = useServices();
  const [open, setOpen] = useState<string | null>(null);
  const definitionId = useId();
  if (keywords.length === 0) return null;

  const openDefinition = open === null ? undefined : findKeyword(glossary, open);

  return (
    <div className="keywords">
      <h3>Mots-clés</h3>
      <ul className="keywords__list">
        {keywords.map((keyword) => {
          const definition = findKeyword(glossary, keyword);
          if (!definition) {
            return (
              <li key={keyword}>
                <span className="keyword keyword--plain">{keyword}</span>
              </li>
            );
          }
          const isOpen = open === keyword;
          return (
            <li key={keyword}>
              <button
                type="button"
                className="keyword"
                aria-expanded={isOpen}
                aria-controls={definitionId}
                onClick={() => {
                  setOpen(isOpen ? null : keyword);
                }}
              >
                {definition.fr}
              </button>
            </li>
          );
        })}
      </ul>
      {openDefinition && (
        <div
          id={definitionId}
          className="keyword-definition"
          role="region"
          aria-label={openDefinition.fr}
        >
          <p>
            <strong>{openDefinition.fr}</strong> <span lang="en">({openDefinition.en})</span> :{' '}
            {openDefinition.definition}
          </p>
          <p className="keyword-definition__example">Exemple : {openDefinition.example}</p>
          <p>
            <Link to={lexiconSearchPath(openDefinition.fr)}>
              Voir dans le lexique des capacités
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
