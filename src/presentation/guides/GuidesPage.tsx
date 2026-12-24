import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BUILD_GUIDE_PATH, LEXICON_PATH, LIFE_COUNTER_PATH, TURN_GUIDE_PATH } from '../app/paths';
import { TabHeader, tabTitleId } from '../banner/TabHeader';

/** Le pictogramme d'un guide, dans sa pastille ronde : un trait fin, dessiné ici. */
function GuideIcon({ children }: { children: ReactNode }) {
  return (
    <span className="guide-card__icone">
      <svg
        aria-hidden="true"
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </span>
  );
}

/**
 * Les guides, dans l'ordre de l'écran. Sans adresse : un guide qui se lit ailleurs dans l'appli.
 * Les espaces insécables (`\u00a0`) gardent « : » et les guillemets avec leur mot.
 */
const GUIDES: { title: string; text: string; to?: string; icon: ReactNode }[] = [
  {
    title: 'Construire son deck de 40 cartes',
    text: "Terrains, couleurs, courbe, créatures et éliminations\u00a0: les repères du format limité, et ce que veulent dire les raisons données par l'appli.",
    to: BUILD_GUIDE_PATH,
    // Un paquet de cartes.
    icon: (
      <>
        <rect x="4" y="9" width="16" height="11" rx="2" />
        <path d="M6 6h12M8 3h8" />
      </>
    ),
  },
  {
    title: 'Comment jouer ce deck',
    text: "Sur chaque deck proposé\u00a0: le plan de jeu, la main à garder, les cartes clés et les pièges à éviter. Ouvre un deck depuis l'onglet «\u00a0Decks\u00a0».",
    // Jouer.
    icon: <path d="M5 4l14 8-14 8z" />,
  },
  {
    title: 'Lexique des capacités',
    text: 'Vol, piétinement, célérité, flash, regard, trésor…\u00a0: chaque terme des cartes expliqué, avec un exemple.',
    to: LEXICON_PATH,
    // Des lignes de texte.
    icon: <path d="M4 6h16M4 12h10M4 18h13" />,
  },
  {
    title: 'Compteur de points de vie',
    text: 'Pour une partie avec tes vraies cartes\u00a0: téléphone posé à plat entre les deux joueurs, pile ou face, dé et marqueurs poison.',
    to: LIFE_COUNTER_PATH,
    // Un cœur.
    icon: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  },
  {
    title: 'Rappel du tour de jeu',
    text: "Les étapes d'un tour, le combat et la pile, avec des exemples.",
    to: TURN_GUIDE_PATH,
    // Une horloge.
    icon: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
  },
];

/**
 * Accueil des guides, sous l'en-tête commun des onglets : construire son deck, jouer un deck
 * proposé, le lexique, le compteur de points de vie et le rappel du tour de jeu. Une carte par
 * guide (maquette v20, planche C) : en colonne sur téléphone, côte à côte sur ordinateur.
 */
export function GuidesPage() {
  return (
    <section aria-labelledby={tabTitleId('guides')} className="guides">
      <TabHeader
        tab="guides"
        surtitle={`Apprendre · ${String(GUIDES.length)} guide${GUIDES.length > 1 ? 's' : ''}`}
      />
      <p className="onglet__accueil">
        Écrits pour reprendre le jeu en douceur, avant une avant-première ou une soirée de scellé
        entre amis.
      </p>
      <ul className="guides__list">
        {GUIDES.map(({ title, text, to, icon }) => {
          const content = (
            <>
              <GuideIcon>{icon}</GuideIcon>
              <span className="guide-card__texte">
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </>
          );
          return (
            <li key={title}>
              {to === undefined ? (
                <div className="guide-card">{content}</div>
              ) : (
                <Link to={to} className="guide-card">
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
