import type { CSSProperties } from 'react';
import type { LoadingDisplay } from './loading-display';
import { widestLines, type ProgressView, type ProgressWords } from './loading-progress';

const percent = (part: number): CSSProperties => ({
  width: `${String(Math.round(part * 1000) / 10)}%`,
});

/** Une moitié remplie. Complète, elle le dit : arrêtée plus loin, elle garde sa couleur. */
const filled = (part: number) => (
  <i
    className={`chargement__plein${part >= 1 ? ' chargement__plein--complet' : ''}`}
    style={percent(part)}
  />
);

/** La ligne d'avancement : la pastille « Étape 1/2 », puis « En anglais : 175 cartes reçues sur 409 ». */
export function ProgressLine({ view }: { view: ProgressView }) {
  return (
    <>
      {view.pill !== null && <span className="chargement__etape">{view.pill}</span>}
      <span className="chargement__texte">
        {view.before}
        {view.count !== null && <strong>{view.count}</strong>}
        {view.after}
      </span>
    </>
  );
}

/**
 * Le gabarit d'une ligne : les mêmes morceaux, à la même taille, mais invisibles et hors de
 * portée (ni lus, ni trouvés par une recherche dans la page : les mots sont posés par la feuille
 * de style). Il ne sert qu'à garder la place de la ligne la plus longue.
 */
function SizerLine({ words }: { words: ProgressWords }) {
  return (
    <p className="chargement-fin__gabarit" aria-hidden="true">
      {words.pill !== null && <span className="chargement__etape" data-mots={words.pill} />}
      <span className="chargement__texte">
        <span data-mots={words.before} />
        {words.count !== null && <strong data-mots={words.count} />}
        <span data-mots={words.after} />
      </span>
    </p>
  );
}

/**
 * La barre : deux moitiés, l'étape 1 (les fiches en anglais) puis l'étape 2 (en français).
 * Sans nombre connu, un trait qui va et vient, sans valeur. Arrêtée, elle se fige en gris.
 * Ses valeurs ne changent qu'à chaque page reçue : un lecteur d'écran n'est pas inondé.
 */
export function ProgressTrack({ view, label }: { view: ProgressView; label: string }) {
  return (
    <div
      className={`chargement__piste chargement__piste--${view.state}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={view.valueNow}
      aria-valuetext={view.valueText}
    >
      {view.indeterminate ? (
        <span className="chargement__moitie chargement__moitie--seule">
          <i className="chargement__trait" />
        </span>
      ) : (
        <>
          <span className="chargement__moitie">{filled(view.english)}</span>
          <span className="chargement__moitie">
            {view.frenchWaiting ? <i className="chargement__trait" /> : filled(view.french)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * La barre « ludique » : une petite carte dessinée par page, posée au-dessus de la barre à
 * mesure que les pages arrivent. Ce sont des dessins (un rectangle aux coins ronds), jamais
 * l'image d'une carte. Seules les places connues sont dessinées : celles de l'étape 2 paraissent
 * à sa première réponse. Décor pur : les valeurs sont dites par la barre.
 */
export function PageCards({ view }: { view: ProgressView }) {
  const english = view.pages.filter((page) => page.stage === 'english');
  const french = view.pages.filter((page) => page.stage === 'french');
  const lot = (pages: ProgressView['pages'], waiting: boolean) => (
    <span className="chargement__lot">
      {pages.map((page, i) => (
        <i
          // Une carte garde sa place : la clé est son rang.
          key={i}
          className={`petite-carte${page.received ? ' petite-carte--recue' : ''}`}
        />
      ))}
      {/* Aucune page connue : une seule place, en attente. */}
      {pages.length === 0 && waiting && <i className="petite-carte petite-carte--attente" />}
    </span>
  );
  return (
    <div className={`chargement__cartes chargement__cartes--${view.state}`} aria-hidden="true">
      {lot(english, view.state === 'running' && view.step === 1)}
      {lot(french, view.frenchWaiting)}
    </div>
  );
}

/**
 * La barre fine, sous les onglets d'une extension : une ligne et la barre. Sa place est gardée
 * du début à la fin, et après : rien ne bouge dessous quand la barre paraît, ni quand elle
 * s'efface, ni quand la ligne change (sur un écran étroit, la plus longue prend deux lignes :
 * leur place est gardée d'avance, voir `widestLines`).
 *
 * Pour les lecteurs d'écran, une seule annonce par moment de l'attente (le début, les premières
 * cartes, la fin), jamais une par page : la ligne des nombres n'est pas annoncée, et la barre
 * ne dit ses valeurs que si on les lui demande.
 */
export function FineBar({
  bar,
  view,
  label,
  masked,
  hasCards,
  most = 0,
}: {
  bar: Exclude<LoadingDisplay['bar'], 'none'> | 'stopped';
  view: ProgressView;
  /** Le nom de la barre : « Chargement des cartes de The Hobbit ». */
  label: string;
  /** La fenêtre au centre est ouverte : elle porte la barre, celle-ci laisse sa place vide. */
  masked: boolean;
  /** Des cartes sont déjà à l'écran. */
  hasCards: boolean;
  /** Le plus grand nombre de cartes que la ligne peut avoir à écrire, s'il est connu. */
  most?: number;
}) {
  const over = bar === 'done' || bar === 'fading' || bar === 'gone';
  const announcement =
    bar === 'stopped'
      ? // L'arrêt a son propre message, annoncé par lui-même.
        ''
      : over
        ? 'Chargement terminé.'
        : hasCards
          ? 'Premières cartes affichées. Le chargement continue.'
          : 'Chargement des cartes en cours.';
  // Effacée, ou cachée par la fenêtre : la ligne et la barre laissent leur place, vide.
  const empty = masked || bar === 'gone';
  return (
    <div className={`chargement-fin chargement-fin--${bar}`}>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
      <div className="chargement-fin__lignes">
        <p className="chargement-fin__ligne" aria-hidden={empty || undefined}>
          {empty ? '\u00a0' : <ProgressLine view={view} />}
        </p>
        {widestLines(most).map((words) => (
          <SizerLine key={words.before} words={words} />
        ))}
      </div>
      <div className="chargement-fin__barre">
        {!empty && bar !== 'text' && <ProgressTrack view={view} label={label} />}
      </div>
    </div>
  );
}
