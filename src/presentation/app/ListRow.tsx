/*
 * Les petites pièces d'une ligne de liste (un lot, un deck) : le chevron qui dit que la ligne
 * mène à un écran, et la poubelle au bout, séparée par un filet.
 */

/** Chevron au bout d'une ligne qui ouvre un écran. */
export function RowChevron() {
  return (
    <svg
      className="ligne__chevron"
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
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

/**
 * Poubelle au bout d'une ligne. C'est un bouton à part, à côté du lien de la ligne et jamais
 * dedans : la toucher supprime, sans ouvrir la ligne. Son nom dit ce qu'elle supprime (« Supprimer
 * le lot « Avant-première » ») ; l'infobulle le dit en court.
 */
export function TrashButton({
  label,
  hint,
  onClick,
}: {
  /** Nom complet, lu par les lecteurs d'écran. */
  label: string;
  /** Infobulle au survol : « Supprimer le lot ». */
  hint: string;
  onClick: () => void;
}) {
  return (
    <>
      <span className="ligne__separateur" aria-hidden="true" />
      <button type="button" className="poubelle" aria-label={label} title={hint} onClick={onClick}>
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
          <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
          <path d="M10 11v6M14 11v6" />
        </svg>
      </button>
    </>
  );
}
