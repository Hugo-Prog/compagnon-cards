import { Link } from 'react-router';
import { LIFE_COUNTER_PATH } from '../game/LifeCounterPage';

export const GUIDES_PATH = '/guides';
export const BUILD_GUIDE_PATH = '/guides/construire';
export const TURN_GUIDE_PATH = '/guides/tour-de-jeu';
export const LEXICON_PATH = '/guides/capacites';

/** Accueil des guides : construire son deck, jouer un deck proposé, rappel du tour de jeu. */
export function GuidesPage() {
  return (
    <section aria-labelledby="titre-guides" className="guides">
      <h2 id="titre-guides">Guides</h2>
      <p>
        Écrits pour reprendre le jeu en douceur, avant une avant-première ou une soirée de scellé
        entre amis.
      </p>
      <ul className="guides__list">
        <li>
          <Link to={BUILD_GUIDE_PATH} className="guide-card">
            <strong>Construire son deck de 40 cartes</strong>
            <span>
              Terrains, couleurs, courbe, créatures et éliminations : les repères du format limité,
              et ce que veulent dire les raisons données par l'appli.
            </span>
          </Link>
        </li>
        <li>
          <div className="guide-card">
            <strong>Comment jouer ce deck</strong>
            <span>
              Sur chaque deck proposé : le plan de jeu, la main à garder, les cartes clés et les
              pièges à éviter. Ouvre un deck depuis l'onglet « Decks ».
            </span>
          </div>
        </li>
        <li>
          <Link to={LEXICON_PATH} className="guide-card">
            <strong>Lexique des capacités</strong>
            <span>
              Vol, piétinement, célérité, flash, regard, trésor… : chaque terme des cartes expliqué,
              avec un exemple.
            </span>
          </Link>
        </li>
        <li>
          <Link to={LIFE_COUNTER_PATH} className="guide-card">
            <strong>Compteur de points de vie</strong>
            <span>
              Pour une partie avec tes vraies cartes : téléphone posé à plat entre les deux joueurs,
              pile ou face, dé et marqueurs poison.
            </span>
          </Link>
        </li>
        <li>
          <Link to={TURN_GUIDE_PATH} className="guide-card">
            <strong>Rappel du tour de jeu</strong>
            <span>Les étapes d'un tour, le combat et la pile, avec des exemples.</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
