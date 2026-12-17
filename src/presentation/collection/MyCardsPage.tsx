import { useMemo, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { poolSize } from '../../domain/collection/pool';
import { useCollectionStore, useServices, useSetsStore } from '../app/services';
import { formatCardCount, formatShortDate } from '../format';
import { useSetCards } from '../cards/use-set-cards';
import { collectionOfSet, poolsOfSet } from './collection-store';

/** Adresse de « Mes cartes » d'une extension, et d'un de ses lots. */
export const myCardsPath = (setCode: string) => `/extensions/${setCode}/mes-cartes`;
export const poolPath = (setCode: string, poolId: string) =>
  `${myCardsPath(setCode)}/${encodeURIComponent(poolId)}`;

/** Écran « Mes cartes » d'une extension : ses lots et le total possédé. */
export function MyCardsPage() {
  const setCode = (useParams().code ?? '').toLowerCase();
  const { setInfo } = useSetCards(setCode);
  const { collectionStore, poolFiles } = useServices();
  const status = useCollectionStore((s) => s.status);
  // On sélectionne la liste telle quelle (référence stable), puis on filtre : un sélecteur qui
  // renverrait un nouveau tableau à chaque lecture ferait boucler l'affichage.
  const allPools = useCollectionStore((s) => s.pools);
  const pools = useMemo(() => poolsOfSet({ pools: allPools }, setCode), [allPools, setCode]);
  const total = useCollectionStore((s) => poolSize(collectionOfSet(s, setCode)));
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const title = setInfo?.name ?? setCode.toUpperCase();
  // Code absent de la liste des extensions (adresse tapée à la main, lien cassé) : on ne
  // propose pas d'y créer un lot. Des lots déjà là (importés) restent affichés.
  const setsStatus = useSetsStore((s) => s.status);
  const unknown = setsStatus === 'ready' && setInfo === undefined && pools.length === 0;

  const create = async (event: SubmitEvent) => {
    event.preventDefault();
    const pool = await collectionStore.getState().create(setCode, name);
    setName('');
    await navigate(poolPath(setCode, pool.id));
  };

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = poolFiles.read(await file.text());
      if (imported.set !== setCode) {
        setImportError(
          `Ce lot appartient à une autre extension (${imported.set.toUpperCase()}) : importe-le depuis celle-ci.`,
        );
        return;
      }
      setImportError(null);
      const pool = await collectionStore.getState().importPool(imported);
      await navigate(poolPath(setCode, pool.id));
    } catch {
      setImportError("Ce fichier n'est pas un lot de Compagnon Cards lisible.");
    }
  };

  if (unknown) {
    return (
      <section className="my-cards" aria-labelledby="titre-mes-cartes">
        <h2 id="titre-mes-cartes">Extension inconnue</h2>
        <p>
          Aucune extension n'a le code « {setCode.toUpperCase()} ».{' '}
          <Link to="/">Revenir à la liste des extensions</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="my-cards" aria-labelledby="titre-mes-cartes">
      <p>
        <Link to={`/extensions/${setCode}`}>← Galerie de {title}</Link>
      </p>
      <h2 id="titre-mes-cartes">Mes cartes : {title}</h2>
      <p>
        Les cartes que tu possèdes vraiment, rangées par lot : une avant-première, des boosters
        ouverts entre amis… Aucun prix ici, seulement le jeu.
      </p>

      {status === 'error' && (
        <p role="alert" className="notice notice--error">
          Impossible de lire tes cartes enregistrées.
        </p>
      )}
      {status === 'ready' && (
        <p className="my-cards__total">
          <strong>{formatCardCount(total)}</strong> dans{' '}
          {pools.length > 1 ? `${String(pools.length)} lots` : `${String(pools.length)} lot`}.
        </p>
      )}

      {total > 0 && (
        <p className="my-cards__decks">
          <Link to={`/extensions/${setCode}/decks`} className="button-like">
            Voir les decks proposés
          </Link>
        </p>
      )}

      {pools.length > 0 && (
        <ul className="my-cards__list">
          {pools.map((pool) => (
            <li key={pool.id} className="my-cards__item">
              <Link to={poolPath(setCode, pool.id)}>{pool.name}</Link>
              <span className="my-cards__meta">
                {formatCardCount(poolSize(pool.cards))} · créé le {formatShortDate(pool.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form className="my-cards__new" onSubmit={(e) => void create(e)}>
        <label htmlFor="nom-lot">Nouveau lot</label>
        <input
          id="nom-lot"
          type="text"
          value={name}
          maxLength={80}
          placeholder="Avant-première, boosters du samedi…"
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <button type="submit">Créer le lot</button>
      </form>

      <p className="my-cards__import">
        <label>
          Importer un lot (fichier .json exporté depuis l'appli)
          <input type="file" accept="application/json,.json" onChange={(e) => void importFile(e)} />
        </label>
      </p>
      {importError && (
        <p role="alert" className="notice notice--error">
          {importError}
        </p>
      )}
    </section>
  );
}
