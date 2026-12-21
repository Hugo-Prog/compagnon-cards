import { useId, useState, type ChangeEvent } from 'react';
import { collectorLabel, displayName, type Card } from '../../domain/cards/card';
import { useServices } from '../app/services';
import { Thumbnail } from '../cards/Thumbnail';

interface Row {
  card: Card;
  qty: number;
  include: boolean;
  sure: boolean;
  read: string[];
}

type ScanState =
  | { step: 'idle'; added?: number }
  | { step: 'reading'; ratio: number; loading: boolean }
  | { step: 'report'; rows: Row[]; unknown: string[] }
  | { step: 'error' };

const plural = (n: number, word: string) => `${String(n)} ${word}${n > 1 ? 's' : ''}`;

/**
 * Scanner des cartes : une photo de 1 à 20 cartes posées à plat, l'appli les reconnaît par leur
 * nom ou leur ligne du bas, puis montre un rapport à vérifier avant de tout ajouter au lot.
 */
export function ScanPanel({
  cards,
  setCode,
  onAdd,
  compact = false,
}: {
  cards: readonly Card[];
  setCode: string;
  onAdd: (cardId: string, count?: number) => Promise<void>;
  /** Un simple bouton appareil photo, à côté du champ de saisie (le rapport s'ouvre dessous). */
  compact?: boolean;
}) {
  const { scanCards } = useServices();
  const inputId = useId();
  const [state, setState] = useState<ScanState>({ step: 'idle' });

  const scan = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setState({ step: 'reading', ratio: 0, loading: true });
    try {
      const report = await scanCards({
        image: file,
        cards,
        mainSet: setCode,
        onProgress: (ratio, stage) => {
          setState({ step: 'reading', ratio, loading: stage === 'chargement' });
        },
      });
      setState({
        step: 'report',
        rows: report.findings.map((f) => ({
          card: f.card,
          qty: f.qty,
          include: true,
          sure: f.sure,
          read: f.read,
        })),
        unknown: report.unknown,
      });
    } catch {
      setState({ step: 'error' });
    }
  };

  const update = (index: number, change: Partial<Row>) => {
    setState((s) =>
      s.step === 'report'
        ? { ...s, rows: s.rows.map((r, i) => (i === index ? { ...r, ...change } : r)) }
        : s,
    );
  };

  const addAll = async (rows: readonly Row[]) => {
    const chosen = rows.filter((r) => r.include && r.qty > 0);
    for (const row of chosen) await onAdd(row.card.id, row.qty);
    setState({ step: 'idle', added: chosen.reduce((sum, r) => sum + r.qty, 0) });
  };

  const photoButton = (label: string) => (
    <label
      htmlFor={inputId}
      className={`button-like button-secondary scan__photo${compact && state.step === 'idle' ? ' scan__photo--icone' : ''}`}
      title={compact ? label : undefined}
    >
      {compact && state.step === 'idle' ? (
        <>
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          <span className="visually-hidden">{label}</span>
        </>
      ) : (
        label
      )}
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => void scan(e)}
      />
    </label>
  );

  return (
    <section
      className={`scan${compact ? ' scan--compact' : ''}${compact && state.step !== 'idle' ? ' scan--ouvert' : ''}`}
      aria-label="Scanner des cartes"
    >
      {state.step === 'idle' && (
        <>
          {!compact && (
            <p className="scan__aide">
              Pose jusqu'à une vingtaine de cartes à plat, bien éclairées et sans reflet, le bas de
              chaque carte visible, puis prends-les en photo.
            </p>
          )}
          {photoButton('Scanner des cartes (photo)')}
          {state.added !== undefined && (
            <p role="status" className="entry__feedback">
              Ajoutées au lot : {plural(state.added, 'carte')}.
            </p>
          )}
        </>
      )}

      {state.step === 'reading' && (
        <div role="status" className="scan__lecture">
          <p>
            {state.loading
              ? 'Chargement du lecteur de texte (environ 7 Mo la première fois, puis gardé sur l’appareil)…'
              : `Lecture de la photo… ${String(Math.round(state.ratio * 100))} %`}
          </p>
          <progress max={1} value={state.loading ? undefined : state.ratio} />
        </div>
      )}

      {state.step === 'error' && (
        <div role="alert" className="notice notice--error">
          <p>
            La photo n'a pas pu être lue. La première fois, il faut une connexion pour charger le
            lecteur de texte.
          </p>
          {photoButton('Reprendre une photo')}
        </div>
      )}

      {state.step === 'report' && (
        <div className="scan__rapport">
          <h4>Rapport du scan</h4>
          {state.rows.length === 0 ? (
            <p>
              Aucune carte reconnue. Rapproche-toi, évite les reflets, et vérifie que le nom ou le
              bas de chaque carte est lisible.
            </p>
          ) : (
            <p>
              {plural(state.rows.length, 'carte')} reconnue{state.rows.length > 1 ? 's' : ''} :
              vérifie chaque ligne, puis ajoute-les au lot.
            </p>
          )}
          <ul className="scan__liste">
            {state.rows.map((row, i) => {
              const name = displayName(row.card);
              return (
                <li key={row.card.id} className="scan__ligne" data-include={row.include}>
                  <input
                    type="checkbox"
                    checked={row.include}
                    aria-label={`Ajouter ${name}`}
                    onChange={(e) => {
                      update(i, { include: e.target.checked });
                    }}
                  />
                  <Thumbnail card={row.card} />
                  <span className="scan__carte">
                    <strong>{name}</strong> <small>n° {collectorLabel(row.card, setCode)}</small>
                    {!row.sure && <span className="scan__verifier"> à vérifier</span>}
                    <span className="scan__lu">lu : « {row.read.join(' », « ')} »</span>
                  </span>
                  <span className="qty">
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={`Un exemplaire de moins : ${name}`}
                      disabled={row.qty <= 1}
                      onClick={() => {
                        update(i, { qty: row.qty - 1 });
                      }}
                    >
                      −
                    </button>
                    <span aria-label={plural(row.qty, 'exemplaire')}>{row.qty}</span>
                    <button
                      type="button"
                      className="button-secondary"
                      aria-label={`Un exemplaire de plus : ${name}`}
                      onClick={() => {
                        update(i, { qty: row.qty + 1 });
                      }}
                    >
                      +
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          {state.unknown.length > 0 && (
            <p className="scan__inconnus">
              Numéros lus sans carte correspondante : {state.unknown.join(', ')}. Ajoute ces cartes
              à la main si besoin.
            </p>
          )}
          <div className="pool__buttons">
            {(() => {
              const total = state.rows.reduce((sum, r) => sum + (r.include ? r.qty : 0), 0);
              return (
                <button
                  type="button"
                  disabled={total === 0}
                  onClick={() => void addAll(state.rows)}
                >
                  Ajouter {plural(total, 'carte')} au lot
                </button>
              );
            })()}
            {photoButton('Reprendre une photo')}
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setState({ step: 'idle' });
              }}
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
