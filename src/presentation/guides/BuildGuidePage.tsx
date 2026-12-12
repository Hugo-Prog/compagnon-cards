import { Link } from 'react-router';
import { ROLE_LABELS, type Role } from '../../domain/recommendation/card-evaluation';
import { GUIDES_PATH } from './GuidesPage';

/** Ce que veut dire chaque rôle donné par l'appli à une carte. */
const ROLE_MEANINGS: Record<Role, string> = {
  removal:
    "la carte détruit, exile ou neutralise une créature adverse. C'est ce qu'on cherche en premier en limité : chaque élimination règle un problème.",
  evasion:
    "la créature est difficile à bloquer (vol, menace, impossible à bloquer…). Elle inflige des dégâts même quand l'adversaire a plus de créatures.",
  'card-advantage':
    'la carte te fait piocher, ou remplace une carte par deux. Sur une longue partie, celui qui a le plus de cartes gagne souvent.',
  tokens:
    'la carte crée plusieurs créatures (des jetons) : pratique pour bloquer ou pour attaquer en nombre.',
  mana: 'la carte produit du mana ou va chercher des terrains : elle accélère ou répare les couleurs.',
  trick:
    'un éphémère qui change un combat (bonus de force, protection…). Joué au bon moment, il retourne un échange.',
  combat:
    'la créature a une capacité qui l’avantage en combat (initiative, contact mortel, piétinement…).',
  'efficient-body':
    'la créature est grande pour son coût : elle gagne la plupart des combats contre des créatures du même prix.',
  weak: 'la carte fait peu pour son coût en limité : à jouer seulement faute de mieux.',
};

const ROLE_ORDER: Role[] = [
  'removal',
  'evasion',
  'card-advantage',
  'tokens',
  'mana',
  'trick',
  'combat',
  'efficient-body',
  'weak',
];

/** Guide « Construire son deck de 40 cartes » pour le scellé et l'avant-première. */
export function BuildGuidePage() {
  return (
    <article aria-labelledby="titre-construire" className="guide">
      <p>
        <Link to={GUIDES_PATH}>← Guides</Link>
      </p>
      <h2 id="titre-construire">Construire son deck de 40 cartes</h2>
      <p className="guide__lead">
        En limité (scellé, avant-première, draft), tu construis ton deck avec les cartes de tes
        boosters. Voici les repères que l'appli utilise pour te proposer des decks : tu peux t'en
        servir pour ajuster les tiens.
      </p>

      <section className="panel" aria-labelledby="titre-recette">
        <h3 id="titre-recette">La recette de base</h3>
        <ul>
          <li>
            <strong>40 cartes</strong>, c'est le minimum du format ; n'en mets pas plus, pour
            piocher tes meilleures cartes plus souvent.
          </li>
          <li>
            <strong>17 terrains et 23 sorts</strong>. Avec beaucoup de cartes à 1 ou 2 manas, tu
            peux descendre à 16 terrains ; avec beaucoup de cartes chères, monter à 18.
          </li>
          <li>
            <strong>Deux couleurs</strong>. Avec trois, tu risques d'avoir les mauvais terrains en
            main. Une troisième couleur « légère » (une ou deux cartes) se justifie seulement pour
            une carte très forte, et avec des cartes qui produisent ce mana.
          </li>
          <li>
            <strong>Les terrains de base</strong> se répartissent selon les symboles de mana de tes
            sorts : si deux tiers des symboles sont rouges, environ deux tiers des terrains sont des
            Montagnes. L'appli fait ce calcul pour toi.
          </li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="titre-courbe-guide">
        <h3 id="titre-courbe-guide">La courbe de mana</h3>
        <p>
          La courbe, c'est le nombre de cartes à chaque coût. Le but : avoir quelque chose à jouer à
          chaque tour, du tour 2 au tour 5.
        </p>
        <ul>
          <li>au moins 4 cartes à 2 manas, pour ne pas attendre le tour 3 ;</li>
          <li>environ 4 ou 5 cartes à 3 manas, et 3 ou 4 à 4 manas ;</li>
          <li>pas plus de 5 cartes à 5 manas ou plus, dont 2 à 6 ou plus ;</li>
          <li>un coût moyen autour de 3 (au-delà de 3,3, le deck devient lent).</li>
        </ul>
      </section>

      <section className="panel" aria-labelledby="titre-creatures">
        <h3 id="titre-creatures">Créatures et éliminations</h3>
        <p>
          En limité, la plupart des parties se gagnent avec des créatures. Vise{' '}
          <strong>15 à 17 créatures</strong>, puis complète avec des sorts : d'abord les
          éliminations, ensuite les cartes qui font piocher ou qui gagnent les combats.
        </p>
        <p>
          Une bonne habitude : classe tes cartes en trois tas. Les cartes que tu joueras forcément
          (éliminations, grosses créatures, volants), les cartes correctes qui remplissent la
          courbe, et celles que tu ne joueras pas. Choisis tes deux couleurs là où le premier tas
          est le plus gros.
        </p>
      </section>

      <section className="panel" aria-labelledby="titre-roles">
        <h3 id="titre-roles">Ce que veulent dire les raisons de l'appli</h3>
        <p>
          Pour chaque carte, l'appli calcule une note sur 5 et lui donne un ou plusieurs rôles. La
          note est indicative : elle ne connaît ni ton style, ni le deck de ton adversaire.
        </p>
        <dl className="guide__roles">
          {ROLE_ORDER.map((role) => (
            <div key={role}>
              <dt>{ROLE_LABELS[role]}</dt>
              <dd>{ROLE_MEANINGS[role]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  );
}
