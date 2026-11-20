'use client';

import { LockSimpleIcon, PrinterIcon } from '@phosphor-icons/react';
import {
  type DraftHour,
  describeSwapRefusal,
  describeViolation,
  swapHours,
} from '@registro/domain/src/timetable-drafts';
import {
  type GridView,
  hoursOfPlacements,
  TIMETABLE_DAY_NAMES,
  type TimetableGrid,
  type TimetableWorkbook,
  timetableGrid,
} from '@registro/domain/src/timetable-workbook';
import { Block, Empty, Scroll, Segmented } from '@registro/ui/blocks';
import { SelectField } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TimetableState, UpdateWork } from '../lib/timetable-state';

type Kind = GridView['kind'];
type Mode = 'swap' | 'lock';

const KIND_LABELS: Record<Kind, string> = { class: 'Classi', teacher: 'Docenti', room: 'Aule' };
const KIND_ONE: Record<Kind, string> = { class: 'Classe', teacher: 'Docente', room: 'Aula' };

/** The ones of a kind, by name: classes, teachers, rooms. */
export function viewsOf(wb: TimetableWorkbook, kind: Kind): { id: string; name: string }[] {
  return kind === 'class' ? wb.classes : kind === 'teacher' ? wb.teachers : wb.rooms;
}

/**
 * The timetable as a week, one class, teacher or room at a time. In a class two hours exchange
 * their lessons (with the register's check: a change that breaks a hard rule is refused, with
 * why), and an hour can be locked, so it stays when the timetable is generated again.
 */
export function TimetableView({
  wb,
  update,
  state,
}: {
  wb: TimetableWorkbook;
  update: UpdateWork;
  state: TimetableState;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('class');
  const [id, setId] = useState<string>(wb.classes[0]?.id ?? '');
  const [mode, setMode] = useState<Mode>('swap');
  const [picked, setPicked] = useState<{ day: number; slot: number } | null>(null);
  const [printing, setPrinting] = useState<Kind | null>(null);
  const list = viewsOf(wb, kind);
  const current = list.find((x) => x.id === id) ? id : (list[0]?.id ?? '');

  useEffect(() => {
    if (!printing) return;
    document.body.classList.add('print-all');
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      document.body.classList.remove('print-all');
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  if (!wb.timetable)
    return (
      <Empty title="Non c’è ancora un orario.">
        Completa i dati e premi «Genera»: l’orario compare qui, per classe, docente e aula.
      </Empty>
    );
  const tt = wb.timetable;
  const locked = tt.locked;
  const isLocked = (day: number, slot: number) =>
    kind === 'class' &&
    locked.some((h) => h.classId === current && h.day === day && h.slot === slot);

  function onCell(day: number, slot: number) {
    if (kind !== 'class' || !tt) return;
    if (mode === 'lock') {
      const here: DraftHour = { classId: current, day, slot };
      const on = isLocked(day, slot);
      update((w) =>
        w.timetable
          ? {
              ...w,
              timetable: {
                ...w.timetable,
                locked: on
                  ? w.timetable.locked.filter(
                      (h) => !(h.classId === current && h.day === day && h.slot === slot),
                    )
                  : [...w.timetable.locked, here],
              },
            }
          : w,
      );
      return;
    }
    if (!picked) {
      setPicked({ day, slot });
      return;
    }
    if (picked.day === day && picked.slot === slot) {
      setPicked(null);
      return;
    }
    const outcome = swapHours(
      state.prepared.input,
      state.placements,
      locked,
      { classId: current, ...picked },
      { day, slot },
    );
    setPicked(null);
    if (!outcome.ok) {
      toast.error(new Error(describeSwapRefusal(outcome, state.names)));
      return;
    }
    const hours = hoursOfPlacements(outcome.result.placements, state.prepared.lessonPosts);
    update((w) => (w.timetable ? { ...w, timetable: { ...w.timetable, hours, edited: true } } : w));
    toast.ok('Ore scambiate.');
  }

  const grid = current
    ? timetableGrid(wb, state.prepared, state.placements, { kind, id: current })
    : null;
  const name = list.find((x) => x.id === current)?.name ?? '';
  const violations = state.evaluation?.violations ?? [];
  return (
    <div className="stack">
      {state.stale ? (
        <div className="callout amber" role="status">
          I dati sono cambiati dopo la generazione: alcune ore non corrispondono più alle cattedre.
          Genera di nuovo (le ore bloccate restano).
        </div>
      ) : null}
      <Block
        title="Orario"
        hint={
          tt.edited
            ? 'Modificato a mano'
            : `Generato il ${new Date(tt.generatedAt).toLocaleString('it-IT')}`
        }
        action={
          <button
            type="button"
            className="btn line small no-print"
            onClick={() => setPrinting(kind)}
          >
            <PrinterIcon size={14} aria-hidden="true" /> Stampa per ogni{' '}
            {KIND_ONE[kind].toLowerCase()}
          </button>
        }
      >
        <div className="view-bar no-print">
          <Segmented
            label="Vedi l’orario per"
            value={kind}
            options={[
              ['class', 'Classe'],
              ['teacher', 'Docente'],
              ['room', 'Aula'],
            ]}
            onChange={(k) => {
              setKind(k);
              setPicked(null);
              setId(viewsOf(wb, k)[0]?.id ?? '');
            }}
          />
          {list.length > 0 ? (
            <SelectField
              label={kind === 'class' ? 'Classe' : kind === 'teacher' ? 'Docente' : 'Aula'}
              options={list.map((x) => [x.id, x.name || '(senza nome)'] as const)}
              value={current}
              onChange={(v) => {
                setId(v);
                setPicked(null);
              }}
            />
          ) : null}
          {kind === 'class' ? (
            <Segmented
              label="Che cosa fa un clic su un’ora"
              value={mode}
              options={[
                ['swap', 'Scambia due ore'],
                ['lock', 'Blocca un’ora'],
              ]}
              onChange={(m) => {
                setMode(m);
                setPicked(null);
              }}
            />
          ) : null}
        </div>
        {kind === 'class' ? (
          <p className="muted no-print" aria-live="polite">
            {mode === 'lock'
              ? 'Scegli le ore da bloccare: restano dove sono quando generi di nuovo.'
              : picked
                ? `Scelta: ${TIMETABLE_DAY_NAMES[picked.day]}, ${picked.slot}ª ora. Ora scegli l’ora con cui scambiarla.`
                : 'Scegli un’ora, poi quella con cui scambiarla: il registro controlla che non rompa una regola.'}
          </p>
        ) : null}
        {grid ? (
          <WeekGrid
            title={name}
            grid={grid}
            interactive={kind === 'class'}
            picked={picked}
            isLocked={isLocked}
            onCell={onCell}
          />
        ) : (
          <Empty
            title={`Niente da mostrare: aggiungi ${KIND_LABELS[kind].toLowerCase()} nei dati.`}
          />
        )}
      </Block>
      {violations.length > 0 ? (
        <Block title="Regole rigide non rispettate">
          <ul className="problems">
            {violations.map((v) => (
              <li key={JSON.stringify(v)}>{describeViolation(v, state.names)}</li>
            ))}
          </ul>
        </Block>
      ) : null}
      {printing ? <PrintAll wb={wb} state={state} kind={printing} /> : null}
    </div>
  );
}

/** One week as a table: days in columns, hours in rows (as the register's timetable). */
export function WeekGrid({
  title,
  grid,
  interactive = false,
  picked = null,
  isLocked = () => false,
  onCell,
}: {
  title: string;
  grid: TimetableGrid;
  interactive?: boolean;
  picked?: { day: number; slot: number } | null;
  isLocked?: (day: number, slot: number) => boolean;
  onCell?: (day: number, slot: number) => void;
}) {
  return (
    <Scroll>
      <table className="table week-grid">
        <caption>
          {title} <span className="muted">({grid.hours} ore a settimana)</span>
        </caption>
        <thead>
          <tr>
            <th scope="col">Ora</th>
            {grid.days.map((d) => (
              <th key={d} scope="col">
                {TIMETABLE_DAY_NAMES[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: grid.slots }, (_, i) => i + 1).map((slot) => (
            <tr key={slot}>
              <th scope="row">{slot}ª</th>
              {grid.days.map((day) => {
                const entries = grid.cells[`${day}|${slot}`] ?? [];
                const locked = isLocked(day, slot);
                const chosen = picked?.day === day && picked.slot === slot;
                const body = (
                  <>
                    {entries.map((e) => (
                      <span key={e.lessonId} className="lesson">
                        <strong>{e.title}</strong>
                        <small>{e.detail}</small>
                        {e.roomName ? <small className="room">{e.roomName}</small> : null}
                      </span>
                    ))}
                    {entries.length > 1 ? <small className="red-text">sovrapposte</small> : null}
                    {locked ? (
                      <small className="lock">
                        <LockSimpleIcon size={12} aria-hidden="true" /> bloccata
                      </small>
                    ) : null}
                  </>
                );
                return (
                  <td key={day} className={entries.length === 0 ? 'free' : undefined}>
                    {interactive && entries.length > 0 ? (
                      <button
                        type="button"
                        className={`cell-button${chosen ? ' chosen' : ''}${locked ? ' locked' : ''}`}
                        aria-pressed={chosen || locked}
                        onClick={() => onCell?.(day, slot)}
                      >
                        <span className="sr-only">
                          {TIMETABLE_DAY_NAMES[day]}, {slot}ª ora:{' '}
                        </span>
                        {body}
                      </button>
                    ) : (
                      body
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Scroll>
  );
}

/** Every class, teacher or room on a page of its own, for paper (hybrid flows). */
function PrintAll({
  wb,
  state,
  kind,
}: {
  wb: TimetableWorkbook;
  state: TimetableState;
  kind: Kind;
}) {
  return createPortal(
    <div className="print-pages" aria-hidden="true">
      {viewsOf(wb, kind).map((x) => (
        <section key={x.id} className="print-page">
          <p className="print-head">
            {wb.title || 'Orario'} · {KIND_ONE[kind]} {x.name}
          </p>
          <WeekGrid
            title={x.name}
            grid={timetableGrid(wb, state.prepared, state.placements, { kind, id: x.id })}
          />
        </section>
      ))}
    </div>,
    document.body,
  );
}
