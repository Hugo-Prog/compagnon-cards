import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

/** Durée du bandeau « … supprimé · Annuler », en millisecondes. */
export const UNDO_DELAY_MS = 8000;

/** Ce qu'une poubelle demande : supprimer tout de suite, et savoir tout remettre. */
export interface DeletionRequest {
  /** Identifiant de la ligne (son `data-ligne`), pour y ramener le focus après « Annuler ». */
  id: string;
  /** Ce que dit le bandeau : « Lot « Avant-première » supprimé ». */
  message: string;
  /** Précision plus discrète : « (12 cartes) ». */
  detail?: string;
  remove: () => Promise<void>;
  /** Remet ce qui a été supprimé exactement comme il était. */
  restore: () => Promise<void>;
}

interface Pending extends DeletionRequest {
  /** Change à chaque suppression : le compte à rebours et le focus repartent. */
  serial: number;
  /** « Annuler » a échoué : le bandeau reste, sans compte à rebours, pour réessayer. */
  stuck: boolean;
}

/** Les lignes de l'écran (leur lien porte `data-ligne`), dans l'ordre où on les lit. */
function rowsOf(zone: HTMLElement | null): HTMLElement[] {
  return zone ? [...zone.querySelectorAll<HTMLElement>('[data-ligne]')] : [];
}

/** La ligne qui porte cet identifiant, si elle est affichée. */
function rowOf(zone: HTMLElement | null, id: string | undefined): HTMLElement | undefined {
  return id === undefined ? undefined : rowsOf(zone).find((row) => row.dataset.ligne === id);
}

/**
 * Suppression d'une ligne avec « Annuler » (choix de Hugo, 21 décembre 2026) : la poubelle
 * supprime tout de suite, et un bandeau propose pendant 8 secondes de tout remettre. Le bandeau
 * est annoncé aux lecteurs d'écran, le focus va sur « Annuler » (Entrée remet), « × » le ferme.
 * Passé le délai, ou dès qu'on quitte l'écran (qui emporte le bandeau avec lui), la suppression
 * est définitive.
 *
 * `zone` est l'écran qui porte les lignes (avec `tabIndex={-1}`) : après « Annuler », le focus
 * revient sur la ligne remise ; quand le bandeau part sous le focus, il passe à la ligne voisine
 * de celle qui a été supprimée (à défaut, à l'écran). Le bandeau (`notice`) se pose à la fin de
 * cette zone.
 */
export function useDeletion(zone: RefObject<HTMLElement | null>): {
  remove: (request: DeletionRequest) => Promise<void>;
  notice: ReactNode;
} {
  const [pending, setPending] = useState<Pending | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // La ligne remise, à retrouver une fois réaffichée (un nouvel objet à chaque « Annuler »).
  const [restored, setRestored] = useState<{ id: string } | null>(null);
  const serial = useRef(0);
  const busy = useRef(false);
  // La ligne voisine de celle qu'on vient de supprimer : la suivante, sinon la précédente.
  const neighbour = useRef<string | undefined>(undefined);
  const undoButton = useRef<HTMLButtonElement>(null);
  const messageId = useId();

  const remove = useCallback(
    async (request: DeletionRequest) => {
      const rows = rowsOf(zone.current);
      const index = rows.findIndex((row) => row.dataset.ligne === request.id);
      const next = index < 0 ? undefined : (rows[index + 1] ?? rows[index - 1]);
      try {
        await request.remove();
      } catch {
        setFailure('La suppression n’a pas pu se faire. Réessaie.');
        return;
      }
      neighbour.current = next?.dataset.ligne;
      serial.current += 1;
      setFailure(null);
      setPending({ ...request, serial: serial.current, stuck: false });
    },
    [zone],
  );

  const close = useCallback(() => {
    // Le bandeau part avec le focus dessus : on le rend à l'écran, plutôt que de le perdre.
    const inside = document.activeElement?.closest('.annulation') != null;
    setPending(null);
    setFailure(null);
    if (!inside) return;
    const row = rowOf(zone.current, neighbour.current);
    if (row) row.focus();
    else zone.current?.focus({ preventScroll: true });
  }, [zone]);

  const undo = useCallback(async () => {
    if (!pending || busy.current) return;
    busy.current = true;
    try {
      await pending.restore();
      setFailure(null);
      setPending(null);
      setRestored({ id: pending.id });
    } catch {
      setFailure('Impossible de remettre ce qui a été supprimé. Réessaie.');
      setPending({ ...pending, stuck: true });
    } finally {
      busy.current = false;
    }
  }, [pending]);

  // Le focus va sur « Annuler » : Entrée remet tout de suite.
  const shown = pending?.serial;
  useEffect(() => {
    if (shown !== undefined) undoButton.current?.focus();
  }, [shown]);

  // Au bout de 8 secondes, le bandeau part : la suppression est définitive.
  const counting = pending !== null && !pending.stuck;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setTimeout(close, UNDO_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [counting, shown, close]);

  // Après « Annuler », le focus revient sur la ligne remise (ou sur l'écran, si elle est repliée).
  useEffect(() => {
    if (!restored) return;
    const row = rowOf(zone.current, restored.id);
    if (row) row.focus();
    else zone.current?.focus({ preventScroll: true });
  }, [restored, zone]);

  // Une clé : l'écran peut changer de forme autour du bandeau (dernier lot supprimé) sans que
  // le bandeau soit refait, ni « Annuler » perdu.
  const notice = (
    <div key="annulation" className="annulation">
      {/* La zone d'annonce reste en place, vide : les lecteurs d'écran lisent ce qui y arrive. */}
      <div role="status">
        {pending && (
          <div key={pending.serial} className="annulation__boite">
            <span id={messageId} className="annulation__texte">
              {pending.message}
              {pending.detail !== undefined && (
                <>
                  {' '}
                  <span className="annulation__detail">{pending.detail}</span>
                </>
              )}
            </span>
            {/* Le focus arrive ici : sa description redit ce qui vient d'être supprimé. */}
            <button
              ref={undoButton}
              type="button"
              className="annulation__annuler"
              aria-describedby={messageId}
              onClick={() => void undo()}
            >
              Annuler
            </button>
            <button
              type="button"
              className="annulation__fermer"
              aria-label="Fermer"
              onClick={close}
            >
              ×
            </button>
            {/* Le temps qui reste, en un trait qui se vide. */}
            {!pending.stuck && (
              <span
                className="annulation__duree"
                style={{ animationDuration: `${String(UNDO_DELAY_MS)}ms` }}
                aria-hidden="true"
              />
            )}
          </div>
        )}
      </div>
      {failure !== null && (
        <p role="alert" className="notice notice--error annulation__echec">
          {failure}
        </p>
      )}
    </div>
  );

  return { remove, notice };
}
