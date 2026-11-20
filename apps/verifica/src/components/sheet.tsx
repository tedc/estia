'use client';

import { PencilSimpleIcon } from '@phosphor-icons/react';
import {
  type GradeScale,
  type GradingGrid,
  gradeTable,
  letterOf,
  type PaperHeader,
  type PaperVersion,
  parseFill,
  type SheetFont,
  type VersionExercise,
  versionName,
} from '@registro/test-paper';
import type { CSSProperties, ReactNode } from 'react';
import { Formula, RichText } from './rich-text';

const FONTS: Record<SheetFont, string> = {
  arial: 'Arial, Helvetica, sans-serif',
  verdana: 'Verdana, Geneva, sans-serif',
  tahoma: 'Tahoma, Verdana, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};

export const FONT_LABELS: Record<SheetFont, string> = {
  arial: 'Arial (consigliato)',
  verdana: 'Verdana, più larga',
  tahoma: 'Tahoma',
  serif: 'Con grazie (Georgia)',
};

function italianDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

const pointsText = (p: number) => `${String(p).replace('.', ',')} ${p === 1 ? 'punto' : 'punti'}`;

/** A field of the header: an input on the screen, its text on paper (WYSIWYG, sharp in print). */
function HeaderField({
  label,
  value,
  shown,
  placeholder,
  editable,
  type = 'text',
  className,
  onChange,
}: {
  label: string;
  value: string;
  shown?: string;
  placeholder: string;
  editable: boolean;
  type?: 'text' | 'date';
  className: string;
  onChange?: (value: string) => void;
}) {
  if (!editable) return value ? <span className={className}>{shown ?? value}</span> : null;
  return (
    <>
      <input
        className={`sh-input ${className} no-print`}
        aria-label={label}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={200}
        onChange={(e) => onChange?.(e.currentTarget.value)}
      />
      {value ? <span className={`${className} print-only`}>{shown ?? value}</span> : null}
    </>
  );
}

function Header({
  header,
  editable,
  onChange,
}: {
  header: PaperHeader;
  editable: boolean;
  onChange?: (header: PaperHeader) => void;
}) {
  const set = (k: keyof PaperHeader) => (v: string) => onChange?.({ ...header, [k]: v });
  return (
    <header className="sh-head">
      <div className="sh-school">
        <HeaderField
          label="Scuola"
          className="sh-school-name"
          value={header.school}
          placeholder="Scuola"
          editable={editable}
          onChange={set('school')}
        />
      </div>
      <HeaderField
        label="Titolo della verifica"
        className="sh-title"
        value={header.title}
        placeholder="Titolo della verifica"
        editable={editable}
        onChange={set('title')}
      />
      <div className="sh-info">
        <HeaderField
          label="Materia"
          className="sh-subject"
          value={header.subject}
          placeholder="Materia"
          editable={editable}
          onChange={set('subject')}
        />
        <HeaderField
          label="Classe"
          className="sh-class"
          value={header.className}
          placeholder="Classe"
          editable={editable}
          onChange={set('className')}
        />
        <HeaderField
          label="Data della verifica"
          className="sh-date"
          type="date"
          value={header.date}
          shown={italianDate(header.date)}
          placeholder="Data"
          editable={editable}
          onChange={set('date')}
        />
      </div>
      {header.studentLines ? (
        <div className="sh-student">
          <span className="sh-line-field">
            Nome e cognome <span className="sh-write sh-write-long" />
          </span>
          {header.className ? null : (
            <span className="sh-line-field">
              Classe <span className="sh-write" />
            </span>
          )}
          {header.date ? null : (
            <span className="sh-line-field">
              Data <span className="sh-write" />
            </span>
          )}
        </div>
      ) : null}
      {editable ? (
        <textarea
          className="sh-input sh-notes no-print"
          aria-label="Note sotto l’intestazione"
          placeholder="Note: tempo, che cosa si può usare…"
          rows={1}
          value={header.notes}
          maxLength={2000}
          onChange={(e) => set('notes')(e.currentTarget.value)}
        />
      ) : null}
      {header.notes ? (
        <p className={`sh-notes-text${editable ? ' print-only' : ''}`}>{header.notes}</p>
      ) : null}
    </header>
  );
}

function WriteSpace({ lines, space }: { lines: number; space: 'lines' | 'grid' | 'blank' }) {
  if (lines <= 0) return null;
  return (
    <div className={`sh-space sh-space-${space}`} style={{ '--lines': lines } as CSSProperties} />
  );
}

function Body({ v, showKey }: { v: VersionExercise; showKey: boolean }): ReactNode {
  const e = v.exercise;
  switch (e.kind) {
    case 'choice': {
      const choice = v.choice;
      if (!choice) return null;
      if (e.lettersOnly)
        return (
          <p className="sh-letters">
            {choice.options.map((_, i) => (
              <span
                key={letterOf(i)}
                className={`sh-letter${showKey && choice.correct.includes(i) ? ' key' : ''}`}
              >
                {letterOf(i)}
              </span>
            ))}
          </p>
        );
      return (
        <ol className="sh-options">
          {choice.options.map((o, i) => (
            <li key={`${o.source}`}>
              <span className={`sh-letter${showKey && choice.correct.includes(i) ? ' key' : ''}`}>
                {letterOf(i)}
              </span>
              <span>
                <RichText text={o.text} />
              </span>
            </li>
          ))}
        </ol>
      );
    }
    case 'true_false':
      return (
        <ol className="sh-statements">
          {v.statementOrder.map((id, i) => {
            const s = e.statements.find((x) => x.id === id);
            if (!s) return null;
            return (
              <li key={id}>
                <span className="sh-small-letter">{String.fromCharCode(97 + i)}.</span>
                <span className="sh-statement">
                  <RichText text={s.text} />
                </span>
                <span className={`sh-letter${showKey && s.answer ? ' key' : ''}`}>V</span>
                <span className={`sh-letter${showKey && !s.answer ? ' key' : ''}`}>F</span>
              </li>
            );
          })}
        </ol>
      );
    case 'fill':
      return (
        <>
          {v.wordBank.length > 0 ? (
            <p className="sh-bank">
              {v.wordBank.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </p>
          ) : null}
          <p className="sh-fill">
            {parseFill(e.text).map((s) =>
              s.kind === 'text' ? (
                <RichText key={`t-${s.value}`} text={s.value} />
              ) : (
                <span
                  key={`b-${s.index}`}
                  className={`sh-blank${showKey ? ' key' : ''}`}
                  style={{ minWidth: `${Math.max(6, (s.answers[0]?.length ?? 6) * 0.7)}em` }}
                >
                  {showKey ? s.answers.join(' / ') : null}
                </span>
              ),
            )}
          </p>
        </>
      );
    case 'match':
      return (
        <div className="sh-match">
          <ol>
            {e.pairs.map((p, i) => (
              <li key={p.id}>
                <span className="sh-small-letter">{i + 1}.</span>
                <span className="sh-match-text">
                  <RichText text={p.left} />
                </span>
                <span className={`sh-box${showKey ? ' key' : ''}`}>
                  {showKey ? letterOf(v.rightOrder.indexOf(p.id)) : null}
                </span>
              </li>
            ))}
          </ol>
          <ol>
            {v.rightOrder.map((id, i) => {
              const p = e.pairs.find((x) => x.id === id);
              return (
                <li key={id}>
                  <span className="sh-letter">{letterOf(i)}</span>
                  <span className="sh-match-text">
                    <RichText text={p?.right ?? ''} />
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      );
    case 'order':
      return (
        <ol className="sh-order">
          {v.shownOrder.map((id) => {
            const position = e.items.findIndex((x) => x.id === id);
            const item = e.items[position];
            return (
              <li key={id}>
                <span className={`sh-box${showKey ? ' key' : ''}`}>
                  {showKey ? position + 1 : null}
                </span>
                <RichText text={item?.text ?? ''} />
              </li>
            );
          })}
        </ol>
      );
    case 'open':
      return showKey ? (
        <p className="sh-expected key">{e.expected || 'Risposta libera.'}</p>
      ) : (
        <WriteSpace lines={e.lines} space={e.space} />
      );
    case 'formula':
      return (
        <>
          {e.expression ? (
            <div className="sh-formula">
              <Formula source={e.expression} display />
            </div>
          ) : null}
          {showKey ? (
            <div className="sh-formula key">
              {e.solution ? <Formula source={e.solution} display /> : 'Svolgimento libero.'}
            </div>
          ) : (
            <WriteSpace lines={e.lines} space={e.space} />
          )}
        </>
      );
  }
}

export function Sheet({
  version,
  showKey,
  editable,
  selectedId,
  onSelect,
  onHeaderChange,
  grid,
  scale,
}: {
  version: PaperVersion;
  showKey: boolean;
  editable: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onHeaderChange?: (header: PaperHeader) => void;
  grid: GradingGrid;
  scale: GradeScale;
}) {
  const { layout } = version;
  const style = {
    '--sh-font': FONTS[layout.font],
    '--sh-size': `${layout.sizePt}pt`,
    '--sh-line': layout.lineSpacing,
    '--sh-letter': layout.wideSpacing ? '0.04em' : '0',
    '--sh-word': layout.wideSpacing ? '0.16em' : '0',
  } as CSSProperties;
  const empty = version.sections.every((s) => s.exercises.length === 0);
  return (
    <article
      className="sheet"
      style={style}
      aria-label={`Foglio della verifica, ${versionName(version)}${showKey ? ', con le soluzioni' : ''}`}
    >
      <Header header={version.header} editable={editable} onChange={onHeaderChange} />
      {showKey || version.row === 'B' ? (
        <p className="sh-version">
          {versionName(version)}
          {showKey ? ' · soluzioni per il docente' : ''}
        </p>
      ) : null}
      {empty ? (
        <p className="sh-empty no-print">Il foglio è vuoto: aggiungi un esercizio dal pannello.</p>
      ) : null}
      {version.sections.map((s) => (
        <section key={s.id} className="sh-section">
          {s.title ? (
            <h2 className="sh-section-title">
              <RichText text={s.title} />
            </h2>
          ) : null}
          {s.instructions ? (
            <p className="sh-section-text">
              <RichText text={s.instructions} />
            </p>
          ) : null}
          {s.exercises.map((v) => {
            const selected = selectedId === v.exercise.id;
            return (
              // biome-ignore lint/a11y: a click on the sheet selects, as in the old composer; the keyboard has the button «Modifica» of each exercise.
              <div
                key={v.exercise.id}
                onClick={
                  editable && onSelect && !selected
                    ? (event) => {
                        // A click on a field of the sheet edits the field, not the exercise.
                        if ((event.target as HTMLElement).closest('button, input, textarea'))
                          return;
                        onSelect(v.exercise.id);
                      }
                    : undefined
                }
                className={`sh-exercise${selected ? ' selected' : ''}${editable ? ' editable' : ''}`}
                data-exercise={v.exercise.id}
              >
                <div className="sh-ex-head">
                  <span className="sh-number">{v.number}.</span>
                  <span className="sh-prompt">
                    <RichText
                      text={v.exercise.prompt || (v.exercise.kind === 'fill' ? 'Completa.' : '')}
                    />
                  </span>
                  {layout.showPoints ? (
                    <span className="sh-points">({pointsText(v.exercise.points)})</span>
                  ) : null}
                  {editable && onSelect ? (
                    <button
                      type="button"
                      className="btn small line sh-edit no-print"
                      aria-pressed={selected}
                      onClick={() => onSelect(v.exercise.id)}
                    >
                      <PencilSimpleIcon size={14} aria-hidden="true" />
                      <span className="sr-only">Modifica l’esercizio </span>
                      {v.number}
                    </button>
                  ) : null}
                </div>
                {v.hint ? <p className="sh-hint">Aiuto: {v.hint}</p> : null}
                <div className="sh-body">
                  <Body v={v} showKey={showKey} />
                </div>
              </div>
            );
          })}
        </section>
      ))}
      {showKey ? <KeyTable maxPoints={version.maxPoints} grid={grid} scale={scale} /> : null}
    </article>
  );
}

function KeyTable({
  maxPoints,
  grid,
  scale,
}: {
  maxPoints: number;
  grid: GradingGrid;
  scale: GradeScale;
}) {
  const rows = gradeTable(maxPoints, grid, scale);
  if (rows.length === 0) return null;
  const n = (x: number) => String(x).replace('.', ',');
  return (
    <section className="sh-section sh-key-table">
      <h2 className="sh-section-title">Dai punti al voto (totale {n(maxPoints)})</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Punti</th>
            <th scope="col">Voto</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.from}>
              <td>{r.from === r.to ? n(r.from) : `${n(r.from)} – ${n(r.to)}`}</td>
              <td>{r.written}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
