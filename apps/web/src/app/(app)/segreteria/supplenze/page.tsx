'use client';

import {
  ArrowLineLeftIcon,
  ArrowLineRightIcon,
  CheckCircleIcon,
  ClockCounterClockwiseIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import {
  ClassTimetableSchema,
  type CoverDashboard,
  CoverDashboardSchema,
  NamedSchema,
  SubstitutionSchema,
  SubstitutionSheetSchema,
} from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Stepper } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  COVER_REASON_LABELS,
  capitalize,
  clockOf,
  longDate,
  ordinal,
  stepSchoolDay,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import { AvailabilityBlock } from './availability-block';
import { CoverOptionsBlock } from './cover-options-block';
import { CoverSettingsBlock } from './cover-settings-block';
import { CoverSheetBlock } from './cover-sheet-block';
import { SheetScanBlock } from './sheet-scan-block';
import { SignatureSettingsBlock } from './signature-settings-block';
import {
  type ClassChangeRow,
  changeText,
  type SheetRow,
  sheetText,
  sheetTitle,
  signatureSheets,
  signatureText,
  substituteText,
} from './signature-sheet';
import { SignatureStatus } from './signature-status';

type Uncovered = CoverDashboard['uncovered'][number];
type Candidate = Uncovered['candidates'][number];
type Anticipation = Uncovered['anticipations'][number];
/** What the presidenza is about to confirm, besides a plain substitution (SUB-6). */
type Moving =
  | { hour: Uncovered; kind: 'anticipation'; anticipation: Anticipation }
  | { hour: Uncovered; kind: 'late_entry' | 'early_exit' };

const CHANGE_LABELS = {
  late_entry: 'Entrata posticipata',
  early_exit: 'Uscita anticipata',
} as const;

/** Candidates shown as buttons; the others are in a list next to them. */
const SHOWN = 4;

/** Why this teacher, in ranking order (packages/domain/src/cover.ts). */
function reasonText(c: Candidate): string {
  return c.reasons
    .map((r) =>
      r === 'owes_hours'
        ? `deve ${c.owedMinutes} min`
        : r === 'available' && c.availableType
          ? `a disposizione (${c.availableType.name})`
          : (COVER_REASON_LABELS[r] ?? r),
    )
    .join(' · ');
}

/**
 * Supplenze: the presidenza covers the hours of an absent teacher. Choose the day and the absent
 * teacher, then a substitute for each of their hours; the substitute finds it in their cockpit.
 * On the dashboard a click on a name and a confirmation give the hour; a given hour stays, with
 * its substitute, and can be taken back with a reason. The office (`register.admin`) sees only
 * the day's substitutions, marks «firmato sul foglio» and attaches the signed sheet (SUB-7).
 */
export default function SubstitutionsPage() {
  const { call, can, directory, personName, subjectName, className, school } = useSession();
  // The cover dashboard and giving the hours are the presidenza's; the office only marks the sheet.
  const boss = can.presidenza;
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [absent, setAbsent] = useState('');
  // One plesso at a time, for the referent of that plesso (SUB-4); empty = the whole school.
  const [campus, setCampus] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<{ hour: Uncovered; candidate: Candidate } | null>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [takingBack, setTakingBack] = useState<string | null>(null);
  // «Firmato sul foglio» taken back with a reason (SUB-7): the substitution's id.
  const [unmarking, setUnmarking] = useState<string | null>(null);
  const teachers = (directory?.members ?? []).filter((m) => m.role === 'teacher');

  const { data, error, reload } = useLoad(async () => {
    const classes = directory?.classes ?? [];
    const [subs, timetables] = await Promise.all([
      Promise.all(
        classes.map((c) =>
          call(`/classes/${c.id}/substitutions?from=${date}&to=${date}`, {
            schema: z.array(SubstitutionSchema),
          }),
        ),
      ),
      Promise.all(
        classes.map((c) =>
          call(`/classes/${c.id}/timetable?on=${date}`, { schema: ClassTimetableSchema }),
        ),
      ),
    ]);
    const [cover, campuses, sheet] = await Promise.all([
      boss
        ? call(`/cover/dashboard?date=${date}${campus ? `&campusId=${campus}` : ''}`, {
            schema: CoverDashboardSchema,
          })
        : null,
      call('/campuses', { schema: z.array(NamedSchema) }),
      // Whether the sheet still has signatures: the API says it, also to the office (SUB-7).
      call(`/substitution-sheets?date=${date}`, { schema: SubstitutionSheetSchema }),
    ]);
    return {
      subs: subs.flat(),
      entries: timetables.flatMap((t) => t.entries),
      cover,
      campuses,
      sheetSignatures: sheet.sheetSignatures,
    };
  }, [call, directory, date, campus, boss]);

  // «Vedi le ore scoperte» from the personnel desk opens the day of the absence.
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get('data');
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) setDate(day);
  }, []);

  async function cover(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!choosing) return;
    const f = new FormData(e.currentTarget);
    if (
      await toast.run(
        () =>
          call('/cover/assign', {
            method: 'POST',
            body: {
              teachingId: choosing.hour.teachingId,
              date,
              slot: choosing.hour.slot,
              substituteId: choosing.candidate.teacherId,
              recovers: f.get('recovers') === 'on',
            },
          }),
        'Ora coperta: il supplente la trova nel suo cruscotto',
      )
    ) {
      setChoosing(null);
      await reload();
      focusDay();
    }
  }

  /** An anticipation, or a late entry or an early exit of the class (SUB-6). */
  async function move() {
    if (!moving) return;
    const { hour } = moving;
    const base = { teachingId: hour.teachingId, date, slot: hour.slot };
    if (
      await toast.run(
        () =>
          moving.kind === 'anticipation'
            ? call('/cover/anticipate', {
                method: 'POST',
                body: { ...base, substituteId: moving.anticipation.teacherId },
              })
            : call('/cover/resolve', { method: 'POST', body: { ...base, kind: moving.kind } }),
        moving.kind === 'anticipation'
          ? 'Anticipo confermato: la classe esce un’ora prima'
          : `${CHANGE_LABELS[moving.kind]} confermata`,
      )
    ) {
      setMoving(null);
      await reload();
      focusDay();
    }
  }

  async function assign(e: FormEvent<HTMLFormElement>, teachingId: string, slot: number) {
    e.preventDefault();
    const substituteId = String(new FormData(e.currentTarget).get('substituteId'));
    if (
      await toast.run(
        () =>
          call('/substitutions', {
            method: 'POST',
            body: { teachingId, date, slot, substituteId },
          }),
        'Supplenza assegnata',
      )
    ) {
      await reload();
      // The form of the hour becomes «Coperta»: focus goes to the hour, which says who covers it.
      focusWhenReady(() =>
        document.querySelector<HTMLElement>(`li[data-cover="${teachingId}-${slot}"]`),
      );
    }
  }

  /** After a cover is chosen in a dialog, the hour leaves the list: focus to the day's list. */
  function focusDay() {
    focusWhenReady(() => document.getElementById('supplenze-del-giorno'));
  }

  /** «Firmato sul foglio»: the substitute signed the paper sheet at the front desk (SUB-7). */
  async function markPaper(substitutionId: string) {
    if (
      await toast.run(
        () => call(`/substitutions/${substitutionId}/paper-signature`, { method: 'POST' }),
        'Segnata come firmata sul foglio',
      )
    )
      void reload();
  }

  async function copySheet(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.ok('Foglio copiato negli appunti');
    } catch {
      toast.error(new Error('Il browser non permette di copiare: usa «Foglio firme» e stampa.'));
    }
  }

  const hours = (data?.entries ?? [])
    .filter((e) => e.teacherId === absent && e.weekday === weekdayOf(date))
    .sort((a, b) => a.slot - b.slot);
  const live = (data?.subs ?? []).filter((s) => !s.cancellation);
  // The signature sheet: every substitution of the day, and the hours still to give (name empty).
  const campusName = new Map((data?.campuses ?? []).map((c) => [c.id, c.name]));
  const campusOf = (classGroupId: string) => {
    const id = directory?.classes.find((c) => c.id === classGroupId)?.campusId;
    return id ? (campusName.get(id) ?? null) : null;
  };
  const sheetRows: SheetRow[] = [
    ...live.map((s) => ({
      absent: personName(s.absentTeacherId),
      className: className(s.classGroupId),
      slot: s.slot,
      substitute: s.substituteName,
      campus: campusOf(s.classGroupId),
      kind: s.kind === 'anticipation' ? ('anticipation' as const) : ('cover' as const),
      progress: s.progress,
    })),
    ...(data?.cover?.resolved ?? []).map((r) => ({
      absent: r.absentTeacherName,
      className: r.className,
      slot: r.slot,
      substitute: '',
      campus: campusOf(r.classGroupId),
      kind: r.kind,
    })),
    ...(data?.cover?.uncovered ?? []).map((u) => ({
      absent: u.absentTeacherName,
      className: u.className,
      slot: u.slot,
      substitute: '',
      campus: campusOf(u.classGroupId),
    })),
  ];
  const sheetChanges: ClassChangeRow[] = (data?.cover?.classChanges ?? []).map((c) => ({
    className: c.className,
    campus: campusOf(c.classGroupId),
    kind: c.kind,
    atSlot: c.atSlot,
  }));
  const sheets = signatureSheets(sheetRows, sheetChanges);
  // With the register only, the sheet is a list for the front desk, without signatures (SUB-7).
  const sheetSignatures = data?.sheetSignatures ?? true;
  // When the class of an anticipation leaves: the API's hour, which knows the gaps and the hours
  // already away (not simply the one before the moved lesson).
  const exitText = (classGroupId: string, movedSlot: number | null) => {
    const exit = (data?.cover?.classChanges ?? []).find(
      (c) => c.classGroupId === classGroupId && c.kind === 'early_exit' && c.fromSlot === movedSlot,
    );
    if (!exit) return '';
    return exit.atSlot === 0
      ? ', la classe non ha lezione'
      : `, la classe esce dopo la ${ordinal(exit.atSlot)} ora`;
  };
  const sheetDay = `${longDate(date)} ${date.slice(0, 4)}`;
  // The hours nobody can take first, then every hour of the absences by hour, given or not.
  const rows = [
    ...(data?.cover?.uncovered ?? []).map((u) => ({ open: u, given: null, solved: null })),
    ...(data?.cover?.covered ?? []).map((c) => ({ open: null, given: c, solved: null })),
    ...(data?.cover?.resolved ?? []).map((r) => ({ open: null, given: null, solved: r })),
  ]
    .map((r) => ({ ...r, hour: r.open ?? r.given ?? r.solved }))
    .filter((r): r is typeof r & { hour: NonNullable<typeof r.hour> } => r.hour !== null)
    .sort(
      (a, b) =>
        Number(!a.open || a.open.candidates.length > 0) -
          Number(!b.open || b.open.candidates.length > 0) ||
        a.hour.slot - b.hour.slot ||
        a.hour.className.localeCompare(b.hour.className),
    );

  return (
    <>
      <PageHead
        title="Supplenze"
        subtitle={capitalize(longDate(date))}
        aside={
          <div className="actions">
            <button
              type="button"
              className="btn small line"
              disabled={sheetRows.length === 0}
              onClick={() => void copySheet(sheetText(sheetDay, sheets))}
            >
              Copia
            </button>
            <button
              type="button"
              className="btn small line"
              disabled={sheetRows.length === 0}
              onClick={printSheet}
            >
              {sheetSignatures ? 'Foglio firme' : 'Elenco per la portineria'}
            </button>
            <Stepper
              unit="Giorno"
              masculine
              current="Oggi"
              onPrevious={() => setDate(stepSchoolDay(date, -1))}
              onCurrent={() => setDate(todayIso())}
              onNext={() => setDate(stepSchoolDay(date, 1))}
            />
            <DateField
              label="Giorno"
              hideLabel
              className="compact"
              value={date}
              onChange={(d) => d && setDate(d)}
            />
            {(data?.campuses.length ?? 0) > 1 ? (
              <SelectField
                label="Plesso"
                hideLabel
                className="compact"
                value={campus}
                onChange={setCampus}
                options={[
                  ['', 'Tutti i plessi'] as const,
                  ...(data?.campuses ?? []).map((c) => [c.id, c.name] as const),
                ]}
              />
            ) : null}
          </div>
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {data?.cover ? (
        <Block
          title="Ore scoperte"
          hint={
            data.cover.uncovered.length || data.cover.covered.length
              ? `${data.cover.uncovered.length} da coprire, ${data.cover.covered.length} coperte`
              : undefined
          }
        >
          {data.cover.uncovered.length + data.cover.covered.length === 0 ? (
            <Empty title="Nessuna ora scoperta.">
              Le assenze del personale (anche quelle accolte allo sportello) lasciano qui le ore da
              coprire.
            </Empty>
          ) : (
            <ul className="plain todo-list">
              {rows.map((r) => {
                if (r.solved) {
                  const c = r.solved;
                  return (
                    <li key={c.classEventId} className="todo">
                      <strong style={{ width: 36 }}>{ordinal(c.slot)}</strong>
                      <div className="what">
                        {c.className}, {c.subjectName}
                        <small>Assente {c.absentTeacherName}</small>
                      </div>
                      <span className="tag green">
                        <CheckCircleIcon size={14} weight="fill" aria-hidden="true" />{' '}
                        {CHANGE_LABELS[c.kind]}
                      </span>
                      {c.noticeId ? <span className="tag">Famiglie avvisate</span> : null}
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Togli la ${CHANGE_LABELS[c.kind].toLowerCase()} della ${ordinal(c.slot)} ora in ${c.className}`}
                        onClick={() => setTakingBack(c.classEventId)}
                      >
                        Togli
                      </button>
                    </li>
                  );
                }
                if (r.given) {
                  const c = r.given;
                  return (
                    <li key={c.substitutionId} className="todo">
                      <strong style={{ width: 36 }}>{ordinal(c.slot)}</strong>
                      <div className="what">
                        {c.className}, {c.subjectName}
                        <small>Assente {c.absentTeacherName}</small>
                      </div>
                      <span className="tag green">
                        <CheckCircleIcon size={14} weight="fill" aria-hidden="true" />{' '}
                        {c.kind === 'anticipation'
                          ? `Anticipo di ${c.substituteName}${exitText(c.classGroupId, c.movedSlot)}`
                          : `Supplenza a ${c.substituteName}`}
                      </span>
                      <SignatureStatus
                        progress={c.progress}
                        paperSigned={c.paperSignature !== null}
                        paperUsed={sheetSignatures}
                        where={`${ordinal(c.slot)} ora in ${c.className}`}
                        onMark={() => void markPaper(c.substitutionId)}
                        onUnmark={() => setUnmarking(c.substitutionId)}
                      />
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Togli la supplenza della ${ordinal(c.slot)} ora in ${c.className}`}
                        onClick={() => setCancelling(c.substitutionId)}
                      >
                        Togli
                      </button>
                    </li>
                  );
                }
                const u = r.open;
                const where = `${ordinal(u.slot)} ora in ${u.className}`;
                const others = u.candidates.slice(SHOWN);
                return (
                  <li
                    key={`${u.teachingId}-${u.slot}`}
                    className="todo"
                    style={{ flexWrap: 'wrap' }}
                  >
                    <strong style={{ width: 36 }}>{ordinal(u.slot)}</strong>
                    <div className="what">
                      {u.className}, {u.subjectName}
                      <small>
                        Assente {u.absentTeacherName}
                        {u.supportPost ? ', sostegno' : ''}
                      </small>
                    </div>
                    {u.candidates.length === 0 ? (
                      <span className="tag red">
                        <WarningCircleIcon size={14} weight="fill" aria-hidden="true" /> Nessuno
                        disponibile
                      </span>
                    ) : u.contested ? (
                      <span
                        className="tag amber"
                        title="In quest’ora ci sono più ore da coprire che docenti liberi"
                      >
                        Contesa: più ore che docenti liberi
                      </span>
                    ) : null}
                    {u.supervision ? (
                      <span className="tag green">
                        Vigilata da {u.supervision.name} dalle {clockOf(u.supervision.at)}
                      </span>
                    ) : null}
                    {u.anticipations.length || u.lateEntry || u.earlyExit ? (
                      <fieldset
                        className="actions"
                        style={{ border: 0, padding: 0, margin: 0, flexBasis: '100%', order: 2 }}
                      >
                        <legend className="label" style={{ padding: 0 }}>
                          Senza supplente
                        </legend>
                        {u.anticipations.map((a) => (
                          <button
                            key={a.teacherId}
                            type="button"
                            className="btn small ghost"
                            style={{
                              flexDirection: 'column',
                              alignItems: 'flex-start',
                              height: 'auto',
                            }}
                            onClick={() =>
                              setMoving({ hour: u, kind: 'anticipation', anticipation: a })
                            }
                          >
                            <span>
                              <ClockCounterClockwiseIcon size={14} aria-hidden="true" /> Anticipo di{' '}
                              {a.displayName}
                            </span>
                            <small className="label" style={{ fontWeight: 400 }}>
                              fa ora la {ordinal(a.movedSlot)} ora, {a.subjectName}
                            </small>
                          </button>
                        ))}
                        {u.lateEntry ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setMoving({ hour: u, kind: 'late_entry' })}
                          >
                            <ArrowLineRightIcon size={14} aria-hidden="true" /> Entrata posticipata
                          </button>
                        ) : null}
                        {u.earlyExit ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setMoving({ hour: u, kind: 'early_exit' })}
                          >
                            <ArrowLineLeftIcon size={14} aria-hidden="true" /> Uscita anticipata
                          </button>
                        ) : null}
                      </fieldset>
                    ) : null}
                    {u.candidates.length === 0 ? (
                      <p className="label" style={{ flexBasis: '100%', margin: 0 }}>
                        Nessun docente libero in quest’ora: scegli un docente qui sotto, in «Docente
                        assente senza assenza registrata», o dividi la classe.
                      </p>
                    ) : (
                      <fieldset
                        className="actions"
                        style={{ border: 0, padding: 0, margin: 0, flexBasis: '100%' }}
                      >
                        <legend className="sr-only">{`Chi copre la ${where}`}</legend>
                        {u.candidates.slice(0, SHOWN).map((c) => (
                          <button
                            key={c.teacherId}
                            type="button"
                            className="btn small line"
                            style={{
                              flexDirection: 'column',
                              alignItems: 'flex-start',
                              height: 'auto',
                            }}
                            onClick={() => setChoosing({ hour: u, candidate: c })}
                          >
                            {c.displayName}
                            <small className="label" style={{ fontWeight: 400 }}>
                              {reasonText(c)}
                            </small>
                          </button>
                        ))}
                        {others.length ? (
                          <SelectField
                            className="compact"
                            label={`Altri docenti liberi per la ${where}`}
                            hideLabel
                            placeholder={`Altri (${others.length})`}
                            value={null}
                            onChange={(id) => {
                              const c = others.find((o) => o.teacherId === id);
                              if (c) setChoosing({ hour: u, candidate: c });
                            }}
                            options={others.map((c) => ({
                              value: c.teacherId,
                              label: c.displayName,
                              hint: reasonText(c),
                            }))}
                          />
                        ) : null}
                      </fieldset>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Block>
      ) : null}
      <div className="cols">
        {boss ? (
          <Block title="Docente assente senza assenza registrata" className="wide">
            <div style={{ marginTop: 12, maxWidth: 360 }}>
              <SelectField
                label="Chi è assente"
                value={absent}
                onChange={setAbsent}
                options={[
                  ['', 'Scegli il docente'],
                  ...teachers.map((t) => [t.userId, t.displayName] as const),
                ]}
              />
            </div>
            {!data ? (
              <Loading />
            ) : absent && hours.length === 0 ? (
              <Empty title="Nessuna ora in orario per questo docente in questo giorno." />
            ) : (
              <ul className="plain todo-list">
                {hours.map((h) => {
                  const covered = live.find(
                    (s) => s.teachingId === h.teachingId && s.slot === h.slot,
                  );
                  return (
                    <li
                      key={h.id}
                      className="todo"
                      data-cover={`${h.teachingId}-${h.slot}`}
                      tabIndex={-1}
                    >
                      <strong style={{ width: 36 }}>{ordinal(h.slot)}</strong>
                      <div className="what">
                        {className(h.classGroupId)}, {h.subjectName}
                        {covered ? <small>Coperta da {covered.substituteName}</small> : null}
                      </div>
                      {covered ? (
                        <span className="tag green">Coperta</span>
                      ) : (
                        <form
                          className="actions"
                          onSubmit={(e) => void assign(e, h.teachingId, h.slot)}
                        >
                          <SelectField
                            key={absent}
                            name="substituteId"
                            className="compact"
                            required
                            label={`Supplente della ${ordinal(h.slot)} ora`}
                            hideLabel
                            options={teachers
                              .filter((t) => t.userId !== absent)
                              .map((t) => [t.userId, t.displayName] as const)}
                          />
                          <button type="submit" className="btn small">
                            Assegna
                            <span className="sr-only">
                              {' '}
                              la {ordinal(h.slot)} ora in {className(h.classGroupId)}
                            </span>
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Block>
        ) : null}
        <Block
          title="Supplenze del giorno"
          hint={`${live.length}`}
          headingId="supplenze-del-giorno"
        >
          {live.length === 0 ? (
            <p className="empty">Nessuna supplenza.</p>
          ) : (
            <ul className="plain todo-list">
              {live.map((s) => (
                <li key={s.id} className="todo">
                  <div className="what">
                    {ordinal(s.slot)} ora, {className(s.classGroupId)}
                    <small>
                      {s.substituteName} per {personName(s.absentTeacherId)},{' '}
                      {subjectName(s.subjectId)}
                    </small>
                  </div>
                  <SignatureStatus
                    progress={s.progress}
                    paperSigned={s.paperSignature !== null}
                    paperUsed={sheetSignatures}
                    where={`${ordinal(s.slot)} ora in ${className(s.classGroupId)}`}
                    onMark={() => void markPaper(s.id)}
                    onUnmark={() => setUnmarking(s.id)}
                  />
                  {boss ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() => setCancelling(s.id)}
                    >
                      Annulla
                      <span className="sr-only">
                        {' '}
                        la supplenza della {ordinal(s.slot)} ora in {className(s.classGroupId)}
                      </span>
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>
      <PrintSheet>
        {sheets.map((sheet) => (
          <PrintPage
            key={sheet.campus ?? ''}
            school={school.schoolName}
            title={sheetTitle(sheetDay, sheet.campus)}
            columns={['Assente', 'Classe', 'Ora', 'In sostituzione']}
            rows={sheet.rows.map((r) => ({
              key: `${r.absent}-${r.className}-${r.slot}`,
              cells: [r.absent, r.className, ordinal(r.slot), substituteText(r)],
              signed: signatureText(r) || null,
            }))}
            signature={sheetSignatures}
          >
            {sheet.changes.length ? (
              <>
                <h3>Entrate e uscite delle classi</h3>
                <ul>
                  {sheet.changes.map((c) => (
                    <li key={`${c.className}-${c.kind}`}>{changeText(c)}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </PrintPage>
        ))}
      </PrintSheet>
      {choosing ? (
        <Dialog
          title={`Copri la ${ordinal(choosing.hour.slot)} ora in ${choosing.hour.className}`}
          onClose={() => setChoosing(null)}
        >
          <form className="form" onSubmit={(e) => void cover(e)}>
            <p>
              Supplenza a <strong>{choosing.candidate.displayName}</strong> al posto di{' '}
              {choosing.hour.absentTeacherName}, {choosing.hour.subjectName}.
            </p>
            <p className="label">{reasonText(choosing.candidate)}</p>
            {choosing.hour.contested ? (
              <p className="callout">
                In quest’ora ci sono più ore da coprire che docenti liberi: chi scegli qui non è più
                proposto per le altre.
              </p>
            ) : null}
            {choosing.candidate.owedMinutes > 0 ? (
              <Checkbox name="recovers" defaultChecked>
                Recupera ore dovute ({choosing.candidate.owedMinutes} min)
              </Checkbox>
            ) : null}
            <div className="actions">
              <button type="submit" className="btn accent">
                Copri
              </button>
              <button type="button" className="btn ghost" onClick={() => setChoosing(null)}>
                Lascia com’è
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
      {moving ? (
        <Dialog
          title={
            moving.kind === 'anticipation'
              ? `Anticipo nella ${ordinal(moving.hour.slot)} ora in ${moving.hour.className}`
              : `${CHANGE_LABELS[moving.kind]} della ${moving.hour.className}`
          }
          onClose={() => setMoving(null)}
        >
          <div className="form">
            {moving.kind === 'anticipation' ? (
              <p>
                <strong>{moving.anticipation.displayName}</strong> fa adesso la sua{' '}
                {ordinal(moving.anticipation.movedSlot)} ora ({moving.anticipation.subjectName}) al
                posto di {moving.hour.absentTeacherName}: la classe non fa più la{' '}
                {ordinal(moving.anticipation.movedSlot)} ora ed esce prima.
              </p>
            ) : moving.kind === 'late_entry' ? (
              <p>
                La {moving.hour.className} entra dopo la {ordinal(moving.hour.slot)} ora: l’ora
                resta senza supplente.
              </p>
            ) : (
              <p>
                La {moving.hour.className} esce prima della {ordinal(moving.hour.slot)} ora: l’ora
                resta senza supplente.
              </p>
            )}
            <p className="label">
              Se la scuola lo ha scelto nelle impostazioni, le famiglie e gli studenti della classe
              ricevono subito l’avviso nel registro, con la presa visione.
            </p>
            <div className="actions">
              <button type="button" className="btn accent" onClick={() => void move()}>
                Conferma
              </button>
              <button type="button" className="btn ghost" onClick={() => setMoving(null)}>
                Lascia com’è
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
      {takingBack ? (
        <CancelDialog
          title="Togli l’entrata o l’uscita della classe"
          onClose={() => setTakingBack(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/class-events/${takingBack}/cancel`, { method: 'POST', body: { reason } }),
                'Annullata: l’avviso alle famiglie è ritirato',
              )
            ) {
              setTakingBack(null);
              void reload();
            }
          }}
        />
      ) : null}
      {unmarking ? (
        <CancelDialog
          title="Togli «firmato sul foglio»"
          onClose={() => setUnmarking(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/substitutions/${unmarking}/paper-signature/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Segno annullato: resta nella storia della supplenza',
              )
            ) {
              setUnmarking(null);
              void reload();
            }
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla la supplenza"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/substitutions/${cancelling}/cancel`, { method: 'POST', body: { reason } }),
                'Supplenza annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
      {boss ? (
        <>
          <AvailabilityBlock onChanged={() => void reload()} />
          <CoverSettingsBlock onChanged={() => void reload()} />
          <CoverOptionsBlock onChanged={() => void reload()} />
          <CoverSheetBlock />
        </>
      ) : null}
      <SignatureSettingsBlock onChanged={() => void reload()} />
      {sheetSignatures ? <SheetScanBlock date={date} /> : null}
    </>
  );
}
