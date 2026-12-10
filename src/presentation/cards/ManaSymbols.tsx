import { Fragment } from 'react';
import { describeSymbol, parseManaCost, splitSymbols } from '../../domain/cards/mana-symbols';
import { useSymbolsStore } from '../app/services';

/**
 * Un symbole de mana ou d'action. Icône de Scryfall si elle est connue, sinon le code
 * en texte ; dans les deux cas, une description française pour les lecteurs d'écran.
 */
export function ManaSymbol({ code }: { code: string }) {
  const icon = useSymbolsStore((s) => s.icons[code]);
  const label = describeSymbol(code);
  if (icon) {
    return <img className="mana-symbol" src={icon} alt={label} title={label} />;
  }
  return (
    <span className="mana-symbol mana-symbol--text" role="img" aria-label={label} title={label}>
      {`{${code}}`}
    </span>
  );
}

/** Coût de mana, par exemple « {2}{R} ». */
export function ManaCost({ cost }: { cost: string | undefined }) {
  if (!cost) return null;
  return (
    <span className="mana-cost">
      {parseManaCost(cost).map((code, i) => (
        <ManaSymbol key={`${code}-${String(i)}`} code={code} />
      ))}
    </span>
  );
}

/** Texte de règles d'une carte : un paragraphe par ligne, symboles en icônes. */
export function CardText({ text }: { text: string | undefined }) {
  if (!text) return null;
  return (
    <div className="card-text">
      {text.split('\n').map((line, i) => (
        <p key={i}>
          {splitSymbols(line).map((segment, j) => (
            <Fragment key={j}>
              {segment.kind === 'text' ? segment.text : <ManaSymbol code={segment.code} />}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}
