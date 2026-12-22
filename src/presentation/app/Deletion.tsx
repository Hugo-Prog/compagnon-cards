import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

/** Durée du bandeau « … supprimé · Annuler », en millisecondes. */
export const UNDO_DELAY_MS = 8000;

/**
 * Après une suppression, la ligne suivante remonte sous le doigt : une poubelle touchée dans cette
 * demi-seconde (double clic, double appui) est ignorée, elle ne visait pas cette ligne-là.
 */
export const REPEAT_GUARD_MS = 500;

/** Ce qu'une poubelle demande : supprimer tout de suite, et savoir tout remettre. */
export interface DeletionRequest {
  /** Identifiant de la ligne (son `data-ligne`), pour y ramener le focus après « Annuler ». */
  id: string;
  /** Ce que dit le bandeau : « Lot « Avant-première » supprimé ». */
  message: string;
  /** Précision plus discrète : « (12 cartes) ». */
  detail?: string;
  /** Le nom de ce qu'on supprime, au pluriel : le bandeau dit « 2 lots supprimés ». */
  plural: string;
  remove: () => Promise<void>;
  /** Remet ce qui a été supprimé exactement comme il était. */
  restore: () => Promise<void>;
}

interface Pending {
  /**
   * Tout ce qui a été supprimé depuis que le bandeau est là, dans l'ordre : « Annuler » remet
   * tout, pas seulement la dernière ligne.
   */
  requests: readonly DeletionRequest[];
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
 * Vrai si la page finit au-dessus de la place du message, au bas de la fenêtre : l'écran et le
 * pied de page tiennent plus haut, sans défilement. Le message peut alors être fixé là, sous le
 * pied de page, sans rien recouvrir. Sinon il reste dans son écran, collé au bas de la fenêtre
 * tant que l'écran continue, puis sur sa propre rangée, au-dessus du pied de page.
 */
function pageEndsAboveNotice(notice: HTMLElement): boolean {
  const footer = document.querySelector('.layout__footer');
  if (!footer) return false;
  const styles = getComputedStyle(notice);
  // Sa distance au bas de la fenêtre (le menu du téléphone compris) : la feuille de style la donne.
  const fromBottom = Number.parseFloat(styles.bottom);
  if (Number.isNaN(fromBottom)) return false;
  // Dans son écran, le message occupe une rangée qui repousse le pied de page : on la retire.
  const row = styles.position === 'fixed' ? 0 : notice.offsetHeight;
  const pageEnd = footer.getBoundingClientRect().bottom + window.scrollY - row;
  return pageEnd <= window.innerHeight - fromBottom - notice.offsetHeight;
}

/**
 * Suppression d'une ligne avec « Annuler » (choix de Hugo, 21 décembre 2026) : la poubelle
 * supprime tout de suite, et un bandeau propose pendant 8 secondes de tout remettre. Le bandeau
 * est annoncé aux lecteurs d'écran, le focus va sur « Annuler » (Entrée remet), « × » le ferme.
 * Passé le délai, ou dès qu'on quitte l'écran (qui emporte le bandeau avec lui), la suppression
 * est définitive.
 *
 * Une autre suppression pendant que le bandeau est là s'ajoute à la première : le délai repart,
 * le bandeau dit « 2 lots supprimés » et « Annuler » remet les deux.
 *
 * `zone` est l'écran qui porte les lignes (avec `tabIndex={-1}`) : après « Annuler », le focus
 * revient sur la ligne remise ; quand le bandeau part sous le focus, il passe à la ligne voisine
 * de celle qui a été supprimée (à défaut, à l'écran). Le bandeau (`notice`) se pose à la fin de
 * cette zone.
 *
 * Sa place (choix de Hugo, 22 décembre 2026) : toujours en bas au centre de la fenêtre, à la
 * taille de son texte, sur téléphone comme sur ordinateur. La feuille de style le colle au bas de
 * la fenêtre sans le laisser sortir de son écran : il ne passe jamais sur le pied de page. Quand
 * la page est plus courte que la fenêtre, la fin de l'écran est au milieu de celle-ci : le hook
 * le mesure, et le message est alors fixé au bas de la fenêtre (`annulation--fenetre`).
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
  // Une suppression est en cours, ou vient de se faire (son heure) : la poubelle attend.
  const removing = useRef(false);
  const removedAt = useRef<number | null>(null);
  // La ligne voisine de celle qu'on vient de supprimer : la suivante, sinon la précédente.
  const neighbour = useRef<string | undefined>(undefined);
  const undoButton = useRef<HTMLButtonElement>(null);
  const noticeBox = useRef<HTMLDivElement>(null);
  // La page finit au-dessus de la place du message : il est fixé au bas de la fenêtre.
  const [atWindowBottom, setAtWindowBottom] = useState(false);
  const messageId = useId();

  const remove = useCallback(
    async (request: DeletionRequest) => {
      // Un second clic au même endroit tomberait sur la ligne qui vient de remonter.
      if (removing.current) return;
      if (removedAt.current !== null && Date.now() - removedAt.current < REPEAT_GUARD_MS) return;
      removing.current = true;
      const rows = rowsOf(zone.current);
      const index = rows.findIndex((row) => row.dataset.ligne === request.id);
      const next = index < 0 ? undefined : (rows[index + 1] ?? rows[index - 1]);
      try {
        await request.remove();
      } catch {
        setFailure('La suppression n’a pas pu se faire. Réessaie.');
        return;
      } finally {
        removing.current = false;
      }
      removedAt.current = Date.now();
      neighbour.current = next?.dataset.ligne;
      serial.current += 1;
      const shown = serial.current;
      setFailure(null);
      // Le bandeau encore là garde ce qu'il proposait déjà de remettre.
      setPending((current) => ({
        requests: [...(current?.requests ?? []), request],
        serial: shown,
        stuck: false,
      }));
    },
    [zone],
  );

  const close = useCallback(() => {
    // Le bandeau part avec le focus dessus : on le rend à l'écran, plutôt que de le perdre.
    const inside = document.activeElement?.closest('.annulation') != null;
    setPending(null);
    setFailure(null);
    // Le bandeau fermé, la poubelle répond de nouveau tout de suite.
    removedAt.current = null;
    if (!inside) return;
    // Sans faire défiler : le bandeau part souvent tout seul, pendant qu'on lit plus bas.
    const row = rowOf(zone.current, neighbour.current);
    (row ?? zone.current)?.focus({ preventScroll: true });
  }, [zone]);

  const undo = useCallback(async () => {
    if (!pending || busy.current) return;
    busy.current = true;
    // Dans l'ordre inverse : la dernière ligne supprimée revient la première.
    const left = [...pending.requests];
    try {
      for (let request = left.at(-1); request !== undefined; request = left.at(-1)) {
        await request.restore();
        left.pop();
      }
      removedAt.current = null;
      setFailure(null);
      setPending(null);
      // Le focus revient là où tout a commencé : sur la première ligne supprimée.
      const first = pending.requests[0];
      if (first) setRestored({ id: first.id });
    } catch {
      setFailure('Impossible de remettre ce qui a été supprimé. Réessaie.');
      // Ce qui est déjà revenu ne sera pas remis deux fois.
      setPending({ ...pending, requests: left, stuck: true });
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

  // Où poser le message : mesuré avant qu'il soit peint, puis à chaque fois que la fenêtre ou la
  // page change de taille pendant qu'il est là (une ligne supprimée de plus, une liste dépliée).
  const visible = pending !== null || failure !== null;
  useLayoutEffect(() => {
    const box = noticeBox.current;
    if (!visible || !box) return;
    const place = () => {
      setAtWindowBottom(pageEndsAboveNotice(box));
    };
    place();
    window.addEventListener('resize', place);
    const page = document.querySelector('.layout__main');
    const observer =
      page && typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
    if (page) observer?.observe(page);
    return () => {
      window.removeEventListener('resize', place);
      observer?.disconnect();
    };
  }, [visible, shown, failure]);

  // Après « Annuler », le focus revient sur la ligne remise (ou sur l'écran, si elle est repliée).
  useEffect(() => {
    if (!restored) return;
    const row = rowOf(zone.current, restored.id);
    if (row) row.focus();
    else zone.current?.focus({ preventScroll: true });
  }, [restored, zone]);

  // Une seule suppression : son message. Plusieurs : leur nombre (« 2 lots supprimés »).
  const last = pending?.requests.at(-1);
  const count = pending?.requests.length ?? 0;
  const message = last && count > 1 ? `${String(count)} ${last.plural} supprimés` : last?.message;
  const detail = count > 1 ? undefined : last?.detail;

  // Une clé : l'écran peut changer de forme autour du bandeau (dernier lot supprimé) sans que
  // le bandeau soit refait, ni « Annuler » perdu.
  const notice = (
    <div
      key="annulation"
      ref={noticeBox}
      className={atWindowBottom ? 'annulation annulation--fenetre' : 'annulation'}
    >
      {/* La zone d'annonce reste en place, vide : les lecteurs d'écran lisent ce qui y arrive. */}
      <div role="status">
        {pending && (
          <div key={pending.serial} className="annulation__boite">
            <span id={messageId} className="annulation__texte">
              {message}
              {detail !== undefined && (
                <>
                  {' '}
                  <span className="annulation__detail">{detail}</span>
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
