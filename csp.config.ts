/**
 * Politique de sécurité du contenu (CSP) de l'appli.
 *
 * GitHub Pages ne permet pas d'envoyer d'en-têtes HTTP : la politique est donc
 * insérée dans index.html par une balise <meta>, au build seulement (le serveur
 * de développement de Vite a besoin de scripts en ligne, que cette politique interdit).
 *
 * Chaque domaine autorisé est justifié ; n'en ajouter qu'avec une raison.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // Aucun script externe ni en ligne : seulement les fichiers de l'appli.
  "script-src 'self'",
  "style-src 'self'",
  // Symboles d'extensions (svgs.scryfall.io) et images des cartes (cards.scryfall.io).
  "img-src 'self' data: https://svgs.scryfall.io https://cards.scryfall.io",
  // Appels à l'API Scryfall, et rien d'autre.
  "connect-src 'self' https://api.scryfall.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
