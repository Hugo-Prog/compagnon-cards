import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  SETTINGS_TAB_PARAM,
  SETTINGS_TABS,
  settingsTabOf,
  DEFAULT_SETTINGS_TAB,
  type SettingsTab,
} from '../app/paths';
import { useServices, useSetsStore } from '../app/services';
import { AmbianceTab } from '../settings/AmbianceTab';
import { AppearanceTab } from '../settings/AppearanceTab';
import { KeywordsTab } from '../settings/KeywordsTab';
import { OfflineTab } from '../settings/OfflineTab';

const TAB_LABELS: Record<SettingsTab, string> = {
  apparence: 'Apparence',
  ambiance: 'Ambiance',
  cartes: 'Cartes représentatives',
  'hors-ligne': 'Hors ligne',
};

const tabId = (tab: SettingsTab) => `onglet-reglages-${tab}`;
const PANEL_ID = 'panneau-reglages';

/**
 * Écran « Réglages », en quatre onglets : Apparence (mode, animations), Ambiance, Cartes
 * représentatives (les mots-clés de chaque extension) et Hors ligne. L'onglet ouvert est dans
 * l'adresse (`?onglet=ambiance`) : le retour arrière et les liens y mènent.
 */
export function SettingsPage() {
  const { offlineStore, setsStore } = useServices();
  const setNames = useSetsStore((s) => s.sets);
  const [params, setParams] = useSearchParams();
  const active = settingsTabOf(params.get(SETTINGS_TAB_PARAM));

  useEffect(() => {
    void offlineStore.getState().refresh();
    // Les noms des extensions viennent de leur liste (en cache le plus souvent).
    void setsStore.getState().load();
  }, [offlineStore, setsStore]);

  const nameOf = useCallback(
    (code: string) => setNames.find((s) => s.code === code)?.name ?? code.toUpperCase(),
    [setNames],
  );

  const tabs = useRef<Partial<Record<SettingsTab, HTMLButtonElement | null>>>({});
  // Un changement d'onglet demandé au clavier, ou par un lien dans un onglet : l'onglet ouvert
  // reçoit le focus (sinon il resterait sur un élément qui vient de disparaître).
  const focusNext = useRef(false);

  const open = useCallback(
    (tab: SettingsTab, options: { replace?: boolean; focus?: boolean } = {}) => {
      focusNext.current = options.focus === true;
      // Les paramètres propres à un onglet (l'extension dépliée) ne suivent pas dans un autre.
      const next = new URLSearchParams();
      if (tab !== DEFAULT_SETTINGS_TAB) next.set(SETTINGS_TAB_PARAM, tab);
      setParams(next, { replace: options.replace === true });
    },
    [setParams],
  );

  // Flèches, Début et Fin : l'onglet voisin (ou le premier, le dernier) s'ouvre et prend le
  // focus. Au clavier, l'historique n'est pas rempli d'une entrée par onglet survolé.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = SETTINGS_TABS.indexOf(active);
    const last = SETTINGS_TABS.length - 1;
    const target =
      event.key === 'ArrowRight'
        ? SETTINGS_TABS[index === last ? 0 : index + 1]
        : event.key === 'ArrowLeft'
          ? SETTINGS_TABS[index === 0 ? last : index - 1]
          : event.key === 'Home'
            ? SETTINGS_TABS[0]
            : event.key === 'End'
              ? SETTINGS_TABS[last]
              : undefined;
    if (target === undefined) return;
    event.preventDefault();
    // Début sur le premier onglet, Fin sur le dernier : rien à ouvrir.
    if (target !== active) open(target, { replace: true, focus: true });
  };

  // La rangée d'onglets, quand elle est plus large que l'écran (téléphone) : elle défile de
  // côté, et un fondu marque chaque bord où il reste des onglets.
  const listRef = useRef<HTMLDivElement>(null);
  const [fades, setFades] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const element = listRef.current;
    if (!element) return;
    const start = element.scrollLeft > 2;
    const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
    setFades((previous) =>
      previous.start === start && previous.end === end ? previous : { start, end },
    );
  }, []);

  // L'onglet ouvert est amené dans la vue : seulement la rangée, de côté, sans défilement
  // vertical de la page.
  useEffect(() => {
    const tab = tabs.current[active];
    if (tab && typeof tab.scrollIntoView === 'function') {
      tab.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    if (focusNext.current) tab?.focus();
    focusNext.current = false;
    measure();
  }, [active, measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return (
    <section className="reglages" aria-labelledby="titre-reglages">
      <p className="reglages__retour">
        <Link to="/">← Extensions</Link>
      </p>
      <h2 id="titre-reglages">Réglages</h2>

      <div
        className={`reglages__onglets${fades.start ? ' reglages__onglets--debut' : ''}${
          fades.end ? ' reglages__onglets--fin' : ''
        }`}
      >
        <div
          ref={listRef}
          className="reglages__liste-onglets"
          role="tablist"
          aria-label="Onglets des réglages"
          onKeyDown={onKeyDown}
          onScroll={measure}
        >
          {SETTINGS_TABS.map((tab) => (
            <button
              key={tab}
              ref={(element) => {
                tabs.current[tab] = element;
              }}
              type="button"
              role="tab"
              id={tabId(tab)}
              className="reglages__onglet"
              aria-selected={tab === active}
              // Seul le panneau de l'onglet ouvert existe dans la page.
              aria-controls={tab === active ? PANEL_ID : undefined}
              tabIndex={tab === active ? 0 : -1}
              onClick={() => {
                if (tab !== active) open(tab);
              }}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
      </div>

      <div
        id={PANEL_ID}
        className="reglages__panneau"
        role="tabpanel"
        aria-labelledby={tabId(active)}
        // Au clavier, Tab passe de l'onglet à son panneau, même quand il ne contient que du texte.
        tabIndex={0}
      >
        {active === 'apparence' && (
          <AppearanceTab
            nameOf={nameOf}
            onOpenTab={(tab) => {
              open(tab, { focus: true });
            }}
          />
        )}
        {active === 'ambiance' && (
          <AmbianceTab
            nameOf={nameOf}
            onOpenTab={(tab) => {
              open(tab, { focus: true });
            }}
          />
        )}
        {active === 'cartes' && <KeywordsTab nameOf={nameOf} />}
        {active === 'hors-ligne' && <OfflineTab nameOf={nameOf} />}
      </div>
    </section>
  );
}
