import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { SealedReport } from '../../../domain/boosters/sealed-report';
import { displayName, type Card } from '../../../domain/cards/card';
import type { PoolCard } from '../../../domain/collection/pool';
import { poolPath, proposalsPath } from '../../app/paths';
import { backState } from '../../app/use-back-to';
import { CardSheet } from '../../cards/CardSheet';
import { ColorSummary } from '../../collection/ColorSummary';
import type { SachetWindow } from '../Sachet';
import { CardFace } from './CardFace';
import { revealRarity } from '../../../domain/boosters/reveal-rarity';
import { rarityLabel, type RevealCard } from './reveal-card';
import type { CardBack } from '../../../domain/boosters/card-back';

/*
 * Le bilan d'un scellé, après le 6e booster : le nombre de cartes et le lot où elles sont
 * rangées, la simulation et sa source, la bande des rares et mythiques, les couleurs, puis la
 * suite : les decks proposés, le lot, rejouer la même ouverture (même graine, aucun nouveau lot)
 * ou en commencer une nouvelle (un nouveau lot). Le bandeau montre l'illustration du premier
 * sachet, sous un dégradé, avec son artiste et son copyright.
 */

/** Le dos donné aux cartes du bilan : elles sont toujours face visible. */
const NO_BACK: CardBack = { kind: 'dessine' };

export interface SealedBilanProps {
  setCode: string;
  setName: string;
  iconSvgUri?: string | undefined;
  /** Les variables de style de l'extension (couleurs du bandeau, police du titre). */
  styleVariables: Record<string, string>;
  /** L'illustration du bandeau et son crédit (celle du premier sachet). */
  banner: SachetWindow | undefined;
  poolId: string;
  /** Le nom du lot, s'il est connu. */
  poolName: string | undefined;
  report: SealedReport;
  cardOf: (cardId: string) => Card | undefined;
  /** Le contenu du lot (pour les couleurs). */
  contents: readonly PoolCard[];
  /** L'adresse de la source des taux. */
  source: string | undefined;
  onReplay: () => void;
  onNew: () => void;
  /** Une nouvelle ouverture se prépare. */
  newBusy: boolean;
  newError: string | null;
}

export function SealedBilan(props: SealedBilanProps) {
  const { setCode, setName, iconSvgUri, styleVariables, banner, poolId, poolName, report } = props;
  const [broken, setBroken] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const summary = useRef<HTMLParagraphElement>(null);

  // On arrive sur le bilan : le focus va à son résumé.
  useEffect(() => {
    summary.current?.focus({ preventScroll: true });
  }, []);

  const highlights: (RevealCard & { card: Card })[] = report.highlights.flatMap((h) => {
    const card = props.cardOf(h.cardId);
    return card
      ? [
          {
            key: h.key,
            cardId: h.cardId,
            card,
            foil: h.foil,
            back: NO_BACK,
            rarity: revealRarity(card.rarity, h.foil),
          },
        ]
      : [];
  });
  const openIndex = highlights.findIndex((h) => h.key === openKey);
  const opened = highlights[openIndex];
  const neighbour = (i: number) => {
    const item = highlights[i];
    return item
      ? {
          card: item.card,
          open: () => {
            setOpenKey(item.key);
          },
        }
      : undefined;
  };
  const lot = poolName ?? 'Scellé simulé';
  const image = banner && !broken ? banner : undefined;

  return (
    <section className="bilan" aria-label="Bilan du scellé">
      <div className="bilan__bandeau" style={styleVariables}>
        {image && (
          <img
            className="bilan__image"
            src={image.image}
            alt=""
            draggable={false}
            onError={() => {
              setBroken(true);
            }}
          />
        )}
        <span className="bilan__degrade" aria-hidden="true" />
        <div className="bilan__titres">
          <span className="bilan__surtitre">
            {iconSvgUri && (
              <span className="bilan__symbole">
                <img src={iconSvgUri} alt="" width={14} height={14} />
              </span>
            )}
            {setCode.toUpperCase()} · Scellé simulé
          </span>
          <strong className="bilan__extension">{setName}</strong>
          {image?.credit && <p className="bilan__credit">{image.credit}</p>}
        </div>
      </div>

      <div className="bilan__corps">
        <p ref={summary} tabIndex={-1} className="bilan__resume">
          {report.cards} cartes de {report.boosters} boosters · enregistrées dans le lot « {lot} »
        </p>
        <p className="bilan__simulation">
          <span className="badge-simulation">Simulation approximative</span>
          {props.source && (
            <a href={props.source} target="_blank" rel="noopener noreferrer">
              Source des taux
              <span className="visually-hidden"> (s’ouvre dans un nouvel onglet)</span>
            </a>
          )}
        </p>

        {highlights.length > 0 && (
          <>
            <h2 className="bilan__intertitre">Tes rares et mythiques</h2>
            <ul className="bilan__rares">
              {highlights.map((item) => (
                <li key={item.key} className="bilan__rare" data-palier={item.rarity.tier}>
                  <button
                    type="button"
                    className="bilan__rare-carte"
                    aria-label={`${displayName(item.card)}, ${rarityLabel(item.card.rarity, item.rarity)}`}
                    onClick={() => {
                      setOpenKey(item.key);
                    }}
                  >
                    <CardFace item={item} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {props.contents.length > 0 && (
          <ColorSummary contents={props.contents} title="Couleurs" className="bilan__couleurs" />
        )}

        <Link
          to={proposalsPath(setCode, poolId)}
          {...backState(poolPath(setCode, poolId), lot)}
          className="bilan__decks"
        >
          <span>
            <strong>Decks proposés</strong>
            <small>Des decks de 40 cartes construits avec les cartes de ce scellé</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
        <Link to={poolPath(setCode, poolId)} className="button-like button-secondary bilan__lot">
          Voir le lot
        </Link>
        <div className="bilan__rejouer">
          <button type="button" className="bilan__lien" onClick={props.onReplay}>
            Rejouer la même ouverture
          </button>
          <button
            type="button"
            className="bilan__lien"
            aria-disabled={props.newBusy || undefined}
            onClick={props.newBusy ? undefined : props.onNew}
          >
            {props.newBusy ? 'Ouverture des boosters…' : 'Nouvelle ouverture'}
          </button>
        </div>
        {props.newError && (
          <p role="alert" className="notice notice--error">
            {props.newError}
          </p>
        )}
      </div>
      {opened && (
        <CardSheet
          card={opened.card}
          onClose={() => {
            setOpenKey(null);
          }}
          previous={neighbour(openIndex - 1)}
          next={neighbour(openIndex + 1)}
          position={`${String(openIndex + 1)} / ${String(highlights.length)}`}
        />
      )}
    </section>
  );
}
