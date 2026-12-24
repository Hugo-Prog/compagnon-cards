import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { DidYouKnow } from './DidYouKnow';
import { PageCards, ProgressLine, ProgressTrack } from './LoadingBar';
import type { ProgressView } from './loading-progress';

/** Le focus est-il perdu (nulle part), ou dans la fenêtre ? */
const focusIsNowhere = () =>
  document.activeElement === null || document.activeElement === document.body;

/**
 * La fenêtre de chargement, au centre de la galerie pendant un premier chargement long : la
 * barre « ludique » (une petite carte par page), où en est le chargement, et « Le savais-tu ? ».
 *
 * Elle ne piège jamais. Ce n'est pas une fenêtre modale : aucun voile ne couvre l'écran tant
 * qu'il n'y a rien dessous, le focus n'y est pas enfermé, et le bandeau (retour, boutons), les
 * onglets de l'extension et le menu de l'appli restent à portée de doigt et de clavier.
 *
 * Tant qu'aucune carte n'est là, elle ne se ferme pas (il n'y aurait rien à voir derrière).
 * Dès les premières cartes (`closable`) : une croix dans l'angle, un clic en dehors, ou la
 * touche Échap. Les cartes se voient derrière, intactes : la fenêtre passe devant sans voile
 * assombri. Fermée, la barre fine sous les onglets prend le relais. À la fin du chargement,
 * elle se ferme seule.
 *
 * Focus : la fenêtre ne le prend que s'il n'est nulle part (elle s'ouvre toute seule, elle
 * n'interrompt pas quelqu'un qui tabule ailleurs). À la fermeture, s'il était dedans, il
 * retourne d'où il venait, sinon à l'onglet de la galerie, sans faire défiler la page.
 *
 * À l'ouverture, si elle ne tient pas dans l'écran là où elle est (petit téléphone, texte
 * agrandi, téléphone couché), la page défile juste assez pour la montrer entière.
 */
export function LoadingWindow({
  title,
  label,
  view,
  closable,
  onClose,
  seed,
}: {
  /** « Chargement de The Hobbit ». */
  title: string;
  /** Le nom de la barre, pour les lecteurs d'écran. */
  label: string;
  view: ProgressView;
  /** Des cartes sont là : la fenêtre peut se fermer. */
  closable: boolean;
  onClose: () => void;
  /** Fixe l'ordre des phrases (tests). */
  seed?: string | undefined;
}) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  /** L'élément qui avait le focus avant qu'il n'entre dans la fenêtre. */
  const cameFrom = useRef<HTMLElement | null>(null);

  // Effet de mise en page : son nettoyage passe avant que la fenêtre quitte la page, quand on
  // peut encore savoir si le focus était dedans.
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    if (focusIsNowhere()) node.focus({ preventScroll: true });
    const onFocusIn = (event: FocusEvent) => {
      const from = event.relatedTarget;
      if (from instanceof HTMLElement && !node.contains(from)) cameFrom.current = from;
    };
    node.addEventListener('focusin', onFocusIn);
    return () => {
      node.removeEventListener('focusin', onFocusIn);
      // La fenêtre se ferme (à la main ou toute seule) : le focus qu'elle tenait ne se perd pas.
      if (!node.contains(document.activeElement)) return;
      const back = cameFrom.current?.isConnected
        ? cameFrom.current
        : document.querySelector<HTMLElement>('.extension-onglets [aria-current="page"]');
      back?.focus({ preventScroll: true });
    };
  }, []);

  // Petit écran, texte agrandi, téléphone couché : la fenêtre s'ouvrirait en partie sous le bas
  // de l'écran. La page défile juste assez pour la montrer entière (rien, si elle l'est déjà).
  // Une seconde fois quand les premières cartes arrivent : la fenêtre quitte alors le fil de la
  // page pour passer devant elles, et le navigateur peut avoir déplacé la page.
  useLayoutEffect(() => {
    const node = panel.current;
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [closable]);

  // Échap et clic en dehors : seulement quand la fenêtre peut se fermer.
  useEffect(() => {
    if (!closable) return;
    const onKey = (event: KeyboardEvent) => {
      // Une fenêtre ouverte par-dessus (fiche, menu) traite Échap avant : elle le marque.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      onClose();
    };
    const onClick = (event: MouseEvent) => {
      const node = panel.current;
      if (node && event.target instanceof Node && node.contains(event.target)) return;
      // Le clic garde son effet (un onglet, le retour, un bouton du bandeau) : rien n'est
      // retenu. Sur les cartes, c'est le voile transparent de la galerie qui le reçoit.
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick, true);
    };
  }, [closable, onClose]);

  return (
    <div className={`chargement-fenetre${closable ? ' chargement-fenetre--sur-cartes' : ''}`}>
      <section
        ref={panel}
        className="chargement-fenetre__panneau"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="chargement-fenetre__tete">
          <h3 id={titleId} className="chargement-fenetre__titre">
            {title}
          </h3>
          {closable && (
            <button
              type="button"
              className="chargement-fenetre__fermer"
              aria-label="Fermer"
              onClick={onClose}
            >
              ×
            </button>
          )}
        </div>
        <p className="chargement-fenetre__ligne">
          <ProgressLine view={view} />
        </p>
        <PageCards view={view} />
        <ProgressTrack view={view} label={label} />
        <DidYouKnow seed={seed} />
        <p className="chargement-fenetre__note">
          {closable
            ? 'Tu peux fermer : la suite arrive toute seule.'
            : 'Tu peux aller ailleurs : le chargement continue.'}
        </p>
      </section>
    </div>
  );
}
