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
  // Symboles d'extensions (svgs.scryfall.io), images des cartes (cards.scryfall.io) et de leur
  // dos (backs.scryfall.io, pour l'ouverture de boosters) ; blob: pour l'image de fond de
  // partie que la personne choisit sur son appareil.
  "img-src 'self' data: blob: https://svgs.scryfall.io https://cards.scryfall.io https://backs.scryfall.io",
  // Appels à l'API Scryfall, et téléchargement des images gardées hors ligne (cartes, dos des
  // cartes et icônes : la page les télécharge par fetch() et les range dans le Cache Storage,
  // ce que connect-src autorise ; img-src ne suffit pas).
  "connect-src 'self' https://api.scryfall.com https://cards.scryfall.io https://backs.scryfall.io https://svgs.scryfall.io",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
