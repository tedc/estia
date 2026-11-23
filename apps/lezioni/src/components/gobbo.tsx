import type { PausePhase } from '@registro/lesson-deck';
import { Segmented } from '@registro/ui/blocks';
import type { ReactNode } from 'react';
import { type GobboPanel, type GobboView, safeHref } from '../regia/gobbo';
import { Inline, LightMarkdown } from './light-markdown';

const LETTERS = 'ABCDEFGH';

/** What the wall shows of the pause, and what the button does next (D does the same). */
export const PAUSE_ON_WALL: Record<PausePhase, { now: string; next: string }> = {
  off: { now: 'la slide', next: 'Mostra la domanda' },
  question: { now: 'la domanda', next: 'Svela la risposta' },
  answer: { now: 'la domanda con la risposta', next: 'Torna alla slide' },
};

/** An address of the web as a link that opens in another window; anything else stays text. */
function WebLink({ url, children }: { url: string; children: ReactNode }) {
  const href = safeHref(url);
  if (!href) return <span>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (si apre in una nuova finestra)</span>
      <span aria-hidden="true"> ↗</span>
    </a>
  );
}

function Body({ panel, pause, onPause, onView }: PanelProps): ReactNode {
  switch (panel.id) {
    case 'move':
      return <p>{panel.hint}</p>;
    case 'view':
      return (
        <div className="gobbo-view">
          <Segmented
            label="Nel gobbo: testo di studio o parlato"
            value={panel.view}
            options={[
              ['study', 'Testo'],
              ['spoken', 'Parlato'],
            ]}
            onChange={onView}
          />
          <span className="muted">
            tasto <kbd>V</kbd>
          </span>
        </div>
      );
    case 'study':
    case 'direction':
    case 'today':
    case 'pages':
    case 'otherSubjects':
      return <LightMarkdown text={panel.markdown} />;
    case 'card':
      return (
        <dl className="gobbo-card">
          {panel.entries.map((e) => (
            <div key={e.label}>
              <dt>{e.label}</dt>
              <dd>
                <LightMarkdown text={e.text} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case 'dates':
    case 'further':
      return (
        <ul>
          {panel.items.map((item, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the items in order.
            <li key={k}>
              <Inline text={item} />
            </li>
          ))}
        </ul>
      );
    case 'links':
      return (
        <ul>
          {panel.items.map((item, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the items in order.
            <li key={k}>
              {safeHref(item) ? <WebLink url={item}>{item}</WebLink> : <Inline text={item} />}
            </li>
          ))}
        </ul>
      );
    case 'resources':
      return (
        <ul>
          {panel.resources.map((r, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the resources in order.
            <li key={k}>
              <WebLink url={r.url}>{r.title.trim() || r.url}</WebLink>
              {!safeHref(r.url) && <span className="muted"> (indirizzo che non si apre)</span>}
            </li>
          ))}
        </ul>
      );
    case 'pause': {
      const p = panel.pause;
      const shown = PAUSE_ON_WALL[pause];
      return (
        <>
          <p className="gobbo-question">{p.question}</p>
          {p.options.length > 0 && (
            <ol className="gobbo-options">
              {p.options.map((o, k) => {
                const right = k === p.correct;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the options in order (A, B, C).
                  <li key={k} className={right ? 'gobbo-right' : undefined}>
                    <span className="gobbo-letter">{LETTERS[k] ?? k + 1}.</span> {o}
                    {right && (
                      <strong>
                        {' '}
                        <span aria-hidden="true">✓ </span>giusta
                      </strong>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {p.answer.trim() && (
            <p>
              <strong>Risposta:</strong> {p.answer}
            </p>
          )}
          <p className="gobbo-pause-control">
            <span>Sul muro: {shown.now}.</span>{' '}
            <button type="button" className="btn line small" onClick={onPause}>
              {shown.next} (D)
            </button>
          </p>
        </>
      );
    }
    case 'questions':
      return (
        <dl className="gobbo-questions">
          {panel.questions.map((q, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the questions in order.
            <div key={k}>
              <dt>{q.q}</dt>
              <dd>{q.a}</dd>
            </div>
          ))}
        </dl>
      );
  }
}

interface PanelProps {
  panel: GobboPanel;
  pause: PausePhase;
  onPause: () => void;
  onView: (view: GobboView) => void;
}

/**
 * «Gobbo · solo per te» (LEZ-9): the panels of `gobboPanels`, as they come, each with its name as a
 * heading. Text the teacher reads standing: never small.
 */
export function Gobbo({
  panels,
  pause = 'off',
  onPause = () => {},
  onView = () => {},
}: {
  panels: GobboPanel[];
  pause?: PausePhase;
  onPause?: () => void;
  onView?: (view: GobboView) => void;
}) {
  if (panels.length === 0) return <p className="muted">Nessuna nota per questa slide.</p>;
  return (
    <>
      {panels.map((panel) => (
        <section
          key={panel.id}
          className={`gobbo-panel gobbo-${panel.id}`}
          data-panel={panel.id}
          aria-label={panel.id === 'view' ? panel.title : undefined}
        >
          {panel.id !== 'view' && (
            <h3 className="gobbo-title">
              {panel.id === 'move' ? `Mossa: ${panel.title}` : panel.title}
              {panel.id === 'move' && panel.active && (
                <span className="gobbo-active"> · la classe lavora</span>
              )}
            </h3>
          )}
          <Body panel={panel} pause={pause} onPause={onPause} onView={onView} />
        </section>
      ))}
    </>
  );
}
