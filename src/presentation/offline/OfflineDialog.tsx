import { useEffect, useId, useRef } from 'react';
import type { Card } from '../../domain/cards/card';
import { needsRedownload } from '../../domain/offline/offline-set';
import { useOfflineStore } from '../app/services';
import { offlineSetOf } from './offline-store';
import { KeepOffline } from './KeepOffline';

/**
 * La fenêtre « Garder hors ligne » d'une extension, ouverte par le bouton de téléchargement du
 * bandeau : l'estimation, le lancement et la progression. Le téléchargement continue si on la
 * ferme : le bouton se remplit à mesure (`OfflineButton`).
 */
export function OfflineDialog(props: {
  setCode: string;
  setName: string;
  cards: readonly Card[];
  onClose: () => void;
}) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeButton.current?.focus();
  }, []);
  // Échap ferme, même quand le focus est sorti de la fenêtre (un bouton remplacé par un
  // message, par exemple). Marqué comme traité : l'écran dessous ne recule pas aussi.
  const { onClose } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div className="fenetre">
      <button
        type="button"
        className="fenetre__voile voile-plein"
        aria-label="Fermer la fenêtre"
        tabIndex={-1}
        onClick={props.onClose}
      />
      <section
        className="fenetre__panneau"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="fenetre__tete">
          <h2 id={titleId}>Garder {props.setName} hors ligne</h2>
          <button
            ref={closeButton}
            type="button"
            className="fenetre__fermer"
            aria-label="Fermer"
            onClick={props.onClose}
          >
            ×
          </button>
        </div>
        <KeepOffline setCode={props.setCode} cards={props.cards} />
        <small>Le téléchargement continue si tu fermes cette fenêtre.</small>
      </section>
    </div>
  );
}

/**
 * Le bouton « Hors ligne » du bandeau. Pendant un téléchargement, il se remplit de bas en haut
 * selon la progression (et son nom la dit) ; une fois l'extension gardée, il porte une coche.
 * Un toucher ouvre la fenêtre et son détail.
 */
export function OfflineButton(props: {
  setCode: string;
  disabled: boolean;
  className: string;
  onOpen: () => void;
}) {
  const download = useOfflineStore((s) => s.downloads[props.setCode]);
  // Gardée sous d'anciennes adresses d'images (avant le WebP) : pas de coche tant qu'elles ne
  // sont pas retéléchargées.
  const kept = useOfflineStore((s) => {
    const set = offlineSetOf(s, props.setCode);
    return set !== undefined && !needsRedownload(set);
  });
  const downloading = download?.status === 'downloading';
  const ratio = downloading && download.total > 0 ? download.done / download.total : 0;
  const label = downloading
    ? download.total === 0
      ? 'Hors ligne : préparation…'
      : `Hors ligne : ${String(download.done)} / ${String(download.total)} images`
    : kept
      ? 'Hors ligne : extension gardée'
      : 'Hors ligne';
  return (
    <button
      type="button"
      className={`${props.className} hors-ligne${downloading ? ' hors-ligne--en-cours' : ''}${kept && !downloading ? ' hors-ligne--gardee' : ''}`}
      style={{ '--progression': `${String(Math.round(ratio * 100))}%` } as React.CSSProperties}
      aria-label={label}
      aria-haspopup="dialog"
      disabled={props.disabled}
      onClick={props.onOpen}
    >
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {kept && !downloading ? (
          <path d="M5 12l4 4 10-10M5 20h14" />
        ) : (
          <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
        )}
      </svg>
    </button>
  );
}
