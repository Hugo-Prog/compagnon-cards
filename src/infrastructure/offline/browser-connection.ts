/** Ce que le navigateur dit de la connexion (`saveData` n'existe que dans certains navigateurs). */
export interface BrowserConnection {
  onLine: boolean;
  connection?: { saveData?: boolean } | undefined;
}

/**
 * Vrai si un téléchargement que le joueur n'a pas lancé lui-même peut partir : l'appareil
 * est connecté, et le joueur n'a pas activé l'économiseur de données de son navigateur.
 */
export function canDownloadNow(browser: BrowserConnection): boolean {
  return browser.onLine && browser.connection?.saveData !== true;
}
