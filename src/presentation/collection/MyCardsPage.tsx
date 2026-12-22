import { useEffect, useMemo, useRef, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ownedPools, poolSize } from '../../domain/collection/pool';
import { useDeletion } from '../app/Deletion';
import { RowChevron, TrashButton } from '../app/ListRow';
import { useCollectionStore, useServices, useSetsStore } from '../app/services';
import { formatCardCount, formatShortDate } from '../format';
import { useSetCards } from '../cards/use-set-cards';
import { collectionOfSet, poolsOfSet } from './collection-store';
import { poolPath, proposalsPath, wantsNewPool } from '../app/paths';
import { SealedTile } from '../boosters/SealedTile';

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
  // Le total ne compte que les cartes possédées : les lots simulés (scellés) sont à part.
  const total = useCollectionStore((s) => poolSize(collectionOfSet(s, setCode)));
  const owned = ownedPools(pools).length;
  const simulated = pools.length - owned;
  const navigate = useNavigate();
  // Arrivée par « + Nouveau lot » (Mes cartes, toutes extensions) : le champ du nom est prêt,
  // et à l'écran. Un simple `autoFocus` ne suffit pas : le routeur remet la page en haut juste
  // après (`ScrollRestoration`), et le champ, sous la liste des lots et l'en-tête de sa tuile,
  // reste sous le bas de l'écran (toujours sur téléphone, dès deux lots sur un ordinateur de
  // 900 px de haut). On le fait donc après lui (un effet passe après la remise en haut), et de
  // nouveau quand les lots arrivent (page rechargée : la liste pousse le champ).
  const newPool = wantsNewPool(useLocation().state);
  const nameField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const field = nameField.current;
    if (!newPool || !field) return;
    field.focus({ preventScroll: true });
    // Au milieu de l'écran : ni sous le bandeau, ni sous le menu du bas du téléphone.
    field.scrollIntoView({ block: 'center' });
  }, [newPool, status]);
  const zone = useRef<HTMLElement>(null);
  const deletion = useDeletion(zone);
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
      <section ref={zone} tabIndex={-1} className="my-cards" aria-labelledby="titre-mes-cartes">
        <h3 id="titre-mes-cartes">Extension inconnue</h3>
        <p>
          Aucune extension n'a le code « {setCode.toUpperCase()} ».{' '}
          <Link to="/">Revenir à la liste des extensions</Link>
        </p>
        {/* Son dernier lot vient d'être supprimé : « Annuler » reste proposé ici aussi. */}
        {deletion.notice}
      </section>
    );
  }

  return (
    <section ref={zone} tabIndex={-1} className="my-cards" aria-labelledby="titre-mes-cartes">
      <h3 id="titre-mes-cartes">Mes cartes de {title}</h3>
      <p>
        Les cartes que tu possèdes vraiment, rangées par lot : une avant-première, des boosters
        ouverts entre amis… Aucun prix ici, seulement le jeu.
      </p>

      {status === 'error' && (
        <p role="alert" className="notice notice--error">
          Impossible de lire tes cartes enregistrées.
        </p>
      )}
      {/* Le total et, à sa droite sur ordinateur, le raccourci vers les decks proposés. */}
      <div className="my-cards__entete">
        {status === 'ready' && (
          <p className="my-cards__total">
            <strong>{formatCardCount(total)}</strong> dans{' '}
            {owned > 1 ? `${String(owned)} lots` : `${String(owned)} lot`}
            {simulated > 0 &&
              ` · ${simulated > 1 ? `${String(simulated)} scellés simulés` : '1 scellé simulé'}, à part`}
            .
          </p>
        )}
        {total > 0 && (
          <p className="my-cards__decks">
            <Link to={proposalsPath(setCode)} className="button-like">
              Decks proposés
            </Link>
          </p>
        )}
      </div>

      {pools.length > 0 && (
        <ul className="my-cards__list">
          {pools.map((pool) => {
            const size = poolSize(pool.cards);
            // Un scellé simulé n'est pas possédé : ses cartes sont dites « simulées ».
            const count =
              formatCardCount(size) +
              (pool.origin === 'virtual' ? (size > 1 ? ' simulées' : ' simulée') : '');
            return (
              <li key={pool.id} className="ligne">
                {/* Le lien ne porte que le nom, mais toute la ligne (hors poubelle) y mène. */}
                <div className="ligne__corps">
                  <span className="ligne__texte">
                    <Link
                      to={poolPath(setCode, pool.id)}
                      className="ligne__lien ligne__nom"
                      data-ligne={pool.id}
                    >
                      {pool.name}
                    </Link>
                    <span className="ligne__meta">
                      {count} · créé le {formatShortDate(pool.createdAt)}
                    </span>
                  </span>
                  <RowChevron />
                </div>
                <TrashButton
                  label={`Supprimer le lot « ${pool.name} »`}
                  hint="Supprimer le lot"
                  onClick={() => {
                    void deletion.remove({
                      id: pool.id,
                      message: `Lot « ${pool.name} » supprimé`,
                      detail: `(${count})`,
                      plural: 'lots',
                      remove: () => collectionStore.getState().remove(pool.id),
                      restore: () => collectionStore.getState().restore(pool),
                    });
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}

      <section className="nouveau-lot" aria-labelledby="titre-nouveau-lot">
        <h4 id="titre-nouveau-lot">Nouveau lot</h4>
        <div className="nouveau-lot__tuiles">
          {/* Des cartes réelles : un lot vide, nommé, qu'on remplit ensuite. */}
          <form
            className="nouveau-lot__tuile nouveau-lot__tuile--vraies my-cards__new"
            onSubmit={(e) => void create(e)}
          >
            <span className="nouveau-lot__icone" aria-hidden="true">
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              >
                <rect x="4" y="3" width="11" height="15" rx="1.5" />
                <path d="M9 6h10v15H9" />
              </svg>
            </span>
            <strong>Mes vraies cartes</strong>
            <small>Une avant-première, des boosters ouverts entre amis…</small>
            <label htmlFor="nom-lot">Nom du lot</label>
            {/* Sur ordinateur, le champ et son bouton côte à côte ; sur téléphone, l'un sous l'autre. */}
            <div className="my-cards__saisie">
              <input
                id="nom-lot"
                type="text"
                value={name}
                maxLength={80}
                placeholder="Avant-première, boosters du samedi…"
                // « + Nouveau lot » y mène : on peut taper le nom tout de suite (effet plus haut).
                ref={nameField}
                onChange={(e) => {
                  setName(e.target.value);
                }}
              />
              {/* Sans classe : il reste un bouton principal (reflet, lueur), avec son « + ». */}
              <button type="submit">
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Créer le lot
              </button>
            </div>
          </form>
          <SealedTile setCode={setCode} />
        </div>
      </section>

      <p className="my-cards__import">
        {/* Un vrai bouton : le champ fichier du navigateur est caché, mais c'est lui qui reçoit
            le focus et que lisent les lecteurs d'écran (« Importer un lot »). */}
        <label className="button-like button-secondary my-cards__importer">
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 16V5M7 10l5-5 5 5M5 20h14" />
          </svg>
          Importer un lot
          <input
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            aria-describedby="aide-import-lot"
            onChange={(e) => void importFile(e)}
          />
        </label>
        <span id="aide-import-lot" className="my-cards__import-aide">
          un fichier .json exporté depuis l'appli
        </span>
      </p>
      {importError && (
        <p role="alert" className="notice notice--error">
          {importError}
        </p>
      )}
      {deletion.notice}
    </section>
  );
}
