'use client';

import {
  ArrowSquareOutIcon,
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  PrinterIcon,
  WarningIcon,
  XIcon,
} from '@phosphor-icons/react';
import type { DayChoice, DayCover } from '@registro/domain/src/cover-day';
import { isoWeekday } from '@registro/domain/src/timetable';
import type { RegisterState, ToolDocumentState } from '@registro/tool-kit/react';
import { Segmented, Stepper } from '@registro/ui/blocks';
import { SelectField } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useMemo, useState } from 'react';
import {
  coverOfWork,
  coverText,
  dayOf,
  dayText,
  freeByHour,
  longDate,
  nextSchoolDay,
  signatureCsv,
  todayInItaly,
} from '../day';
import { reasonLabel, toWhom } from '../labels';
import { config, type SubstitutionsWork } from '../tool';
import {
  choose,
  removeAbsence,
  removeClassAway,
  setAbsence,
  setClassAway,
  unchoose,
} from '../work';
import { download } from './files';
import { useRegisterCover } from './register-cover';
import { SchoolPanel, Start } from './setup';
import { DeskSheet, printSheet, SignatureSheet } from './sheets';

type Uncovered = DayCover['uncovered'][number];
type Source = 'file' | 'register';
/** The choice waiting for «Sì» or «No», as in the old dashboard: one at a time. */
type Pending = { choice: DayChoice; text: string };

const SHOWN = 5;
const sameHour = (a: { teachingId: string; slot: number }, b: typeof a) =>
  a.teachingId === b.teachingId && a.slot === b.slot;

/**
 * The dashboard of the day, the gestures of the old one: the day with arrows, the absent as chips,
 * the hours to cover one per row with the candidates best first (click a name, then «Sì»), the
 * hours nobody can take in strong colour, the contested ones marked, and the sheets to print.
 */
export function Dashboard({
  doc,
  register,
}: {
  doc: ToolDocumentState<SubstitutionsWork>;
  register: { state: RegisterState };
}) {
  const work = doc.data;
  const update = doc.update;
  const toast = useToast();
  const today = useMemo(() => todayInItaly(), []);
  const date = work.date || today;
  const connected =
    register.state.status === 'connected' &&
    register.state.connection.scopes.includes('substitutions.read');
  const [source, setSource] = useState<Source>('file');
  const [reloadKey, setReloadKey] = useState(0);
  const fromRegister = connected && source === 'register';
  const remote = useRegisterCover(register.state, date, fromRegister, reloadKey);
  const local = useMemo(() => coverOfWork(work, date), [work, date]);
  const [pending, setPending] = useState<Pending | null>(null);
  const hasSchool = work.school.lessons.length > 0;

  if (!hasSchool && !fromRegister)
    return (
      <>
        <h1 className="tool-title">Supplenze del giorno</h1>
        {connected ? <SourceSwitch source={source} onChange={setSource} /> : null}
        <Start work={work} update={update} />
      </>
    );

  const cover: DayCover | null = fromRegister
    ? remote.status === 'ready'
      ? remote.cover
      : null
    : local;
  const signatures = fromRegister
    ? remote.status === 'ready'
      ? remote.sheetSignatures
      : true
    : work.school.sheetSignatures;
  const campus = work.school.campuses.find((c) => c.id === work.campusId);
  const place = fromRegister ? '' : (campus?.name ?? '');
  const setDate = (next: string) => {
    setPending(null);
    update((w) => ({ ...w, date: next }));
  };
  const step = (by: 1 | -1) => setDate(nextSchoolDay(work.school, date, by));
  const decide = (choice: DayChoice) => {
    update((w) => choose(w, date, choice));
    setPending(null);
  };
  const day = dayOf(work, date);
  const nameOf = (id: string) => work.school.teachers.find((t) => t.id === id)?.name ?? id;
  const classOf = (id: string) => work.school.classes.find((c) => c.id === id)?.name ?? id;
  const noLessons =
    !fromRegister && !work.school.lessons.some((l) => l.weekday === isoWeekday(date));

  return (
    <>
      <div className="day-head">
        <h1 className="tool-title day-title">{longDate(date)}</h1>
        <div className="day-controls no-print">
          <Stepper
            unit="Giorno"
            masculine
            current="Oggi"
            onPrevious={() => step(-1)}
            onNext={() => step(1)}
            onCurrent={() => setDate(today)}
          />
          {!fromRegister && work.school.campuses.length > 0 ? (
            <SelectField
              label="Plesso"
              hideLabel
              value={work.campusId ?? 'all'}
              options={[
                ['all', 'Tutto l’istituto'],
                ...work.school.campuses.map((c) => [c.id, c.name] as const),
              ]}
              onChange={(value) =>
                update((w) => ({ ...w, campusId: value === 'all' ? null : value }))
              }
            />
          ) : null}
          {connected ? <SourceSwitch source={source} onChange={setSource} /> : null}
        </div>
      </div>

      {fromRegister ? (
        <RegisterNote
          status={remote.status}
          message={remote.status === 'error' ? remote.message : ''}
          date={date}
          onReload={() => setReloadKey((k) => k + 1)}
        />
      ) : (
        <AbsencesBar
          work={work}
          date={date}
          day={day}
          nameOf={nameOf}
          classOf={classOf}
          update={update}
        />
      )}

      {noLessons ? (
        <p className="callout">
          L’orario non ha lezioni in questo giorno. Scegli un altro giorno con le frecce.
        </p>
      ) : null}

      {cover ? (
        <>
          <section className="hours" aria-labelledby="hours-title">
            <div className="section-head">
              <h2 id="hours-title">
                Ore da coprire{place ? ` a ${place}` : ''}
                <span className="count">
                  {' '}
                  · {cover.uncovered.length} da coprire,{' '}
                  {cover.covered.length + cover.resolved.length} risolte
                </span>
              </h2>
              <div className="tool-actions no-print">
                <button
                  type="button"
                  className="btn line small"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        dayText(work.school, cover, place || null),
                      );
                      toast.ok('Copiato: incollalo in una chat o in una email.');
                    } catch {
                      toast.error('Il browser non permette di copiare: usa «Stampa».');
                    }
                  }}
                >
                  <CopyIcon size={15} aria-hidden="true" /> Copia
                </button>
                <button type="button" className="btn line small" onClick={() => printSheet('day')}>
                  <PrinterIcon size={15} aria-hidden="true" /> Stampa
                </button>
                <button
                  type="button"
                  className="btn line small"
                  onClick={() => printSheet('signatures')}
                >
                  <PrinterIcon size={15} aria-hidden="true" /> Foglio firme
                </button>
                <button
                  type="button"
                  className="btn line small"
                  onClick={() =>
                    download(
                      `foglio-firme-${date}.csv`,
                      signatureCsv(cover, signatures),
                      'text/csv',
                    )
                  }
                >
                  <DownloadSimpleIcon size={15} aria-hidden="true" /> Esporta il foglio firme
                </button>
                <button type="button" className="btn line small" onClick={() => printSheet('desk')}>
                  <PrinterIcon size={15} aria-hidden="true" /> Foglio per i collaboratori
                </button>
              </div>
            </div>
            {cover.uncovered.length + cover.covered.length + cover.resolved.length === 0 ? (
              <p className="empty-line">
                {fromRegister
                  ? 'Nel registro non ci sono ore da coprire in questo giorno.'
                  : 'Nessuna ora da coprire. Segna un assente qui sopra.'}
              </p>
            ) : (
              <ol className="rows">
                {cover.uncovered.map((h) => (
                  <UncoveredRow
                    key={`${h.teachingId}|${h.slot}`}
                    hour={h}
                    school={work.school}
                    readOnly={fromRegister}
                    date={date}
                    pending={pending && sameHour(pending.choice, h) ? pending : null}
                    onPick={setPending}
                    onConfirm={decide}
                  />
                ))}
                {cover.covered.map((h) => (
                  <li key={`${h.teachingId}|${h.slot}`} className="row covered">
                    <HourCell school={work.school} slot={h.slot} />
                    <span className="class">{h.className}</span>
                    <span className="absent">
                      {h.absentTeacherName}
                      <small>{h.subjectName}</small>
                    </span>
                    <div className="what">
                      <span className="done">
                        <CheckIcon size={15} weight="bold" aria-hidden="true" />{' '}
                        {coverText(h).replace(/^./, (c) => c.toUpperCase())}
                      </span>{' '}
                      {fromRegister ? null : (
                        <button
                          type="button"
                          className="link"
                          onClick={() => update((w) => unchoose(w, date, h))}
                        >
                          Togli
                        </button>
                      )}
                    </div>
                  </li>
                ))}
                {cover.resolved.map((h) => (
                  <li key={`${h.teachingId}|${h.slot}`} className="row covered">
                    <HourCell school={work.school} slot={h.slot} />
                    <span className="class">{h.className}</span>
                    <span className="absent">
                      {h.absentTeacherName}
                      <small>{h.subjectName}</small>
                    </span>
                    <div className="what">
                      <span className="done">
                        <CheckIcon size={15} weight="bold" aria-hidden="true" />{' '}
                        {h.kind === 'late_entry' ? 'Entrata posticipata' : 'Uscita anticipata'}
                      </span>{' '}
                      {fromRegister ? null : (
                        <button
                          type="button"
                          className="link"
                          onClick={() => update((w) => unchoose(w, date, h))}
                        >
                          Togli
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {fromRegister ? null : <FreeByHour work={work} date={date} cover={cover} />}

          <SignatureSheet
            school={work.school}
            cover={cover}
            place={place}
            signatures={signatures}
          />
          <DeskSheet school={work.school} cover={cover} place={place} />
        </>
      ) : null}

      {fromRegister ? null : <SchoolPanel work={work} update={update} />}
    </>
  );
}

function SourceSwitch({ source, onChange }: { source: Source; onChange: (s: Source) => void }) {
  return (
    <Segmented
      label="Dati"
      value={source}
      options={[
        ['file', 'Da file'],
        ['register', 'Dal registro'],
      ]}
      onChange={onChange}
    />
  );
}

function RegisterNote({
  status,
  message,
  date,
  onReload,
}: {
  status: string;
  message: string;
  date: string;
  onReload: () => void;
}) {
  const web = config.register?.webUrl;
  return (
    <div
      className={`callout register-note${status === 'error' ? ' red' : ''} no-print`}
      role="status"
    >
      {status === 'loading' ? <p>Leggo il cruscotto del registro…</p> : null}
      {status === 'error' ? <p>{message}</p> : null}
      {status === 'ready' ? (
        <p>
          Il cruscotto del registro, con i criteri della scuola. La nomina la fa una persona nel
          registro: qui si guarda e si stampa.
        </p>
      ) : null}
      <div className="tool-actions">
        <button type="button" className="btn line small" onClick={onReload}>
          Aggiorna
        </button>
        {web ? (
          <a
            className="btn line small"
            href={`${web}/segreteria/supplenze?data=${date}`}
            target="_blank"
            rel="noreferrer"
          >
            <ArrowSquareOutIcon size={15} aria-hidden="true" /> Nomina nel registro
          </a>
        ) : null}
      </div>
    </div>
  );
}

function slotOptions(school: SubstitutionsWork['school'], date: string) {
  const slots = [
    ...new Set(school.lessons.filter((l) => l.weekday === isoWeekday(date)).map((l) => l.slot)),
  ].sort((a, b) => a - b);
  return slots.length ? slots : [1, 2, 3, 4, 5, 6];
}

const spanText = (a: { fromSlot: number | null; toSlot: number | null }) =>
  a.fromSlot === null || a.toSlot === null
    ? 'tutto il giorno'
    : a.fromSlot === a.toSlot
      ? `${a.fromSlot}ª ora`
      : `${a.fromSlot}ª-${a.toSlot}ª ora`;

/** The absent of the day and the classes away, as chips with «×», and the forms to add them. */
function AbsencesBar({
  work,
  date,
  day,
  nameOf,
  classOf,
  update,
}: {
  work: SubstitutionsWork;
  date: string;
  day: ReturnType<typeof dayOf>;
  nameOf: (id: string) => string;
  classOf: (id: string) => string;
  update: ToolDocumentState<SubstitutionsWork>['update'];
}) {
  const slots = slotOptions(work.school, date);
  const [teacher, setTeacher] = useState<string>('');
  const [away, setAway] = useState<string>('');
  const [from, setFrom] = useState<string>('all');
  const [to, setTo] = useState<string>('all');
  const [awayFrom, setAwayFrom] = useState<string>('all');
  const [awayTo, setAwayTo] = useState<string>('all');
  const span = (f: string, t: string) =>
    f === 'all'
      ? { fromSlot: null, toSlot: null }
      : {
          fromSlot: Number(f),
          toSlot: t === 'all' ? Math.max(...slots) : Math.max(Number(f), Number(t)),
        };
  const slotChoices = [
    ['all', 'Tutto il giorno'] as const,
    ...slots.map((s) => [String(s), `${s}ª ora`] as const),
  ];
  const toChoices = [
    ['all', 'Fino all’ultima'] as const,
    ...slots.map((s) => [String(s), `${s}ª ora`] as const),
  ];
  const absentIds = new Set(day.absences.map((a) => a.teacherId));
  return (
    <section className="absences no-print" aria-label="Assenti e classi fuori">
      <div className="chips-line">
        <h2 className="chips-title">Assenti</h2>
        {day.absences.length === 0 ? <span className="muted">nessuno</span> : null}
        <ul className="chips">
          {day.absences.map((a) => (
            <li key={a.teacherId}>
              <button
                type="button"
                className="chip"
                aria-label={`Togli ${nameOf(a.teacherId)} dagli assenti`}
                onClick={() => update((w) => removeAbsence(w, date, a.teacherId))}
              >
                {nameOf(a.teacherId)} ({spanText(a)}) <XIcon size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form
        className="add-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!teacher) return;
          update((w) => setAbsence(w, date, { teacherId: teacher, ...span(from, to) }));
          setTeacher('');
        }}
      >
        <SelectField
          label="Docente assente"
          value={teacher || null}
          placeholder="Scegli il docente…"
          options={work.school.teachers
            .filter((t) => !absentIds.has(t.id))
            .map((t) => [t.id, t.name] as const)}
          onChange={setTeacher}
        />
        <SelectField label="Assente dalla" value={from} options={slotChoices} onChange={setFrom} />
        {from === 'all' ? null : (
          <SelectField label="Assente fino alla" value={to} options={toChoices} onChange={setTo} />
        )}
        <button type="submit" className="btn accent" disabled={!teacher}>
          Segna assente
        </button>
      </form>

      <div className="chips-line">
        <h2 className="chips-title">Classi fuori</h2>
        {day.classesAway.length === 0 ? <span className="muted">nessuna</span> : null}
        <ul className="chips">
          {day.classesAway.map((a) => (
            <li key={a.classGroupId}>
              <button
                type="button"
                className="chip soft"
                aria-label={`Togli ${classOf(a.classGroupId)} dalle classi fuori`}
                onClick={() => update((w) => removeClassAway(w, date, a.classGroupId))}
              >
                {classOf(a.classGroupId)} ({spanText(a)}) <XIcon size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form
        className="add-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!away) return;
          update((w) => setClassAway(w, date, { classGroupId: away, ...span(awayFrom, awayTo) }));
          setAway('');
        }}
      >
        <SelectField
          label="Classe fuori (uscita, stage, viaggio)"
          value={away || null}
          placeholder="Scegli la classe…"
          options={work.school.classes
            .filter((c) => !day.classesAway.some((a) => a.classGroupId === c.id))
            .map((c) => [c.id, c.name] as const)}
          onChange={setAway}
        />
        <SelectField
          label="Fuori dalla"
          value={awayFrom}
          options={slotChoices}
          onChange={setAwayFrom}
        />
        {awayFrom === 'all' ? null : (
          <SelectField
            label="Fuori fino alla"
            value={awayTo}
            options={toChoices}
            onChange={setAwayTo}
          />
        )}
        <button type="submit" className="btn line" disabled={!away}>
          Segna fuori
        </button>
      </form>
    </section>
  );
}

function UncoveredRow({
  hour,
  school,
  readOnly,
  date,
  pending,
  onPick,
  onConfirm,
}: {
  hour: Uncovered;
  school: SubstitutionsWork['school'];
  readOnly: boolean;
  date: string;
  pending: Pending | null;
  onPick: (p: Pending | null) => void;
  onConfirm: (c: DayChoice) => void;
}) {
  const none = hour.candidates.length === 0 && hour.anticipations.length === 0;
  const at = `della ${hour.slot}ª ora in ${hour.className}`;
  const first = hour.candidates.slice(0, SHOWN);
  const rest = hour.candidates.slice(SHOWN);
  const name = (c: Uncovered['candidates'][number], index: number) => (
    <li key={c.teacherId}>
      <span className="rank">{index + 1}.</span>{' '}
      {readOnly ? (
        <strong>{c.displayName}</strong>
      ) : (
        <button
          type="button"
          className="link pick"
          aria-label={`${c.displayName}: assegna la supplenza ${at}`}
          onClick={() =>
            onPick({
              choice: {
                kind: 'cover',
                teachingId: hour.teachingId,
                slot: hour.slot,
                teacherId: c.teacherId,
              },
              text: `Assegnare ${toWhom(c.displayName)} la supplenza ${at}?`,
            })
          }
        >
          {c.displayName}
        </button>
      )}{' '}
      <small>
        {[c.availableType?.name, ...c.reasons.map(reasonLabel)].filter(Boolean).join(' · ')}
      </small>
    </li>
  );
  return (
    <li
      className={`row${none ? ' nobody' : hour.contested ? ' contested' : ''}`}
      data-testid="uncovered"
    >
      <HourCell school={school} slot={hour.slot} />
      <span className="class">{hour.className}</span>
      <span className="absent">
        {hour.absentTeacherName}
        <small>
          {hour.subjectName}
          {hour.supportPost && !/sostegno/i.test(hour.subjectName) ? ' · sostegno' : ''}
        </small>
      </span>
      <div className="what">
        {pending ? (
          <div className="confirm" aria-live="polite">
            <span>{pending.text}</span>{' '}
            <button
              type="button"
              className="btn accent small"
              onClick={() => onConfirm(pending.choice)}
            >
              Sì
            </button>{' '}
            <button type="button" className="btn line small" onClick={() => onPick(null)}>
              No
            </button>
          </div>
        ) : null}
        {none ? (
          <p className="warn">
            <WarningIcon size={15} aria-hidden="true" /> Nessuno disponibile: la classe va vigilata
            o si decide fuori dall’elenco.
          </p>
        ) : null}
        {hour.contested ? (
          <p className="warn">
            <WarningIcon size={15} aria-hidden="true" /> Ora contesa: in questa ora le classi da
            coprire sono più dei docenti proposti.
          </p>
        ) : null}
        {first.length ? <ol className="candidates">{first.map(name)}</ol> : null}
        {rest.length ? (
          <details>
            <summary>Altri {rest.length} disponibili</summary>
            <ol className="candidates" start={SHOWN + 1}>
              {rest.map((c, i) => name(c, i + SHOWN))}
            </ol>
          </details>
        ) : null}
        {hour.anticipations.length ? (
          <p className="alt">
            <strong>Anticipo (la classe esce un’ora prima):</strong>{' '}
            {hour.anticipations.map((a, i) => (
              <span key={a.teacherId}>
                {i > 0 ? ', ' : ''}
                {readOnly ? (
                  a.displayName
                ) : (
                  <button
                    type="button"
                    className="link"
                    onClick={() =>
                      onPick({
                        choice: {
                          kind: 'anticipation',
                          teachingId: hour.teachingId,
                          slot: hour.slot,
                          teacherId: a.teacherId,
                          movedSlot: a.movedSlot,
                        },
                        text: `Segnare l’anticipo di ${a.displayName}: fa ora la sua ${a.movedSlot}ª ora e la ${hour.className} esce prima?`,
                      })
                    }
                  >
                    {a.displayName}
                  </button>
                )}{' '}
                <small>
                  {a.subjectName}, ha la {a.movedSlot}ª ora
                </small>
              </span>
            ))}
          </p>
        ) : null}
        {!readOnly && (hour.lateEntry || hour.earlyExit) ? (
          <p className="alt">
            {hour.lateEntry ? (
              <button
                type="button"
                className="link"
                onClick={() =>
                  onPick({
                    choice: { kind: 'late_entry', teachingId: hour.teachingId, slot: hour.slot },
                    text: `Segnare l’entrata posticipata della ${hour.className} del ${date.slice(8)}/${date.slice(5, 7)}?`,
                  })
                }
              >
                Entrata posticipata
              </button>
            ) : null}
            {hour.lateEntry ? <small> è la prima ora della classe</small> : null}
            {hour.lateEntry && hour.earlyExit ? ' · ' : null}
            {hour.earlyExit ? (
              <button
                type="button"
                className="link"
                onClick={() =>
                  onPick({
                    choice: { kind: 'early_exit', teachingId: hour.teachingId, slot: hour.slot },
                    text: `Segnare l’uscita anticipata della ${hour.className} del ${date.slice(8)}/${date.slice(5, 7)}?`,
                  })
                }
              >
                Uscita anticipata
              </button>
            ) : null}
            {hour.earlyExit ? <small> è l’ultima ora della classe</small> : null}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** The hour of a row, with its bell time under it when the school gave it. */
function HourCell({ school, slot }: { school: SubstitutionsWork['school']; slot: number }) {
  const bell = school.bells.find((b) => b.slot === slot);
  return (
    <span className="hour">
      {slot}ª ora
      {bell ? (
        <small>
          {bell.start}-{bell.end}
        </small>
      ) : null}
    </span>
  );
}

/** «Chi è disponibile, ora per ora»: the hours at disposal of the day, by hour. */
function FreeByHour({
  work,
  date,
  cover,
}: {
  work: SubstitutionsWork;
  date: string;
  cover: DayCover;
}) {
  const hours = freeByHour(work.school, work, date, cover);
  if (hours.length === 0) return null;
  return (
    <section className="free no-print" aria-labelledby="free-title">
      <h2 id="free-title">Chi è a disposizione, ora per ora</h2>
      {hours.map((h) => (
        <details key={h.slot}>
          <summary>
            <HourCell school={work.school} slot={h.slot} />{' '}
            {h.teachers.length === 0 ? 'nessuno' : `${h.teachers.length} a disposizione`}
          </summary>
          <ul>
            {h.teachers.map((t) => (
              <li key={t.name}>
                {t.name} <small>{t.note}</small>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}
