import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type SubmitEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router';
import { displayName, frontImages, type Card } from '../../domain/cards/card';
import {
  cardCopyright,
  isUniversesBeyondSet,
  mergeCopyrights,
} from '../../domain/game/card-backdrop';
import { artistsOf, keywordCards } from '../../domain/sets/banner';
import {
  addKeyword,
  effectiveKeywords,
  keywordKey,
  NO_KEYWORD_EDITS,
  removedKeywords,
  removeKeyword,
  restoreKeyword,
  setKeywords,
} from '../../domain/sets/set-keywords';
import { cardPath } from '../app/paths';
import { useCardsStore, useServices, useSetsStore } from '../app/services';
import { useWideScreen } from '../app/use-wide-screen';
import { MAX_KEYWORD_LENGTH, storeKeywordEdits, useKeywordEdits } from '../banner/keyword-edits';

/** Paramètre de l'adresse qui garde l'extension dépliée (`?onglet=cartes&extension=spm`). */
export const KEYWORD_SET_PARAM = 'extension';
/** Valeur du paramètre quand tout est replié (sans paramètre, la première est dépliée). */
const NONE = 'aucune';

/** Nombre de petites cartes sur la rangée, avant la tuile « + N ». */
const ROW_WIDE = 6;
const ROW_NARROW = 5;

const wordCount = (count: number) => `${String(count)} mot${count > 1 ? 's' : ''}`;

/** Les mots trouvés automatiquement, par code d'extension. */
type AutoKeywords = Readonly<Record<string, readonly string[]>>;

const NO_SETS: readonly { code: string; name: string }[] = [];

/**
 * Les mots trouvés automatiquement de chaque extension de la liste, pour le « N mots » de son
 * en-tête. Ses cartes sont lues sur l'appareil, une extension après l'autre, sans jamais rien
 * télécharger (ouvrir cet onglet ne renouvelle le cache d'aucune extension), et seuls les mots
 * sont gardés : les cartes ne restent pas en mémoire.
 */
function useDeviceKeywords(sets: readonly { code: string; name: string }[]): AutoKeywords {
  const { readDeviceCards, setStyles, cardsStore } = useServices();
  const [words, setWords] = useState<AutoKeywords>({});
  useEffect(() => {
    // L'onglet quitté, ou la liste changée : la lecture en cours s'arrête là.
    const visit = new AbortController();
    void (async () => {
      for (const { code, name } of sets) {
        // Déjà en mémoire (ouverte dans la galerie, ou dépliée ici) : son en-tête la compte là.
        if (cardsStore.getState().bySet[code]?.status === 'ready') continue;
        const cards = await readDeviceCards(code).catch(() => null);
        if (visit.signal.aborted) return;
        const auto = setKeywords(setStyles[code], name, cards ?? undefined, code);
        setWords((known) => ({ ...known, [code]: auto }));
      }
    })();
    return () => {
      visit.abort();
    };
  }, [sets, readDeviceCards, setStyles, cardsStore]);
  return words;
}

/**
 * Les mots de l'extension dépliée : trouvés, ajoutés, retirés, effectifs, et ses cartes. Elle
 * seule est chargée pour de bon (`cardsStore`, cache d'abord), comme quand on l'ouvre.
 */
function useKeywordSet(code: string, name: string) {
  const { setStyles, cardsStore } = useServices();
  const entry = useCardsStore((s) => s.bySet[code]);
  useEffect(() => {
    void cardsStore.getState().load(code);
  }, [cardsStore, code]);
  const cards = entry?.status === 'ready' ? entry.cards : undefined;
  const sheet = setStyles[code];
  const edits = useKeywordEdits()[code] ?? NO_KEYWORD_EDITS;
  return useMemo(() => {
    const auto = setKeywords(sheet, name, cards, code);
    const removed = removedKeywords(auto, edits);
    const gone = new Set(removed);
    const effective = effectiveKeywords(auto, edits);
    return {
      status: entry?.status ?? 'loading',
      cards,
      auto,
      edits,
      /** Les mots trouvés automatiquement encore en service. */
      kept: auto.filter((word) => !gone.has(word)),
      /** Les mots ajoutés qui comptent (un mot ajouté puis trouvé ne compte qu'une fois). */
      added: effective.slice(auto.length - removed.length),
      removed,
      effective,
    };
  }, [sheet, name, cards, code, edits, entry?.status]);
}

/** Le symbole d'une extension (fourni par Scryfall, affiché tel quel) sur une pastille claire. */
function SetSymbol({ icon }: { icon: string | undefined }) {
  return (
    <span className="mots__symbole" aria-hidden="true">
      {icon && <img src={icon} alt="" width={14} height={14} loading="lazy" />}
    </span>
  );
}

/**
 * Onglet « Cartes représentatives » : pour chaque extension dont les cartes sont sur l'appareil,
 * les mots qui aident l'appli à choisir ses illustrations (bandeau « Marquantes », sachets d'un
 * scellé), qu'on peut retirer, remettre ou compléter, et les cartes que ces mots trouvent.
 * Ordinateur : la liste à gauche, le détail à droite ; téléphone : un accordéon.
 */
export function KeywordsTab({ nameOf }: { nameOf: (code: string) => string }) {
  const { listDeviceSets } = useServices();
  const [codes, setCodes] = useState<readonly string[] | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void listDeviceSets()
      .catch((): string[] => [])
      .then((list) => {
        if (current) setCodes(list);
      });
    return () => {
      current = false;
    };
  }, [listDeviceSets]);

  // La liste est rangée par nom : on attend les noms (ou l'échec de leur chargement), pour
  // qu'elle ne se réordonne pas sous les yeux, ni ne déplie une autre extension en chemin.
  const namesKnown = useSetsStore(
    (s) => s.sets.length > 0 || s.status === 'ready' || s.status === 'error',
  );

  const sets = useMemo(
    () =>
      (codes ?? [])
        .map((code) => ({ code, name: nameOf(code) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    [codes, nameOf],
  );

  // Le « N mots » des en-têtes, d'après les cartes déjà sur l'appareil (aucun téléchargement).
  const deviceKeywords = useDeviceKeywords(namesKnown ? sets : NO_SETS);

  const wide = useWideScreen();
  const [params, setParams] = useSearchParams();
  const wanted = params.get(KEYWORD_SET_PARAM);
  // Sans paramètre, la première extension est dépliée. Sur ordinateur, le détail en montre
  // toujours une ; sur téléphone, on peut tout replier.
  const first = sets[0]?.code;
  const open =
    sets.find((s) => s.code === wanted)?.code ?? (wanted === null || wide ? first : undefined);
  const baseId = useId();
  const headerId = (code: string) => `${baseId}-tete-${code}`;
  const panelId = (code: string) => `${baseId}-mots-${code}`;

  // Téléphone : déplier une extension replie celle d'avant, parfois au-dessus d'elle. Son
  // en-tête est alors ramené dans la vue (sans effet quand le navigateur l'y a déjà gardé).
  const reveal = useRef<string | null>(null);
  useEffect(() => {
    if (reveal.current === null || reveal.current !== open) return;
    reveal.current = null;
    const header = document.getElementById(`${baseId}-tete-${open}`);
    if (header && typeof header.scrollIntoView === 'function') {
      header.scrollIntoView({ block: 'nearest' });
    }
  }, [open, baseId]);

  const toggle = (code: string) => {
    reveal.current = wide || code === open ? null : code;
    const next = new URLSearchParams(params);
    next.set(KEYWORD_SET_PARAM, code === open && !wide ? NONE : code);
    // L'extension dépliée reste dans l'adresse (au retour d'une fiche de carte, on la retrouve),
    // sans ajouter une entrée d'historique à chaque toucher, ni faire remonter la page.
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const openSet = sets.find((s) => s.code === open);

  const intro = (
    <p className="reglages__note mots__intro">
      Ces mots aident l’appli à choisir des illustrations qui évoquent chaque extension, pour les
      sachets de boosters et les bandeaux. Pour une carte précise, étoile-la plutôt dans la galerie
      : tes favorites passent avant tout.
    </p>
  );

  if (codes === undefined || !namesKnown) {
    return (
      <>
        {intro}
        <p role="status">Chargement…</p>
      </>
    );
  }
  if (sets.length === 0) {
    return (
      <>
        {intro}
        <p className="reglages__vide">Ouvre une extension pour voir ses mots.</p>
      </>
    );
  }

  if (wide) {
    return (
      <div className="mots mots--large">
        <div className="mots__liste">
          {intro}
          {sets.map((set) => (
            <KeywordSetHeader
              key={set.code}
              code={set.code}
              name={set.name}
              auto={deviceKeywords[set.code]}
              id={headerId(set.code)}
              controls={panelId(set.code)}
              open={set.code === open}
              onToggle={toggle}
            />
          ))}
        </div>
        {openSet && (
          <KeywordSetPanel
            key={openSet.code}
            code={openSet.code}
            name={openSet.name}
            id={panelId(openSet.code)}
            row={ROW_WIDE}
            titled
          />
        )}
      </div>
    );
  }

  return (
    <div className="mots">
      {intro}
      {sets.map((set) => (
        <div
          key={set.code}
          className={`mots__item${set.code === open ? ' mots__item--ouvert' : ''}`}
        >
          <KeywordSetHeader
            code={set.code}
            name={set.name}
            auto={deviceKeywords[set.code]}
            id={headerId(set.code)}
            controls={panelId(set.code)}
            open={set.code === open}
            onToggle={toggle}
            heading
          />
          {set.code === open && (
            <KeywordSetPanel
              code={set.code}
              name={set.name}
              id={panelId(set.code)}
              row={ROW_NARROW}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * L'en-tête d'une extension : son symbole, son nom, le nombre de ses mots, un chevron. Il ne
 * charge rien : il compte les mots des cartes en mémoire quand l'extension y est déjà (dépliée,
 * ou ouverte plus tôt), sinon ceux qu'on lui donne, lus sur l'appareil.
 */
function KeywordSetHeader({
  code,
  name,
  auto,
  id,
  controls,
  open,
  onToggle,
  heading = false,
}: {
  code: string;
  name: string;
  /** Les mots trouvés dans ses cartes de l'appareil ; absents tant qu'elles ne sont pas lues. */
  auto: readonly string[] | undefined;
  id: string;
  controls: string;
  open: boolean;
  onToggle: (code: string) => void;
  /** Dans l'accordéon, l'en-tête est un titre : les intertitres du détail se rangent dessous. */
  heading?: boolean;
}) {
  const icon = useSetsStore((s) => s.sets.find((set) => set.code === code)?.iconSvgUri);
  const { setStyles } = useServices();
  const entry = useCardsStore((s) => s.bySet[code]);
  const loaded = entry?.status === 'ready' ? entry.cards : undefined;
  const sheet = setStyles[code];
  const edits = useKeywordEdits()[code] ?? NO_KEYWORD_EDITS;
  const count = useMemo(() => {
    const found = loaded ? setKeywords(sheet, name, loaded, code) : auto;
    return found ? effectiveKeywords(found, edits).length : undefined;
  }, [loaded, sheet, name, code, auto, edits]);
  const button = (
    <button
      type="button"
      id={id}
      className="mots__tete"
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      onClick={() => {
        onToggle(code);
      }}
    >
      <SetSymbol icon={icon} />
      <strong className="mots__nom">{name}</strong>
      {/* Le compte arrive dès que les cartes de l'appareil sont lues. */}
      {count !== undefined && <small className="mots__compte">{wordCount(count)}</small>}
      <svg
        className="mots__chevron"
        aria-hidden="true"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
  return heading ? <h3 className="mots__entete">{button}</h3> : button;
}

/** Ce que répond le champ d'ajout, lu aussi par les lecteurs d'écran. */
type Feedback = { tone: 'ok' | 'refus'; text: string } | null;

/** Le détail d'une extension : ses mots, le champ d'ajout et les cartes trouvées. */
function KeywordSetPanel({
  code,
  name,
  id,
  row,
  titled = false,
}: {
  code: string;
  name: string;
  id: string;
  /** Nombre de petites cartes sur la rangée. */
  row: number;
  /** Sur ordinateur, le détail rappelle le nom de l'extension (la liste est à côté). */
  titled?: boolean;
}) {
  const icon = useSetsStore((s) => s.sets.find((set) => set.code === code)?.iconSvgUri);
  const { status, cards, auto, edits, kept, added, removed, effective } = useKeywordSet(code, name);
  const [draft, setDraft] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const statusId = useId();

  // Retirer ou remettre un mot fait disparaître le bouton qu'on vient d'activer : le focus passe
  // au bouton qui défait le geste (« Remettre », ou la croix du mot remis), ou à la croix du mot
  // voisin pour un mot ajouté (rien ne le remet). Faute d'un tel bouton, il va au bouton « + »,
  // et au champ seulement quand le geste vient du clavier : sur un téléphone, le focus d'un
  // champ fait surgir le clavier virtuel, qui masquerait la moitié de l'écran à chaque retrait.
  const zone = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<{ gesture: string | undefined; keyboard: boolean } | null>(null);
  useEffect(() => {
    const wanted = focusAfter.current;
    if (wanted === null) return;
    focusAfter.current = null;
    const buttons = zone.current?.querySelectorAll<HTMLElement>('[data-geste]') ?? [];
    const fallback = wanted.keyboard ? field.current : plus.current;
    ([...buttons].find((button) => button.dataset.geste === wanted.gesture) ?? fallback)?.focus();
  });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const word = draft.trim();
    const result = addKeyword(auto, edits, word);
    if (result.outcome === 'empty' || result.outcome === 'duplicate') {
      setFeedback({
        tone: 'refus',
        text:
          result.outcome === 'empty'
            ? 'Écris d’abord un mot : un nom, un lieu…'
            : `« ${word} » est déjà dans la liste.`,
      });
      // Refusé : on reprend la saisie là où elle en est.
      field.current?.focus();
      return;
    }
    storeKeywordEdits(code, result.edits);
    setDraft('');
    setFeedback({
      tone: 'ok',
      text: result.outcome === 'restored' ? `« ${word} » est remis.` : `« ${word} » est ajouté.`,
    });
  };
  // Un bouton activé au clavier (Entrée, Espace) donne un clic sans compte de pression.
  const fromKeyboard = (event: MouseEvent) => event.detail === 0;
  const remove = (word: string, event: MouseEvent) => {
    // Un mot trouvé passe dans « Retirés » ; un mot ajouté disparaît : on passe à son voisin.
    const index = added.indexOf(word);
    const neighbour = index === -1 ? undefined : (added[index + 1] ?? added[index - 1]);
    focusAfter.current = {
      gesture:
        index === -1
          ? `remettre:${keywordKey(word)}`
          : neighbour === undefined
            ? undefined
            : `retirer:${keywordKey(neighbour)}`,
      keyboard: fromKeyboard(event),
    };
    storeKeywordEdits(code, removeKeyword(auto, edits, word));
    setFeedback({ tone: 'ok', text: `« ${word} » est retiré.` });
  };
  const restore = (word: string, event: MouseEvent) => {
    focusAfter.current = { gesture: `retirer:${keywordKey(word)}`, keyboard: fromKeyboard(event) };
    storeKeywordEdits(code, restoreKeyword(edits, word));
    setFeedback({ tone: 'ok', text: `« ${word} » est remis.` });
  };

  return (
    <section ref={zone} id={id} className="mots__detail" aria-label={`Mots de ${name}`}>
      {titled && (
        <div className="mots__titre">
          <SetSymbol icon={icon} />
          <h3 className="mots__nom">{name}</h3>
          <small className="mots__compte">{wordCount(effective.length)}</small>
        </div>
      )}

      <div className="mots__groupe">
        <h4 className="mots__surtitre">Trouvés automatiquement</h4>
        {kept.length > 0 ? (
          <ul className="mots__puces">
            {kept.map((word) => (
              <li key={word} className="mots__puce">
                <span className="mots__mot">{word}</span>
                <button
                  type="button"
                  className="mots__croix"
                  data-geste={`retirer:${keywordKey(word)}`}
                  aria-label={`Retirer « ${word} »`}
                  onClick={(event) => {
                    remove(word, event);
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mots__aide">
            {status === 'loading'
              ? 'Chargement des cartes…'
              : 'Aucun mot trouvé automatiquement n’est en service.'}
          </p>
        )}
        <p className="mots__aide">
          Le nom de l’extension et les personnages qui reviennent dans plusieurs cartes.
        </p>
      </div>

      {added.length > 0 && (
        <div className="mots__groupe">
          <h4 className="mots__surtitre">Ajoutés par toi</h4>
          <ul className="mots__puces">
            {added.map((word) => (
              <li key={word} className="mots__puce mots__puce--ajoutee">
                <span className="mots__mot">{word}</span>
                <button
                  type="button"
                  className="mots__croix"
                  data-geste={`retirer:${keywordKey(word)}`}
                  aria-label={`Retirer « ${word} »`}
                  onClick={(event) => {
                    remove(word, event);
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {removed.length > 0 && (
        <div className="mots__groupe">
          <h4 className="mots__surtitre">Retirés</h4>
          <ul className="mots__puces">
            {removed.map((word) => (
              <li key={word} className="mots__puce mots__puce--retiree">
                <s className="mots__mot">{word}</s>
                <button
                  type="button"
                  className="mots__remettre"
                  data-geste={`remettre:${keywordKey(word)}`}
                  aria-label={`Remettre « ${word} »`}
                  onClick={(event) => {
                    restore(word, event);
                  }}
                >
                  Remettre
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mots__saisie">
        <form className="mots__ajout" onSubmit={submit}>
          <input
            ref={field}
            type="text"
            className="mots__champ"
            aria-label={`Ajouter un mot pour ${name}`}
            aria-describedby={statusId}
            aria-invalid={feedback?.tone === 'refus' ? true : undefined}
            placeholder="Ajouter un mot : un nom, un lieu…"
            maxLength={MAX_KEYWORD_LENGTH}
            enterKeyHint="done"
            autoComplete="off"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setFeedback(null);
            }}
          />
          <button
            ref={plus}
            type="submit"
            className="button-primary mots__plus"
            aria-label="Ajouter ce mot"
          >
            +
          </button>
        </form>
        {/* Toujours dans la page, même vide : un lecteur d'écran annonce ce qui s'y écrit. */}
        <p
          id={statusId}
          role="status"
          className={`mots__retour${feedback?.tone === 'refus' ? ' mots__retour--refus' : ''}`}
        >
          {feedback?.text}
        </p>
      </div>

      <FoundCards
        code={code}
        name={name}
        status={status}
        cards={cards}
        keywords={effective}
        row={row}
      />
    </section>
  );
}

/**
 * « Cartes trouvées » : les cartes dont le nom porte un des mots, en petites cartes entières
 * (jamais recadrées) sur une rangée, une tuile « + N » qui déplie toute la liste, et une ligne
 * de crédit commune (artistes et copyrights).
 */
function FoundCards({
  code,
  name,
  status,
  cards,
  keywords,
  row,
}: {
  code: string;
  name: string;
  status: 'loading' | 'ready' | 'error';
  cards: readonly Card[] | undefined;
  keywords: readonly string[];
  row: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const [artistsShown, setArtistsShown] = useState(false);
  const listId = useId();
  const found = useMemo(
    () => (cards ? keywordCards(cards, code, keywords) : []),
    [cards, code, keywords],
  );
  const credit = useMemo(() => {
    if (!cards || found.length === 0) return undefined;
    const set = { code, name };
    const universesBeyond = isUniversesBeyondSet(cards, set);
    return {
      artists: artistsOf(found),
      copyright: mergeCopyrights(found.map((c) => cardCopyright(c, set, universesBeyond))),
    };
  }, [cards, found, code, name]);

  // Une seule carte de plus que la rangée : elle prend la place de la tuile « + 1 ».
  const foldable = found.length > row + 1;
  const shown = foldable && !expanded ? found.slice(0, row) : found;
  const hidden = found.length - shown.length;
  const others = credit ? credit.artists.length - 1 : 0;

  return (
    <div className="mots__groupe">
      <h4 className="mots__surtitre">Cartes trouvées{cards ? ` · ${String(found.length)}` : ''}</h4>
      {status === 'loading' && <p className="mots__aide">Chargement des cartes…</p>}
      {status === 'error' && (
        <p className="mots__aide">
          Les cartes de cette extension ne sont pas disponibles pour le moment.
        </p>
      )}
      {cards && found.length === 0 && (
        <p className="mots__aide">Aucune carte ne porte un de ces mots dans son nom.</p>
      )}
      {found.length > 0 && (
        <ul id={listId} className="mots__cartes" aria-label={`Cartes trouvées pour ${name}`}>
          {shown.map((card) => (
            <li key={card.id}>
              <Link
                to={cardPath(card, code)}
                className="mots__carte"
                aria-label={displayName(card)}
                title={displayName(card)}
              >
                {/* La carte entière (format small), jamais recadrée. */}
                <img
                  src={frontImages(card)?.small}
                  alt=""
                  width={146}
                  height={204}
                  loading="lazy"
                />
              </Link>
            </li>
          ))}
          {foldable && (
            <li>
              <button
                type="button"
                className="mots__plus-de-cartes"
                aria-expanded={expanded}
                aria-controls={listId}
                aria-label={
                  expanded
                    ? 'Montrer moins de cartes'
                    : `Voir les ${String(hidden)} autres cartes trouvées`
                }
                onClick={() => {
                  setExpanded((v) => !v);
                }}
              >
                {expanded ? 'Moins' : `+ ${String(hidden)}`}
              </button>
            </li>
          )}
        </ul>
      )}
      {credit && (
        <p className="mots__credit">
          {credit.artists.length > 0 && (
            <>
              Illustrations : {credit.artists[0]}
              {others > 0 && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="mots__artistes"
                    aria-expanded={artistsShown}
                    onClick={() => {
                      setArtistsShown((v) => !v);
                    }}
                  >
                    {artistsShown
                      ? 'Masquer les artistes'
                      : `+ ${String(others)} artiste${others > 1 ? 's' : ''}`}
                  </button>
                </>
              )}
              {' · '}
            </>
          )}
          {credit.copyright}
          {artistsShown && (
            <span className="mots__liste-artistes">
              Illustrations : {credit.artists.join(', ')}
            </span>
          )}
        </p>
      )}
      <p className="mots__aide">
        Ce sont elles qui ornent les sachets et sortent plus souvent dans « Marquantes ». Tes
        favorites passent toujours avant.
      </p>
    </div>
  );
}
