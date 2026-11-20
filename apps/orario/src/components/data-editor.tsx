'use client';

import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { SCHOOL_PROFILES, type SchoolProfile } from '@registro/domain/src/timetable-solver';
import {
  classLoads,
  nextWorkbookId,
  TIMETABLE_DAY_NAMES,
  TIMETABLE_DAY_SHORT,
  type TimetableWorkbook,
  WORKBOOK_POST_KINDS,
  type WorkbookPost,
  type WorkbookPostKind,
  type WorkbookTeacher,
  workbookProblems,
} from '@registro/domain/src/timetable-workbook';
import { Block, Dialog, Scroll } from '@registro/ui/blocks';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { type ReactNode, useMemo, useState } from 'react';
import type { UpdateWork } from '../lib/timetable-state';

// Labels only: the kinds are the domain's, and a kind added there fails the typecheck here.
const PROFILE_LABELS: Record<SchoolProfile, string> = {
  liceo: 'Liceo',
  tecnico: 'Istituto tecnico',
  professionale: 'Istituto professionale',
  artistico: 'Liceo artistico',
};
const PROFILES = SCHOOL_PROFILES.map((p) => [p, PROFILE_LABELS[p]] as const);

const POST_KIND_LABELS: Record<WorkbookPostKind, string> = {
  curricular: 'Curricolare',
  lab_codocent: 'Compresenza (ITP)',
  religion: 'Religione',
};
const POST_KINDS = WORKBOOK_POST_KINDS.map((k) => [k, POST_KIND_LABELS[k]] as const);

const NONE = '__none__';

/** A whole number from a field, or null when empty or not a number in range. */
function intOrNull(text: string, min: number, max: number): number | null {
  if (text.trim() === '') return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function NumberInput({
  label,
  value,
  min,
  max,
  onChange,
  placeholder,
  hideLabel = true,
}: {
  label: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
  placeholder?: string;
  hideLabel?: boolean;
}) {
  return (
    <label className={hideLabel ? 'cell-field' : 'field'}>
      <span className={hideLabel ? 'sr-only' : undefined}>{label}</span>
      <input
        className="input num-input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(intOrNull(e.currentTarget.value, min, max))}
      />
    </label>
  );
}

function TextInput({
  label,
  value,
  onChange,
  placeholder,
  wide,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  wide?: boolean;
}) {
  return (
    <label className="cell-field">
      <span className="sr-only">{label}</span>
      <input
        className={`input${wide ? ' wide-input' : ''}`}
        value={value}
        maxLength={120}
        placeholder={placeholder}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn ghost small icon" aria-label={label} onClick={onClick}>
      <TrashIcon size={16} aria-hidden="true" />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="btn line small" onClick={onClick}>
      <PlusIcon size={14} aria-hidden="true" /> {children}
    </button>
  );
}

/** Days of the week as checkboxes inside a labelled group. */
function DayChoice({
  legend,
  days,
  value,
  onChange,
}: {
  legend: string;
  days: readonly number[];
  value: readonly number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <fieldset className="day-choice">
      <legend className="sr-only">{legend}</legend>
      {days.map((d) => (
        <Checkbox
          key={d}
          checked={value.includes(d)}
          onChange={(on) =>
            onChange(on ? [...value, d].sort((a, b) => a - b) : value.filter((x) => x !== d))
          }
        >
          <span aria-hidden="true">{TIMETABLE_DAY_SHORT[d]}</span>
          <span className="sr-only">{TIMETABLE_DAY_NAMES[d]}</span>
        </Checkbox>
      ))}
    </fieldset>
  );
}

/** Every piece of data of the work, as tables to fill in or imported from the sheets. */
export function DataEditor({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const problems = useMemo(() => workbookProblems(wb), [wb]);
  const loads = useMemo(() => classLoads(wb), [wb]);
  return (
    <div className="stack">
      <WeekBlock wb={wb} update={update} />
      <CampusesBlock wb={wb} update={update} />
      <ClassesBlock wb={wb} update={update} loads={loads} />
      <SubjectsBlock wb={wb} update={update} />
      <RoomsBlock wb={wb} update={update} />
      <TeachersBlock wb={wb} update={update} />
      <PostsBlock wb={wb} update={update} />
      <ParallelBlock wb={wb} update={update} />
      <Block title="Controllo dei dati" hint={problems.length === 0 ? 'Tutto a posto' : undefined}>
        {problems.length === 0 ? (
          <p className="muted">I dati sono completi: puoi generare l’orario.</p>
        ) : (
          <ul className="problems" aria-label="Da sistemare prima di generare">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </Block>
    </div>
  );
}

function WeekBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const s = wb.settings;
  const set = (change: Partial<TimetableWorkbook['settings']>) =>
    update((w) => ({ ...w, settings: { ...w.settings, ...change } }));
  return (
    <Block title="Settimana e regole" hint="Scelte della scuola: cambiale come servono">
      <div className="form-grid">
        <div>
          <span className="f-label" id="week-days">
            Giorni di scuola
          </span>
          <DayChoice
            legend="Giorni di scuola"
            days={[1, 2, 3, 4, 5, 6]}
            value={s.days}
            onChange={(days) =>
              set({ days, afternoonDays: s.afternoonDays.filter((d) => days.includes(d)) })
            }
          />
        </div>
        <NumberInput
          hideLabel={false}
          label="Ore del mattino"
          value={s.morningSlots}
          min={1}
          max={8}
          onChange={(v) => v !== null && set({ morningSlots: v })}
        />
        <div>
          <span className="f-label">Giorni con il pomeriggio</span>
          <DayChoice
            legend="Giorni con il pomeriggio"
            days={s.days}
            value={s.afternoonDays}
            onChange={(afternoonDays) =>
              set({
                afternoonDays,
                afternoonSlots: afternoonDays.length === 0 ? 0 : Math.max(1, s.afternoonSlots),
              })
            }
          />
        </div>
        <NumberInput
          hideLabel={false}
          label="Ore del pomeriggio"
          value={s.afternoonSlots}
          min={0}
          max={6}
          onChange={(v) => set({ afternoonSlots: v ?? 0 })}
        />
        <SelectField
          label="Tipo di scuola (pesa le preferenze)"
          options={PROFILES}
          value={s.profile}
          onChange={(profile) => set({ profile })}
        />
        <NumberInput
          hideLabel={false}
          label="Ore libere per cambiare plesso"
          value={s.campusTravelSlots}
          min={0}
          max={4}
          placeholder="nessuna regola"
          onChange={(campusTravelSlots) => set({ campusTravelSlots })}
        />
      </div>
      <div className="form-row" style={{ marginTop: 12 }}>
        <Checkbox checked={s.acceptsWishes} onChange={(acceptsWishes) => set({ acceptsWishes })}>
          Tieni conto dei desiderata dei docenti (giorno libero, ingresso, uscita)
        </Checkbox>
      </div>
    </Block>
  );
}

function CampusesBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  return (
    <Block
      title="Plessi"
      hint="Facoltativi: servono se i docenti si spostano fra sedi"
      action={
        <AddButton
          onClick={() =>
            update((w) => ({
              ...w,
              campuses: [...w.campuses, { id: nextWorkbookId('p', w.campuses), name: '' }],
            }))
          }
        >
          Plesso
        </AddButton>
      }
    >
      {wb.campuses.length === 0 ? (
        <p className="muted">Una sola sede: nessun plesso da indicare.</p>
      ) : (
        <ul className="plain rows">
          {wb.campuses.map((c, i) => (
            <li key={c.id}>
              <TextInput
                label={`Nome del plesso ${i + 1}`}
                value={c.name}
                wide
                onChange={(name) =>
                  update((w) => ({
                    ...w,
                    campuses: w.campuses.map((x) => (x.id === c.id ? { ...x, name } : x)),
                  }))
                }
              />
              <RemoveButton
                label={`Togli il plesso ${c.name || i + 1}`}
                onClick={() =>
                  update((w) => ({
                    ...w,
                    campuses: w.campuses.filter((x) => x.id !== c.id),
                    classes: w.classes.map((x) =>
                      x.campusId === c.id ? { ...x, campusId: null } : x,
                    ),
                    rooms: w.rooms.map((x) => (x.campusId === c.id ? { ...x, campusId: null } : x)),
                  }))
                }
              />
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function campusOptions(wb: TimetableWorkbook) {
  return [
    [NONE, 'Nessuno'] as const,
    ...wb.campuses.map((c) => [c.id, c.name || '(senza nome)'] as const),
  ];
}

function ClassesBlock({
  wb,
  update,
  loads,
}: {
  wb: TimetableWorkbook;
  update: UpdateWork;
  loads: ReturnType<typeof classLoads>;
}) {
  const setClass = (id: string, change: Partial<TimetableWorkbook['classes'][number]>) =>
    update((w) => ({
      ...w,
      classes: w.classes.map((x) => (x.id === id ? { ...x, ...change } : x)),
    }));
  return (
    <Block
      title="Classi"
      hint={`${wb.classes.length} classi`}
      action={
        <AddButton
          onClick={() =>
            update((w) => ({
              ...w,
              classes: [
                ...w.classes,
                { id: nextWorkbookId('c', w.classes), name: '', campusId: null, maxPerDay: null },
              ],
            }))
          }
        >
          Classe
        </AddButton>
      }
    >
      <Scroll>
        <table className="table data-table">
          <caption className="sr-only">Classi, plesso e ore settimanali</caption>
          <thead>
            <tr>
              <th scope="col">Classe</th>
              {wb.campuses.length > 0 ? <th scope="col">Plesso</th> : null}
              <th scope="col">Massimo ore al giorno</th>
              <th scope="col">Ore delle cattedre</th>
              <th scope="col">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {wb.classes.map((c) => {
              const load = loads.find((l) => l.classId === c.id);
              const over = load && load.hours > load.capacity;
              return (
                <tr key={c.id}>
                  <th scope="row">
                    <TextInput
                      label="Nome della classe"
                      value={c.name}
                      placeholder="1A"
                      onChange={(name) => setClass(c.id, { name })}
                    />
                  </th>
                  {wb.campuses.length > 0 ? (
                    <td>
                      <SelectField
                        hideLabel
                        label={`Plesso di ${c.name}`}
                        options={campusOptions(wb)}
                        value={c.campusId ?? NONE}
                        onChange={(v) => setClass(c.id, { campusId: v === NONE ? null : v })}
                      />
                    </td>
                  ) : null}
                  <td>
                    <NumberInput
                      label={`Massimo ore al giorno di ${c.name}`}
                      value={c.maxPerDay}
                      min={1}
                      max={12}
                      placeholder="—"
                      onChange={(maxPerDay) => setClass(c.id, { maxPerDay })}
                    />
                  </td>
                  <td className={over ? 'red-text' : undefined}>
                    {load ? `${load.hours} su ${load.capacity}` : '—'}
                    {over ? ' (troppe)' : ''}
                  </td>
                  <td>
                    <RemoveButton
                      label={`Togli la classe ${c.name}`}
                      onClick={() =>
                        update((w) => ({
                          ...w,
                          classes: w.classes.filter((x) => x.id !== c.id),
                          posts: w.posts.filter((p) => p.classId !== c.id),
                        }))
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Scroll>
    </Block>
  );
}

function SubjectsBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  return (
    <Block
      title="Materie"
      hint={`${wb.subjects.length} materie`}
      action={
        <AddButton
          onClick={() =>
            update((w) => ({
              ...w,
              subjects: [...w.subjects, { id: nextWorkbookId('m', w.subjects), name: '' }],
            }))
          }
        >
          Materia
        </AddButton>
      }
    >
      <ul className="plain rows cols-2">
        {wb.subjects.map((m) => (
          <li key={m.id}>
            <TextInput
              label="Nome della materia"
              value={m.name}
              wide
              onChange={(name) =>
                update((w) => ({
                  ...w,
                  subjects: w.subjects.map((x) => (x.id === m.id ? { ...x, name } : x)),
                }))
              }
            />
            <RemoveButton
              label={`Togli la materia ${m.name}`}
              onClick={() =>
                update((w) => ({
                  ...w,
                  subjects: w.subjects.filter((x) => x.id !== m.id),
                  posts: w.posts.filter((p) => p.subjectId !== m.id),
                }))
              }
            />
          </li>
        ))}
      </ul>
    </Block>
  );
}

function RoomsBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const setRoom = (id: string, change: Partial<TimetableWorkbook['rooms'][number]>) =>
    update((w) => ({ ...w, rooms: w.rooms.map((x) => (x.id === id ? { ...x, ...change } : x)) }));
  return (
    <Block
      title="Laboratori, palestre e aule speciali"
      hint="Due lezioni non stanno mai nella stessa aula alla stessa ora"
      action={
        <AddButton
          onClick={() =>
            update((w) => ({
              ...w,
              rooms: [
                ...w.rooms,
                { id: nextWorkbookId('a', w.rooms), name: '', kind: 'laboratorio', campusId: null },
              ],
            }))
          }
        >
          Aula
        </AddButton>
      }
    >
      {wb.rooms.length === 0 ? (
        <p className="muted">Nessuna aula speciale: ogni lezione sta nell’aula della classe.</p>
      ) : (
        <Scroll>
          <table className="table data-table">
            <caption className="sr-only">Aule speciali</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Tipo</th>
                {wb.campuses.length > 0 ? <th scope="col">Plesso</th> : null}
                <th scope="col">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {wb.rooms.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <TextInput
                      label="Nome dell’aula"
                      value={r.name}
                      wide
                      onChange={(name) => setRoom(r.id, { name })}
                    />
                  </th>
                  <td>
                    <TextInput
                      label={`Tipo di ${r.name}`}
                      value={r.kind}
                      placeholder="laboratorio, palestra…"
                      onChange={(kind) => setRoom(r.id, { kind })}
                    />
                  </td>
                  {wb.campuses.length > 0 ? (
                    <td>
                      <SelectField
                        hideLabel
                        label={`Plesso di ${r.name}`}
                        options={campusOptions(wb)}
                        value={r.campusId ?? NONE}
                        onChange={(v) => setRoom(r.id, { campusId: v === NONE ? null : v })}
                      />
                    </td>
                  ) : null}
                  <td>
                    <RemoveButton
                      label={`Togli ${r.name}`}
                      onClick={() =>
                        update((w) => ({
                          ...w,
                          rooms: w.rooms.filter((x) => x.id !== r.id),
                          posts: w.posts.map((p) => ({
                            ...p,
                            roomIds: p.roomIds.filter((id) => id !== r.id),
                          })),
                        }))
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
    </Block>
  );
}

function newTeacher(id: string): WorkbookTeacher {
  return {
    id,
    name: '',
    email: null,
    unavailable: [],
    daysOff: [],
    maxPerDay: null,
    maxGapsPerDay: null,
    freeDayAmong: [],
    startFrom: null,
    endBy: null,
  };
}

function TeachersBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const [hoursOf, setHoursOf] = useState<string | null>(null);
  const setTeacher = (id: string, change: Partial<WorkbookTeacher>) =>
    update((w) => ({
      ...w,
      teachers: w.teachers.map((x) => (x.id === id ? { ...x, ...change } : x)),
    }));
  const hoursOfTeacher = (id: string) =>
    wb.posts.filter((p) => p.teacherId === id).reduce((s, p) => s + p.weeklyHours, 0);
  const editing = wb.teachers.find((t) => t.id === hoursOf);
  return (
    <Block
      title="Docenti, vincoli e desiderata"
      hint="Giorni liberi e ore assenti sono vincoli rigidi; i desiderata sono preferenze"
      action={
        <AddButton
          onClick={() =>
            update((w) => ({
              ...w,
              teachers: [...w.teachers, newTeacher(nextWorkbookId('d', w.teachers))],
            }))
          }
        >
          Docente
        </AddButton>
      }
    >
      <Scroll>
        <table className="table data-table">
          <caption className="sr-only">Docenti con vincoli e desiderata</caption>
          <thead>
            <tr>
              <th scope="col">Docente</th>
              <th scope="col">Email (per il registro)</th>
              <th scope="col">Ore</th>
              <th scope="col">Giorni in cui non c’è</th>
              <th scope="col">Max ore al giorno</th>
              <th scope="col">Max ore buche al giorno</th>
              <th scope="col">Giorno libero fra</th>
              <th scope="col">Entra dalla</th>
              <th scope="col">Esce entro la</th>
              <th scope="col">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {wb.teachers.map((t) => (
              <tr key={t.id}>
                <th scope="row">
                  <TextInput
                    label="Nome del docente"
                    value={t.name}
                    placeholder="Cognome Nome"
                    onChange={(name) => setTeacher(t.id, { name })}
                  />
                </th>
                <td>
                  <TextInput
                    label={`Email di ${t.name}`}
                    value={t.email ?? ''}
                    onChange={(email) => setTeacher(t.id, { email: email.trim() || null })}
                  />
                </td>
                <td className="num">{hoursOfTeacher(t.id)}</td>
                <td>
                  <DayChoice
                    legend={`Giorni in cui ${t.name} non c’è`}
                    days={wb.settings.days}
                    value={t.daysOff}
                    onChange={(daysOff) => setTeacher(t.id, { daysOff })}
                  />
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => setHoursOf(t.id)}
                  >
                    Ore assenti{t.unavailable.length ? ` (${t.unavailable.length})` : ''}
                  </button>
                </td>
                <td>
                  <NumberInput
                    label={`Massimo ore al giorno di ${t.name}`}
                    value={t.maxPerDay}
                    min={1}
                    max={12}
                    placeholder="—"
                    onChange={(maxPerDay) => setTeacher(t.id, { maxPerDay })}
                  />
                </td>
                <td>
                  <NumberInput
                    label={`Massimo ore buche al giorno di ${t.name}`}
                    value={t.maxGapsPerDay}
                    min={0}
                    max={6}
                    placeholder="—"
                    onChange={(maxGapsPerDay) => setTeacher(t.id, { maxGapsPerDay })}
                  />
                </td>
                <td>
                  <DayChoice
                    legend={`Giorno libero desiderato da ${t.name}`}
                    days={wb.settings.days}
                    value={t.freeDayAmong}
                    onChange={(freeDayAmong) => setTeacher(t.id, { freeDayAmong })}
                  />
                </td>
                <td>
                  <NumberInput
                    label={`${t.name} entra dalla ora`}
                    value={t.startFrom}
                    min={1}
                    max={12}
                    placeholder="—"
                    onChange={(startFrom) => setTeacher(t.id, { startFrom })}
                  />
                </td>
                <td>
                  <NumberInput
                    label={`${t.name} esce entro la ora`}
                    value={t.endBy}
                    min={1}
                    max={12}
                    placeholder="—"
                    onChange={(endBy) => setTeacher(t.id, { endBy })}
                  />
                </td>
                <td>
                  <RemoveButton
                    label={`Togli ${t.name}`}
                    onClick={() =>
                      update((w) => ({
                        ...w,
                        teachers: w.teachers.filter((x) => x.id !== t.id),
                        posts: w.posts.filter((p) => p.teacherId !== t.id),
                      }))
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {editing ? (
        <UnavailableDialog
          wb={wb}
          teacher={editing}
          onChange={(unavailable) => setTeacher(editing.id, { unavailable })}
          onClose={() => setHoursOf(null)}
        />
      ) : null}
    </Block>
  );
}

function UnavailableDialog({
  wb,
  teacher,
  onChange,
  onClose,
}: {
  wb: TimetableWorkbook;
  teacher: WorkbookTeacher;
  onChange: (unavailable: WorkbookTeacher['unavailable']) => void;
  onClose: () => void;
}) {
  const s = wb.settings;
  const slots = s.morningSlots + (s.afternoonDays.length ? s.afternoonSlots : 0);
  const has = (day: number, slot: number) =>
    teacher.unavailable.some((u) => u.day === day && u.slot === slot);
  return (
    <Dialog title={`Ore in cui ${teacher.name || 'il docente'} non c’è`} onClose={onClose} wide>
      <p className="muted">
        Per esempio le ore in un’altra scuola: il generatore non mette mai lezioni qui.
      </p>
      <Scroll>
        <table className="table grid-pick">
          <caption className="sr-only">Ore assenti per giorno e ora</caption>
          <thead>
            <tr>
              <th scope="col">Ora</th>
              {s.days.map((d) => (
                <th key={d} scope="col">
                  {TIMETABLE_DAY_NAMES[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: slots }, (_, i) => i + 1).map((slot) => (
              <tr key={slot}>
                <th scope="row">{slot}ª</th>
                {s.days.map((day) => {
                  const inDay =
                    slot <= s.morningSlots + (s.afternoonDays.includes(day) ? s.afternoonSlots : 0);
                  return (
                    <td key={day}>
                      {inDay ? (
                        <Checkbox
                          checked={has(day, slot)}
                          onChange={(on) =>
                            onChange(
                              on
                                ? [...teacher.unavailable, { day, slot }]
                                : teacher.unavailable.filter(
                                    (u) => !(u.day === day && u.slot === slot),
                                  ),
                            )
                          }
                        >
                          <span className="sr-only">
                            {TIMETABLE_DAY_NAMES[day]}, {slot}ª ora
                          </span>
                        </Checkbox>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <div className="form-row" style={{ marginTop: 12 }}>
        <button type="button" className="btn accent" onClick={onClose}>
          Fatto
        </button>
      </div>
    </Dialog>
  );
}

function PostsBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const [roomsOf, setRoomsOf] = useState<string | null>(null);
  const setPost = (id: string, change: Partial<WorkbookPost>) =>
    update((w) => ({ ...w, posts: w.posts.map((x) => (x.id === id ? { ...x, ...change } : x)) }));
  const classes = wb.classes.map((c) => [c.id, c.name || '(senza nome)'] as const);
  const subjects = wb.subjects.map((c) => [c.id, c.name || '(senza nome)'] as const);
  const teachers = wb.teachers.map((c) => [c.id, c.name || '(senza nome)'] as const);
  const editing = wb.posts.find((p) => p.id === roomsOf);
  const canAdd = classes.length > 0 && subjects.length > 0 && teachers.length > 0;
  return (
    <Block
      title="Cattedre e ore"
      hint={`${wb.posts.length} cattedre, ${wb.posts.reduce((s, p) => s + p.weeklyHours, 0)} ore`}
      action={
        canAdd ? (
          <AddButton
            onClick={() =>
              update((w) => ({
                ...w,
                posts: [
                  ...w.posts,
                  {
                    id: nextWorkbookId('k', w.posts),
                    kind: 'curricular',
                    classId: w.classes[0]?.id ?? '',
                    subjectId: w.subjects[0]?.id ?? '',
                    teacherId: w.teachers[0]?.id ?? '',
                    group: null,
                    weeklyHours: 1,
                    blockSize: null,
                    maxPerDay: null,
                    roomIds: [],
                  },
                ],
              }))
            }
          >
            Cattedra
          </AddButton>
        ) : undefined
      }
    >
      {!canAdd ? (
        <p className="muted">
          Prima classi, materie e docenti; oppure importa il foglio delle cattedre (scheda «File»).
        </p>
      ) : (
        <Scroll>
          <table className="table data-table">
            <caption className="sr-only">Cattedre con ore, blocchi e aule</caption>
            <thead>
              <tr>
                <th scope="col">Classe</th>
                <th scope="col">Materia</th>
                <th scope="col">Docente</th>
                <th scope="col">Tipo</th>
                <th scope="col">Ore a settimana</th>
                <th scope="col">Ore di fila</th>
                <th scope="col">Max al giorno</th>
                <th scope="col">Gruppo</th>
                <th scope="col">Aule</th>
                <th scope="col">
                  <span className="sr-only">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {wb.posts.map((p, i) => {
                const label = `cattedra ${i + 1}`;
                return (
                  <tr key={p.id}>
                    <td>
                      <SelectField
                        hideLabel
                        label={`Classe della ${label}`}
                        options={classes}
                        value={p.classId}
                        onChange={(classId) => setPost(p.id, { classId })}
                      />
                    </td>
                    <td>
                      <SelectField
                        hideLabel
                        label={`Materia della ${label}`}
                        options={subjects}
                        value={p.subjectId}
                        onChange={(subjectId) => setPost(p.id, { subjectId })}
                      />
                    </td>
                    <td>
                      <SelectField
                        hideLabel
                        label={`Docente della ${label}`}
                        options={teachers}
                        value={p.teacherId}
                        onChange={(teacherId) => setPost(p.id, { teacherId })}
                      />
                    </td>
                    <td>
                      <SelectField
                        hideLabel
                        label={`Tipo della ${label}`}
                        options={POST_KINDS}
                        value={p.kind}
                        onChange={(kind) => setPost(p.id, { kind })}
                      />
                    </td>
                    <td>
                      <NumberInput
                        label={`Ore a settimana della ${label}`}
                        value={p.weeklyHours}
                        min={1}
                        max={40}
                        onChange={(v) => v !== null && setPost(p.id, { weeklyHours: v })}
                      />
                    </td>
                    <td>
                      <NumberInput
                        label={`Ore di fila della ${label}`}
                        value={p.blockSize}
                        min={1}
                        max={3}
                        placeholder="1"
                        onChange={(blockSize) => setPost(p.id, { blockSize })}
                      />
                    </td>
                    <td>
                      <NumberInput
                        label={`Massimo al giorno della ${label}`}
                        value={p.maxPerDay}
                        min={1}
                        max={8}
                        placeholder="—"
                        onChange={(maxPerDay) => setPost(p.id, { maxPerDay })}
                      />
                    </td>
                    <td>
                      <TextInput
                        label={`Gruppo della ${label}`}
                        value={p.group ?? ''}
                        placeholder="—"
                        onChange={(g) => setPost(p.id, { group: g.trim() ? g : null })}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => setRoomsOf(p.id)}
                        disabled={wb.rooms.length === 0}
                      >
                        {p.roomIds.length
                          ? p.roomIds
                              .map((r) => wb.rooms.find((x) => x.id === r)?.name ?? '?')
                              .join(', ')
                          : 'Aula della classe'}
                      </button>
                    </td>
                    <td>
                      <RemoveButton
                        label={`Togli la ${label}`}
                        onClick={() =>
                          update((w) => ({
                            ...w,
                            posts: w.posts.filter((x) => x.id !== p.id),
                            parallelSets: w.parallelSets.map((s) => ({
                              ...s,
                              postIds: s.postIds.filter((id) => id !== p.id),
                            })),
                          }))
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
      )}
      {editing ? (
        <Dialog title="Aule che la cattedra può usare" onClose={() => setRoomsOf(null)}>
          <p className="muted">
            Una per ora; il generatore sceglie quella libera. Nessuna: l’aula della classe.
          </p>
          <fieldset className="stack-tight">
            <legend className="sr-only">Aule</legend>
            {wb.rooms.map((r) => (
              <Checkbox
                key={r.id}
                checked={editing.roomIds.includes(r.id)}
                onChange={(on) =>
                  setPost(editing.id, {
                    roomIds: on
                      ? [...editing.roomIds, r.id]
                      : editing.roomIds.filter((x) => x !== r.id),
                  })
                }
              >
                {r.name} ({r.kind})
              </Checkbox>
            ))}
          </fieldset>
          <div className="form-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn accent" onClick={() => setRoomsOf(null)}>
              Fatto
            </button>
          </div>
        </Dialog>
      ) : null}
    </Block>
  );
}

function ParallelBlock({ wb, update }: { wb: TimetableWorkbook; update: UpdateWork }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = wb.parallelSets.find((s) => s.id === editingId);
  const postLabel = (p: WorkbookPost) =>
    `${wb.classes.find((c) => c.id === p.classId)?.name ?? '?'}, ${wb.subjects.find((s) => s.id === p.subjectId)?.name ?? '?'} (${wb.teachers.find((t) => t.id === p.teacherId)?.name ?? '?'})`;
  return (
    <Block
      title="Lezioni contemporanee"
      hint="Religione e attività alternativa, lingue a classi aperte: alla stessa ora"
      action={
        <AddButton
          onClick={() => {
            const id = nextWorkbookId('s', wb.parallelSets);
            update((w) => ({
              ...w,
              parallelSets: [...w.parallelSets, { id, name: '', postIds: [] }],
            }));
            setEditingId(id);
          }}
        >
          Insieme
        </AddButton>
      }
    >
      {wb.parallelSets.length === 0 ? (
        <p className="muted">
          Nessuna. Le cattedre con lo stesso gruppo e la stessa materia stanno già insieme.
        </p>
      ) : (
        <ul className="plain rows">
          {wb.parallelSets.map((s) => (
            <li key={s.id}>
              <span>
                <strong>{s.name || 'Senza nome'}</strong>{' '}
                <span className="muted">
                  {s.postIds
                    .map((id) => wb.posts.find((p) => p.id === id))
                    .filter((p): p is WorkbookPost => Boolean(p))
                    .map(postLabel)
                    .join('; ')}
                </span>
              </span>
              <button type="button" className="btn ghost small" onClick={() => setEditingId(s.id)}>
                Modifica
              </button>
              <RemoveButton
                label={`Togli l’insieme ${s.name}`}
                onClick={() =>
                  update((w) => ({
                    ...w,
                    parallelSets: w.parallelSets.filter((x) => x.id !== s.id),
                  }))
                }
              />
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <Dialog title="Lezioni alla stessa ora" onClose={() => setEditingId(null)} wide>
          <label className="field">
            Nome dell’insieme
            <input
              className="input"
              value={editing.name}
              maxLength={120}
              onChange={(e) => {
                const name = e.currentTarget.value;
                update((w) => ({
                  ...w,
                  parallelSets: w.parallelSets.map((x) =>
                    x.id === editing.id ? { ...x, name } : x,
                  ),
                }));
              }}
            />
          </label>
          <fieldset className="stack-tight scroll-list">
            <legend className="f-label">Cattedre (almeno due, con le stesse ore)</legend>
            {wb.posts.map((p) => (
              <Checkbox
                key={p.id}
                checked={editing.postIds.includes(p.id)}
                onChange={(on) =>
                  update((w) => ({
                    ...w,
                    parallelSets: w.parallelSets.map((x) =>
                      x.id === editing.id
                        ? {
                            ...x,
                            postIds: on
                              ? [...x.postIds, p.id]
                              : x.postIds.filter((id) => id !== p.id),
                          }
                        : x,
                    ),
                  }))
                }
              >
                {postLabel(p)}, {p.weeklyHours} ore
              </Checkbox>
            ))}
          </fieldset>
          <div className="form-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn accent" onClick={() => setEditingId(null)}>
              Fatto
            </button>
          </div>
        </Dialog>
      ) : null}
    </Block>
  );
}
