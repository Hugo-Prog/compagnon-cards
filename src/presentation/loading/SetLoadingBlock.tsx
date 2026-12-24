import type { ReactNode } from 'react';
import { useCardsStore } from '../app/services';
import { downloadOf } from '../cards/cards-store';
import { DidYouKnow } from './DidYouKnow';
import { LiveStatus } from './LiveStatus';
import { ProgressLine, ProgressTrack } from './LoadingBar';
import { BAR_DELAY_MS, TIP_DELAY_MS } from './loading-display';
import { runningView, stoppedView } from './loading-progress';
import { useElapsed } from './use-loading-display';

/**
 * L'attente des écrans où le chargement des cartes bloque (la tuile du scellé simulé, les decks
 * proposés, un lot dont l'extension n'a jamais été ouverte, « Garder hors ligne ») : la même
 * barre que dans la galerie, lue au même endroit (`downloads` du magasin des cartes), quel que
 * soit l'écran qui a lancé le téléchargement.
 *
 * Rien ne paraît avant 0,4 s, ni si aucun téléchargement ne tourne (les cartes sont sur
 * l'appareil) : l'écran garde alors `idle`, son texte d'attente habituel. « Le savais-tu ? »
 * arrive à 3 s, et reste jusqu'au bout : ici, il n'y a rien d'autre à regarder.
 */
export function SetLoadingBlock({
  setCode,
  setName,
  active,
  idle = null,
  tip = true,
  panel,
  children,
  seed,
}: {
  setCode: string;
  setName: string;
  /** L'écran attend les cartes de cette extension. */
  active: boolean;
  /** Ce que l'écran montre tant que la barre n'a pas lieu d'être. */
  idle?: ReactNode;
  /** Montrer « Le savais-tu ? » après 3 s. */
  tip?: boolean;
  /** Le bloc devient un panneau, avec un titre et une explication (les decks proposés). */
  panel?: { title: string; text: string } | undefined;
  /** Une précision sous la barre (« 5 de tes 12 cartes sont déjà là… »). */
  children?: ReactNode;
  /** Fixe l'ordre des phrases (tests). */
  seed?: string | undefined;
}) {
  const progress = useCardsStore((s) => downloadOf(s, setCode));
  const downloading = active && progress?.state === 'running';
  const barDue = useElapsed(downloading, BAR_DELAY_MS);
  const tipDue = useElapsed(downloading, TIP_DELAY_MS);
  if (!barDue) return idle;
  const view = runningView(progress);
  const block = (
    <div className="chargement-bloc">
      {/* Une seule annonce : la ligne des nombres, qui change à chaque page, n'en est pas une. */}
      <LiveStatus text="Chargement des cartes en cours." />
      <p className="chargement-bloc__ligne">
        <ProgressLine view={view} />
      </p>
      <div className="chargement-bloc__barre">
        <ProgressTrack view={view} label={`Chargement des cartes de ${setName}`} />
      </div>
      {children}
      {tip && tipDue && <DidYouKnow seed={seed} />}
    </div>
  );
  if (!panel) return block;
  return (
    <div className="chargement-panneau">
      <h4 className="chargement-panneau__titre">{panel.title}</h4>
      <p>{panel.text}</p>
      {block}
    </div>
  );
}

/**
 * La barre figée d'un téléchargement arrêté en route, pour ces mêmes écrans : « Chargement
 * arrêté : 350 cartes reçues sur 464 ». Rien si aucun téléchargement ne s'est arrêté.
 */
export function SetStoppedBar({ setCode, setName }: { setCode: string; setName: string }) {
  const progress = useCardsStore((s) => downloadOf(s, setCode));
  if (progress?.state !== 'stopped') return null;
  const view = stoppedView(progress);
  return (
    <div className="chargement-bloc">
      <p className="chargement-bloc__ligne">
        <ProgressLine view={view} />
      </p>
      <div className="chargement-bloc__barre">
        <ProgressTrack view={view} label={`Chargement des cartes de ${setName}`} />
      </div>
    </div>
  );
}
