'use client';

import { CheckCircleIcon, PrinterIcon, UserPlusIcon } from '@phosphor-icons/react';
import {
  type ActChannel,
  BookableMeetingSlotSchema,
  DayMeetingsSchema,
  EnrollmentSchema,
  type MeetingReportCardSettings,
  MeetingReportCardSettingsSchema,
  StudentGuardiansSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  capitalize,
  clockOf,
  dateOfInstant,
  formatInstant,
  longDate,
  todayIso,
} from '@/lib/format';

const CHANNELS: readonly { value: ActChannel; label: string }[] = [
  { value: 'both', label: 'Nel registro e su carta' },
  { value: 'register', label: 'Solo nel registro' },
  { value: 'paper', label: 'Solo su carta' },
];

const STEPS: readonly {
  key: keyof MeetingReportCardSettings;
  label: string;
  hints: Record<ActChannel, string>;
}[] = [
  {
    key: 'meetingBooking',
    label: 'Prenotazione dei colloqui',
    hints: {
      both: 'La famiglia prenota dal registro; una richiesta sul diario o per telefono la prenota il docente o la segreteria.',
      register: 'Prenota solo la famiglia, dal suo registro.',
      paper:
        'Le richieste arrivano sul diario o per telefono: le prenota il docente o la segreteria.',
    },
  },
  {
    key: 'reportCardReceipt',
    label: 'Presa visione della pagella',
    hints: {
      both: 'Vale la conferma nel registro o la consegna firmata in segreteria.',
      register: 'La famiglia conferma nel registro; la consegna su carta non si registra.',
      paper: 'La segreteria registra la pagella consegnata e firmata; il registro non la chiede.',
    },
  },
];

/**
 * Meetings and report cards between paper and register (HYB-10): the presidenza decides where a
 * meeting is booked and where the pagella is received. Starts with both.
 */
export function MeetingReportCardSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/meeting-report-card-settings', { schema: MeetingReportCardSettingsSchema }),
    [call],
  );
  const [choice, setChoice] = useState<MeetingReportCardSettings | null>(null);
  useEffect(() => setChoice(data ? { ...data } : null), [data]);
  const edit = can.presidenza;
  const changed =
    Boolean(data) && choice !== null && STEPS.some(({ key }) => choice[key] !== data?.[key]);

  async function save() {
    if (!choice) return;
    const ok = await toast.run(
      () => call('/school/meeting-report-card-settings', { method: 'POST', body: choice }),
      'Scelte salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Colloqui e pagelle: registro o carta"
      hint="Sceglie la scuola; all’inizio valgono tutti e due"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva le scelte
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!choice ? (
        <Loading rows={2} />
      ) : (
        <div className="form" style={{ marginTop: 12 }}>
          {STEPS.map(({ key, label, hints }) => (
            <SelectField
              key={key}
              label={label}
              disabled={!edit}
              value={choice[key]}
              hint={hints[choice[key]]}
              onChange={(value) => setChoice({ ...choice, [key]: value })}
              options={CHANNELS}
            />
          ))}
          {edit ? null : <p className="label">Le sceglie la presidenza.</p>}
        </div>
      )}
    </Block>
  );
}

/**
 * Booking a meeting for a family (HYB-10): a request arrived on the diary or by phone. The class,
 * the student, the guardian and a free hour; the guardian is told by the register. A teacher
 * sees only their own hours, the office every teacher's of the class.
 */
export function BookForFamilyDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, myClasses } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [classId, setClassId] = useState<string | null>(myClasses[0]?.id ?? null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const students = useLoad(
    () =>
      classId
        ? call(`/classes/${classId}/enrollments?date=${today}`, {
            schema: z.array(EnrollmentSchema),
          })
        : Promise.resolve([]),
    [call, classId, today],
  );
  const family = useLoad(async () => {
    if (!studentId) return null;
    const [guardians, slots] = await Promise.all([
      call(`/students/${studentId}/guardians`, { schema: StudentGuardiansSchema }),
      call(`/students/${studentId}/meeting-slots?from=${today}&to=${addDays(today, 60)}`, {
        schema: z.array(BookableMeetingSlotSchema),
      }),
    ]);
    return {
      guardians: guardians.guardians.filter((g) => !g.accessDenied),
      slots: slots.filter((s) => !s.myBookingId && s.booked < s.capacity),
    };
  }, [call, studentId, today]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call('/meeting-bookings', {
          method: 'POST',
          body: {
            slotId: String(f.get('slotId')),
            studentId,
            guardianId: String(f.get('guardianId')),
          },
        }),
      'Colloquio prenotato: la famiglia riceve l’avviso',
    );
    if (ok) {
      onDone();
      onClose();
    }
  }

  const sorted = [...(students.data ?? [])].sort((a, b) =>
    `${a.student.familyName} ${a.student.givenName}`.localeCompare(
      `${b.student.familyName} ${b.student.givenName}`,
    ),
  );

  return (
    <Dialog title="Prenota un colloquio per una famiglia" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="label">
          Per una richiesta arrivata sul diario o per telefono. La famiglia vede il colloquio nel
          suo registro e può disdirlo.
        </p>
        <SelectField
          label="Classe"
          value={classId}
          onChange={(v) => {
            setClassId(v);
            setStudentId(null);
          }}
          options={myClasses.map((c) => ({ value: c.id, label: c.name }))}
        />
        {students.error ? <ErrorNote error={students.error} retry={students.reload} /> : null}
        {!students.data ? (
          <Loading rows={1} />
        ) : (
          <SelectField
            label="Studente"
            value={studentId}
            onChange={setStudentId}
            placeholder="Scegli lo studente"
            options={sorted.map((e) => ({
              value: e.studentId,
              label: `${e.student.familyName} ${e.student.givenName}`,
            }))}
          />
        )}
        {family.error ? <ErrorNote error={family.error} retry={family.reload} /> : null}
        {studentId && !family.data ? <Loading rows={2} /> : null}
        {family.data ? (
          family.data.guardians.length === 0 ? (
            <Empty title="Lo studente non ha genitori o tutori registrati.">
              La segreteria li aggiunge nella scheda dello studente.
            </Empty>
          ) : family.data.slots.length === 0 ? (
            <Empty title="Nessun orario libero nei prossimi due mesi.">
              Pubblica prima un orario di ricevimento in «Colloqui».
            </Empty>
          ) : (
            <>
              <SelectField
                label="Genitore o tutore"
                name="guardianId"
                required
                options={family.data.guardians.map((g) => ({
                  value: g.userId,
                  label: g.displayName,
                }))}
              />
              <SelectField
                label="Orario"
                name="slotId"
                required
                options={family.data.slots.map((s) => ({
                  value: s.id,
                  label: `${capitalize(longDate(dateOfInstant(s.startsAt)))} alle ${clockOf(s.startsAt)}, ${s.teacherName}`,
                }))}
              />
              <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                <UserPlusIcon size={18} aria-hidden="true" /> Prenota
              </button>
            </>
          )
        ) : null}
      </form>
    </Dialog>
  );
}

/**
 * The meetings of a day (HYB-10): the list to print with the signature column (none when the
 * school uses only the register), and «colloquio avvenuto» for who holds it. The teacher sees
 * their own, the presidenza and the office every teacher's.
 */
/**
 * «Prenota per una famiglia», only where the school lets the staff book (HYB-10): with
 * `meetingBooking` = `register` only the family books, so the button gives way to a note.
 */
export function BookForFamilyButton({ onClick }: { onClick: () => void }) {
  const { call } = useSession();
  const { data } = useLoad(
    () => call('/school/meeting-report-card-settings', { schema: MeetingReportCardSettingsSchema }),
    [call],
  );
  if (!data) return null;
  if (data.meetingBooking === 'register')
    return <span className="label">La scuola fa prenotare solo le famiglie, dal registro.</span>;
  return (
    <button type="button" className="btn small line" onClick={onClick}>
      Prenota per una famiglia
    </button>
  );
}

export function DayMeetingsBlock({ allTeachers = false }: { allTeachers?: boolean }) {
  const { call, me, school } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const { data, error, reload } = useLoad(
    () => call(`/meeting-bookings?date=${date}`, { schema: DayMeetingsSchema }),
    [call, date],
  );

  async function held(bookingId: string) {
    const ok = await toast.run(
      () => call(`/meeting-bookings/${bookingId}/held`, { method: 'POST', body: {} }),
      'Colloquio segnato come avvenuto',
    );
    if (ok) void reload();
  }

  const meetings = data?.meetings ?? [];
  const now = Date.now();
  const columns = allTeachers
    ? ['Ora', 'Docente', 'Studente', 'Genitore']
    : ['Ora', 'Studente', 'Genitore'];

  return (
    <Block
      title="Colloqui del giorno"
      hint={
        data?.signatureColumn
          ? 'Elenco da stampare, con la colonna per la firma del genitore'
          : 'Elenco da stampare'
      }
      action={
        meetings.length ? (
          <button type="button" className="btn small line" onClick={() => printSheet()}>
            <PrinterIcon size={16} aria-hidden="true" /> Stampa l’elenco
          </button>
        ) : null
      }
    >
      <div className="form-row" style={{ marginTop: 12 }}>
        <DateField label="Giorno" value={date} onChange={(v) => v && setDate(v)} />
      </div>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : meetings.length === 0 ? (
        <Empty title="Nessun colloquio prenotato in questo giorno.">
          Scegli un altro giorno, o prenota per una famiglia con il pulsante in alto.
        </Empty>
      ) : (
        <ul className="plain todo-list">
          {meetings.map((m) => (
            <li key={m.bookingId} className="todo">
              <strong className="num" style={{ width: 52 }}>
                {clockOf(m.startsAt)}
              </strong>
              <div className="what">
                {m.guardianName}, per {m.studentName}
                <small>
                  {allTeachers ? `${m.teacherName}, ` : ''}
                  {m.durationMinutes} minuti{m.location ? `, ${m.location}` : ''}
                  {m.online ? ', online' : ''}
                  {m.bookedByName
                    ? `. Prenotato da ${m.bookedByName}`
                    : '. Prenotato dalla famiglia'}
                </small>
              </div>
              {m.heldAt ? (
                <span className="tag green">
                  <CheckCircleIcon size={14} aria-hidden="true" /> Avvenuto
                </span>
              ) : Date.parse(m.startsAt) <= now && (allTeachers || m.teacherId === me.user.id) ? (
                <button
                  type="button"
                  className="btn small line"
                  onClick={() => void held(m.bookingId)}
                  aria-label={`Segna avvenuto il colloquio con ${m.guardianName}`}
                >
                  Colloquio avvenuto
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {data ? (
        <PrintSheet>
          <PrintPage
            school={school.schoolName}
            title="Colloqui con le famiglie"
            date={data.date}
            columns={columns}
            signature={data.signatureColumn}
            signatureLabel="Firma del genitore"
            empty="Nessun colloquio prenotato."
            rows={meetings.map((m) => ({
              key: m.bookingId,
              cells: allTeachers
                ? [clockOf(m.startsAt), m.teacherName, m.studentName, m.guardianName]
                : [clockOf(m.startsAt), m.studentName, m.guardianName],
              signed: m.heldAt ? `colloquio avvenuto, segnato il ${formatInstant(m.heldAt)}` : null,
            }))}
          />
        </PrintSheet>
      ) : null}
    </Block>
  );
}
