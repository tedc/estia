'use client';

import {
  ClassTimetableSchema,
  CoverDashboardSchema,
  SubstitutionSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Stepper } from '@/components/ui';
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

/**
 * Supplenze: the presidenza covers the hours of an absent teacher. Choose the day and the absent
 * teacher, then a substitute for each of their hours; the substitute finds it in their cockpit.
 */
export default function SubstitutionsPage() {
  const { call, directory, personName, subjectName, className } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [absent, setAbsent] = useState('');
  const [cancelling, setCancelling] = useState<string | null>(null);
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
    const cover = await call(`/cover/dashboard?date=${date}`, { schema: CoverDashboardSchema });
    return { subs: subs.flat(), entries: timetables.flatMap((t) => t.entries), cover };
  }, [call, directory, date]);

  // «Vedi le ore scoperte» from the personnel desk opens the day of the absence.
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get('data');
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) setDate(day);
  }, []);

  async function cover(e: FormEvent<HTMLFormElement>, teachingId: string, slot: number) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await toast.run(
        () =>
          call('/cover/assign', {
            method: 'POST',
            body: {
              teachingId,
              date,
              slot,
              substituteId: String(f.get('substituteId')),
              recovers: f.get('recovers') === 'on',
            },
          }),
        'Ora coperta: il supplente la trova nel suo cruscotto',
      )
    )
      void reload();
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

  const hours = (data?.entries ?? [])
    .filter((e) => e.teacherId === absent && e.weekday === weekdayOf(date))
    .sort((a, b) => a.slot - b.slot);
  const live = (data?.subs ?? []).filter((s) => !s.cancellation);

  return (
    <>
      <PageHead
        title="Supplenze"
        subtitle={capitalize(longDate(date))}
        aside={
          <div className="actions">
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
          </div>
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {data ? (
        <Block
          title="Ore scoperte"
          hint={
            data.cover.uncovered.length
              ? `${data.cover.uncovered.length} da coprire, dalle assenze del personale`
              : undefined
          }
        >
          {data.cover.uncovered.length === 0 ? (
            <Empty title="Nessuna ora scoperta.">
              Le assenze del personale (anche quelle accolte allo sportello) lasciano qui le ore da
              coprire.
            </Empty>
          ) : (
            <ul className="plain todo-list">
              {data.cover.uncovered.map((u) => (
                <li key={`${u.teachingId}-${u.slot}`} className="todo">
                  <strong style={{ width: 36 }}>{ordinal(u.slot)}</strong>
                  <div className="what">
                    {u.className}, {u.subjectName}
                    <small>Assente {u.absentTeacherName}</small>
                  </div>
                  <form className="actions" onSubmit={(e) => void cover(e, u.teachingId, u.slot)}>
                    <SelectField
                      name="substituteId"
                      className="compact"
                      required
                      label={`Supplente della ${ordinal(u.slot)} ora in ${u.className}`}
                      hideLabel
                      options={u.candidates.map((c) => ({
                        value: c.teacherId,
                        label: c.displayName,
                        // Why this teacher, in ranking order (packages/domain/src/cover.ts).
                        hint: c.reasons
                          .map((r) =>
                            r === 'owes_hours'
                              ? `deve ${c.owedMinutes} min`
                              : (COVER_REASON_LABELS[r] ?? r),
                          )
                          .join(' · '),
                      }))}
                    />
                    <Checkbox name="recovers">Recupera ore dovute</Checkbox>
                    <button
                      type="submit"
                      className="btn small"
                      disabled={u.candidates.length === 0}
                    >
                      Copri
                    </button>
                  </form>
                </li>
              ))}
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
    </>
  );
}
