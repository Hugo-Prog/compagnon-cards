import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { settingsTabPath, type SettingsTab } from '../app/paths';

/**
 * Un lien vers un autre onglet des Réglages, dans le texte d'un onglet. C'est un vrai lien
 * (il s'ouvre aussi dans un nouvel onglet du navigateur) ; touché, il ouvre l'onglet sur place
 * et lui donne le focus.
 */
export function TabLink({
  tab,
  onOpenTab,
  children,
}: {
  tab: SettingsTab;
  onOpenTab: (tab: SettingsTab) => void;
  children: ReactNode;
}) {
  return (
    <Link
      to={settingsTabPath(tab)}
      onClick={(event) => {
        // Clic du milieu, Ctrl, Cmd, Maj ou Alt : le navigateur fait ce qu'il fait d'un lien.
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (event.button !== 0 || modified) return;
        event.preventDefault();
        onOpenTab(tab);
      }}
    >
      {children}
    </Link>
  );
}
