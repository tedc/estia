'use client';

import { CheckCircleIcon, WarningCircleIcon } from '@phosphor-icons/react';
import {
  ClassTimetableSchema,
  type CoverDashboard,
  CoverDashboardSchema,
  NamedSchema,
  SubstitutionSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Stepper } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  COVER_REASON_LABELS,
  capitalize,
  longDate,
  ordinal,
  stepSchoolDay,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import { AvailabilityBlock } from './availability-block';
import { CoverSettingsBlock } from './cover-settings-block';
import { type SheetRow, sheetText, sheetTitle, signatureSheets } from './signature-sheet';

type Uncovered = CoverDashboard['uncovered'][number];
type Candidate = Uncovered['candidates'][number];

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
 * its substitute, and can be taken back with a reason.
 */
export default function SubstitutionsPage() {
  const { call, directory, personName, subjectName, className } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [absent, setAbsent] = useState('');
  // One plesso at a time, for the referent of that plesso (SUB-4); empty = the whole school.
  const [campus, setCampus] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<{ hour: Uncovered; candidate: Candidate } | null>(null);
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
    const [cover, campuses] = await Promise.all([
      call(`/cover/dashboard?date=${date}${campus ? `&campusId=${campus}` : ''}`, {
        schema: CoverDashboardSchema,
      }),
      call('/campuses', { schema: z.array(NamedSchema) }),
    ]);
    return { subs: subs.flat(), entries: timetables.flatMap((t) => t.entries), cover, campuses };
  }, [call, directory, date, campus]);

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
      void reload();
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
    )
      void reload();
  }

  /** Prints only the signature sheet, then the page is back as it was. */
  function printSheet() {
    document.body.classList.add('printing-sheet');
    window.addEventListener('afterprint', () => document.body.classList.remove('printing-sheet'), {
      once: true,
    });
    window.print();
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
    })),
    ...(data?.cover.uncovered ?? []).map((u) => ({
      absent: u.absentTeacherName,
      className: u.className,
      slot: u.slot,
      substitute: '',
      campus: campusOf(u.classGroupId),
    })),
  ];
  const sheets = signatureSheets(sheetRows);
  const sheetDay = `${longDate(date)} ${date.slice(0, 4)}`;
  // The hours nobody can take first, then every hour of the absences by hour, given or not.
  const rows = [
    ...(data?.cover.uncovered ?? []).map((u) => ({ open: u, given: null })),
    ...(data?.cover.covered ?? []).map((c) => ({ open: null, given: c })),
  ]
    .map((r) => ({ ...r, hour: r.open ?? r.given }))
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
              Foglio firme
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
      {data ? (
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
                        <CheckCircleIcon size={14} weight="fill" aria-hidden="true" /> Supplenza a{' '}
                        {c.substituteName}
                      </span>
                      {c.seenAt ? (
                        <span className="tag">Vista</span>
                      ) : (
                        <span className="tag amber">Non ancora vista</span>
                      )}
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
                  <li key={h.id} className="todo">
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
                        </button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Block>
        <Block title="Supplenze del giorno" hint={`${live.length}`}>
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
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => setCancelling(s.id)}
                  >
                    Annulla
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>
      <div className="print-sheet">
        {sheets.map((sheet) => (
          <section key={sheet.campus ?? ''} className="print-page">
            <h2>{sheetTitle(sheetDay, sheet.campus)}</h2>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Assente</th>
                  <th scope="col">Classe</th>
                  <th scope="col">Ora</th>
                  <th scope="col">In sostituzione</th>
                  <th scope="col">Firma</th>
                </tr>
              </thead>
              <tbody>
                {sheet.rows.map((r) => (
                  <tr key={`${r.absent}-${r.className}-${r.slot}`}>
                    <td>{r.absent}</td>
                    <td>{r.className}</td>
                    <td>{ordinal(r.slot)}</td>
                    <td>{r.substitute}</td>
                    <td className="signature" />
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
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
      <AvailabilityBlock onChanged={() => void reload()} />
      <CoverSettingsBlock onChanged={() => void reload()} />
    </>
  );
}
