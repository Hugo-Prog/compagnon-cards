import { Link } from 'react-router';
import { GUIDES_PATH } from './GuidesPage';

/** Rappel du tour de jeu : étapes, combat et pile, avec des exemples. Écrit par nous. */
export function TurnGuidePage() {
  return (
    <article aria-labelledby="titre-tour" className="guide">
      <p>
        <Link to={GUIDES_PATH}>← Guides</Link>
      </p>
      <h2 id="titre-tour">Rappel du tour de jeu</h2>
      <p className="guide__lead">
        Chaque joueur commence à 20 points de vie avec 7 cartes en main. Celui qui commence ne
        pioche pas à son premier tour. Un tour se déroule toujours dans le même ordre.
      </p>

      <ol className="guide__steps">
        <li className="panel">
          <h3>1. Début du tour</h3>
          <ul>
            <li>
              <strong>Dégagement</strong> : tu redresses tes cartes engagées (tournées sur le côté).
            </li>
            <li>
              <strong>Entretien</strong> : certaines cartes ont un effet « au début de votre
              entretien ».
            </li>
            <li>
              <strong>Pioche</strong> : tu pioches une carte.
            </li>
          </ul>
        </li>
        <li className="panel">
          <h3>2. Première phase principale</h3>
          <p>
            Tu peux poser <strong>un terrain par tour</strong>, et lancer des créatures et des sorts
            en payant leur coût avec le mana de tes terrains (tu engages un terrain pour produire
            son mana).
          </p>
          <p className="guide__example">
            Exemple : avec une Montagne et une Forêt, tu peux lancer une créature qui coûte un mana
            rouge et un mana quelconque.
          </p>
        </li>
        <li className="panel">
          <h3>3. Combat</h3>
          <ul>
            <li>
              <strong>Attaque</strong> : tu choisis quelles créatures attaquent et tu les engages.
              Une créature arrivée ce tour-ci ne peut pas attaquer (elle a le « mal d'invocation »),
              sauf si elle a la célérité.
            </li>
            <li>
              <strong>Blocage</strong> : l'adversaire choisit quelles créatures non engagées
              bloquent, chacune une seule attaquante.
            </li>
            <li>
              <strong>Dégâts</strong> : chaque créature inflige des dégâts égaux à sa force. Une
              créature non bloquée les inflige au joueur. Une créature qui reçoit au moins autant de
              dégâts que son endurance est détruite.
            </li>
          </ul>
          <p className="guide__example">
            Exemple : ton 3/3 attaque, l'adversaire bloque avec un 2/2. Le 2/2 reçoit 3 dégâts et
            meurt ; ton 3/3 en reçoit 2 et survit. Les dégâts s'effacent à la fin du tour.
          </p>
        </li>
        <li className="panel">
          <h3>4. Seconde phase principale</h3>
          <p>
            Comme la première. Lancer tes créatures après le combat cache tes intentions : utile
            quand tu n'en as pas besoin pour attaquer.
          </p>
        </li>
        <li className="panel">
          <h3>5. Fin du tour</h3>
          <p>
            Les effets « jusqu'à la fin du tour » s'arrêtent, les dégâts sur les créatures
            s'effacent, et tu défausses si tu as plus de 7 cartes en main.
          </p>
        </li>
      </ol>

      <section className="panel" aria-labelledby="titre-pile">
        <h3 id="titre-pile">La pile : répondre à un sort</h3>
        <p>
          Quand un joueur lance un sort, celui-ci ne fait pas effet tout de suite : il va sur la{' '}
          <strong>pile</strong>. Chaque joueur peut alors répondre avec un éphémère ou une capacité.
          Quand plus personne ne répond, la pile se résout en commençant par le dernier sort lancé.
        </p>
        <p className="guide__example">
          Exemple : l'adversaire lance un sort qui inflige 3 dégâts à ta créature 2/2. En réponse,
          tu lances un éphémère qui lui donne +2/+2. Ton éphémère se résout en premier : ta créature
          devient 4/4, puis reçoit les 3 dégâts et survit.
        </p>
        <p>
          Les rituels et les créatures ne se lancent que pendant tes phases principales, quand la
          pile est vide. Les éphémères se lancent à tout moment, même pendant le tour adverse.
        </p>
      </section>

      <section className="panel" aria-labelledby="titre-mulligan">
        <h3 id="titre-mulligan">Garder sa main ou remélanger</h3>
        <p>
          Au début de la partie, si ta main ne te plaît pas (trop ou pas assez de terrains), tu peux
          la remélanger dans ta bibliothèque et piocher 7 nouvelles cartes : c'est le{' '}
          <strong>mulligan</strong>. Tu places ensuite une carte de ta main sous ta bibliothèque
          pour chaque mulligan déjà fait.
        </p>
      </section>
    </article>
  );
}
