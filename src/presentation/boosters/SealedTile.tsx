import { useServices } from '../app/services';
import { useSetName } from '../app/use-set-name';
import { SetLoadingBlock, SetStoppedBar } from '../loading/SetLoadingBlock';
import { SEALED_LOAD_ERROR, useStartSealed } from './use-start-sealed';

/*
 * La tuile « Scellé simulé » de « Mes cartes » d'une extension : 6 Play Boosters ouverts par
 * l'appli, rangés aussitôt dans un lot simulé, puis l'écran d'ouverture. Sans profil de booster
 * pour l'extension, la tuile reste visible mais désactivée, avec la raison.
 *
 * L'attente se passe sur la tuile (maquette v21, planche E) : si les cartes de l'extension ne
 * sont pas sur l'appareil, la barre de leur téléchargement s'y montre, avec « Le savais-tu ? »
 * après 3 s. S'il s'arrête en route, la barre se fige sous le message, et « Réessayer » ne
 * redemande que la suite ; aucun lot vide n'est créé.
 */

export function SealedTile({ setCode }: { setCode: string }) {
  const { sealed } = useServices();
  const { start: startSealed, busy, error } = useStartSealed(setCode);
  const available = sealed.hasProfile(setCode);
  const source = sealed.sourceOf(setCode);
  const setName = useSetName(setCode) ?? setCode.toUpperCase();

  const start = async () => {
    if (!available) return;
    await startSealed();
  };

  return (
    <div
      className={`nouveau-lot__tuile nouveau-lot__tuile--scelle${available ? '' : ' nouveau-lot__tuile--indisponible'}`}
    >
      <button
        type="button"
        className="nouveau-lot__bouton"
        aria-disabled={!available || busy ? 'true' : undefined}
        aria-describedby={available ? undefined : 'scelle-indisponible'}
        onClick={() => {
          void start();
        }}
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
            <path d="M6 3h12l-1 3H7z" />
            <path d="M7 6h10v13l-1 2H8l-1-2z" />
            <path d="M9.5 10h5M9.5 13.5h5" />
          </svg>
        </span>
        <strong>Scellé simulé</strong>
        <small>
          {busy
            ? 'Ouverture des boosters…'
            : '6 Play Boosters ouverts par l’appli, pour s’entraîner'}
        </small>
      </button>
      <SetLoadingBlock setCode={setCode} setName={setName} active={busy} />
      {available && (
        <p className="nouveau-lot__simulation">
          <span className="badge-simulation">Simulation approximative</span>
          {source && (
            <a href={source} target="_blank" rel="noopener noreferrer">
              Source des taux
              <span className="visually-hidden"> (s’ouvre dans un nouvel onglet)</span>
            </a>
          )}
        </p>
      )}
      {!available && (
        <p id="scelle-indisponible" className="nouveau-lot__indisponible">
          La composition des boosters de cette extension n’est pas encore décrite.
        </p>
      )}
      {error === SEALED_LOAD_ERROR && <SetStoppedBar setCode={setCode} setName={setName} />}
      {error && (
        <p role="alert" className="notice notice--error">
          {error}
        </p>
      )}
      {error === SEALED_LOAD_ERROR && (
        <button
          type="button"
          className="nouveau-lot__reessayer"
          onClick={() => {
            void start();
          }}
        >
          Réessayer
        </button>
      )}
    </div>
  );
}
